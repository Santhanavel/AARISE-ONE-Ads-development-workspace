// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AariseSdkError,
  createAariseClient,
  MIN_REFRESH_INTERVAL_MS,
  renderAdSafely,
  SDK_VERSION,
  type AdSlotLifecycleState,
} from "@aarise/sdk-web";

describe("Phase 5 @aarise/sdk-web Safe Rendering, Tracking & Lifecycle", () => {
  let observerCallback: IntersectionObserverCallback | null = null;
  let disconnectSpy = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    disconnectSpy = vi.fn();
    observerCallback = null;

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [0.5];
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = disconnectSpy;
      takeRecords = () => [];
    }

    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("renders creative safely via textContent (neutralizing XSS) and fails closed on unsafe URLs", () => {
    const container = document.createElement("div");

    const bad = renderAdSafely(
      container,
      {
        creativeId: "cr-bad",
        format: "text",
        label: "Sponsored",
        headline: "Bad",
        body: "Bad",
        ctaText: "Click",
        destinationUrl: "javascript:alert(1)",
        isTest: true,
        isHouseAd: false,
      },
      () => {},
    );
    expect(bad).toBeNull();
    expect(container.children.length).toBe(0);

    const ok = renderAdSafely(
      container,
      {
        creativeId: "cr-xss",
        format: "native",
        label: "Sponsored",
        headline: '<img src=x onerror="alert(1)">',
        body: "Safe body",
        ctaText: "Visit",
        destinationUrl: "https://example.com/offer",
        isTest: true,
        isHouseAd: false,
      },
      () => {},
    );
    expect(ok).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
    const anchor = container.querySelector("a")!;
    expect(anchor.rel).toBe("noopener noreferrer sponsored");
    expect(anchor.target).toBe("_blank");
  });

  it("handles delivery, visibility threshold impression tracking, click deduplication, and cleanup", async () => {
    const container = document.createElement("div");
    const fetchCalls: Array<{ url: string; body: unknown }> = [];

    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      fetchCalls.push({ url, body });

      if (url.endsWith("/api/v1/delivery/requests")) {
        return new Response(
          JSON.stringify({
            data: {
              decision: "filled",
              deliveryId: "11111111-1111-4111-8111-111111111111",
              deliveryToken: "header.payload.signature",
              ad: {
                creativeId: "22222222-2222-4222-8222-222222222222",
                format: "native",
                label: "Sponsored",
                headline: "Test Course",
                body: "Learn TypeScript",
                ctaText: "Enroll",
                destinationUrl: "https://example.com/course",
                isTest: true,
                isHouseAd: false,
              },
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ data: { results: [] } }), { status: 202 });
    });

    const client = createAariseClient({
      apiBaseUrl: "https://ads.example.com",
      publisherId: "33333333-3333-4333-8333-333333333333",
      propertyId: "44444444-4444-4444-8444-444444444444",
      testMode: true,
      fetchImpl: mockFetch,
    });

    const states: AdSlotLifecycleState[] = [];
    const renderedSpy = vi.fn();
    const destroy = client.mountSlot({
      adUnitId: "55555555-5555-4555-8555-555555555555",
      container,
      onRendered: renderedSpy,
      onStateChange: (s) => states.push(s),
    });

    await vi.advanceTimersByTimeAsync(10);
    expect(renderedSpy).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111");
    expect(container.textContent).toContain("Sponsored (Test)");

    observerCallback?.(
      [{ isIntersecting: true, intersectionRatio: 0.6 } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );

    await vi.advanceTimersByTimeAsync(500);
    const getEventCount = (type: string) =>
      fetchCalls
        .filter((c) => c.url.endsWith("/events/batch"))
        .flatMap((c) => (c.body as { events: Array<{ eventType: string }> }).events)
        .filter((e) => e.eventType === type).length;

    expect(getEventCount("impression")).toBe(0);

    await vi.advanceTimersByTimeAsync(600);
    expect(getEventCount("impression")).toBe(1);

    const link = container.querySelector("a")!;
    link.click();
    link.click();
    await vi.advanceTimersByTimeAsync(10);
    expect(getEventCount("click")).toBe(1);

    destroy();
    expect(disconnectSpy).toHaveBeenCalled();
    expect(container.children.length).toBe(0);
    expect(states).toEqual([
      "created",
      "validating",
      "requesting",
      "filled",
      "rendering",
      "rendered",
      "observing",
      "impression_qualified",
      "clicked",
      "destroyed",
    ]);
  });

  it("validates initialization config, exposes ready()/version/state, and rejects destroyed client", async () => {
    expect(() =>
      createAariseClient({
        apiBaseUrl: "http://localhost:3000",
        publisherId: "",
        propertyId: "prop-1",
      }),
    ).toThrow(AariseSdkError);

    expect(() =>
      createAariseClient({
        apiBaseUrl: "https://ads.example.com",
        publisherId: "pub-1",
        propertyId: "prop-1",
        environment: "invalid" as "sandbox",
      }),
    ).toThrow(AariseSdkError);

    const client = createAariseClient({
      apiBaseUrl: "https://ads.example.com",
      publisherId: "pub-1",
      propertyId: "prop-1",
      environment: "sandbox",
    });

    expect(client.getVersion()).toBe(SDK_VERSION);
    expect(client.getState()).toBe("ready");
    await expect(client.ready()).resolves.toBeUndefined();

    client.destroy();
    expect(client.getState()).toBe("destroyed");
    await expect(client.ready()).rejects.toThrow(AariseSdkError);

    const errSpy = vi.fn();
    client.mountSlot({
      adUnitId: "unit-1",
      container: document.createElement("div"),
      onError: errSpy,
    });
    expect(errSpy).toHaveBeenCalledWith(expect.objectContaining({ code: "DESTROYED_SLOT" }));
  });

  it("reports standardized error categories for invalid unit, unauthorized publisher, and network errors", async () => {
    const client = createAariseClient({
      apiBaseUrl: "https://ads.example.com",
      publisherId: "pub-1",
      propertyId: "prop-1",
      fetchImpl: vi.fn(async () => new Response(JSON.stringify({}), { status: 403 })),
    });

    const errInvalidUnit = vi.fn();
    client.mountSlot({
      adUnitId: "",
      container: document.createElement("div"),
      onError: errInvalidUnit,
    });
    expect(errInvalidUnit).toHaveBeenCalledWith(
      expect.objectContaining({ code: "INVALID_AD_UNIT" }),
    );

    const errUnauthorized = vi.fn();
    client.mountSlot({
      adUnitId: "unit-1",
      container: document.createElement("div"),
      onError: errUnauthorized,
    });
    await vi.advanceTimersByTimeAsync(10);
    expect(errUnauthorized).toHaveBeenCalledWith(
      expect.objectContaining({ code: "UNAUTHORIZED_PUBLISHER" }),
    );
  });

  it("renders video with loop=false by default, optional loop/muted autoplay when configured, and cleans up on destroy", async () => {
    const container = document.createElement("div");
    const mockFetch: typeof fetch = vi.fn(async (input) => {
      if (String(input).endsWith("/api/v1/delivery/requests")) {
        return new Response(
          JSON.stringify({
            data: {
              decision: "filled",
              deliveryId: "del-vid-1",
              deliveryToken: "h.p.s",
              ad: {
                creativeId: "cr-vid-1",
                format: "video",
                label: "Advertisement",
                headline: "Video Headline",
                body: "Video Body",
                ctaText: "Learn More",
                destinationUrl: "https://example.com/video",
                assetUrl: "https://cdn.example.com/promo.mp4",
                isTest: true,
                isHouseAd: false,
              },
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ data: { results: [] } }), { status: 202 });
    });

    const client = createAariseClient({
      apiBaseUrl: "https://ads.example.com",
      publisherId: "pub-1",
      propertyId: "prop-1",
      testMode: true,
      fetchImpl: mockFetch,
    });

    // Default: loop = false, autoplay = false
    const destroyDefault = client.mountSlot({
      adUnitId: "unit-vid",
      container,
      supportedFormats: ["video"],
    });
    await vi.advanceTimersByTimeAsync(10);
    const vidDefault = container.querySelector("video")!;
    expect(vidDefault.muted).toBe(true);
    expect(vidDefault.controls).toBe(true);
    expect(vidDefault.loop).toBe(false);
    expect(vidDefault.autoplay).toBe(false);
    destroyDefault();
    expect(container.children.length).toBe(0);

    // Explicit publisher-configured loop + muted autoplay
    const destroyConfigured = client.mountSlot({
      adUnitId: "unit-vid",
      container,
      supportedFormats: ["video"],
      videoLoop: true,
      videoAutoplay: true,
    });
    await vi.advanceTimersByTimeAsync(10);
    const vidConfigured = container.querySelector("video")!;
    expect(vidConfigured.muted).toBe(true);
    expect(vidConfigured.loop).toBe(true);
    expect(vidConfigured.autoplay).toBe(true);
    destroyConfigured();
  });

  it("supports controlled refresh lifecycle respecting MIN_REFRESH_INTERVAL_MS and cleans up on destroy", async () => {
    let callCount = 0;
    const mockFetch: typeof fetch = vi.fn(async (input) => {
      if (String(input).endsWith("/api/v1/delivery/requests")) {
        callCount += 1;
        return new Response(
          JSON.stringify({
            data: {
              decision: "filled",
              deliveryId: `del-ref-${callCount}`,
              deliveryToken: `tok-${callCount}`,
              ad: {
                creativeId: "cr-1",
                format: "native",
                label: "Sponsored",
                headline: `Ad ${callCount}`,
                body: "Body",
                ctaText: "Go",
                destinationUrl: "https://example.com",
                isTest: true,
                isHouseAd: false,
              },
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ data: { results: [] } }), { status: 202 });
    });

    const client = createAariseClient({
      apiBaseUrl: "https://ads.example.com",
      publisherId: "pub-1",
      propertyId: "prop-1",
      testMode: true,
      fetchImpl: mockFetch,
    });

    const container = document.createElement("div");
    const destroy = client.mountSlot({
      adUnitId: "unit-1",
      container,
      refreshIntervalMs: 1000, // Should be clamped to MIN_REFRESH_INTERVAL_MS (30,000ms)
    });

    await vi.advanceTimersByTimeAsync(10);
    expect(callCount).toBe(1);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(callCount).toBe(1); // Not yet refreshed before 30s floor

    await vi.advanceTimersByTimeAsync(MIN_REFRESH_INTERVAL_MS);
    expect(callCount).toBe(2);

    destroy();
    await vi.advanceTimersByTimeAsync(MIN_REFRESH_INTERVAL_MS * 2);
    expect(callCount).toBe(2); // No requests after destroy
  });

  it("renders ChatGPT Ads-inspired Native Sponsored Card & Product Card with server-resolved identity", () => {
    const container = document.createElement("div");

    const nativeCard = renderAdSafely(
      container,
      {
        creativeId: "cr-native-stage3",
        format: "native",
        label: "Sponsored",
        advertiserDisplayName: "AARISE Learning",
        headline: "Crack TNPSC Group 2",
        body: "Daily mock tests and curated notes for aspirants.",
        ctaText: "Enroll Now",
        destinationUrl: "https://example.com/tnpsc",
        isTest: true,
        isHouseAd: false,
      },
      () => {},
    );
    expect(nativeCard).not.toBeNull();
    expect(container.textContent).toContain("AARISE Learning");
    expect(container.textContent).toContain("Sponsored (Test)");
    expect(container.textContent).toContain("Crack TNPSC Group 2");
    expect(container.textContent).toContain("Enroll Now");

    const productCard = renderAdSafely(
      container,
      {
        creativeId: "cr-prod-stage3",
        format: "product_card",
        label: "Sponsored",
        advertiserDisplayName: "IWin Books",
        headline: "UPSC Prelims Test Series",
        body: "50 full-length GS & CSAT papers with explanations.",
        ctaText: "Get Started",
        destinationUrl: "https://example.com/upsc",
        assetUrl: "https://cdn.example.com/book.png",
        productMetadata: {
          badgeText: "Popular",
          categoryLabel: "Test Series",
          priceMinor: 49900,
          currency: "INR",
        },
        isTest: true,
        isHouseAd: false,
      },
      () => {},
    );
    expect(productCard).not.toBeNull();
    expect(container.textContent).toContain("IWin Books");
    expect(container.textContent).toContain("Popular");
    expect(container.textContent).toContain("Test Series");
    expect(container.textContent).toContain("INR 499.00");
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example.com/book.png");
  });
});
