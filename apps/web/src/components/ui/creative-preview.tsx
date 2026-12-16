"use client";

import * as React from "react";
import { Film, ImageIcon, FileText } from "lucide-react";
import { renderAdSafely, type RenderableProductMetadata } from "@aarise/sdk-web";
import { cn } from "@/lib/cn";

export interface CreativePreviewProps {
  format: string;
  assetUrl?: string | null;
  logoAssetUrl?: string | null;
  advertiserDisplayName?: string;
  headline?: string;
  body?: string;
  ctaText?: string;
  destinationUrl?: string;
  productMetadata?: RenderableProductMetadata;
  isTest?: boolean;
  compact?: boolean;
  controls?: boolean;
  className?: string;
}

export function CreativePreview({
  format,
  assetUrl,
  logoAssetUrl,
  advertiserDisplayName,
  headline,
  body,
  ctaText,
  destinationUrl,
  productMetadata,
  isTest = true,
  compact = false,
  controls = false,
  className,
}: CreativePreviewProps) {
  const sdkContainerRef = React.useRef<HTMLDivElement>(null);

  const useSdkCard = !compact && (format === "native" || format === "product_card");

  React.useEffect(() => {
    if (!useSdkCard || !sdkContainerRef.current) return;
    const safeUrl =
      destinationUrl && /^https?:\/\//i.test(destinationUrl)
        ? destinationUrl
        : "https://example.com";

    renderAdSafely(
      sdkContainerRef.current,
      {
        creativeId: "preview-card",
        format: format === "product_card" ? "product_card" : "native",
        label: "Sponsored",
        headline: headline?.trim() || "Your Sponsored Headline",
        body: body?.trim() || "Concise description of your offer for IWin learners.",
        ctaText: ctaText?.trim() || "Learn More",
        destinationUrl: safeUrl,
        ...(assetUrl ? { assetUrl } : {}),
        ...(logoAssetUrl ? { logoAssetUrl } : {}),
        ...(advertiserDisplayName ? { advertiserDisplayName } : {}),
        ...(productMetadata ? { productMetadata } : {}),
        isTest,
        isHouseAd: false,
      },
      () => {},
    );
  }, [
    useSdkCard,
    format,
    headline,
    body,
    ctaText,
    destinationUrl,
    assetUrl,
    logoAssetUrl,
    advertiserDisplayName,
    productMetadata,
    isTest,
  ]);

  if (useSdkCard) {
    return <div ref={sdkContainerRef} className={cn("w-full", className)} />;
  }

  if (format === "image_banner" && assetUrl) {
    return (
      <div
        className={cn(
          "overflow-hidden rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center",
          compact ? "h-20 w-full" : "w-full p-2",
          className,
        )}
      >
        <img
          src={assetUrl}
          alt={headline ?? "Banner creative"}
          className={cn(
            "object-contain rounded",
            compact ? "max-h-full max-w-full" : "max-w-full h-auto",
          )}
        />
      </div>
    );
  }

  if (format === "video" && assetUrl) {
    return (
      <div
        className={cn(
          "overflow-hidden rounded-lg border border-slate-200 bg-slate-950 flex items-center justify-center relative",
          compact ? "h-24 w-full" : "w-full",
          className,
        )}
      >
        <video
          src={assetUrl}
          controls={controls}
          muted
          playsInline
          preload="metadata"
          className={cn(
            "w-full",
            compact ? "h-full object-cover" : "max-h-80 object-contain",
          )}
        />
        {!controls && (
          <span className="absolute bottom-1.5 right-1.5 rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-medium text-white flex items-center gap-1">
            <Film className="h-3 w-3" /> Video
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-col justify-between",
        compact ? "h-20" : "min-h-[96px]",
        className,
      )}
    >
      <div className="flex items-start gap-2">
        {format === "image_banner" ? (
          <ImageIcon className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
        ) : format === "video" ? (
          <Film className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
        ) : (
          <FileText className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-800 truncate">
            {headline || "Creative Preview"}
          </p>
          {!compact && body && <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{body}</p>}
        </div>
      </div>
      {!compact && ctaText && (
        <span className="mt-2 inline-block self-start rounded bg-brand-600 px-2 py-0.5 text-[11px] font-medium text-white">
          {ctaText}
        </span>
      )}
    </div>
  );
}
