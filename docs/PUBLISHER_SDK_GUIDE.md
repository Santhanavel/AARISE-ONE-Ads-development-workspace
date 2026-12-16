# AARISE ONE Ads — Publisher JavaScript SDK Guide (`v1.0.0`)

## 1. Prerequisites
Before integrating `aarise.js`, your publisher organization must:
1. Complete publisher onboarding and verification.
2. Register a website property and verify domain ownership (DNS TXT, HTML meta-tag, or verification file).
3. Obtain admin approval for the property and each Ad Unit.
4. Use `testMode: true` during integration and verification; test events are never billed.

## 2. Plain HTML Integration (Async)
```html
<div id="aarise-slot-1"></div>
<script>
  window.AariseAds = window.AariseAds || [];
  window.AariseAds.push({
    action: "init",
    config: {
      apiBaseUrl: "https://ads.example.invalid",
      publisherId: "YOUR_PUBLISHER_ORG_UUID",
      propertyId: "YOUR_APPROVED_PROPERTY_UUID",
      testMode: true
    }
  });
  window.AariseAds.push({
    action: "render",
    slot: {
      adUnitId: "YOUR_APPROVED_AD_UNIT_UUID",
      container: "#aarise-slot-1",
      supportedFormats: ["native", "text", "image_banner"],
      contextCategory: "general"
    }
  });
</script>
<script src="/sdk/v1/aarise.js" async></script>
```

## 3. React / Next.js Integration
```tsx
import { useEffect, useRef } from "react";
import { createAariseClient } from "@aarise/sdk-web";

export function AdSlot({ adUnitId }: { adUnitId: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const client = createAariseClient({
      apiBaseUrl: process.env.NEXT_PUBLIC_ADS_API_URL!,
      publisherId: "YOUR_PUBLISHER_ORG_UUID",
      propertyId: "YOUR_APPROVED_PROPERTY_UUID",
      testMode: true,
    });
    const destroy = client.mountSlot({
      adUnitId,
      container: ref.current,
      supportedFormats: ["native", "text"],
    });
    return () => {
      destroy();
    };
  }, [adUnitId]);

  return <div ref={ref} />;
}
```

## 4. Vue 3 Integration
```ts
import { onMounted, onUnmounted, ref } from "vue";
import { createAariseClient } from "@aarise/sdk-web";

const slotEl = ref<HTMLElement | null>(null);
let cleanup: (() => void) | null = null;

onMounted(() => {
  if (!slotEl.value) return;
  const client = createAariseClient({
    apiBaseUrl: import.meta.env.VITE_ADS_API_URL,
    publisherId: "YOUR_PUBLISHER_ORG_UUID",
    propertyId: "YOUR_APPROVED_PROPERTY_UUID",
    testMode: true,
  });
  cleanup = client.mountSlot({ adUnitId: "YOUR_AD_UNIT_UUID", container: slotEl.value });
});

onUnmounted(() => {
  cleanup?.();
});
```

## 5. Impression, Click & Safe Rendering Guarantees
- **Safe DOM Rendering:** `aarise.js` uses `document.createElement` and `textContent` exclusively (`innerHTML` and `eval` are never used). Outbound links enforce `rel="noopener noreferrer sponsored"` and `target="_blank"`. Unsafe URL schemes (`javascript:`, `data:`, private IPs) fail closed.
- **Impression Tracking:** Uses `IntersectionObserver` requiring **>= 50% visibility for >= 1,000 ms** while the tab is visible (`document.visibilityState !== "hidden"`). Deduplicates by `deliveryId`.
- **Click Tracking:** Emits a single `click` event per `deliveryId` with the signed `deliveryToken`.
- **Billing Qualification:** Client-side visibility and click events are **not** automatically billable; server-side qualification and ledger settlement belong to Phase 6.

## 6. Content Security Policy (CSP) & Versioning
- **CSP:** Allow `script-src` for your SDK host and `connect-src` for `apiBaseUrl`. No `unsafe-inline` or `unsafe-eval` is required.
- **Versioning:** Semantic versioning (`1.0.0`); `sdkVersion` and `schemaVersion` (`1.0.0`) are sent on every request and event batch.
