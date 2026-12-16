"use client";

import * as React from "react";
import { createAariseClient } from "@aarise/sdk-web";
import { FloatingAdWrapper } from "@/components/ads/floating-ad-wrapper";

interface DemoAdConfig {
  publisherId: string;
  publisherName: string;
  propertyId: string;
  propertyName: string;
  bannerAdUnitId: string;
  videoAdUnitId: string;
  nativeAdUnitId: string;
}

export interface HomepageAdSlotProps {
  slotType: "banner" | "native" | "video";
  label: "Advertisement" | "Sponsored";
  title: string;
  minHeightClass?: string;
}

export function HomepageAdSlot({
  slotType,
  label,
  title,
  minHeightClass = "min-h-[90px]",
}: HomepageAdSlotProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [status, setStatus] = React.useState<"loading" | "filled" | "empty">("loading");
  const [reason, setReason] = React.useState<string>("");

  React.useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;

    fetch("/api/v1/dev/demo-ad-config")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active) return;
        const cfg = json?.data as DemoAdConfig | null;
        if (!cfg || !containerRef.current) {
          setStatus("empty");
          setReason("No verified & approved homepage ad unit configured yet.");
          return;
        }

        const adUnitId =
          slotType === "banner"
            ? cfg.bannerAdUnitId
            : slotType === "video"
              ? cfg.videoAdUnitId
              : cfg.nativeAdUnitId || cfg.bannerAdUnitId;

        if (!adUnitId) {
          setStatus("empty");
          setReason(`No approved ${slotType} ad unit found.`);
          return;
        }

        const supportedFormats: Array<"image_banner" | "video" | "native"> =
          slotType === "video"
            ? ["video"]
            : slotType === "native" && cfg.nativeAdUnitId
              ? ["native"]
              : ["image_banner"];

        const sdk = createAariseClient({
          apiBaseUrl: window.location.origin,
          publisherId: cfg.publisherId,
          propertyId: cfg.propertyId,
          environment: "sandbox",
          testMode: true,
        });

        cleanup = sdk.mountSlot({
          adUnitId,
          container: containerRef.current,
          supportedFormats,
          onRendered: () => {
            if (active) setStatus("filled");
          },
          onNoFill: (r) => {
            if (active) {
              setStatus("empty");
              setReason(r ?? "No eligible sandbox advertisement available.");
            }
          },
          onError: (err) => {
            if (active) {
              setStatus("empty");
              setReason(err.message);
            }
          },
        });
      })
      .catch(() => {
        if (active) {
          setStatus("empty");
          setReason("Ad delivery unavailable.");
        }
      });

    return () => {
      active = false;
      cleanup?.();
    };
  }, [slotType]);

  return (
    <div aria-label={`${title} (${label})`}>
      <div ref={containerRef} className={status === "filled" ? "" : minHeightClass} />

      {status === "loading" && (
        <div className="h-20 rounded-2xl bg-white/80 animate-pulse flex items-center justify-center text-xs text-[#64748B] shadow-sm">
          Loading {title}...
        </div>
      )}

      {status === "empty" && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-5 text-center text-xs text-[#64748B]">
          {reason || "No eligible sandbox advertisement currently available."}
        </div>
      )}
    </div>
  );
}

/**
 * Floating Flipkart / Zomato style promotional banner card anchored at bottom-right (desktop)
 * or bottom-center (mobile), powered by @aarise/sdk-web in TEST MODE.
 */
export function HomepageFloatingAd() {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [visible, setVisible] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    if (dismissed) return;
    let active = true;
    let cleanup: (() => void) | undefined;

    fetch("/api/v1/dev/demo-ad-config")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active) return;
        const cfg = json?.data as DemoAdConfig | null;
        if (!cfg?.bannerAdUnitId || !containerRef.current) return;

        const sdk = createAariseClient({
          apiBaseUrl: window.location.origin,
          publisherId: cfg.publisherId,
          propertyId: cfg.propertyId,
          environment: "sandbox",
          testMode: true,
        });

        cleanup = sdk.mountSlot({
          adUnitId: cfg.bannerAdUnitId,
          container: containerRef.current,
          supportedFormats: ["image_banner"],
          onRendered: () => {
            if (active) setVisible(true);
          },
        });
      })
      .catch(() => {});

    return () => {
      active = false;
      cleanup?.();
    };
  }, [dismissed]);

  if (dismissed) return null;

  return (
    <FloatingAdWrapper
      visible={visible}
      position="bottom-right"
      maxWidthPx={420}
      dismissible
      draggable
      onDismiss={() => setDismissed(true)}
    >
      <div ref={containerRef} />
    </FloatingAdWrapper>
  );
}
