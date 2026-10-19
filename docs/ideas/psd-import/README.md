# Idea: PSD templates → Qabas posts (brainstorm, not decided)

Status: **one option among several** for a design-template library. A working prototype exists; it is not built
into the studio. Kept here as a reference so we can pick it up, change it, or drop it.

## The idea

A PSD (Photoshop file, e.g. a free Freepik template) is not just a picture: it holds every layer with its position,
size, opacity, effects, and the real text with font, size and colour. We read it with code and rebuild it as a normal
Qabas post: each picture layer is its own image element, each text layer is editable text. After that the template
*is code* (a post JSON), so we can change words, colours and photos in the studio or by the AI.

## What the prototype proved (2026-10-19, test studio)

Freepik A4 template "Simple & Minimalist" (18 layers, 2480×3508) → feed post 1080×1350, almost identical to the original:

- 14 picture layers → image elements at their PSD places (fit inside the post, centred, proportions kept)
- 4 text layers → editable text: rotated text keeps its turn, coloured parts become `{#hex|text}` markers
- Photoshop effects drawn into the layer images: fill opacity, colour overlay (also inherited from a group), inside stroke
- Text colour taken from the finished picture (the composite), because effects can override the layer's own colour
- Missing fonts swapped (Poppins → Inter); letter spacing was then matched to the PSD widths by measuring in the tab
  (done by hand in the browser for the demo: `(PSD width × scale − measured width) / (characters − 1)`)

Files here:

- `import.mjs`: the prototype script (needs `ag-psd` and `pngjs`; run it from a folder that has them):
  `PAGE=<window.__agentPage of your tab> node import.mjs <file.psd> <studio data dir> <studio url> [feed|square|story]`
- `post-0638ca4a.json`: the result as a Qabas post (the "code version" of the template). Its images point to photo ids
  of the test studio; the layer PNGs and the PSD are not in git (Freepik licence: use, don't redistribute).

## Not solved yet

- "Place Your Image Here" layers (clipping masks) come in as a plain image; a real photo slot that fills the frame is needed
- Other effects (drop shadow, gradient overlay, outside stroke), blend modes, smart objects
- Letter spacing measurement should run in the studio, not by hand
- Arabic PSDs: text direction and shaping, font mapping to our Arabic fonts
- Where it lives: a "drop a PSD" button, an AI action, or a one-time converter that fills a template library

## Other options in the same brainstorm

- "Save as template" + a gallery of our own ~35 styles (`editor/src/lib/styles/presets.ts`)
- A "Design Scout" AI: studies a reference picture and writes a new style inspired by it (not copied)
- Reference picture → style (one image in, a preset out)
