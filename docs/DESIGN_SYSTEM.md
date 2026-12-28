# Design system

The source is the code: `web/src/app/globals.css` (tokens, utilities, motion) and `web/src/components/app/ui.tsx`
(member-app components). This page says what exists so that nobody invents a second version of it.

## Colour

| Token | Light | Use |
|---|---|---|
| `spruce` | `#12372a` | Text, dark bands, dark buttons |
| `spruce-2` | `#1d4a39` | Darker band variant |
| `leaf` | `#3e8e41` | Actions, links, progress |
| `leaf-dark` | `#2f7232` | Primary button background |
| `sprout` | `#d6ebc4` | Light green background |
| `sprout-2` | `#eaf4e1` | Lightest green background, selected state |
| `paper` | `#f4f7f1` | Page background (slightly green, not cream) |
| `surface` | `#ffffff` | Cards |
| `muted` | `#56685e` | Secondary text |
| `line` | `#dde5d8` | Borders |
| `citrus` | `#e9a23b` | Accent, Premium tag, focus ring |
| `plum` | `#7d5a86` | Second accent |
| `danger` | `#b3261e` | Errors |

Macro colours carry meaning and are the same everywhere: protein = leaf, carbohydrates = citrus, fat = plum.
Movement is blue (`#2f7fb5`).

Use the tokens as Tailwind classes (`bg-spruce`, `text-leaf-dark`, `border-line`). A one-off tint may be written
as an arbitrary value (`bg-[#fcefd6]`); the dark theme is then generated for it (see below).

## Dark theme

Only the member app and the pro portal have one (`:root[data-theme="dark"]`, set by `ThemeSync`). Named colours
switch through the CSS variables. Hand-picked colours are covered by `web/src/app/dark.generated.css`, produced by
`web/scripts/dark-theme.mjs` before every build (`npm run dark`). Never edit the generated file. After adding
colours to a page of the app, look at it in dark.

## Type

- Display: Bricolage Grotesque Variable (`font-display`): headings, big numbers. Tight tracking (−0.02em),
  line-height 1.08 by default.
- Text: Hanken Grotesk Variable. Body 17 px, line-height 1.6.
- Numbers that change or line up use `tabular-nums`. Small labels above a title: 12 px, bold, uppercase, wide
  tracking.

## Components

- Buttons: `btn-primary` (green, white text), `btn-ghost` (outlined), `btn-light`. Always fully rounded.
  Touch targets are at least 44 px high (`min-h-11`), 48 px for the main action of a screen.
- Cards: `card` on the site; in the app, `Card` and `CardTitle` from `ui.tsx`, `glass-card` for the main card of
  a screen. Large radius (24 to 28 px).
- Forms: `field` wrapping a label and an `input`. Errors in `error` with `role="alert"`.
- App pieces to reuse rather than rebuild: `PageHead`, `Sheet` (bottom sheet), `EmptyState`, `Toast`, `Skeleton`,
  `Spinner`, `ErrorNote`, `Ring`, `MacroBar`, `Ico` with `ICONS`, `useCountUp`.
- Checkout pages: `web/src/components/checkout/parts.tsx` (`CheckoutFrame`, `SummaryCard`, `Totals`, `PayBar`).
- Site frame: floating round menu, large photo hero, sections in `container-site`.

## Motion

- Site: the `motion` library for scroll and hover effects, plus the `fx-*` and `hero-*` classes. Yan asked for as
  much animation as possible on the home page, the « Trois volets » cards above all.
- App: `app-rise` (entrance, staggered with `animation-delay`), `app-pop`, `app-press` (tap feedback),
  `sheet-up`, `skeleton`. Curve: `cubic-bezier(.2,.8,.2,1)`.
- Everything stops under `prefers-reduced-motion`. A new animation needs the same guard.

## Layout

- Phone first. The reference width is 390 px; no horizontal scroll, ever (the e2e helper `expectNoOverflow`
  checks it).
- App: bottom tab bar with a central « + » on phone, sidebar from `lg`. Content width at most 1,100 px.
- Payment pages have their own bare frame, with nothing that leads away from paying.

## Voice

Quebec French, informal « tu », short sentences, warm and direct. Quebec meal names: déjeuner, dîner, souper,
collation. French punctuation as written in Quebec: « guillemets », a space before `:` but none before `;` `!` `?`,
`9,99 $`, `17 h`. No English in the interface, no medical promise, no
exclamation marks in a row. Accessibility: every control has a name, colour is never the only signal, focus is
always visible.
