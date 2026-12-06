# Making Qabas feel like Photopea — research, audit, plan (2026-10-19)

Goal: moving, scaling and rotating feel smooth; real layers with blend modes; works well with fingers on a phone.

Part 1 is how other editors are built. Part 2 is the mistakes AI agents make on this kind of code. Part 3 checks the Qabas code against both. Part 4 is the parallel plan.

---

## Part 1 — How browser image editors are built

### 1.1 The canvas: three ways to draw

| Way | Who | Good | Bad |
|---|---|---|---|
| **WebGL / WebGPU** (each layer is a GPU texture, shaders blend them) | Photopea, Figma | 60 fps with many big layers; any blend mode; full control | Must write your own text layout. Arabic shaping (HarfBuzz) would have to be compiled in. Huge job |
| **2D canvas with a scene graph** (objects drawn on `<canvas>`) | Konva, Fabric.js, Polotno (built on Konva) | Fast; library gives handles, hit-testing, export | Text is drawn by `fillText`: weak Arabic (no tashkeel colour, no justification control, no contenteditable) |
| **DOM / CSS** (each element is a `<div>`, moved with CSS transforms) | Canva-like editors, Qabas | Browser does Arabic shaping, fonts, editing, selection for free | Export needs DOM-to-image tricks; blend modes only as good as CSS `mix-blend-mode`; many elements = many layout passes |

- Photopea keeps each layer's pixels in WebGL memory; WebGL does all blend modes and even the zoom/grid/selection UI. Redraw of a 10-layer project went from 850 ms to 55 ms. Layer styles are cached and only redrawn when their own inputs change. ([Photopea 1.3](https://blog.photopea.com/photopea-1-3.html), [Photopea 1.1](https://blog.photopea.com/photopea-1-1.html))
- Figma: document + canvas in C++ compiled to WebAssembly, drawn with WebGL (now WebGPU); the UI around it is React. Reason: the browser gives no hook into compositing, so custom blend modes and speed tricks are impossible in plain HTML. ([Figma blog 2015](https://www.figma.com/blog/building-a-professional-design-tool-on-the-web/), [Evan Wallace](https://madebyevan.com/figma/), [Figma WebGPU](https://www.figma.com/blog/figma-rendering-powered-by-webgpu/))
- Polotno: a mobx-state-tree store (plain JSON, all sizes in px) drawn by react-konva. Selection changes are *not* document changes. Export to PNG/PDF from the same canvas; HTML/SVG export "may not support all features". ([Polotno store](https://polotno.com/docs/store-observer-and-reactions), [import/export](https://polotno.com/docs/import-and-export))

**For Qabas:** stay with DOM/CSS. Arabic text (tashkeel colour, bayt layout, highlights, contenteditable) is the product, and only the browser's own text engine does it right. Take the *ideas* from Photopea/Figma (caching, one overlay layer, transient drag, one history), not the renderer.

### 1.2 Transforms and handles
- One **transform box (Transformer)** for the whole selection, drawn in an **overlay layer above every element**, not inside each element. Konva puts its `Transformer` on its own layer; Fabric draws controls on a separate "upper canvas". Handles therefore can never be covered. ([Konva tips](https://konvajs.org/docs/performance/All_Performance_Tips.html))
- Model: every element has `x, y, width, height, rotation` (and often `scaleX/Y`, `flip`). Resize math is done in the element's own rotated axes, then mapped back (Qabas already does this right).
- Multi-select gets one box around the group: drag, scale and rotate the group together about the group centre.
- Photoshop/Photopea today: corner drag on an image keeps the aspect ratio by default; Shift frees it. Alt scales from the centre.
- Rotation snaps to 15° with Shift and to 0/90/180 near those angles; a small label shows the angle while rotating.

### 1.3 Layers
- The document is a flat ordered list (or a tree with groups). Layer order = array order, not a free `zIndex` number. A free number invites ties and gaps.
- Every layer: visible, locked, name, opacity, **blend mode**, thumbnail. Photopea also has groups, masks, clipping.
- The Layers panel and the canvas read the same list. Selecting in one selects in the other.

### 1.4 Blending
- Photopea/Figma do blend modes in shaders. In the DOM the tool is CSS `mix-blend-mode` (normal, multiply, screen, overlay, darken, lighten, color-dodge, color-burn, hard-light, soft-light, difference, exclusion, hue, saturation, color, luminosity).
- `mix-blend-mode` blends with what is behind the element **inside the same stacking context**. `opacity < 1`, `transform`, `filter`, `isolation: isolate` on a parent make a new stacking context, so the blend must sit on the outermost element div, and the paper must be inside the same isolated root.
- Safari draws hue/saturation/color/luminosity a little differently; the separable modes (multiply, screen, overlay…) match everywhere.

### 1.5 Undo history
- Two common designs: **snapshots** (store the whole document each step) or **commands/patches** (store what changed). With immutable state, a snapshot is just the old reference — no deep copy needed (structural sharing).
- One gesture = one step: pause history on pointer-down, resume on pointer-up. Undo/redo stays local to the user. Selection can be part of history. ([Liveblocks](https://liveblocks.io/blog/how-to-build-undo-redo-in-a-multiplayer-environment), [Figma multiplayer](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/))
- All of it lives in **one** helper (`pushHistory`), never copied into each action.

### 1.6 Hit-testing
- Canvas libraries keep a hidden "hit canvas" or test the point against each shape's **rotated** box, front to back. Konva skips hit-testing during a drag and lets you turn it off per layer (`listening(false)`). ([Konva listening](https://konvajs.org/docs/performance/Listening_False.html))
- DOM editors get hit-testing from the browser (`pointer-events`), but any hand-written test (box select, "select below", snapping) must use the rotated corners, not the unrotated box.
- Handles get bigger hit areas than they look (44 px for fingers).

### 1.7 Smooth dragging and touch
- Pointer Events everywhere (mouse, pen, touch the same). `setPointerCapture` on down; clean up on `pointerup`, `pointercancel` **and** `lostpointercapture`. ([dev.to smooth drag](https://dev.to/nishinoshake/smooth-drag-interactions-with-pointer-events-5e2j))
- Do the work once per frame: save the latest pointer in `pointermove`, apply it in one `requestAnimationFrame`. Mac/120 Hz screens send more moves than frames; Fabric calls rendering on every move "wasted cpu". `getCoalescedEvents()` gives the skipped points when needed. ([Nutrient](https://www.nutrient.io/blog/using-getcoalescedevents/), [Fabric perf](https://github.com/fabricjs/fabric.js/wiki/optimizing-performance))
- **Transient updates:** during a drag, move the element with a CSS transform (or a tiny drag store) without re-rendering the whole React tree; write to the real document once on drop. Zustand's README recommends exactly this for drag. ([zustand](https://github.com/pmndrs/zustand))
- `touch-action: none` on the canvas; `preventDefault` cannot stop browser zoom. Track pointers in a `Map` by `pointerId`: two fingers = pinch zoom/pan of the view, or (Canva/Photopea mobile) pinch + twist on a selected element = scale + rotate it. ([MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action), [W3C Pointer Events](https://w3c.github.io/pointerevents/))
- A tap must never move things (a few px threshold), long-press = menu, double-tap = edit.

### 1.8 Export
- Canvas engines export from the same pixels they show (`toDataURL`, `pixelRatio` for 2×). DOM editors serialise the DOM into an SVG `<foreignObject>` and draw that (html-to-image). Known traps: fonts must be embedded, cross-origin images fail, Safari sometimes gives a blank first image, effects that sample the page behind (backdrop-filter) are lost. Blending between elements *inside* the captured node works. ([html-to-image](https://www.npmjs.com/package/html-to-image), [dom-to-image-more](https://www.npmjs.com/package/dom-to-image-more))
- Safe path when the browser export is not trusted: render the same post in headless Chrome (Qabas already has Playwright).

---

## Part 2 — Mistakes AI agents make on this code, and how to avoid them

GitClear measured 211 M changed lines: copy-pasted blocks went up sharply in 2024 while moved/refactored code fell from 24% to under 10%. Agents add, they rarely consolidate. ([GitClear 2025](https://www.gitclear.com/ai_assistant_code_quality_2025_research), [DevClass](https://www.devclass.com/ai-ml/2025/02/20/ai-is-eroding-code-quality-states-new-in-depth-report/1626250))

| Mistake | What it looks like | Avoid | Fix |
|---|---|---|---|
| **Features stacked on features** | Each task adds a new handler next to the old one (a second keydown listener, a second drag path) | Before adding, search for the existing path (`grep keydown`, `grep setPointerCapture`) and extend it | Merge into one module; delete the old path (move to `_to_delete/`) in the same commit |
| **Duplicate helpers** | The same 3-line history push in 20 actions; two arrow-key nudgers | One helper per idea, in `src/lib/editor/` | Extract, replace every copy, add a test for the helper |
| **Dead code** | Unused props, routes nobody calls, CSS selectors that match nothing | `tsc --noUnusedLocals`, `eslint`, `grep` callers before keeping a file | Move to `_to_delete/`, note it in the commit |
| **z-index fights** | Handles inside an element get covered by a higher element; overlays at 9998/9999/10000 | One overlay layer above all content for handles, guides, marquee, labels; content z-index stays inside the content layer | Move UI out of element divs into the overlay; name z-layers in one constant table |
| **State in two places** | `selectedElementId` + `selectedElementIds`; `zIndex` field + array order; a local copy of the post in a component | One source of truth; everything else is derived by a selector | Delete the copy; derive it |
| **Missing cleanup** | Window listeners not removed; timers alive after unmount; no `pointercancel`/`lostpointercapture` | Every `add…Listener` has its remove in the same effect; every timer is cleared on unmount | Audit with `grep addEventListener` and `setTimeout` |
| **Doing work every frame** | Full React re-render, deep JSON copies, O(n²) filters on each `pointermove` | rAF, transient drag, memoised targets built once per gesture | Profile a 120-step drag; fix the top three costs |
| **Weak tests** | Tests that only check "no crash", tests that set store state directly instead of clicking, assertions loosened to pass | Click like a person (Playwright `mouse.down/move/up`, touch events), check the result in the DOM and on disk, take a screenshot | Never weaken an assertion; add the failing case first |
| **Big rewrites** | An agent replaces a 400-line file to add one feature, losing fixes | Smallest diff, read the file first | Revert, re-apply as a small diff |
| **Silent failures** | `catch {}` or `.catch(() => {})` | Always log or show a toast | grep for empty catches |
| **Parallel agents on the same file** | Two branches edit `Canvas.tsx`; the merge loses one side | One owner per file per wave; others ask the owner or make a one-line edit and say so | Merge waves in order |

---

## Part 3 — Audit of Qabas (src/components/editor, src/lib/editor)

State on 2026-10-19 (main = b2a1f01). Not yet merged into main: `claude/improve-canvas-55bb16`, `improve-panels-1aa59f`, `improve-core-lib-45f9ca`, `improve-server-api-71b6d7`, `brave-brahmagupta-02053d` (QA stutter), and the handles-overlay work in the `affectionate-euler-8bdcfc` worktree (uncommitted, edits `Canvas.tsx`, `CanvasElement.tsx`, `SelectionHandles.tsx`, `click-test.mjs`). Some items below are already fixed there; they are marked *(fixed on branch X)*.

What is already good: DOM rendering with browser Arabic shaping; resize math in the element's rotated axes; one-undo-step-per-drag (`skipHistory` + `commitDrag`); pinch/pan zoom around the fingers; 44 px touch hit areas; tap threshold, long-press menu, double-tap edit; snapping with distance labels; one export path with QA.

### Ranked list (mobility and usability first)

**Fixes and smoothness (do first)**
1. **Handles live inside each element** (`CanvasElement.tsx:238`), so a higher element (poet line) covers them and they rotate/opacity with the element. *(being fixed in the overlay worktree)*. After that, multi-select outlines (`Arrange.tsx:89`, z 9998), guides (`globals.css` z 9999) and the marquee (z 10000) should move into the same overlay — one z-table instead of magic numbers.
2. **Every drag frame re-renders the whole canvas.** `moveElement` writes the post to the store on every `pointermove`; `Canvas` reads `currentPost()`, so every `CanvasElement` re-renders, each with a fresh `otherElements` array (`Canvas.tsx:338`, O(n²)) and a fresh `onSelect` closure (`:333`). *(partly fixed on improve-canvas: memo + targets once per drag)*. Next step: rAF-throttle moves, and during the drag move only the dragged node with a CSS transform (transient), writing to the store at most once per frame.
3. **Inspector re-renders on every drag frame** (Radix Select/Tooltip trees) — the improve-canvas notes measured this as the largest remaining drag cost.
4. **QA marks "checking" on every drag frame** (`Canvas.tsx:211`): the effect depends on the whole `post`, so every move flips `useQA` state and re-runs each element's `qaLevel` selector. Run QA only after the gesture ends.
5. **Deep copies on every pointer-down and every history step**: `JSON.parse(JSON.stringify(post))` in `CanvasElement.tsx:105`, `SelectionHandles.tsx:60`, `useElementGesture.ts`, `store.ts` `snapshot()`. The post is immutable already — keep the reference.
6. **No `lostpointercapture` handling** in `CanvasElement` / `SelectionHandles`; if the browser steals the pointer (iOS system gesture, alert) the drag state can stay open until the next move.
7. **Hand-written hit tests ignore rotation**: Ctrl+click "select below" (`Canvas.tsx:226`) and box-select (`marquee.ts`) use the unrotated box. A rotated label is picked where it is not drawn.
8. **Group drag at the canvas edge bends the group**: `moveElement` clamps each member's centre to 0–100 separately (`store.ts` moveElement), so members stop at different times and the layout changes. Clamp the group delta once.
9. **No group transform**: with several selected, only the primary element gets handles; you cannot scale or rotate the group.
10. **Touch: pinch on a selected element zooms the view**; Canva/Photopea mobile scale + rotate the element with two fingers on it. No two-finger rotate anywhere.
11. **Images resize freely by default**; Photoshop now keeps the ratio on corners for images (Shift frees it). Text boxes can stay free.
12. **No rotation readout** while rotating, and no flip (H/V).

**Cleanup**
13. **History push copied 21 times** in `store.ts` (`slice(-MAX_HISTORY + 1)`), plus three separate "pre-snapshot then commitDrag" copies (CanvasElement, SelectionHandles, useElementGesture). One `pushHistory(post)` helper and one `beginGesture/endGesture` in the store.
14. **Keyboard handled in six places**: `Editor.tsx` (Ctrl+K), `Canvas.tsx` (undo/redo/Escape/?/PageUp), `CanvasElement.tsx` (arrows, delete, copy, L/H/R), `Arrange.tsx` (group arrows, copy style), `ContextMenu.tsx`, `BottomSheet.tsx`. Arrow-nudge exists twice (CanvasElement and Arrange). One keymap module with one window listener; sheets/menus register Escape only.
15. **Layer order is a free `zIndex` number** sorted in three places (`Canvas.tsx:287`, `StaticCanvas.tsx:56`, `LayersPanel.tsx:63`). Keep the field, but one `byLayer()` helper, and normalise to 0..n-1 after every reorder so there are no ties.
16. **Two selection fields** (`selectedElementId` + `selectedElementIds`) — keep, but always set through one `setSelection`, never separately.
17. Dead code flagged by other sessions: `src/app/api/posts/[id]/beacon/route.ts` (no callers; server owner), `[data-editing="true"]` selector in `globals.css:182` *(fixed on improve-canvas)*.

**Features (Photopea feel)**
18. **Blend mode per layer** — missing (only the texture has `blend`). Add `blendMode` to `BaseElement`, apply `mix-blend-mode` on the element div (canvas and `StaticCanvas`), a dropdown in Layers, validation, agent action, export check.
19. **Layers panel like Photopea**: small thumbnail, opacity and blend at the top of the panel for the selected layer, same panel in the phone Layers sheet.
20. **Transform section** in the Inspector: X / Y / W / H / rotation with a ratio lock and flip buttons (there is already a rotation field, `Inspector.tsx:303`).
21. Later (not in this wave): layer groups, masks/clipping, image crop handles, filters.

**Performance budget to hold**: a 120-step mouse drag on a 42-element post under 400 ms script time (now ~770 ms on improve-canvas, ~970 ms on main); 60 fps drag on a mid phone.

---

## Part 4 — Parallel plan

### Merge first (Omar)
New work must start from a main that already has the waiting branches, or every canvas session conflicts. Suggested order: core-lib → server-api → brave-brahmagupta (QA stutter) → panels → canvas → handles overlay. Each session below checks this before starting and stops to ask if they are missing.

### Three sessions, separate files

| Session | Owns (only these files) | Does (ranked items) |
|---|---|---|
| **A. Canvas interaction** | `Canvas.tsx`, `CanvasElement.tsx`, `SelectionHandles.tsx`, `Arrange.tsx`, `ContextMenu.tsx`, `src/lib/editor/{snap,gaps,marquee,touchUi,keymap(new)}.ts`, `globals.css` | 1 (rest of overlay), 2, 4, 6, 7, 8, 9, 10, 11, 12, 14 |
| **B. Layers & blending** | `types.ts`, `validate.ts`, `agent.ts`, `StaticCanvas.tsx`, `LayersPanel.tsx`, `renderPng.ts`, `src/lib/editor/layers.ts` (new) | 15, 18, 19. One-line exception: `mixBlendMode` in `CanvasElement.tsx` style |
| **C. Cleanup & panel speed** | `store.ts`, `src/lib/editor/history.ts` (new), `controls/useElementGesture.ts`, `Inspector.tsx`, `MobileBar.tsx`, `BottomSheet.tsx` | 3, 5, 13, 16, 20 |

Rules for all three:
- Own worktree and branch cut from main; commit each step; **do not merge**.
- Store API stays backward compatible (`commitDrag`, `updateElement(..., {skipHistory})` keep working) so A and C do not depend on each other.
- Tests: each session writes its checks in `scripts/tests/click/<session>.mjs` and adds **one** import + call line to `scripts/tests/click.mjs` (so merges are a one-line conflict at most). Run against its own dev server on a free port (`CHROME_PATH=/usr/bin/google-chrome STUDIO_URL=http://127.0.0.1:<port> npm run test:click`), never the live studio on 8765. Copy `data/user_favorite_fonts.json` from the main checkout first.
- `node_modules` in the worktree: `cp -al` of the main checkout's `editor/node_modules` (Turbopack refuses a symlink).
- Proof: before/after screenshots (1440×900 and 375×812), tsc + eslint clean, `npm run build` and `npm run build:web` pass.
- Never delete (move to `_to_delete/`), no TODOs, no empty catches, smallest diff.
