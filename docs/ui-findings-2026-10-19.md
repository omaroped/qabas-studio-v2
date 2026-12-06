# UI / UX findings — web edition and studio (2026-10-19)

Checked on: the live site (qabas-studio-v2.pages.dev), a fresh web build served locally, and a test
studio. Views tried: desktop 1440×900, tablet 800 px, phone 375×812, English and Arabic interface.
Screenshots: `docs/screenshots/ui-pass-2026-10-19/` (`*-before.png` / `*-after.png`).

Status: **fixed** = done in this pass, **open** = written down, not changed.

## Phone

| # | What | Why it matters | Status |
|---|------|----------------|--------|
| P1 | The post preview on a phone uses only ~80% of the width (a fixed 48 px margin around it), so the verse is small and there is a big empty grey area. | The canvas is the whole point of the page; on a phone it should be as big as it can be. | **fixed** — smaller margin on narrow screens |
| P2 | The "saved in this browser only" notice takes three lines (about a quarter of the first screen) on a phone. | First-time visitors see a warning before they see the design. | **fixed** — one short line on phones, the full sentence on wider screens |
| P3 | Export is offered twice on the empty-selection phone screen (top-right button and bottom bar). | Wastes one of four bottom-bar slots. | **fixed** (follow-up) — the bottom-bar slot is now **Posts** (opens the Posts sheet); Export stays in the top bar. `test:track-b` checks the exact bar order, that Export is offered once, and that Posts opens. Shots: `p3-phone-bar-*` |
| P4 | The poet name in the default post is very small at phone zoom (~6 px on screen). | Design of the "Hairline Classic" style, not the interface. | **fixed** (2026-12-05) — the poet line is now on the poet step of the type scale (37 px, was 24; verse 64), box widened so the name never wraps; QA passes |

## Desktop top bar

| # | What | Why it matters | Status |
|---|------|----------------|--------|
| D1 | Export size buttons say "1080" and "2×": two different units side by side. | A visitor can't tell what "2×" gives. | **fixed** — "1080" / "2160" (pixels wide), with a tooltip |
| D2 | The AI button's tooltip says "AI assistant (Antigravity)" on the public web edition, which uses the visitor's own key (OpenRouter etc.), not Antigravity. | Wrong information on the public site. | **fixed** — the web edition says "AI assistant (your own key)" |
| D3 | The Arabic interface switch "ع" is an 11 px Arabic letter in a Latin UI font; it looks like a speck next to "EN". | Arabic speakers are the main audience; the switch to their language should be easy to see. | **fixed** — larger letter |
| D4 | Six format icons and the left rail are icons only; names show only on hover (and only at very wide screens for formats). | Learnable, but slow for new visitors. | **fixed** (2026-12-05) — format names show next to the icons: all six from 1536 px, only the chosen format's name at 1280–1535 px (so the tools row keeps its room); hover still gives the full size. Left rail stays icons + tooltips (a 48 px rail has no room for names) |
| D5 | "Ready" (the QA badge) does not say what is ready. | Unclear until clicked. | **fixed** (follow-up) — reads "Checks passed" / «الفحص سليم», with a tooltip that lists what was checked (counts get a tooltip too). Shots: `d5-qa-badge-*` |

## Settings panel (Inspector)

| # | What | Why it matters | Status |
|---|------|----------------|--------|
| I1 | Format, Look, Style, Texture, Blend, Role and Weight dropdowns and the Title box have no accessible name (screen readers say just "combobox"). | Accessibility; also makes the panel hard for automated tests and agents to address. | **fixed** — each row names its control |
| I2 | In the Arabic interface a new post is still titled "Untitled post". | Mixed languages in an Arabic UI. | **fixed** (follow-up) — a new post (and new carousel slides) gets «منشور بلا عنوان» when the interface is Arabic; saved posts keep their stored title. Shots: `i2-new-post-title-*` |
| I3 | Turning on an option did not show its settings next to it: the Tashkeel With / Without switch is in Typography, but the tashkeel colour switch was ~25 rows lower in the folded "Text effects" section; the Boxed, Outline and Shadow settings were plain rows with nothing tying them to their switch. (Omar: "it will be confusing") | You switch something on and then have to hunt for its settings. | **fixed** — one pattern everywhere: switch → its settings in an indented card right below it. The tashkeel colour now sits under the Tashkeel switch (shown while tashkeel is "With"); Boxed, Outline and Shadow open their cards under themselves; the highlight bar uses the same card. Screenshots `ui-pass-2026-10-19/inline-settings-{before,after}-inspector.png` |
| I4 | Typography showed every raw setting at once (Line H, Tracking, Weight, Italic next to Size, Align, Colour). | Too many controls for a normal edit. | **fixed** — Line height, Tracking, Weight and Italic folded under "Spacing, weight, italic" (closed by default, remembered); the panel is ~230 px shorter. `inline-settings-after-more-open-inspector.png` shows it open |

## Follow-up pass (same day)

P3, D5 and I2 fixed in a second pass; D4 (icon-only formats and rail) and P4 (a style choice) stay open.

`test:track-b` had one failing check before this pass: the bigger phone preview (P1) put the pinch's
fingers on the selected bayt, which scales the element by design, so nothing zoomed. Its
"double-tap fits again" check had only passed because nothing had zoomed — its "empty" spot sat next to
an element and Chrome's touch adjustment moved the tap onto it. The test now pinches below the bayt and
taps a spot 30 px from every element; the checks themselves are unchanged. 24/24 pass.

## Speed

Live page: DOMContentLoaded ≈ 90 ms (cached), ~500 KB transferred, fonts load only when a style
uses them. No console errors on load. Nothing slow found worth changing.

## Dead code and lint (same pass)

Found with `npx knip` and `npx eslint .`; checked by hand before changing.

- ~38 exports used only inside their own file lost `export` (UI kit `src/components/ui/*` and
  `use-toast` left as they are — they are a library).
- Removed two dead functions: `fillSlide` (carousel.ts) and `exists` (telegram-core.mjs).
- `@radix-ui/react-direction` was imported by `Editor.tsx` but missing from `package.json` — added.
- ESLint now ignores the laptop studio's build folder `.next-studio/` (5,564 false problems → 0).

Left on purpose:

- `scripts/tools/creative-control.mjs`, `render-book-previews.mjs`, `render-scholar-layouts.mjs` — unused,
  but the folder-reorg branch (`claude/wizardly-sammet-e0bdc9`) moves them; decide after it merges.
- knip false positives: Next API routes, `proxy.ts`, `fontkit`, the PostCSS config, and helpers used
  only by server routes (e.g. `versesOf`).
