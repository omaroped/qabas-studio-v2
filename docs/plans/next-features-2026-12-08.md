# Next features: plans (2026-12-08)

Written for Omar after he asked for plans for everything we agreed to add. Each plan was checked against the code
first, so "exists" below means I found it in the editor, not that I remember it. Paths are from `editor/`.

Order to build: 1 → 2 → 3 → 4 → 5 → 6. Each plan ends in something Omar can try. Nothing here is started.

| # | Plan | Size | Needs from Omar |
|---|---|---|---|
| 1 | Selection polish | Small (one sitting) | Nothing |
| 2 | Photos on the phone and on the website | Small | "Push" + one Cloudflare secret |
| 3 | Timeline: carousel → video | Large (several sittings) | Two choices (below) |
| 4 | Video backgrounds | Large, after 3 | A Pixabay key |
| 5 | AI tools on the user's own key | Medium, in pieces | Which tools first |
| 6 | Leftovers (pen curves, text on a curve, draw steps 4–6) | Medium each | Order |

---

## 1. Selection polish

**What exists already** (I first told Omar this was missing; that was wrong):
- Hover outline: CSS only, `.canvas-el:hover` dashed outline (`src/app/globals.css:189`).
- Smart guides and distance labels while dragging: `src/lib/editor/canvas/snap.ts`, `gaps.ts`, `GuideLayer` in `Canvas.tsx`.
- Alt-measure, rulers, user guides.

**What is missing**
1. **Size badge**: a small pill under the selection frame showing `W × H` in px. Live while resizing. Reuse the
   `AngleReadout` pill in `SelectionHandles.tsx` so it keeps a fixed size on screen at any zoom (`--ui`).
2. **Hover that reads better**: solid thin outline in the brand mint instead of the dashed grey, plus the element's
   name in a small tag on hover (today the tag shows only after the click).
3. **No hover on touch**: wrap the hover rule in `@media (hover: hover)`; on a phone a "hover" sticks after a tap.
4. **Guides while resizing a rotated box**: today edges snap only at rotation 0. Leave as is; note it in the guide.

**Tests**: add to `scripts/tests/canvas.mjs`: badge text equals the element's px size, updates during a resize drag,
is absent from an exported PNG (`data-editor-only`). Screenshot before/after.

**Done when**: hover shows name + outline, selection shows the size, nothing of it appears in exports.

---

## 2. Photos on the phone and on the website

**State**: the Unsplash panel works on the laptop (real key in `data/keys/unsplash.txt`). Not pushed. The phone layout
has no Photos entry (`MobileBar.tsx`, `PhoneMenu` in `TopBar.tsx`).

**Steps**
1. Add "Photos" to the phone "More" menu and open `PhotosPanel` in a sheet (`SheetId` in `touchUi.ts`).
2. Also offer it inside the phone "Replace image" sheet, next to the library photos.
3. Omar adds the secret `UNSPLASH_ACCESS_KEY` in Cloudflare Pages, then says "push".
4. After the deploy: check `/stock/search` on the live site (the Pages Functions in `functions/stock/` have never run
   on Cloudflare; this is the unproven part).
5. Apply for Unsplash "Production" (50 → 1000 requests/hour). Their review wants to see the credits working live.

**Risk**: if the Functions fail to build on Cloudflare the whole deploy fails. Check the deploy log right after the push;
the fallback is to revert that one commit.

---

## 3. Timeline: a carousel becomes a video

**Idea taken from Polotno** (looked at it today): a strip under the canvas with one block per page, the block's width is
its duration (5 s by default, drag the edge to change it), a play button, a time readout. We take the idea only; the
look stays ours, and the strip runs right-to-left in Arabic.

**What exists**: a carousel is a list of posts (`carousel: {id, index}`), `CarouselStrip` with thumbnails
(`StaticCanvas`), and an MP4 export of ONE still image through ffmpeg (`/api/exports/video`, laptop only).
No duration or animation fields anywhere.

### Data (small, backwards compatible)
- `Post.seconds?: number`: how long the slide stays (default 5, 1–30).
- `Element.enter?: { kind: 'fade' | 'rise' | 'slide' | 'grow' | 'none', delay: number, seconds: number }`.
- Carousel-level `transition?: 'cut' | 'fade' | 'push'` kept on the first slide.
- Old posts have none of these and behave exactly as today.

### Rule that makes everything else simple
Every animation is a **pure function of time**: `look(element, t) → { opacity, dx, dy, scale }`. No CSS keyframes, no
wall clock. The same function drives the preview and the export, so the export cannot differ from what Omar saw, and
any frame can be produced exactly (constant frame rate by construction, as the workspace rules demand).

### Steps
1. **Fields + defaults** in `types.ts`, migrations untouched, unit test for `look()`.
2. **Timeline strip** (bottom, toggled by a "Timeline" button; closed by default so the editor stays calm):
   slide blocks sized by seconds, drag an edge to change, click to jump, play/pause, `00:05 / 00:25`.
3. **Preview**: playing moves a playhead; the canvas shows the slide at that time using `look()`.
4. **Entrance picker** in the inspector for the selected element: five choices with a tiny live preview, plus
   "apply to all text in this carousel".
5. **Export**. Plan A, to be proven with a 5-second test clip before building on it:
   - The studio renders each element once as a PNG layer (the browser shapes the Arabic; ffmpeg never draws text).
   - A 2D canvas composes the layers for each frame with `look()` (a few ms per frame).
   - WebCodecs `VideoEncoder` + an MP4 muxer write the file, 30 fps constant.
   - Laptop: ffmpeg then only adds the audio and normalises it to −14 LUFS. Web: silent video first, audio later.
   - Why this way: it runs on the website too, and a 30 s reel takes seconds, not minutes.
   - Plan B if WebCodecs disappoints: laptop only, Playwright captures frames, ffmpeg joins them (slow but sure).
6. **Tests**: `test:timeline` (durations change the total, play moves the playhead, export has the right length,
   frame count and frame rate checked with `ffprobe`, first/last frame compared to the PNG export).

**Not in this version**: a track per element, keyframes, exit animations, trimming, music editing.

**Omar decides**: (a) 30 fps or 25; (b) default slide time 5 s or shorter (4 s reads better for reels).

---

## 4. Video backgrounds

Depends on plan 3 (it needs time, preview and video export).

**Source**: Pixabay videos (Omar's choice, 2026-12-08). Polotno uses Pexels, but Pexels paused new API keys, and
Pixabay gives a free key at once (shown on https://pixabay.com/api/docs/ once signed in). API: `GET /api/videos/?key&q`
→ `hits[].videos.{large,medium,small}.url`; credit the uploader and Pixabay. Same `stock` layer as the photos, key
handled the same way (`data/keys/pixabay.txt` on the laptop, a Cloudflare secret on the web). Pexels can be added as a
second source later.

**The hard parts**
- **Storage**: photos are stored inside the post as data. A video is too big for that. Laptop: a file in
  `data/media/`, the post keeps the name. Web: a blob in IndexedDB. Posts with a missing video show a clear notice.
- **Element**: a new `video` element allowed only as the slide background at first (cover fit, start offset, muted).
- **Export**: laptop: ffmpeg lays our transparent animation over the scaled and cropped clip, constant frame rate.
  Web: later; decoding video frames in the browser is the slow, fragile part.

**Steps**: 1) stock video search panel tab; 2) storage; 3) background video element + preview; 4) laptop export;
5) tests with a tiny local test clip and a fake Pixabay (same pattern as `test:photos`).

**Not in this version**: cutting clips, several clips per slide, video inside shapes, web export with video.

---

## 5. AI tools on the user's own key

**What exists already**: bring-your-own-key chat (OpenRouter, Anthropic, Ollama, any OpenAI-compatible address), keys
kept only in the browser (`src/lib/ai/settings.ts`, `AiSettings.tsx`). Laptop-only extras: Antigravity / Claude Code
through the CLI, and image generation through Antigravity credits. No background removal.

**How people pay, in the order worth building**
1. **Own key** (exists for chat): costs Omar nothing. Extend it to the new tools.
2. **CLI subscription** (exists on the laptop): cannot work on the website; a browser cannot start a CLI.
3. **Paid Qabas plan**: needs accounts, a payment provider and a server that holds Omar's keys and counts use. Do it
   only when users ask. To keep the door open, every tool calls one `provider` layer; "Qabas credits" later becomes
   one more provider and no tool changes.

**Tools, each one a separate small piece** (an "AI tools" panel, our own look):
1. **Image from a description** on the user's key (today laptop + Antigravity only).
2. **Remove background**: try a free model that runs in the browser first (no key, no cost). The licence of the
   model must be checked before use; if none is clean, use a provider on the user's key.
3. **Text help**: shorten, rewrite, suggest a caption and hashtags, add tashkeel (with a warning to review it).
4. **Design from a photo**: palette from the photo + contrast check. No AI needed, free for everyone.

**Omar decides**: which tool first. My pick: 4 (free, quick), then 2, then 1.

---

## 6. Leftovers already agreed

- Pen tool with curves (edit points and handles).
- Text on a curve.
- Draw tool steps 4–6: self-check, scribble → clean shape, brand shapes by name.
- Small bug: the assistant chat label shows a huge "seconds" number.
- Not verified yet: the `draw` fix with a real Antigravity chat; pixel grid on a light paper post.
