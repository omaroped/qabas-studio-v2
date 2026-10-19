# Editor V3: what we can learn from open-source editors (2026-10-19)

Brainstorm, nothing decided. Omar asked: "what features do they have that we can implement to upgrade our editor
from V1, V2 to V3 … something astonishing … but we need to be always special".

Code read on 2026-10-19 from shallow clones (read only, never run). Licences:
- Penpot: MPL-2.0. If we copy one of its files, that file stays MPL and open; ideas are free to use.
- yft-design, OpenDesign, Canvix, Artboard: MIT.

Related: `open-source-references.md` (where to find them), `design-library-foundation.md` (the library brainstorm).

## The five editors in one line each

| Editor | Built with | What it is best at |
|---|---|---|
| [Penpot](https://github.com/penpot/penpot) | ClojureScript + Rust/WASM (Skia) | The most complete: design tokens, components with variants, shared libraries, flex/grid layout, path editor, comments, versions, plugins, official MCP server |
| [Canvix](https://github.com/mir-ashiq/canvix) | Next.js + Konva | The most "Canva": Magic Resize, Magic Layers (flat image → layers), curved text, frames, tables, animation + MP4 export, translate design, brand kit, MCP |
| [OpenDesign](https://github.com/clawnify/OpenDesign) | fabric.js + SQLite | Template fields: name a text or image, fill it from data or an agent; brand kits as JSON; carousel PDF; an "agent mode" UI |
| [yft-design](https://github.com/dromara/yft-design) | Vue 3 + fabric.js | Import PSD / PDF / SVG, image filters, tint, flip, crop, rulers, page templates |
| [Artboard](https://github.com/Metatransformer/artboard) | TypeScript, one JSON format | A clean, self-contained file format (`.artboard.json`), diagnostics stored in the file, CLI render + "did the look change" checks |

## What we already have (so we don't copy it)

Snap guides with gap labels, align/distribute, lock/hide, layers with names, focus mode, undo/redo, copy/paste style,
command palette, shortcuts overlay, eyedropper, colour palettes, textures, text effects, colour markers inside text,
tashkeel, carousels and series, QA + layout report, AI assistant, image generation, agent API + MCP, Telegram export,
Turath search. Penpot and Canvix are ahead of us in general design tools. **Nobody is ahead of us in Arabic text,
tashkeel, Islamic content or AI-made posts.** V3 should borrow the tools and keep that lead.

## What Penpot teaches us (Omar's favourite)

| Penpot feature | Where in its code | What it would be in Qabas | Effort |
|---|---|---|---|
| **Design tokens** (colour, font family, size, weight, letter spacing, spacing, radius, opacity, shadow, typography…) with references like `{color.ink}` | `common/src/app/common/types/token.cljc`, `frontend/.../workspace/tokens/` (`application`, `propagation`, `import_export`) | The "Design DNA" of option A: elements point at `ink`, `title-size`, `gap-m` instead of raw values. Change a token and every post in the series updates (propagation). Import/export as Style Dictionary JSON | Medium (big payoff) |
| **Token sets and themes** (switch a whole set at once: light/dark, brand A/B) | `tokens/selected_set.cljs`, `tokens_lib.cljc` | One switch per family: "Ink & brush", "Night sky"… swap the set and the layout and words stay | Medium |
| **Components + variants** (one main part, many copies; variant properties like size=S/M/L) | `workspace/variants.cljs`, `types/component.cljc`, `variant.cljc` | Element kits (option C): a "scholar signature" or "verse card" kit with 3–5 knobs instead of 40 settings. Edit the main one and all copies follow | Medium–big |
| **Shared libraries** (a file of colours, typographies and components used by other files) | `workspace/libraries.cljs` | The Qabas library: families, kits and palettes shared by every post and by the web edition | Medium |
| **Versions** (named snapshots, pin, lock, restore, preview before restoring) | `workspace/versions.cljs` | "Save version" on a post or a series, with a name and a thumbnail; restore any time. We only have undo now | Easy |
| **Copy props / paste props, paste-replace** | `shortcuts.cljs` (`:copy-props`, `:paste-replace`) | We have copy/paste style. Add **paste-replace**: paste over the selection and keep its box (swap a photo or a verse in place) | Easy |
| **Find and replace text** | `shortcuts.cljs` (`:find-and-replace`) | Across a whole carousel or series: fix a word, a name or a date everywhere. Arabic-aware: option to ignore tashkeel while searching | Easy |
| **Flip horizontal / vertical** | `:flip-horizontal`, `:flip-vertical` | Flip images and ornaments (useful for mirrored corner ornaments) | Easy |
| **Opacity keys** (1…0 = 10 %…100 %) | `:opacity-*` | Number keys set opacity of the selection | Easy |
| **Rulers and guides you drag in** | `viewport/rulers.cljs`, `guides.cljs` | Rulers in px at 1080, saved guides per format, "safe zone" guides for Story/Reel (where Instagram's UI covers the post) | Easy–medium |
| **Measure on hover** (hold Alt to see distances) | `viewport/snap_distances.cljs` | We show gaps while dragging; add "hold Alt to measure" from the selection to anything | Easy |
| **Colour harmony + ramps in the picker** | `workspace/colorpicker/harmony.cljs`, `ramp.cljs` | Suggest matching colours for the palette (complementary, analogous) and check contrast at once | Easy |
| **Gradients** (linear/radial, editable on the canvas) | `viewport/gradients.cljs`, `types/fills/` | Gradient fill for text and backgrounds, "gold" gradients for headlines | Medium |
| **Layer blur, shadows, per-side strokes** | `menus/blur.cljs`, `shadow.cljs`, `stroke.cljs` | Blur for any element (not only photos); frames with a thick bottom line only | Easy–medium |
| **Masks and boolean shapes** | `workspace/bool.cljs`, `:mask` | A photo inside an arch, a star or a mihrab shape | Medium |
| **Flex / grid layout** (children arrange themselves, auto gaps) | `workspace/shape_layout.cljs`, `grid_layout/` | Auto-stack: title, verse, signature move down together when the verse gets longer. Fixes many QA overlaps for good | Big (very high payoff) |
| **Path tool, line and arrow tools** | `workspace/path/`, `drawing/` | Hand-drawn dividers and calligraphy flourishes | Big |
| **Comments on the canvas** | `workspace/comments.cljs` | Omar leaves a pin note ("make this smaller"), and the AI reads and fixes them all | Medium |
| **Configurable shortcuts** | `shortcuts.cljs` (2.19) | Let Omar rebind keys | Easy |
| **MCP that runs code** (the AI writes small scripts against a plugin API, `execute_code`, plus `export_shape`) | `mcp/packages/plugin/src` | Our MCP has fixed actions. Adding a safe "run a small script on the post" lets the AI do anything in one call. Needs a sandbox | Medium |
| **Plugins API** | `plugins/` | Later: let others add tools (QR, charts) without touching our core | Big |
| **WebGL rendering** (Skia in WASM) | `render-wasm/` | Not needed now; our posts are small | Skip |

## What Canvix, OpenDesign, yft-design and Artboard add

| Feature | From | What it would be in Qabas | Effort |
|---|---|---|---|
| **Curved text** (arc −180°…+180°) | Canvix `canvas/v06-nodes.tsx` (`arcForCurve` + `TextPath`) | Arabic text along an arc around a seal or a portrait halo. The browser shapes Arabic on SVG `textPath`; test it with tashkeel before relying on it | Easy–medium |
| **Magic Resize / Copy & resize** to many sizes at once | Canvix `ResizeDialog.tsx`, `magicRelayoutElement` | We already switch formats by %. Add "make all formats at once": feed, story, square and reel copies in one click, each run through QA | Easy |
| **Magic Layers**: flat image → editable layers by an AI vision pass, schema-checked before use | Canvix `api/ai/magic-layers/route.ts` | Upload any post or poster picture and get an editable Qabas post (text found, OCR'd, fonts guessed, photo cut out). The sister of our PSD import | Medium–big |
| **Translate the whole design** (24 languages) | Canvix `api/ai/translate` | Arabic ↔ English carousel in one click; keep the Arabic as the main one and let the layout flip RTL/LTR | Medium |
| **Frames** (photo inside a shape: circle, arch, rounded…) | Canvix `FrameNode` | Islamic frames: arch, mihrab, 8-point star, cartouche | Easy–medium |
| **Animation + MP4 export** (9 presets per page / element) | Canvix "Magic Animate", video export | Animated posts: verse appears word by word, tashkeel fades in, ornament draws itself. Joins the audio→video plan. FFmpeg at CFR -r 30, audio at -14 LUFS | Big (astonishing) |
| **Tables, charts, QR** | Canvix apps panel | QR to the Telegram channel; simple tables for prayer times | Easy each |
| **Background remover, magic eraser, enhance photo** | Canvix AI routes | Cut scholar portraits out locally (a free local model), no paid service | Medium |
| **Template fields** (name a slot, fill it from data or the agent; report what didn't match) | OpenDesign README "Template Fields" | Turn any finished post into a template: slots `verse`, `poet`, `photo`. Fill 30 days of posts from a list. Our `make_post` already does half of this | Easy |
| **Brand kit as JSON** (palette, heading/body fonts, logos; import/export) | OpenDesign, Canvix | @qab.asa kit file: logo, signature, fonts, colours. Apply to any family | Easy |
| **Carousel as one PDF** | OpenDesign | LinkedIn-style swipe PDF from a carousel | Easy |
| **Agent-mode UI** (`?agent=true`: big buttons, nothing on hover only) | OpenDesign | Helps our own browser tests and AI agents click reliably | Easy |
| **Custom font upload** (TTF/OTF/WOFF) | OpenDesign | Omar adds a new Arabic font himself; we check it has the Arabic glyphs and tashkeel marks before allowing it | Easy |
| **Image filters, tint, crop, flip** | yft-design element panel | Brightness, contrast, saturation, warm/old-paper tint, duotone in palette colours, real crop | Easy–medium |
| **PDF / SVG import** | yft-design | Bring in a PDF page or an SVG ornament as editable parts | Medium |
| **Page templates** | yft-design | Gallery of starting posts (feeds the library) | Easy |
| **Self-contained file + diagnostics inside the file** | Artboard README (Documents, Diagnostics) | Export a post as one `.qabas.json` with fonts and photos inside, so it opens anywhere. QA problems saved in the file, not just shown | Easy–medium |
| **"Did the look change?" render check in CI** | Artboard CLI | Render every style preset in a test and compare pictures, so a code change can't silently break a family | Medium |
| **Keep unknown parts, never drop them** | Artboard "opaque" nodes | Old studio versions keep newer elements they don't understand instead of deleting them | Easy |

## Special to Qabas (what none of them has, keep it this way)

These come from our own strengths. The borrowed tools above make them stronger:
- **Tashkeel-aware everything:** find/replace that ignores tashkeel, a curved verse that keeps its marks, animation where the marks arrive after the letters.
- **Verse-aware auto-stack:** flex layout (Penpot) that knows a bayt has two hemistichs and keeps them balanced.
- **Islamic frames and generated patterns** (girih, arches) as masks and frames.
- **AI designer, not just AI buttons:** brief → idea → layout plan → QA → taste. Add Penpot-style tokens so the AI chooses a recipe, not 40 values.
- **Turath to post:** search a verse, and it lands in a template with fields filled.
- **Magic Layers for Arabic:** a flat Arabic poster → editable post with real Arabic text (not OCR noise), checked against Turath.
- **Animated bayt video** with recitation audio: astonishing, and nobody has it.

## One possible V3 order (easy wins first)

1. **Quick wins (each about a day):** versions, find & replace, flip, opacity keys, paste-replace, Alt-measure,
   colour harmony, brand kit JSON, all formats at once, template fields, carousel PDF, image filters + crop.
2. **Signature features (about a week each):** curved Arabic text, Islamic frames/masks, gradients on text,
   rulers + Story safe zones, canvas comments the AI fixes, custom fonts with an Arabic check.
3. **The V3 core:** design tokens + families (Penpot model), element kits with variants, auto-stack layout.
4. **The astonishing layer:** Magic Layers for Arabic posters, translate design, animated posts + video,
   local background removal, an MCP "run a script" tool.

## Open questions

- Tokens first (they change how everything is stored), or quick wins first (visible right away)?
- Animation: inside the editor, or a separate video step after the post is done?
- Do we take any Penpot code (MPL: those files stay open), or only its ideas?
