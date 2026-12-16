import { renderAdSafely, type RenderableAd } from "./renderer";
import { isSafeHttpUrl } from "./safe-url";

export const SDK_VERSION = "1.0.0";
export const EVENT_SCHEMA_VERSION = "1.0.0";
export const IMPRESSION_VISIBILITY_THRESHOLD = 0.5;
export const IMPRESSION_MIN_DURATION_MS = 1000;

export interface AariseSdkConfig {
  apiBaseUrl: string;
  publisherId: string;
  propertyId: string;
  testMode?: boolean;
  debug?: boolean;
  requestTimeoutMs?: number;
  countryCode?: string;
  language?: string;
  consentSignals?: {
    contextualOnly: boolean;
    personalizationAllowed: boolean;
  };
  fetchImpl?: typeof fetch;
}

export interface MountSlotOptions {
  adUnitId: string;
  container: HTMLElement | string;
  supportedFormats?: Array<"image_banner" | "video" | "native" | "text" | "sponsored_listing">;
  contextCategory?: string;
  placementContext?: string;
  deviceClass?: "desktop" | "mobile" | "tablet";
  frequencyKey?: string;
  onNoFill?: (reasonCategory?: string) => void;
  onError?: (err: Error) => void;
  onRendered?: (deliveryId: string) => void;
}

interface DeliveryApiEnvelope {
  data?: {
    decision: "filled" | "house_ad" | "no_fill";
    deliveryId: string;
    reasonCategory?: string;
    ad?: RenderableAd;
    deliveryToken?: string;
  };
  error?: { code: string; message: string };
}

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export class AariseAdsClient {
  private readonly mountedSlots = new Map<HTMLElement, () => void>();
  private readonly emittedImpressions = new Set<string>();
  private readonly emittedClicks = new Set<string>();

  constructor(private readonly config: AariseSdkConfig) {}

  private get fetcher(): typeof fetch {
    return this.config.fetchImpl ?? fetch;
  }

  private async sendEvent(params: {
    eventType: "render_attempt" | "impression_eligible" | "impression" | "click" | "sdk_error";
    deliveryId: string;
    deliveryToken?: string;
    adUnitId: string;
    isTest: boolean;
    context?: Record<string, unknown>;
  }): Promise<void> {
    const payload = {
      events: [
        {
          eventId: generateUuid(),
          eventType: params.eventType,
          deliveryId: params.deliveryId,
          ...(params.deliveryToken ? { deliveryToken: params.deliveryToken } : {}),
          publisherId: this.config.publisherId,
          propertyId: this.config.propertyId,
          adUnitId: params.adUnitId,
          sdkVersion: SDK_VERSION,
          schemaVersion: EVENT_SCHEMA_VERSION,
          eventTimestamp: new Date().toISOString(),
          isTest: params.isTest,
          ...(params.context ? { context: params.context } : {}),
        },
      ],
    };

    try {
      await this.fetcher(`${this.config.apiBaseUrl}/api/v1/events/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      });
    } catch {
      // Never throw unhandled errors into publisher page
    }
  }

  mountSlot(options: MountSlotOptions): () => void {
    const container =
      typeof options.container === "string"
        ? document.querySelector<HTMLElement>(options.container)
        : options.container;

    if (!container) {
      options.onError?.(new Error("Ad slot container element not found"));
      return () => {};
    }

    // Duplicate initialization protection: clean up previous slot on same container
    const prevCleanup = this.mountedSlots.get(container);
    if (prevCleanup) {
      prevCleanup();
    }

    const abortController = new AbortController();
    let observer: IntersectionObserver | null = null;
    let visTimer: ReturnType<typeof setTimeout> | null = null;
    let destroyed = false;

    const cleanup = () => {
      if (destroyed) return;
      destroyed = true;
      abortController.abort();
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (visTimer) {
        clearTimeout(visTimer);
        visTimer = null;
      }
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
      this.mountedSlots.delete(container);
    };

    this.mountedSlots.set(container, cleanup);

    const timeoutMs = this.config.requestTimeoutMs ?? 3000;
    const timeoutId = setTimeout(() => abortController.abort(), timeoutMs);

    const requestBody = {
      publisherId: this.config.publisherId,
      propertyId: this.config.propertyId,
      adUnitId: options.adUnitId,
      sdkVersion: SDK_VERSION,
      supportedFormats: options.supportedFormats ?? ["native", "text", "image_banner"],
      contextCategory: options.contextCategory ?? "general",
      language: this.config.language ?? "en",
      countryCode: this.config.countryCode ?? "IN",
      deviceClass: options.deviceClass ?? "desktop",
      placementContext: options.placementContext ?? "general",
      consentSignals: this.config.consentSignals ?? {
        contextualOnly: true,
        personalizationAllowed: false,
      },
      ...(options.frequencyKey ? { frequencyKey: options.frequencyKey } : {}),
      testMode: Boolean(this.config.testMode),
      requestNonce: generateUuid(),
      requestTimestamp: new Date().toISOString(),
    };

    this.fetcher(`${this.config.apiBaseUrl}/api/v1/delivery/requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
      signal: abortController.signal,
    })
      .then(async (res) => {
        clearTimeout(timeoutId);
        if (destroyed) return;
        const json = (await res.json()) as DeliveryApiEnvelope;
        if (!res.ok || !json.data) {
          throw new Error(json.error?.message ?? `Delivery HTTP ${res.status}`);
        }
        const data = json.data;
        if (data.decision === "no_fill" || !data.ad || !data.deliveryToken) {
          options.onNoFill?.(data.reasonCategory);
          return;
        }

        const token = data.deliveryToken;
        if (!isSafeHttpUrl(data.ad.destinationUrl, { allowLocalhost: Boolean(this.config.testMode) })) {
          options.onNoFill?.("UNSAFE_DESTINATION");
          return;
        }

        const renderedEl = renderAdSafely(container, data.ad, () => {
          if (this.emittedClicks.has(data.deliveryId)) return;
          this.emittedClicks.add(data.deliveryId);
          void this.sendEvent({
            eventType: "click",
            deliveryId: data.deliveryId,
            deliveryToken: token,
            adUnitId: options.adUnitId,
            isTest: data.ad!.isTest,
          });
        });

        if (!renderedEl) {
          options.onNoFill?.("RENDER_FAILED");
          return;
        }

        options.onRendered?.(data.deliveryId);
        void this.sendEvent({
          eventType: "render_attempt",
          deliveryId: data.deliveryId,
          deliveryToken: token,
          adUnitId: options.adUnitId,
          isTest: data.ad.isTest,
        });

        // Impression tracking via IntersectionObserver (>= 50% visible for >= 1000ms)
        if (typeof IntersectionObserver !== "undefined") {
          observer = new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry || destroyed) return;
              const isTabVisible =
                typeof document === "undefined" || document.visibilityState !== "hidden";

              if (
                entry.isIntersecting &&
                entry.intersectionRatio >= IMPRESSION_VISIBILITY_THRESHOLD &&
                isTabVisible
              ) {
                if (!visTimer && !this.emittedImpressions.has(data.deliveryId)) {
                  visTimer = setTimeout(() => {
                    if (destroyed || this.emittedImpressions.has(data.deliveryId)) return;
                    this.emittedImpressions.add(data.deliveryId);
                    void this.sendEvent({
                      eventType: "impression",
                      deliveryId: data.deliveryId,
                      deliveryToken: token,
                      adUnitId: options.adUnitId,
                      isTest: data.ad!.isTest,
                      context: {
                        viewportRatio: Number(entry.intersectionRatio.toFixed(2)),
                        visibleDurationMs: IMPRESSION_MIN_DURATION_MS,
                      },
                    });
                    observer?.disconnect();
                  }, IMPRESSION_MIN_DURATION_MS);
                }
              } else if (visTimer) {
                clearTimeout(visTimer);
                visTimer = null;
              }
            },
            { threshold: [IMPRESSION_VISIBILITY_THRESHOLD] },
          );
          observer.observe(renderedEl);
        }
      })
      .catch((err) => {
        clearTimeout(timeoutId);
        if (destroyed || (err instanceof Error && err.name === "AbortError")) return;
        options.onError?.(err instanceof Error ? err : new Error("Ad delivery failed"));
      });

    return cleanup;
  }

  destroyAll(): void {
    for (const cleanup of Array.from(this.mountedSlots.values())) {
      cleanup();
    }
    this.mountedSlots.clear();
  }
}

export function createAariseClient(config: AariseSdkConfig): AariseAdsClient {
  return new AariseAdsClient(config);
}
