# ArsipDigital — Design System "Kraft Folder"

Direction (2026-11-28): an archive register — kraft folder tabs on paper, a photo of archive shelves on the sign-in page. User rule from
this app on: **two colours only** plus neutrals, and no "AI look" (no navy/purple darks, no coloured glows). Source of truth:
`src/client/styles/app.css` (tokens for light and dark).

## Colour tokens
| Token | Light | Dark | Use |
|---|---|---|---|
| green (fills) | `#1F4D3A` | `#2F6E53` | primary buttons, active rail item, chart series 1 (light) |
| green-ink (text) | `#1F4D3A` | `#5FAE8A` | links, numbers, focus ring, chart series 1 (dark) |
| cream | `#D8C39A` | `#D8C39A` | archive-code labels, "Terlambat" pill, chart series 2 |
| kraft-line | `#8A7444` | `#D8C39A` | left edge of code labels (3:1 against white) |
| page / surface / raised | `#F6F5F1` / `#FFFFFF` / `#F6F5F1` | `#121212` / `#1C1C1C` / `#262626` | backgrounds (neutral charcoal in dark mode) |
| ink / muted | `#1C1C1C` / `#5C5B57` | `#ECECEC` / `#A3A3A3` | text |
| line / pill | `#E2E0D9` / `#ECEAE4` | `#303030` / `#262626` | borders, neutral pills |

Dark-mode green is lighter than the brand green because `#1F4D3A` is too dark on charcoal: `#2F6E53` carries white button text,
`#5FAE8A` is used where green is text.

Contrast (computed, recorded in the `app.css` header): text `#1C1C1C` on white 17.0:1, on paper 15.6:1; muted on white 6.8:1, on paper
6.2:1; white on `#1F4D3A` 9.6:1; `#1C1C1C` on cream 9.9:1. Dark: `#ECECEC` on `#121212` 15.9:1, on `#1C1C1C` 14.4:1, on `#262626` 12.8:1;
muted on `#1C1C1C` 6.8:1; `#5FAE8A` on `#1C1C1C` 6.4:1; white on `#2F6E53` 6.0:1; cream on `#1C1C1C` 9.9:1.

Status, access level and loan state are **neutral pills with an icon and text**, not colour-coded. Charts use green, cream and greys only;
the PDF export header uses forest green only.

## Type and shape
**Source Serif 4** 600/700 (headings), **Source Sans 3** 400/600/700 (body, UI), system monospace for archive codes. Radius 8–12 px;
code labels are folder tabs (cream, 3 px kraft left edge).

## Layout and components
- **Shell** (different from apps 01–03): narrow left icon rail (84 px, icon + short label, separator before master data and account) +
  sticky top bar with section name, archive search, theme switch, user and "Keluar". Below 992 px the rail is hidden and a menu button
  opens an offcanvas drawer with full labels.
- **Sign-in:** split screen — shelf photo with dark neutral overlay, headline and credit on the left; form and three demo-account
  buttons on the right. Demo banner on every page.
- **Archive list:** filter card (keyword, classification, unit, year, access, status, reset) above a table that stacks into cards on phones.
- **Archive detail:** code label + status + access pills, metadata grid, version list with download buttons, history timeline, current
  file box and loan box in the side column.
- **Overflow menu** (`lib/overflow.ts`): header button rows and nav bars that wrap or overflow fold trailing buttons into a
  "Lainnya" dropdown (label hidden below 576 px); the primary action stays visible; buttons are moved, not cloned, so handlers keep working.
- **Tampilan Situs** (admin): sign-in photo (JPG/PNG/WebP ≤ 2 MB) and texts, saved only in that browser.
- **Theme:** `public/theme-init.js` sets `data-bs-theme` before CSS loads; `lib/theme.ts` switch (stored as `theme`, first visit follows
  the OS), View Transition when available.
- **Motion:** `lib/motion.ts` (GSAP + ScrollTrigger): heading fade-up, card reveal, row stagger, stat count-up; CSS ripple, modal/toast,
  shake on invalid fields, page view transitions. Everything is off under `prefers-reduced-motion`.
- **Accessibility:** skip links, visible 3 px focus outline, labelled inputs with help text, charts with `role="img"` and a hidden data
  table, print stylesheet hides rail/top bar/banner.

## Anti-slop check (2026-11-28)
`grep -E "radial-gradient|conic-gradient|linear-gradient|backdrop-filter|rounded-pill|999px"` over `src`, `scripts`, pages and `public`
is not empty, by choice under the relaxed 2026-11-28 standard: `backdrop-filter: blur(6px)` on the top bar, `999px` radius on the search
field and neutral pills, a neutral grey skeleton shimmer and a neutral dark overlay on the sign-in photo. No gradient between hues,
no coloured glows, no third hue. No `design-system/` MASTER file was found in this project.
