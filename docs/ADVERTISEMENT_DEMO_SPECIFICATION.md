# AARISE ONE Ads — Advertisement Demo Specification

- **Route:** `/demo/advertisements`
- **Experience:** Realistic publisher editorial website (**TechBlog Daily**) featuring header navigation, featured engineering article, article cards, right sidebar, and footer.
- **Live SDK Placements (`@aarise/sdk-web` in `testMode: true`):**
  1. Top Leaderboard Banner (`image_banner`)
  2. In-Content Banner (`image_banner`)
  3. Sidebar Banner (`image_banner`)
  4. Featured Video Placement (`video`)
- **Controls & Safeguards:**
  - Persistent `TEST MODE` banner indicating zero real charges and zero payable publisher earnings.
  - Desktop / Mobile viewport width switcher.
  - Refresh Ads button triggering real `POST /api/v1/delivery/requests` calls.
  - Collapsible Live SDK Delivery & Event Inspector showing HTTP responses from `/api/v1/delivery/requests` and `/api/v1/events/batch`.
