import { AariseSdkError, type AariseSdkErrorCode } from "./errors";
import { cleanupRenderedContainer, renderAdSafely, type RenderableAd } from "./renderer";
import { isSafeHttpUrl } from "./safe-url";

export const SDK_VERSION = "1.1.0";
export const EVENT_SCHEMA_VERSION = "1.0.0";
export const IMPRESSION_VISIBILITY_THRESHOLD = 0.5;
export const IMPRESSION_MIN_DURATION_MS = 1000;
export const MIN_REFRESH_INTERVAL_MS = 30_000;
export const MAX_EVENT_BATCH_SIZE = 50;

export type SdkEnvironment = "sandbox" | "production";

export type AdSlotLifecycleState =
  | "created"
  | "validating"
  | "requesting"
  | "filled"
  | "no_fill"
  | "rendering"
  | "rendered"
  | "observing"
  | "impression_qualified"
  | "clicked"
  | "destroyed"
  | "error";

const ALLOWED_FORMATS = new Set<string>([
  "image_banner",
  "video",
  "native",
  "product_card",
  "text",
  "sponsored_listing",
]);

export interface AariseSdkConfig {
  apiBaseUrl: string;
  publisherId: string;
  propertyId: string;
  environment?: SdkEnvironment;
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
  supportedFormats?: Array<
    "image_banner" | "video" | "native" | "product_card" | "text" | "sponsored_listing"
  >;
  contextCategory?: string;
  contextTopics?: string[];
  placementContext?: string;
  deviceClass?: "desktop" | "mobile" | "tablet";
  frequencyKey?: string;
  /** Publisher-configured muted autoplay for video ads. Defaults to false. */
  videoAutoplay?: boolean;
  /** Publisher-configured video loop. Defaults to false. */
  videoLoop?: boolean;
  /** Optional poster image URL for video creatives. */
  posterUrl?: string;
  /** Optional refresh interval in ms (enforced minimum 30,000 ms). */
  refreshIntervalMs?: number;
  onStateChange?: (
    state: AdSlotLifecycleState,
    meta?: { deliveryId?: string; reason?: string },
  ) => void;
  onNoFill?: (reasonCategory?: string) => void;
  onError?: (err: AariseSdkError) => void;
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

interface QueuedSdkEvent {
  eventId: string;
  eventType: "render_attempt" | "impression_eligible" | "impression" | "click" | "sdk_error";
  deliveryId: string;
  deliveryToken?: string;
  publisherId: string;
  propertyId: string;
  adUnitId: string;
  sdkVersion: string;
  schemaVersion: string;
  eventTimestamp: string;
  isTest: boolean;
  context?: Record<string, unknown>;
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

function validateSdkConfig(config: AariseSdkConfig): SdkEnvironment {
  if (!config || typeof config !== "object") {
    throw new AariseSdkError("INITIALIZATION_ERROR", "SDK configuration object is required");
  }
  const env: SdkEnvironment = config.environment ?? "sandbox";
  if (env !== "sandbox" && env !== "production") {
    throw new AariseSdkError(
      "INITIALIZATION_ERROR",
      `Unsupported SDK environment: ${String(env)}`,
    );
  }
  const allowLocalhost = env === "sandbox" || Boolean(config.testMode);
  if (!config.apiBaseUrl || !isSafeHttpUrl(config.apiBaseUrl, { allowLocalhost })) {
    throw new AariseSdkError(
      "INVALID_CONFIGURATION",
      "Invalid or unsafe apiBaseUrl provided to AARISE SDK",
    );
  }
  if (!config.publisherId || typeof config.publisherId !== "string" || !config.publisherId.trim()) {
    throw new AariseSdkError("INVALID_CONFIGURATION", "publisherId is required");
  }
  if (!config.propertyId || typeof config.propertyId !== "string" || !config.propertyId.trim()) {
    throw new AariseSdkError("INVALID_CONFIGURATION", "propertyId is required");
  }
  return env;
}

export class AariseAdsClient {
  private readonly mountedSlots = new Map<HTMLElement, () => void>();
  private readonly emittedImpressions = new Set<string>();
  private readonly emittedClicks = new Set<string>();
  private readonly eventQueue: QueuedSdkEvent[] = [];
  private readonly environment: SdkEnvironment;
  private flushScheduled = false;
  private clientDestroyed = false;

  constructor(private readonly config: AariseSdkConfig) {
    this.environment = validateSdkConfig(config);
  }

  getVersion(): string {
    return SDK_VERSION;
  }

  getEnvironment(): SdkEnvironment {
    return this.environment;
  }

  getState(): "ready" | "destroyed" {
    return this.clientDestroyed ? "destroyed" : "ready";
  }

  async ready(): Promise<void> {
    if (this.clientDestroyed) {
      throw new AariseSdkError("DESTROYED_SLOT", "AARISE SDK client has been destroyed");
    }
    return Promise.resolve();
  }

  private get fetcher(): typeof fetch {
    return this.config.fetchImpl ?? ((input, init) => fetch(input, init));
  }

  private debugLog(message: string, data?: Record<string, unknown>): void {
    if (this.config.debug && typeof console !== "undefined") {
      console.debug(`[AariseSDK v${SDK_VERSION}] ${message}`, data ?? "");
    }
  }

  private enqueueEvent(params: {
    eventType: QueuedSdkEvent["eventType"];
    deliveryId: string;
    deliveryToken?: string;
    adUnitId: string;
    isTest: boolean;
    context?: Record<string, unknown>;
    immediate?: boolean;
  }): void {
    this.eventQueue.push({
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
    });

    if (params.immediate || this.eventQueue.length >= MAX_EVENT_BATCH_SIZE) {
      void this.flushEvents();
      return;
    }

    if (!this.flushScheduled) {
      this.flushScheduled = true;
      Promise.resolve().then(() => {
        this.flushScheduled = false;
        void this.flushEvents();
      });
    }
  }

  async flushEvents(): Promise<void> {
    if (this.eventQueue.length === 0) return;

    while (this.eventQueue.length > 0) {
      const batch = this.eventQueue.splice(0, MAX_EVENT_BATCH_SIZE);
      try {
        const res = await this.fetcher(`${this.config.apiBaseUrl}/api/v1/events/batch`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ events: batch }),
          keepalive: true,
        });
        if (!res.ok) {
          this.debugLog("Tracking batch returned non-OK status", { status: res.status });
        }
      } catch {
        this.debugLog("Tracking batch request failed (never throws to publisher page)");
      }
    }
  }

  mountSlot(options: MountSlotOptions): () => void {
    const emitState = (
      state: AdSlotLifecycleState,
      meta?: { deliveryId?: string; reason?: string },
    ) => {
      options.onStateChange?.(state, meta);
    };

    const failSlot = (
      code: AariseSdkErrorCode,
      message: string,
      reason?: string,
    ): (() => void) => {
      const err = new AariseSdkError(code, message, reason ? { reason } : undefined);
      emitState("error", { reason: code });
      options.onError?.(err);
      return () => {};
    };

    emitState("created");

    if (this.clientDestroyed) {
      return failSlot("DESTROYED_SLOT", "AARISE SDK client has been destroyed");
    }

    emitState("validating");

    if (!options.adUnitId || typeof options.adUnitId !== "string" || !options.adUnitId.trim()) {
      return failSlot("INVALID_AD_UNIT", "A valid adUnitId is required");
    }

    const container =
      typeof options.container === "string"
        ? document.querySelector<HTMLElement>(options.container)
        : options.container;

    if (!container) {
      return failSlot("INVALID_CONFIGURATION", "Ad slot container element not found");
    }

    const requestedFormats = options.supportedFormats ?? ["native", "text", "image_banner"];
    if (
      requestedFormats.length === 0 ||
      requestedFormats.some((f) => !ALLOWED_FORMATS.has(f))
    ) {
      return failSlot(
        "UNSUPPORTED_FORMAT",
        "One or more requested creative formats are unsupported",
      );
    }

    // Duplicate initialization protection: clean up previous slot on same container
    const prevCleanup = this.mountedSlots.get(container);
    if (prevCleanup) {
      prevCleanup();
    }

    let activeAbortController: AbortController | null = null;
    let observer: IntersectionObserver | null = null;
    let visTimer: ReturnType<typeof setTimeout> | null = null;
    let refreshTimer: ReturnType<typeof setInterval> | null = null;
    let visibilityListener: (() => void) | null = null;
    let inFlightRequest = false;
    let destroyed = false;

    const cleanupObserversAndTimers = () => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (visTimer) {
        clearTimeout(visTimer);
        visTimer = null;
      }
      if (visibilityListener && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", visibilityListener);
        visibilityListener = null;
      }
    };

    const cleanup = () => {
      if (destroyed) return;
      destroyed = true;
      activeAbortController?.abort();
      if (refreshTimer) {
        clearInterval(refreshTimer);
        refreshTimer = null;
      }
      cleanupObserversAndTimers();
      cleanupRenderedContainer(container);
      this.mountedSlots.delete(container);
      emitState("destroyed");
    };

    this.mountedSlots.set(container, cleanup);

    const isTestRequest = Boolean(this.config.testMode) || this.environment === "sandbox";

    const executeRequest = () => {
      if (destroyed || inFlightRequest) return;
      inFlightRequest = true;

      cleanupObserversAndTimers();
      const abortController = new AbortController();
      activeAbortController = abortController;

      emitState("requesting");

      const timeoutMs = this.config.requestTimeoutMs ?? 3000;
      const timeoutId = setTimeout(() => abortController.abort(), timeoutMs);

      const requestBody = {
        publisherId: this.config.publisherId,
        propertyId: this.config.propertyId,
        adUnitId: options.adUnitId,
        sdkVersion: SDK_VERSION,
        supportedFormats: requestedFormats,
        contextCategory: options.contextCategory ?? "general",
        ...(options.contextTopics ? { contextTopics: options.contextTopics } : {}),
        language: this.config.language ?? "en",
        countryCode: this.config.countryCode ?? "IN",
        deviceClass: options.deviceClass ?? "desktop",
        placementContext: options.placementContext ?? "general",
        consentSignals: this.config.consentSignals ?? {
          contextualOnly: true,
          personalizationAllowed: false,
        },
        ...(options.frequencyKey ? { frequencyKey: options.frequencyKey } : {}),
        testMode: isTestRequest,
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
          inFlightRequest = false;
          if (destroyed) return;

          if (res.status === 401 || res.status === 403) {
            const err = new AariseSdkError(
              "UNAUTHORIZED_PUBLISHER",
              `Publisher request unauthorized (HTTP ${res.status})`,
            );
            emitState("error", { reason: err.code });
            options.onError?.(err);
            return;
          }

          let json: DeliveryApiEnvelope;
          try {
            json = (await res.json()) as DeliveryApiEnvelope;
          } catch {
            const err = new AariseSdkError(
              "CREATIVE_RENDERING_FAILURE",
              "Invalid JSON response from delivery endpoint",
            );
            emitState("error", { reason: err.code });
            options.onError?.(err);
            return;
          }

          if (!res.ok || !json.data) {
            const err = new AariseSdkError(
              "DELIVERY_UNAVAILABLE",
              json.error?.message ?? `Delivery HTTP ${res.status}`,
            );
            emitState("error", { reason: err.code });
            options.onError?.(err);
            return;
          }

          const data = json.data;
          if (data.decision === "no_fill" || !data.ad || !data.deliveryToken) {
            emitState("no_fill", { deliveryId: data.deliveryId, reason: data.reasonCategory });
            options.onNoFill?.(data.reasonCategory);
            return;
          }

          if (!requestedFormats.includes(data.ad.format)) {
            const err = new AariseSdkError(
              "UNSUPPORTED_FORMAT",
              `Received unsupported format '${data.ad.format}'`,
            );
            emitState("error", { deliveryId: data.deliveryId, reason: err.code });
            options.onError?.(err);
            return;
          }

          const token = data.deliveryToken;
          if (
            !isSafeHttpUrl(data.ad.destinationUrl, {
              allowLocalhost: isTestRequest,
            })
          ) {
            emitState("no_fill", {
              deliveryId: data.deliveryId,
              reason: "UNSAFE_DESTINATION",
            });
            options.onNoFill?.("UNSAFE_DESTINATION");
            return;
          }

          emitState("filled", { deliveryId: data.deliveryId });
          emitState("rendering", { deliveryId: data.deliveryId });

          const renderedEl = renderAdSafely(
            container,
            data.ad,
            () => {
              if (destroyed || this.emittedClicks.has(data.deliveryId)) return;
              this.emittedClicks.add(data.deliveryId);
              emitState("clicked", { deliveryId: data.deliveryId });
              this.enqueueEvent({
                eventType: "click",
                deliveryId: data.deliveryId,
                deliveryToken: token,
                adUnitId: options.adUnitId,
                isTest: data.ad!.isTest,
                immediate: true,
              });
            },
            {
              videoAutoplay: options.videoAutoplay,
              videoLoop: options.videoLoop,
              posterUrl: options.posterUrl,
              onAssetError: (assetReason) => {
                if (destroyed) return;
                const err = new AariseSdkError(
                  "ASSET_LOADING_FAILURE",
                  `Creative asset failed to load (${assetReason})`,
                );
                emitState("error", { deliveryId: data.deliveryId, reason: assetReason });
                options.onError?.(err);
              },
            },
          );

          if (!renderedEl) {
            const err = new AariseSdkError(
              "CREATIVE_RENDERING_FAILURE",
              "Creative failed safe DOM rendering validation",
            );
            emitState("error", { deliveryId: data.deliveryId, reason: err.code });
            options.onNoFill?.("RENDER_FAILED");
            options.onError?.(err);
            return;
          }

          emitState("rendered", { deliveryId: data.deliveryId });
          options.onRendered?.(data.deliveryId);
          this.enqueueEvent({
            eventType: "render_attempt",
            deliveryId: data.deliveryId,
            deliveryToken: token,
            adUnitId: options.adUnitId,
            isTest: data.ad.isTest,
          });

          // Impression tracking via IntersectionObserver (>= 50% visible for >= 1000ms)
          if (typeof IntersectionObserver !== "undefined") {
            let lastRatio = 0;
            let lastIntersecting = false;

            const scheduleImpressionIfVisible = () => {
              const isTabVisible =
                typeof document === "undefined" || document.visibilityState !== "hidden";

              if (
                !destroyed &&
                lastIntersecting &&
                lastRatio >= IMPRESSION_VISIBILITY_THRESHOLD &&
                isTabVisible
              ) {
                if (!visTimer && !this.emittedImpressions.has(data.deliveryId)) {
                  visTimer = setTimeout(() => {
                    if (destroyed || this.emittedImpressions.has(data.deliveryId)) return;
                    const stillVisible =
                      typeof document === "undefined" || document.visibilityState !== "hidden";
                    if (!stillVisible) {
                      visTimer = null;
                      return;
                    }
                    this.emittedImpressions.add(data.deliveryId);
                    emitState("impression_qualified", { deliveryId: data.deliveryId });
                    this.enqueueEvent({
                      eventType: "impression",
                      deliveryId: data.deliveryId,
                      deliveryToken: token,
                      adUnitId: options.adUnitId,
                      isTest: data.ad!.isTest,
                      context: {
                        viewportRatio: Number(lastRatio.toFixed(2)),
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
            };

            if (typeof document !== "undefined") {
              visibilityListener = () => scheduleImpressionIfVisible();
              document.addEventListener("visibilitychange", visibilityListener);
            }

            emitState("observing", { deliveryId: data.deliveryId });
            observer = new IntersectionObserver(
              (entries) => {
                const entry = entries[0];
                if (!entry || destroyed) return;
                lastIntersecting = entry.isIntersecting;
                lastRatio = entry.intersectionRatio;
                scheduleImpressionIfVisible();
              },
              { threshold: [IMPRESSION_VISIBILITY_THRESHOLD] },
            );
            observer.observe(renderedEl);
          }
        })
        .catch((err) => {
          clearTimeout(timeoutId);
          inFlightRequest = false;
          if (destroyed || (err instanceof Error && err.name === "AbortError")) return;
          const sdkErr =
            err instanceof AariseSdkError
              ? err
              : new AariseSdkError(
                  "DELIVERY_UNAVAILABLE",
                  err instanceof Error ? err.message : "Ad delivery failed",
                );
          emitState("error", { reason: sdkErr.code });
          options.onError?.(sdkErr);
        });
    };

    executeRequest();

    if (typeof options.refreshIntervalMs === "number" && options.refreshIntervalMs > 0) {
      const safeInterval = Math.max(options.refreshIntervalMs, MIN_REFRESH_INTERVAL_MS);
      refreshTimer = setInterval(() => {
        if (destroyed) return;
        const tabVisible =
          typeof document === "undefined" || document.visibilityState !== "hidden";
        if (tabVisible && !inFlightRequest) {
          executeRequest();
        }
      }, safeInterval);
    }

    return cleanup;
  }

  destroyAll(): void {
    for (const cleanup of Array.from(this.mountedSlots.values())) {
      cleanup();
    }
    this.mountedSlots.clear();
    void this.flushEvents();
  }

  destroy(): void {
    if (this.clientDestroyed) return;
    this.clientDestroyed = true;
    this.destroyAll();
  }
}

export function createAariseClient(config: AariseSdkConfig): AariseAdsClient {
  return new AariseAdsClient(config);
}
