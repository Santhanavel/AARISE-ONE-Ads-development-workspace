// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAariseClient, renderAdSafely } from "@aarise/sdk-web";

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

    // Unsafe javascript: URL fails closed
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

    // XSS payload in headline is rendered as literal text, never executed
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

    const renderedSpy = vi.fn();
    const destroy = client.mountSlot({
      adUnitId: "55555555-5555-4555-8555-555555555555",
      container,
      onRendered: renderedSpy,
    });

    // Flush microtasks for fetch + render
    await vi.advanceTimersByTimeAsync(10);
    expect(renderedSpy).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111");
    expect(container.textContent).toContain("Sponsored (Test)");

    // Trigger IntersectionObserver at 60% visibility
    observerCallback?.(
      [{ isIntersecting: true, intersectionRatio: 0.6 } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );

    // Before 1000ms: no impression yet
    await vi.advanceTimersByTimeAsync(500);
    const impressionsBefore = fetchCalls.filter(
      (c) =>
        c.url.endsWith("/events/batch") &&
        (c.body as { events: Array<{ eventType: string }> }).events[0]?.eventType === "impression",
    );
    expect(impressionsBefore.length).toBe(0);

    // After 1000ms: exactly 1 impression
    await vi.advanceTimersByTimeAsync(600);
    const impressionsAfter = fetchCalls.filter(
      (c) =>
        c.url.endsWith("/events/batch") &&
        (c.body as { events: Array<{ eventType: string }> }).events[0]?.eventType === "impression",
    );
    expect(impressionsAfter.length).toBe(1);

    // Click twice -> only 1 click event emitted (deduplicated)
    const link = container.querySelector("a")!;
    link.click();
    link.click();
    await vi.advanceTimersByTimeAsync(10);
    const clicks = fetchCalls.filter(
      (c) =>
        c.url.endsWith("/events/batch") &&
        (c.body as { events: Array<{ eventType: string }> }).events[0]?.eventType === "click",
    );
    expect(clicks.length).toBe(1);

    // Cleanup on SPA navigation
    destroy();
    expect(disconnectSpy).toHaveBeenCalled();
    expect(container.children.length).toBe(0);
  });
});
