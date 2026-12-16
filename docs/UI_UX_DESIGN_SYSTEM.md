# AARISE ONE Ads — UI/UX Design System

## 1. Visual Direction
- **Theme:** Clean light SaaS interface (`slate-50` / `white` surfaces, subtle `slate-200` borders, `brand-600` primary actions, semantic emerald/amber/rose status badges).
- **Iconography:** `lucide-react` across navigation, KPI cards, empty states, and modals.
- **Typography:** Crisp hierarchy with compact `11px` uppercase KPI labels, `24px` bold KPI metrics, and concise descriptions.

## 2. Reusable UI Primitives (`apps/web/src/components/ui/`)
- `KpiCard` (`kpi-card.tsx`): Compact metric card with icon, value, sublabel, and tone (`default`, `brand`, `success`, `warning`).
- `CreativePreview` (`creative-preview.tsx`): Renders real `image_banner` (`<img>`), `video` (`<video controls muted playsInline>`), or native/text creative previews. Never uses fabricated thumbnails.
- `PreviewModal` (`modal.tsx`): Accessible dialog for desktop/mobile creative previews and video playback.
- `EmptyState` (`empty-state.tsx`): Icon-centered empty state with concise action link.
- `Skeleton` / `SkeletonGrid` (`skeleton.tsx`): Animated loading placeholders.
- `AppShell` (`app-shell.tsx`): Role-separated sidebar (`admin`, `advertiser`, `publisher`, `account`) + responsive mobile nav bar.
