# Qabas Studio v2 — the big upgrade plan (2026-10-18)

Goal: an Arabic post editor that feels as smooth as Canva on a phone, as precise as Figma on a laptop, and does Arabic typography (tashkeel, bayt layout, highlights) better than any of them. Same features on the laptop and the web edition (one codebase, `HOSTED` flag).

## 1. What we learned from other editors

| Editor | What it does best | What we take |
|---|---|---|
| **Canva** (web + phone) | Tap to select, big corner handles, snapping guides while dragging, a **bottom toolbar that changes with what you tapped**, offline editing that syncs later | Context bottom bar on phones; guides + snapping; offline already works on our web edition |
| Canva's weak points (Pratt IxD critique, Feb 2026) | Tapping text selects it but does not open the keyboard → people move text by accident; Lock / Layer order hidden in menus | **Double-tap = edit text, single tap = select** with a clear "editing" outline; Lock, Front/Back always visible in the bar |
| **Figma** | **Scrub numbers**: drag a field's label left/right to change it, Shift = ×10, Alt = fine; arrow keys nudge 1 / Shift 10; one undo step per drag | Every number field becomes a scrub field; arrows + Shift in every field; one undo step per gesture |
| **Kittl** | Typography first: text effects (outline, shadow, curve/arc), font pairing, style presets | Text effects panel: outline, real shadow controls, arc text; "copy style / paste style" |
| **Photopea** | Real layers: reorder by drag, lock, hide, blend modes, multi-select | Layers panel with drag to reorder, multi-select, align + distribute |
| **Polotno Studio** | No sign-up, opens straight into the editor, exports instantly | We already do this; keep the first screen = the editor, not a landing page |
| **Andalusi** (Arabic app) | **Tashkeel in its own colour** (white letters, gold harakat) | Tashkeel colour for every text box — nobody does this on the web. Qabas's signature feature |
| Adobe Express | Brand kit: your colours + fonts in one place | Our "Look" presets + recent colours/fonts strip in every picker |

## 2. Principles (how every change is judged)
1. **Two taps to anything you do often**: font, size, colour, tashkeel colour, alignment, layer order.
2. **Direct touch first**: drag on the canvas, drag on numbers, pinch to zoom. Typing a number is the fallback.
3. **The panel follows the selection**: show only what applies to what you tapped.
4. **One gesture = one undo step.**
5. **Never fake**: every feature is proven by a click test and a screenshot; the exported PNG must match the canvas.
6. Arabic stays correct: browser shaping only, tashkeel never lost, Amiri stays hidden, ≥50px margins.

## 3. The plan — phases

### Phase 1 — DONE, merged 2026-10-18 (three agents in parallel, separate files)
**Track A — Precise controls (laptop + phone)** · `Inspector.tsx`, `FontPicker.tsx`, new `src/components/editor/controls/*`
- `ScrubNumber`: drag the label to change, Shift ×10, Alt ÷10, arrow keys ±step, wheel when focused, click to type, Enter/Escape, one undo step per drag, units shown (px, %, °).
- `ColorPicker`: palette colours of the post, **recent colours** (last 12, saved), hex + opacity, native EyeDropper where the browser has it, contrast hint against the background.
- Font picker: live preview of your own text in each font, recent fonts at the top, keyboard ↑/↓ to try fonts on the canvas, Enter keeps, Escape restores.
- Inspector: sections remember open/closed, compact two-column rows, quick-size buttons (S/M/L/XL) next to font size.

**Track B — Touch and phone** · `Canvas.tsx`, `SelectionHandles.tsx`, `CanvasElement.tsx`, `TopBar.tsx`, `Editor.tsx`, `globals.css`, new `MobileBar.tsx` / `BottomSheet.tsx`
- Pinch to zoom, two-finger pan, double-tap empty canvas = fit.
- Bigger touch handles (44px hit area), rotate handle, drag threshold so a tap never moves things.
- Single tap = select, double-tap = edit text (keyboard opens), clear "editing" outline.
- **Context bottom bar** on phones (<768px): for text — Font · Size · Colour · Tashkeel · Align · Layer · More; for image — Replace · Fit · Crop · Opacity · Layer. Each opens a half-height bottom sheet that reuses the Inspector controls.
- Phone top bar trimmed to: Undo · Redo · title · Export. Long-press = context menu.
- Alignment guides + snapping to canvas centre/edges/other elements while dragging (desktop too), with spacing labels.

**Track C — Text and design power** · `types.ts`, `ElementContent.tsx`, `StaticCanvas.tsx`, `store.ts`, `LeftDock.tsx` (Layers panel), `ContextMenu.tsx`, new `TextEffectsSection.tsx`
- **Tashkeel colour** (`tashkeelColor`): harakat drawn in their own colour without breaking letter joining; matches in the exported PNG.
- Text outline (stroke width + colour), shadow controls (blur, offset, colour), arc/curve text for headlines.
- Multi-select (Shift+click, drag a box), align left/centre/right/top/middle/bottom, distribute evenly, group move.
- Copy style / paste style (Ctrl+Alt+C / Ctrl+Alt+V) between text boxes.
- Layers panel: drag to reorder, lock and hide toggles always visible, rename.

### Phase 2 (after Phase 1 is merged)
- Templates gallery with real Arabic content, searchable; "Resize to story/feed/square" that re-lays out (not just scales).
- Image tools: crop with handles, filters (brightness/contrast/warmth), background removal running in the browser (open model, no paid API).
- Brand kit page: your colours, fonts, logo, signature.
- Export: JPG/WebP, transparent PNG, batch export of a day's 5 posts as a ZIP, copy image to clipboard.
- Onboarding: first visit opens a ready sample post with 3 tooltips (tap, double-tap, export).

### Phase 3 (scale and quality)
- Performance budget: 60 fps drag on a mid phone, first load < 2 s on 4G; lazy-load fonts per post.
- Offline-first PWA (service worker), install to home screen.
- Optional cloud sync later (free tier) — only if Omar wants accounts.
- Accessibility pass: full keyboard use, screen-reader labels, 4.5:1 contrast in the UI.
- Animated export (short MP4 reel of the bayt) using the existing FFmpeg rules (CFR, -14 LUFS).

## 4. Rules for the parallel agents
- Each track works in its own git worktree and branch, cut from `main`, and only edits the files listed for it. A track that must touch another track's file makes the smallest possible edit (one import + one line) and says so in its final report.
- New Arabic translations go at the **end** of the `AR` object in `src/lib/i18n.ts` under a comment `// Track A` / `// Track B` / `// Track C`.
- New click tests go in the track's own script (`scripts/tests/track-a.mjs` etc., with an npm script), not in `click-test.mjs`. `npm run test:click` must still pass.
- Test ports: Track A 8771, Track B 8772, Track C 8773 (`STUDIO_URL=http://127.0.0.1:<port>`). The Telegram step in `test:click` only works on 8765; it is expected to fail on other ports. Copy `editor/data/user_favorite_fonts.json` from the main checkout first, or two font tests fail.
- Prove each feature with screenshots (desktop 1440×900 and phone 375×812) and with the web edition (`npm run build:web`).
- Commit after each working step. Never delete files (move to `_to_delete/`). No TODOs, no empty catch blocks.
