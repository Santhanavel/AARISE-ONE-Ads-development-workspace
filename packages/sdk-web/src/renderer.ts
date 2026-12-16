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
  isTest: boolean;
  isHouseAd: boolean;
}

/**
 * Renders an approved advertisement into `container` using safe DOM APIs only.
 * Never uses `innerHTML`, `eval`, or advertiser-supplied JavaScript.
 * Fails closed (renders nothing) if the destination URL is unsafe.
 */
export function renderAdSafely(
  container: HTMLElement,
  ad: RenderableAd,
  onAdClick: () => void,
): HTMLElement | null {
  if (!isSafeHttpUrl(ad.destinationUrl, { allowLocalhost: ad.isTest })) {
    return null;
  }

  // Clear existing content safely
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }

  const wrapper = document.createElement("aside");
  wrapper.setAttribute("data-aarise-ad", ad.creativeId);
  wrapper.setAttribute("aria-label", ad.label);
  wrapper.style.cssText =
    "border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;background:#ffffff;font-family:system-ui,-apple-system,sans-serif;max-width:100%;box-sizing:border-box;";

  const headerRow = document.createElement("div");
  headerRow.style.cssText =
    "display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;";

  const badge = document.createElement("span");
  badge.textContent = ad.isTest ? `${ad.label} (Test)` : ad.label;
  badge.style.cssText =
    "font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:#64748b;";
  headerRow.appendChild(badge);
  wrapper.appendChild(headerRow);

  if (ad.format === "image_banner" && ad.assetUrl) {
    const imgLink = document.createElement("a");
    imgLink.href = ad.destinationUrl;
    imgLink.target = "_blank";
    imgLink.rel = "noopener noreferrer sponsored";
    imgLink.addEventListener("click", () => {
      onAdClick();
    });
    const img = document.createElement("img");
    img.src = ad.assetUrl;
    img.alt = ad.headline;
    img.style.cssText =
      "display:block;width:100%;max-width:728px;height:auto;border-radius:6px;margin-bottom:8px;object-fit:cover;";
    imgLink.appendChild(img);
    wrapper.appendChild(imgLink);
  } else if (ad.format === "video" && ad.assetUrl) {
    const video = document.createElement("video");
    video.src = ad.assetUrl;
    video.controls = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.style.cssText =
      "display:block;width:100%;max-height:360px;border-radius:6px;background:#0f172a;margin-bottom:8px;";
    wrapper.appendChild(video);
  }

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
    "display:inline-block;background:#154ec4;color:#ffffff;font-size:12px;font-weight:600;padding:6px 12px;border-radius:6px;text-decoration:none;";
  link.addEventListener("click", () => {
    onAdClick();
  });

  wrapper.appendChild(link);
  container.appendChild(wrapper);
  return wrapper;
}
