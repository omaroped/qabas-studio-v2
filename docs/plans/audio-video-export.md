# Plan — audio on a post or carousel, exported as MP4

The local studio now exports a single Reel or Story as an MP4 with a selectable duration and optional audio. See the [editor guide](../../editor/README.md#reel-and-story-video). The plan below covers the larger workflow with attached audio and timed carousel slides.

## Goal

Add a sound (a Qur'an recitation, a spoken reading, or a nasheed) to one post or to a carousel and
export one MP4 that Instagram, TikTok, YouTube Shorts and Telegram accept: the slides shown in order,
the sound under them, the Arabic exactly as the studio draws it.

Out of scope for v1: animated text (letter-by-letter), lip-sync, cutting or mixing more than one
sound, music the user did not provide.

## The one rule that shapes everything: ffmpeg never draws Arabic

ffmpeg's `drawtext` breaks Arabic (missing letters, wrong joining, lost tashkeel). The studio already
draws Arabic correctly in the browser (HarfBuzz shaping, FriBidi order, our fonts, tashkeel colour).
So:

- **Every frame image comes from the existing renderer** — the same `renderNodeToPng` path that
  makes today's PNG export (`editor/src/lib/editor/export/renderPng.ts`), at 1080 px or 2160 px wide.
- **ffmpeg only puts the finished PNGs and the audio together** (timing, scaling, fades, audio
  levels). It gets no text to draw, ever.
- No hand-reversed Arabic anywhere; no subtitles drawn by ffmpeg. Line spacing stays the renderer's
  metric line height (font size × 1.48).

## Tools (free, local)

| Tool | Use | Notes |
|------|-----|-------|
| FFmpeg + ffprobe | join PNGs + audio into MP4; measure and normalise loudness; read audio length | Already installed on the laptop (`~/.local/bin/ffmpeg`, has `loudnorm`, `ebur128`, `xfade`). The server finds it via `FFMPEG_PATH`, else `ffmpeg` on PATH — no hard-coded path. |
| The studio's own renderer (html-to-image in the page) | slide PNGs | Unchanged; the same fonts and QA as PNG export. |
| Playwright (already a dev dependency) | tests only | Drives the studio in `test:video`. |

Nothing paid, no cloud service. The web edition has no server: v1 is laptop-studio only (see "Web
edition" below).

## Video settings (fixed, not user options)

- Constant frame rate: `-r 30 -vsync cfr` (25 for a "PAL" option later). Never variable frame rate.
- Video: H.264 `libx264 -preset medium -crf 18 -pix_fmt yuv420p -movflags +faststart`
  (plays everywhere, starts streaming before it finishes downloading).
- Size: the post's own format — Reel / Story 1080×1920, Feed 1080×1350, Square 1080×1080.
  2160-wide PNGs are scaled down with `-vf scale=1080:-2:flags=lanczos` (sharper text than rendering at 1080).
- Audio: AAC 192 kb/s, 48 kHz, stereo.
- Loudness: **−14 LUFS integrated, true peak ≤ −1 dBTP, LRA 11** (EBU R128 measurement), done in
  two passes so the result is exact, not estimated:
  1. measure: `ffmpeg -i in.audio -af loudnorm=I=-14:TP=-1:LRA=11:print_format=json -f null -`
  2. apply with the measured values: `loudnorm=I=-14:TP=-1:LRA=11:measured_I=…:measured_TP=…:measured_LRA=…:measured_thresh=…:offset=…:linear=true`
  The export reports the final measured LUFS; the test fails if it is outside −14 ± 1.

## How a video is put together

One post: the single PNG is shown for the length of the audio (or a chosen length if there is no
audio cut), with an optional 0.5 s fade in from the paper colour and fade out at the end.

A carousel: slide *n* is shown for `duration[n]` seconds. Timing modes:

- **Even** (default): the audio length split evenly over the slides.
- **Per slide**: the user sets each slide's seconds (handy when each slide is one verse of the recitation).
- Cross-fade between slides: `xfade=transition=fade:duration=0.4` (on/off).

The audio can be trimmed (start / end in seconds) and gets a short fade in/out (`afade`, 0.3 s) so it
never starts or stops with a click. If the slides are longer than the audio, the last part is silent
(not looped — looping recitation would be wrong).

Pipeline on the laptop server (`POST /api/video`):

1. The page renders each slide to PNG exactly like `export_carousel` does and uploads them (same
   checks as `/api/exports/set`: real PNG, safe folder name, no overwrite).
2. The server writes a concat list with each PNG's duration, measures the audio (pass 1), then runs
   one ffmpeg command: images → `-r 30 -vsync cfr` video, audio → trim, fade, loudnorm (pass 2),
   AAC, `-shortest` off, `-t` = total slide time.
3. It checks the result with ffprobe (frame rate constant 30, duration, size, audio stream present)
   and measures the loudness again; the response carries these numbers.
4. The MP4 is saved as `data/exports/<post or set name>/video.mp4` and downloaded in the browser.

ffmpeg errors are logged with the full stderr and shown to the user as a short message (no silent
failure, no empty catch).

## Data model

Add one optional field to `Post` (a carousel stores it on its first slide, like the set's caption):

```ts
audio?: {
  file: string;            // stored under data/audio/<id>.<ext> (the original file, never re-encoded in place)
  name: string;            // what the user calls it, e.g. "سورة الرحمن — المنشاوي"
  kind: 'recitation' | 'voice' | 'nasheed';
  start: number; end?: number;   // trim, seconds
  timing: 'even' | number[];     // even split, or seconds per slide
  crossfade: boolean;
}
```

Allowed uploads: MP3, M4A/AAC, WAV, OGG/Opus; max 50 MB and 10 minutes; the type is checked by
reading the file header with ffprobe, not by the file name.

`kind` matters for one rule: for **recitation**, no music is ever added or mixed in, and the AI never
suggests it.

## UI

- **Inspector → new "Sound" section** (closed by default): pick a file, play / pause preview (the
  browser's `<audio>`), trim start / end, kind, timing (Even / Per slide with a seconds box on each
  slide in the carousel strip), cross-fade toggle, remove.
- **Export button** gains a menu: "PNG" (today) / "Video (MP4)". The video item is disabled with a
  reason when there is no sound and no duration set.
- **Progress**: a toast with steps ("Rendering slides 3/7", "Joining video", "Checking sound level")
  and the final numbers ("0:42 · 1080×1920 · 30 fps · −14.0 LUFS").
- **Phone**: the same Sound section inside the "More" sheet; Export sheet gets the MP4 choice.
- Arabic interface: every new string goes through `t()` with an Arabic translation.

## AI actions (MCP / `studio_do`, Telegram)

New actions in `editor/src/lib/editor/agent/agent.ts`, listed in the brief and catalog:

| Action | Args | Does |
|--------|------|------|
| `set_audio` | `{ file \| url_of_local_file, kind, name?, start?, end? }` | attach a sound to the open post / carousel |
| `set_slide_timing` | `{ timing: 'even' \| number[], crossfade? }` | slide durations |
| `remove_audio` | `{}` | detach the sound |
| `export_video` | `{ scale?: 1 \| 2 }` | render + join + check; returns path, duration, fps, LUFS |

Telegram bot: a voice message or audio file sent right after a post or carousel request becomes that
post's sound, and the bot replies with the MP4 (Telegram limit 50 MB — at CRF 18 a 60 s Reel is
roughly 10–20 MB, fine).

The AI never downloads audio from the internet on its own; it only uses a file the user gave.

## Web edition

No server, so no ffmpeg. v1: the Video menu item is hidden on the web edition. Later option (separate
plan): ffmpeg.wasm in the browser — free and local to the visitor, but ~30 MB download and slow on
phones, so it is not part of v1.

## Tests (`npm run test:video`, new)

1. Make a 3-slide carousel, attach a generated 6 s test tone (made with ffmpeg's `sine` source at a
   known wrong level, e.g. −30 LUFS), export.
2. ffprobe: H.264 + AAC, 1080×1920, `r_frame_rate` = `avg_frame_rate` = 30/1 (constant), duration 6 s ± 0.1.
3. Loudness of the output: −14 ± 1 LUFS, true peak ≤ −1 dBTP.
4. Frame at 1 s and frame at 5 s equal the slide 1 and slide 3 PNGs (pixel difference below a small
   threshold) — proves the Arabic in the video is the renderer's Arabic.
5. A post without audio → clear error, no file written.
6. Bad upload (a renamed .txt) → rejected.

The existing suites (tsc, eslint, test:click, test:series, test:carousel, test:telegram) must still pass.

## Steps and effort

| # | Step | Effort |
|---|------|--------|
| 1 | `Post.audio` field, audio upload route + storage under `data/audio/`, ffprobe check | 0.5 day |
| 2 | Server `/api/video`: concat list, two-pass loudnorm, CFR encode, ffprobe verify, errors logged | 1 day |
| 3 | Page side: render slides → upload → call `/api/video` → download; progress toast | 0.5 day |
| 4 | Inspector "Sound" section + Export menu + phone sheet + Arabic strings | 1 day |
| 5 | AI actions + brief/catalog entries + Telegram voice → MP4 | 0.5–1 day |
| 6 | `test:video` + screenshots + docs | 0.5 day |

Total: about **4–4.5 working days** for the laptop studio. Each step is its own commit and keeps all
tests green.

## Open questions for Omar

1. Default frame rate 30 or 25?
2. Should a recitation post show the surah / reciter name automatically (as a normal text element the
   renderer draws), or only when asked?
3. Is a still image + sound enough for v1, or is a slow zoom (Ken Burns via `zoompan` on the PNG)
   wanted? (It is cheap to add and keeps the Arabic intact, because it moves the finished image.)
