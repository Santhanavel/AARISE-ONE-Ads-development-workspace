import { isSafeHttpUrl } from "./safe-url";

export interface RenderableAd {
  creativeId: string;
  format: "image_banner" | "video" | "native" | "text" | "sponsored_listing";
  label: "Sponsored" | "Advertisement";
  headline: string;
  body: string;
  ctaText: string;
  destinationUrl: string;
  assetId?: string | null;
  assetUrl?: string;
  posterUrl?: string;
  isTest: boolean;
  isHouseAd: boolean;
}

export interface RenderAdOptions {
  /** Publisher-configured muted video autoplay (never unmuted). Defaults to false. */
  videoAutoplay?: boolean;
  /** Publisher-configured video loop. Defaults to false (never infinite by default). */
  videoLoop?: boolean;
  /** Optional fallback/explicit poster URL for video creatives. */
  posterUrl?: string;
  /** Invoked if an image or video asset fails to load. */
  onAssetError?: (reason: string) => void;
}

/**
 * Safely tears down any rendered media (pausing/releasing <video> elements)
 * and removes all child nodes from the slot container.
 */
export function cleanupRenderedContainer(container: HTMLElement): void {
  const videos = container.querySelectorAll("video");
  for (let i = 0; i < videos.length; i += 1) {
    const v = videos[i]!;
    try {
      v.pause();
      v.removeAttribute("src");
      v.load();
    } catch {
      // Ignore media teardown errors in headless/JSDOM environments
    }
  }
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
}

function isRenderableAssetUrl(rawUrl: string, isTest: boolean): boolean {
  if (rawUrl.startsWith("/")) {
    return !rawUrl.startsWith("//");
  }
  return isSafeHttpUrl(rawUrl, { allowLocalhost: isTest });
}

/**
 * Renders an approved advertisement into `container` using safe DOM APIs only.
 * Never uses `innerHTML`, `eval`, or advertiser-supplied JavaScript.
 * Fails closed (renders nothing) if the destination URL or asset URL is unsafe.
 */
export function renderAdSafely(
  container: HTMLElement,
  ad: RenderableAd,
  onAdClick: () => void,
  options?: RenderAdOptions,
): HTMLElement | null {
  if (!isSafeHttpUrl(ad.destinationUrl, { allowLocalhost: ad.isTest })) {
    return null;
  }

  if (ad.assetUrl && !isRenderableAssetUrl(ad.assetUrl, ad.isTest)) {
    return null;
  }

  // Clear existing content safely
  cleanupRenderedContainer(container);

  const labelText = ad.isTest ? `${ad.label} (Test)` : ad.label;

  // Sleek full-bleed clickable banner card (Flipkart / Zomato style)
  if (ad.format === "image_banner" && ad.assetUrl) {
    const card = document.createElement("aside");
    card.setAttribute("data-aarise-ad", ad.creativeId);
    card.setAttribute("aria-label", ad.label);
    card.style.cssText =
      "position:relative;border-radius:14px;overflow:hidden;border:1px solid rgba(15,23,42,0.08);box-shadow:0 10px 28px rgba(15,23,42,0.12);background:#0f172a;max-width:100%;font-family:system-ui,-apple-system,sans-serif;";

    const link = document.createElement("a");
    link.href = ad.destinationUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer sponsored";
    link.setAttribute("aria-label", `${ad.headline} — ${ad.ctaText}`);
    link.style.cssText = "display:block;text-decoration:none;position:relative;";
    link.addEventListener("click", () => {
      onAdClick();
    });

    const img = document.createElement("img");
    img.src = ad.assetUrl;
    img.alt = ad.headline;
    img.style.cssText =
      "display:block;width:100%;height:auto;max-height:140px;object-fit:cover;";
    img.addEventListener("error", () => {
      options?.onAssetError?.("IMAGE_LOAD_ERROR");
    });
    link.appendChild(img);

    const pill = document.createElement("span");
    pill.textContent = labelText;
    pill.style.cssText =
      "position:absolute;top:8px;left:8px;background:rgba(15,23,42,0.72);backdrop-filter:blur(6px);color:#f8fafc;font-size:10px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;padding:3px 8px;border-radius:9999px;";
    link.appendChild(pill);

    card.appendChild(link);
    container.appendChild(card);
    return card;
  }

  // Sleek video card with compact bottom CTA bar
  if (ad.format === "video" && ad.assetUrl) {
    const card = document.createElement("aside");
    card.setAttribute("data-aarise-ad", ad.creativeId);
    card.setAttribute("aria-label", ad.label);
    card.style.cssText =
      "position:relative;border-radius:16px;overflow:hidden;border:1px solid rgba(15,23,42,0.1);box-shadow:0 12px 30px rgba(15,23,42,0.12);background:#ffffff;max-width:100%;font-family:system-ui,-apple-system,sans-serif;";

    const mediaWrap = document.createElement("div");
    mediaWrap.style.cssText = "position:relative;background:#0f172a;";

    const video = document.createElement("video");
    video.src = ad.assetUrl;
    video.controls = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.loop = Boolean(options?.videoLoop);
    if (options?.videoAutoplay) {
      video.autoplay = true;
    }
    const poster = options?.posterUrl ?? ad.posterUrl;
    if (poster && isRenderableAssetUrl(poster, ad.isTest)) {
      video.poster = poster;
    }
    video.style.cssText = "display:block;width:100%;max-height:260px;object-fit:cover;";
    video.addEventListener("error", () => {
      options?.onAssetError?.("VIDEO_LOAD_ERROR");
    });
    if (options?.videoAutoplay && typeof video.play === "function") {
      try {
        const playResult = video.play();
        if (playResult && typeof playResult.catch === "function") {
          playResult.catch(() => {
            // Browser autoplay policy blocked playback; controls remain available
          });
        }
      } catch {
        // Ignore in environments without media playback
      }
    }
    mediaWrap.appendChild(video);

    const pill = document.createElement("span");
    pill.textContent = labelText;
    pill.style.cssText =
      "position:absolute;top:10px;left:10px;background:rgba(15,23,42,0.75);color:#f8fafc;font-size:10px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;padding:3px 8px;border-radius:9999px;pointer-events:none;";
    mediaWrap.appendChild(pill);

    card.appendChild(mediaWrap);

    const bar = document.createElement("div");
    bar.style.cssText =
      "display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;background:#ffffff;";

    const textCol = document.createElement("div");
    textCol.style.cssText = "min-width:0;flex:1;";

    const titleEl = document.createElement("div");
    titleEl.textContent = ad.headline;
    titleEl.style.cssText =
      "font-size:14px;font-weight:600;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
    textCol.appendChild(titleEl);

    const bodyEl = document.createElement("div");
    bodyEl.textContent = ad.body;
    bodyEl.style.cssText =
      "font-size:12px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;";
    textCol.appendChild(bodyEl);

    bar.appendChild(textCol);

    const link = document.createElement("a");
    link.href = ad.destinationUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer sponsored";
    link.textContent = ad.ctaText;
    link.style.cssText =
      "flex-shrink:0;background:#050914;color:#ffffff;font-size:12px;font-weight:600;padding:8px 16px;border-radius:9999px;text-decoration:none;";
    link.addEventListener("click", () => {
      onAdClick();
    });
    bar.appendChild(link);

    card.appendChild(bar);
    container.appendChild(card);
    return card;
  }

  // Fallback native / text card
  const wrapper = document.createElement("aside");
  wrapper.setAttribute("data-aarise-ad", ad.creativeId);
  wrapper.setAttribute("aria-label", ad.label);
  wrapper.style.cssText =
    "border:1px solid #e2e8f0;border-radius:14px;padding:14px 16px;background:#ffffff;font-family:system-ui,-apple-system,sans-serif;max-width:100%;box-sizing:border-box;box-shadow:0 8px 24px rgba(15,23,42,0.06);";

  const headerRow = document.createElement("div");
  headerRow.style.cssText =
    "display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;";

  const badge = document.createElement("span");
  badge.textContent = labelText;
  badge.style.cssText =
    "font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:#64748b;";
  headerRow.appendChild(badge);
  wrapper.appendChild(headerRow);

  const titleEl = document.createElement("div");
  titleEl.textContent = ad.headline;
  titleEl.style.cssText = "font-size:15px;font-weight:600;color:#0f172a;margin-bottom:4px;";
  wrapper.appendChild(titleEl);

  const bodyEl = document.createElement("p");
  bodyEl.textContent = ad.body;
  bodyEl.style.cssText = "font-size:13px;color:#475569;margin:0 0 10px 0;line-height:1.4;";
  wrapper.appendChild(bodyEl);

  const link = document.createElement("a");
  link.href = ad.destinationUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer sponsored";
  link.textContent = ad.ctaText;
  link.style.cssText =
    "display:inline-block;background:#050914;color:#ffffff;font-size:12px;font-weight:600;padding:7px 14px;border-radius:9999px;text-decoration:none;";
  link.addEventListener("click", () => {
    onAdClick();
  });

  wrapper.appendChild(link);
  container.appendChild(wrapper);
  return wrapper;
}
