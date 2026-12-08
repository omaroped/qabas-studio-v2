# What Omar liked in Penpot, and what we can build (2026-12-08)

Omar looked at Penpot again and picked out the things below. Everything is rebuilt in our own code and our own look
(see the "own UI style" rule): we take the idea, never their design. Ordered easy first.

## Can we use Penpot's plugins?

Not directly. A Penpot plugin is a small web page that talks to Penpot through Penpot's own plugin API
(`penpot.selection`, `penpot.createText` …). It only runs inside Penpot, so it cannot run in Qabas.

What we can do:
- Read the ideas. Many plugins are open source, so we can study how they work. Check the licence of each one
  before taking any code.
- Later, give Qabas its own small plugin system. Our assistant already edits posts through one set of
  actions, and a plugin API could use the same actions. Not needed now.

Plugins whose ideas fit Qabas: Arc & Path (text on a curve: badges, seals), Palette Vault (palettes in OKLCH, colours
from a photo, contrast check), Iconify (big free icon sets), Tables (CSV → table), Guides & Grids Manager
(composition presets), Script Console (repeat chores as a saved script), Lingolense (RTL mirroring + translation).

## What we already have

- Freehand drawing ("Draw" under the canvas).
- Zoom at the cursor with Ctrl + wheel or a trackpad pinch, from 5% to 400%. Fit, 50% and 100% are in the zoom menu.
- Panning with one or two fingers on touch screens.
- Rulers, measuring and marquee selection.

## To build (easy → harder)

| # | What | Why | Size |
|---|---|---|---|
| 1 | **Branded welcome / sign-in screen**: our own art on one side (Arabic calligraphy pieces, the qabas flame, poetry lines, our mint/ink colours), with a "Start designing" box on the other | First thing people see; Penpot's screen tells you what the tool is at a glance | Small (the screen); real accounts are big, see 9 |
| 2 | **Space + drag to pan**, and middle-mouse drag; Shift + wheel scrolls sideways | Moving around a zoomed post without the scrollbars | Small |
| 3 | **Zoom up to 3200%** with smooth zoom steps (+/− keys, Shift+0 = 100%, Shift+1 = fit) | Check fine details of the calligraphy | Small |
| 4 | **Pixel grid when zoomed in far** (from about 800%): a thin grid line between every export pixel | Shows what the PNG will really look like, pixel by pixel | Small–medium |
| 5 | **Nicer selection**: a hover outline before you click, a size badge (W × H) under the selection, pink smart guides and distances while dragging | The thing Omar liked most; makes placing things feel exact | Medium |
| 6 | **Pen tool with curves**: click for corners, drag for curves, edit the points afterwards, close a shape | Draw ornaments, frames and wavy lines by hand | Big |
| 7 | **Text on a curve** (like Arc & Path) | Seals, badges, round signatures | Medium |
| 8 | **Palette from a photo + contrast check** (like Palette Vault) | Fits our brand kits and colour sets | Medium |
| 9 | **Real accounts and sign-in** (Google / email) | Only if Qabas becomes a site for other people; today the web version saves in the browser and the laptop version saves files | Big; later |

Start with 1 to 4. They are small, and the studio will feel very different afterwards.

## More sites to study (all opened in Brave on 2026-12-08)

| Site | Look at |
|---|---|
| [Canvix](https://github.com/mir-ashiq/canvix) | Magic resize, curved text, frames, animation export |
| [OpenDesign](https://github.com/clawnify/OpenDesign) | Template fields filled from data, brand kits |
| [yft-design](https://github.com/dromara/yft-design) | PSD / PDF / SVG import, image filters, crop |
| [Artboard](https://github.com/Metatransformer/artboard) | One clean file format, checks stored in the file |
| [Polotno Studio](https://studio.polotno.com/) | Canva-like editor: side panels, templates, quick resize |
| [Graphite](https://editor.graphite.rs/) | Open-source vector and image editor: pen tool, node-based effects |
| [Photopea](https://www.photopea.com/) | Photoshop in the browser: layers, PSD, zoom and pixel grid |
| [Kittl](https://www.kittl.com/) | Text effects, text on paths, typography-first designs (closest to our posts) |
| [tldraw](https://www.tldraw.com/) | Very smooth canvas: pan, zoom, selection, drawing feel |
| [Excalidraw](https://excalidraw.com/) | Hand-drawn style, simple toolbar, fast |
