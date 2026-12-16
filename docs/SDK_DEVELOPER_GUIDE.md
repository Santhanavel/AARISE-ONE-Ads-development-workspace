# AARISE ONE Ads — SDK Developer Guide (`@aarise/sdk-web`)

## 1. Overview

`@aarise/sdk-web` provides the lightweight browser entry point `/sdk/aarise.js` for rendering approved AARISE ONE Ads placements on Plain HTML, React, Next.js, and Vue websites.

- **Browser Entry Point:** `/sdk/v1/aarise.js`
- **Delivery Endpoint:** `POST /v1/delivery/requests`
- **Event Endpoint:** `POST /api/v1/events/batch`
- **Safe Rendering:** Uses `document.createElement` and `textContent` only (no `eval`, no `innerHTML`).
- **URL Validation:** Only `http:` and `https:` destination URLs are permitted; links open with `rel="noopener noreferrer sponsored"`.

## 2. Plain HTML / Script Tag Integration

```html
<div id="aarise-ad-slot"></div>
<script src="http://localhost:3000/sdk/v1/aarise.js" async></script>
<script>
  window.addEventListener("load", function () {
    if (!window.AariseAds) return;
    var sdk = window.AariseAds.createAariseSdk({
      apiBaseUrl: "http://localhost:3000",
      publisherId: "<PUBLISHER_ORG_ID>",
      propertyId: "<PROPERTY_ID>",
      testMode: true,
      debug: true
    });
    sdk.mount({
      adUnitId: "<AD_UNIT_ID>",
      container: "#aarise-ad-slot",
      placementType: "banner"
    });
  });
</script>
```

## 3. React / Next.js Integration

```tsx
"use client";
import { useEffect, useRef } from "react";
import { createAariseSdk } from "@aarise/sdk-web";

export function AdSlot({ publisherId, propertyId, adUnitId }: { publisherId: string; propertyId: string; adUnitId: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const sdk = createAariseSdk({
      apiBaseUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      publisherId,
      propertyId,
      testMode: true,
    });
    const unmount = sdk.mount({
      adUnitId,
      container: ref.current,
      placementType: "banner",
    });
    return () => {
      unmount();
    };
  }, [publisherId, propertyId, adUnitId]);

  return <div ref={ref} />;
}
```

## 4. Lifecycle, Deduplication & Test Mode

- **Visibility-Based Impressions:** Uses `IntersectionObserver` (50% visibility threshold for at least 1,000 ms) before emitting an `impression` event.
- **Deduplication:** Each `deliveryId` emits at most one `render`, one `impression`, and deduplicated `click` events per mounted slot.
- **Cleanup:** Calling the returned `unmount()` function disconnects `IntersectionObserver`, removes listeners, and clears the container.
- **Test Mode (`testMode: true`):** Renders a visible `[TEST MODE]` badge, sets `isTest: true` on delivery and event payloads, and **never** creates billable advertiser charges or publisher earnings.

## 5. Error Handling & Security

- If delivery returns `no_fill` or fails, the slot fails closed (renders nothing or clean empty state) without throwing unhandled exceptions into the host page.
- Never embed signing secrets or privileged API keys in browser code.
