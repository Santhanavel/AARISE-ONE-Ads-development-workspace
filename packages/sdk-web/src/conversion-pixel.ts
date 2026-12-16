export interface ConversionPixelConfig {
  apiBaseUrl: string;
  pixelId: string;
  testMode?: boolean;
  consentMode?: "strict_opt_in" | "regional_banner";
  fetchImpl?: typeof fetch;
}

export interface TrackConversionInput {
  eventId: string;
  eventName:
    | "page_view"
    | "lead_submitted"
    | "signup_completed"
    | "course_enrolled"
    | "demo_booked"
    | "order_created";
  valueMinor?: number;
  currency?: string;
}

const REF_STORAGE_KEY = "_aarise_ref";

/**
 * Browser Conversion Pixel SDK with explicit consent gating & withdrawal cleanup.
 * Never stores _aarise_ref or transmits conversion events unless consent("granted", token) is active.
 */
export class AariseConversionPixel {
  private consentStatus: "granted" | "denied" = "denied";
  private consentToken: string | null = null;
  private pendingQueue: TrackConversionInput[] = [];

  constructor(private readonly config: ConversionPixelConfig) {}

  private get fetcher(): typeof fetch {
    return this.config.fetchImpl ?? ((input, init) => fetch(input, init));
  }

  captureClickRefFromUrl(search?: string): string | null {
    if (this.consentStatus !== "granted") return null;
    const rawSearch = search ?? (typeof window !== "undefined" ? window.location.search : "");
    const params = new URLSearchParams(rawSearch);
    const ref = params.get("aarise_ref");
    if (ref && /^ref_[A-Za-z0-9_-]{32,128}$/.test(ref) && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(REF_STORAGE_KEY, ref);
      } catch {
        // Ignore storage errors
      }
      return ref;
    }
    return null;
  }

  getStoredClickRef(): string | null {
    if (this.consentStatus !== "granted" || typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(REF_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  consent(state: "granted" | "denied", consentToken?: string): void {
    if (state === "denied") {
      this.consentStatus = "denied";
      this.consentToken = null;
      this.pendingQueue = [];
      if (typeof window !== "undefined") {
        try {
          window.localStorage.removeItem(REF_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      return;
    }
    if (!consentToken) {
      throw new Error("A verifiable consentToken is required when granting consent");
    }
    this.consentStatus = "granted";
    this.consentToken = consentToken;
    this.captureClickRefFromUrl();
    const queued = this.pendingQueue.splice(0, this.pendingQueue.length);
    for (const item of queued) {
      void this.track(item);
    }
  }

  async track(input: TrackConversionInput): Promise<{ sent: boolean; status?: number }> {
    if (this.consentStatus !== "granted" || !this.consentToken) {
      return { sent: false };
    }
    const aariseRef = this.getStoredClickRef();
    const res = await this.fetcher(`${this.config.apiBaseUrl}/api/v1/conversions/pixel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pixelId: this.config.pixelId,
        eventId: input.eventId,
        eventName: input.eventName,
        ...(aariseRef ? { aariseRef } : {}),
        eventTimestamp: new Date().toISOString(),
        ...(typeof input.valueMinor === "number" ? { valueMinor: input.valueMinor } : {}),
        ...(input.currency ? { currency: input.currency } : {}),
        consentState: "granted",
        consentToken: this.consentToken,
        isTest: Boolean(this.config.testMode ?? true),
      }),
      keepalive: true,
    });
    return { sent: true, status: res.status };
  }
}
