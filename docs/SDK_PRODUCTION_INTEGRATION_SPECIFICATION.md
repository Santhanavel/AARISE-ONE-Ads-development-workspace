# AARISE ONE Ads — SDK Production Integration Specification

- **Package:** `@aarise/sdk-web` (`dist/aarise.js`, `apps/web/public/sdk/v1/aarise.js`, `7.4kb` minified IIFE).
- **Public Contracts:**
  - Delivery: `POST /api/v1/delivery/requests` (and `/v1/delivery/requests`)
  - Events: `POST /api/v1/events/batch` (and `/v1/events/batch`)
  - Approved Creative Assets: `GET /api/v1/public/assets/[assetId]` (serves only `approved` creative assets)
- **Supported Formats:** `image_banner`, `video`, `native`, `text`, `sponsored_listing`.
- **Security & Privacy:**
  - Safe DOM creation (`document.createElement`, `textContent`) — zero `innerHTML` or `eval`.
  - Outbound links enforce `rel="noopener noreferrer sponsored"` and HTTP/HTTPS validation (`isSafeHttpUrl` blocks private/localhost URLs unless `testMode: true`).
  - Zero server secrets or signing keys in browser code; signed `deliveryToken` is validated server-side.
- **Impression & Click Tracking:**
  - `IntersectionObserver` (`0.5` visibility threshold for `1000ms`) for impression qualification.
  - Per-`deliveryId` deduplication and `keepalive: true` event delivery.
  - `unmount()` cleanup disconnects observers and prevents memory leaks on SPA navigation.
