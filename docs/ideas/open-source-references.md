# Open-source work we could build on (checked 2026-10-19)

Part of the design library brainstorm (`design-library-foundation.md`). Nothing decided. Each licence was read on the
project page on 2026-10-19; read it again before taking any code or data.

## 1. Ready-made template data (the biggest shortcut)

| Project | What it is | Licence | How it helps us |
|---|---|---|---|
| [Crello dataset](https://huggingface.co/datasets/cyberagent/crello) (CyberAgent) | ~23,300 real social-media templates from VistaCreate (Crello). Every layer is stored as data: type, position, size, angle, opacity, colour, text, font, font size, alignment, line height, letter spacing, plus category, keywords and preview | CDLA-Permissive-2.0 | A ready "reference library": study thousands of layouts, train or tune the AI's taste, and convert layouts into our Look × Layout format (option B). Check the terms of the pictures inside before showing any of them. |
| [OpenCOLE](https://github.com/CyberAgentAILab/OpenCOLE) | Research framework that generates a whole graphic design from a text request, trained only on public data. Has a GPT-4V-style judge for scoring designs | Apache-2.0 (archived, read-only) | Ideas and code for "text in → designed post out" and for an automatic design critic (option D). |

## 2. Design editors like Canva (to borrow features, not to replace the studio)

| Project | What it is | Licence | How it helps us |
|---|---|---|---|
| [yft-design](https://github.com/dromara/yft-design) | Vue 3 + fabric.js online poster editor, ~1.7k stars, **imports PSD** (with partial effect restoration), page templates | MIT | Compare its PSD import with our prototype; template handling ideas. |
| [OpenDesign](https://github.com/clawnify/OpenDesign) | Self-hosted Canva-like editor (fabric.js); **template fields**: name a text or image, then fill it from data or an AI agent over an API | MIT | Very close to our "make_post into a template" idea. |
| [Penpot](https://github.com/penpot/penpot) | Full open-source Figma alternative: native design tokens, components and variants, shared libraries, self-hostable | MPL-2.0 | Model for how tokens and components (options A + C) work in a mature tool. Its [libraries & templates hub](https://penpot.app/penpothub/libraries-templates) has ~120 free kits (licence per item). |
| [GitHub topic: canva-alternative](https://github.com/topics/canva-alternative) | More editors to browse | varies | |

## 3. The "recipe" layer (design tokens, option A)

| Project | What it is | Licence | How it helps us |
|---|---|---|---|
| [Style Dictionary](https://github.com/style-dictionary/style-dictionary) | The standard tool for design tokens: one token file → styles for any platform | Apache-2.0 | A proven format for our Design DNA recipes instead of inventing our own. |
| [Leonardo](https://github.com/adobe/leonardo) (Adobe) | Builds colour palettes from a target contrast ratio | Apache-2.0 | Generate paper/ink/accent sets that always pass contrast (option D: rules). |

## 4. Ornaments and Islamic patterns (endless and fully ours)

| Project | What it is | Licence | How it helps us |
|---|---|---|---|
| [islamic-patterns](https://github.com/evoluteur/islamic-patterns) | Generates Islamic star patterns and interlaced girih from polygon tilings (Hankin's method), exports SVG/PNG | MIT | Backgrounds, borders and frames as code, in any colour from the recipe. |
| [girih](https://github.com/Gabrielasu/girih) | Seamless girih tile generator: grid, symmetry, motif, colour rule; exports SVG / PNG / CSS | MIT (per its listing) | Seamless pattern textures for paper-style families. New repo: test before relying on it. |
| [islamic-geometry workshop](https://github.com/TheBeachLab/islamic-geometry) | Learning material; points to Taprats and Arabeske | see repo | How the patterns are constructed. |

## 5. Already in use

- [ag-psd](https://github.com/Agamnentzar/ag-psd) (MIT): reads PSD files. It powers the PSD import prototype.

## A possible path (one of many)

1. Use Style Dictionary's token format for the Design DNA recipes.
2. Seed the layout library from Crello layouts (converted, not copied), tagged by category and keywords.
3. Pattern generators supply ornaments, and Leonardo supplies colour sets that pass contrast.
4. Take the AI judge idea from OpenCOLE for the critic.
5. PSD import (ours, compared with yft-design) for anything else.
