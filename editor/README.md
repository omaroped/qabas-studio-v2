# Qabas Studio — Arabic poetry post editor (قَبَس)

A local editor for designing Instagram posts of Arabic poetry and wisdom. Everything runs on your
computer: your fonts, your posts, your exports.

## Run it

```bash
npm install        # once
npm run studio     # opens http://localhost:8765
```

## Your fonts

Fonts come only from the folders listed in `studio.config.json`:

```json
{
  "fontsDirs": ["./fonts", "/home/omar/Desktop/programming/Daily activities/design/assets/fonts"],
  "favoritesFile": "/home/omar/Desktop/programming/Daily activities/design/assets/fonts/user_favorite_fonts.json",
  "dataDir": "./data"
}
```

- Every font file in those folders is checked: **Arabic + tashkeel**, **Arabic without tashkeel**, or **Latin only**.
  The font picker groups them that way, favorites first, and previews each font with a vocalized sample.
- `./fonts` holds a free starter set (Amiri, Scheherazade New, Aref Ruqaa, Reem Kufi, Noto Naskh Arabic,
  Cairo, Markazi Text, El Messiri, Lateef, Inter, Geist — all SIL Open Font License).
- Added new fonts? Press the ↻ button in the font picker to rescan.

## Editing (Stage 2)

- **Move / resize / rotate:** drag the element, its 8 handles (Shift on a corner keeps proportions), or the top knob (Shift = 15° steps). Snaps to the centre, edges, safe margins and other elements (hold Alt to turn snapping off). Arrow keys nudge 2px, Shift+Arrow 20px.
- **Style part of a text:** double-click the text on the canvas (the word under the pointer is selected), select words, and use the toolbar: bold, accent, highlight, tag, palette colours, clear. Esc or clicking away saves.
- **Profile look (presets):** the palette icon on the left. One preset (palette + fonts + texture) applies to every post; a post can keep its own look under **Look** on the right. **Grid** shows the profile as Instagram does. Presets live in `src/lib/styles/profilePresets.ts`; the active one is saved in `data/profile.json`.

## Where things are saved

| What | Where |
|---|---|
| Posts (autosaved) | `data/posts/<id>.json` — one file per post |
| Exported PNGs | `data/exports/<date>_<first-words>_<format>_<time>.png` |
| Exported MP4s | `data/exports/` |
| Deleted posts | moved to `data/_to_delete/` (never destroyed) |

## Reel and Story video

In the local studio, choose **Reel** or **Story**, open **Check & export** (**More → Check & export** on a phone), and choose **Export MP4**. Set a duration from 3 to 90 seconds and optionally attach an audio file. The MP4 uses the checked artwork at 1080 × 1920 and 30 frames per second. It is saved in `data/exports/` and downloaded in the browser. Install FFmpeg with H.264 support or set `FFMPEG_PATH` to its executable.

Audio can be MP3, M4A, WAV, Ogg, or FLAC. The frame and audio can total up to 9 MB.

## Quality check (QA)

The editor measures the real canvas after every change. The badge next to **Export PNG** shows
**Ready**, **notes** (warnings), or **problems**. Problems block export until fixed:

- text that doesn't fit its box, or goes past the edge of the post
- text inside Instagram's cropped / covered areas (feed: 60px sides, 40px top/bottom; story: 250px top/bottom; reel: 250px top, 400px bottom)
- a font that cannot draw some characters (e.g. an English-only font on Arabic, or a font without tashkeel)
- a font that is not in your font folders
- text overlapping other text

Warnings (don't block): low contrast.

## Test it like a user

With the studio running: `npx playwright install chromium` (once), then `npm run test:click`.
It creates a post, picks a style, changes font and size, triggers and fixes a QA block, accents a
word, switches to side-by-side, drags, changes the texture, exports and reloads, and reports
PASS/FAIL for each step, with screenshots in `data/test-shots/`.

Use the same `QABAS_DATA_DIR` for the test server and browser tests to keep test data in its own folder. `npm run test:video` checks the MP4 downloads with FFmpeg and ffprobe.

## Layout model (for developers and agents)

- A post = `{ format, styleId, palette, textureId, textureConfig, elements[] }`.
- Element `x`, `y` are the element **center** in % of the canvas; `width`, `height` in %. This keeps
  layouts sensible when switching feed ↔ story.
- `fontSize` is px at a 1080px-wide canvas. With **Auto-fit** on, it is the maximum size; the editor
  shrinks the text until it truly fits (measured in the browser).
- A `verse` element holds one or more abyat: lines alternate sadr / ajuz. Layout `stacked` or `side-by-side`.
- Inline markers in text: `==highlight==`, `*accent*`, `**bold**`, `[[inverted tag]]`.
- Arabic is always laid out by the browser (never drawn on a canvas), so shaping and tashkeel are correct.
