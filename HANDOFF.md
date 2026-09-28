# HANDOFF — Qabas Social Studio (Arabic poetry post editor)

You are continuing a project planned in a long conversation with Claude on claude.ai. Read this whole file before doing anything. It is the complete brief.

## Who and what
- User: Omar. Runs an Instagram channel **قَبَس (QABAS, @qab.asa)** of classical Arabic poetry, quotes, word explanations and reflections.
- Goal: a local, professional **post editor specialized for Arabic poetry**, like Pixel Lab / Canva but for Arabic. Omar designs posts himself in it; later a Google Antigravity agent will also use it to make posts, without writing code.
- Omar speaks via voice-to-text: interpret charitably. Be concise and honest; show proof, not claims.

## Paths on this laptop (verify they exist first)
- Workspace root: `/home/omar/Desktop/programming/Daily activities/`
- Current social-studio (built by the Antigravity agent, Python + templates): `media_and_design_studio/3_poetry_and_reflections/social-studio/` (symlinked at the workspace root as `social-studio`)
- Omar's font library: `design/assets/fonts/` (274 fonts; favorites in `user_favorite_fonts.json` — also check `omar_favorite_fonts.json`)
- Reference designs Omar loves: `social-studio/references/inspiration/01.png … 17.png` (ask Omar if missing)
- Three prior builds Omar downloaded (ask Omar where he saved them):
  1. `workspace-a83a844d-….tar` — Next.js editor by the Z.ai online agent. **BASE FOR THE NEW BUILD.**
  2. `workspace-6740f06b-….tar` — Next.js editor by Z.ai. **Do not use**: it draws text on `<canvas>` with custom layout and reverses Arabic word order / breaks letter joining.
  3. `social_studio_code.zip` — the local Antigravity build (Python). Weak editor, but has the best QA ideas.

## Evaluation already done (don't redo)
**a83a844d (base):** element model (verse, headline, paragraph, label, logo, seal, footer, image, rule, dots, counter), positions in % of canvas, per-post undo/redo, layers, context menu, shortcuts, 15 styles (`src/lib/styles/presets.ts`), 8 SVG textures (`src/lib/styles/textures.ts`), inline markers (`==highlight==`, `*accent*`, `**bold**`, `[[tag]]`), PNG export via html-to-image. Arabic rendered by the browser DOM → shaping and tashkeel are correct.
Problems to fix:
- Fonts come from Google Fonts (`/api/fonts` proxy) — none of Omar's fonts. Must be local.
- Saves only to localStorage — must save to files on disk.
- Text overflows the canvas with no block on export (seen in its Coral Glossary screenshot).
- App layout collapses in places (blank areas below the editor).
- Never tested: real mouse drag, snapping, image upload, overflow warning.
- Unused scaffold: Prisma/DB, next-auth, ~40 unused shadcn components, z-ai SDK, mdxeditor, etc.

**Local Python build — ideas to port (not code):** export blocked on overflow; verify every glyph renders with an approved local font (Chrome DevTools `CSS.getPlatformFontsForNode`); story safe zones (nothing in top/bottom 250px; reel bottom 400px); WCAG contrast check; multi-bayt `verses` with split-into-carousel; presets (colors + fonts + texture) switchable profile-wide.

## What went wrong before — and what Omar is tired of
- Agents reported "Done ✔ PASS" while controls did nothing when Omar clicked them (texture tiles, sliders, bayt toggle, formatting). A critique engine gave every design 50/50. Treat any unproven claim as false.
- Agents patched instead of rethinking: every new request became another layer of form fields until the UI was cluttered and illogical (settings for elements that aren't visible, fonts chosen by abstract roles).
- "Technically works" but looks cheap: basic layouts, misaligned elements, wrong fonts, overlapping text, generic AI look. Omar's taste is the 17 references: warm paper, one accent, generous space, tiny wide-tracked Latin labels, big confident Arabic with correct tashkeel, quiet footers.
- An agent deleted a file of his with `rm`. Never delete; move to `_to_delete/`.
- Burned lots of tokens on rewrites. Reuse what works; change the smallest thing that fixes the problem.
- Omar judges by using it for five minutes: new post → pick style → click verse → change font & size → accent a word → drag → texture → export. If that loop isn't smooth, it isn't done.

## What Omar wants from the editor (his words, cleaned up)
- Click ANY text on the canvas → the right panel shows only THAT element's settings: font (any of his fonts), size, weight, color, line height, letter spacing, alignment, position. No abstract "body/display/meta font" roles.
- Select part of a text with the mouse → floating mini-toolbar: bold, accent color, highlight, inverted tag, palette colors, clear. Works in every style.
- Drag to move, handles to resize/rotate, snap guides, arrow-key nudge. Add new text / bayt / image / line / shape.
- New post flow: choose content type (Poetry, Quote, Word explanation, Story, Question, Carousel cover, Image post) → choose style (visual thumbnails) → edit. A style is only a starter layout; after that everything is editable elements.
- Bayt layout: stacked or side-by-side (diwan).
- Backgrounds: color, texture (with intensity/scale/tint/blend that visibly work), optional image with fade mask. Never photos of people by default.
- Formats: feed 1080×1350 (default), grid 1080×1440, square 1080×1080, story & reel 1080×1920.
- Calm, professional UI: thin icon rail, canvas center, contextual inspector right. No wall of controls. **No setting may exist that doesn't visibly change something.** Slug is never shown in the UI (only in export filenames).
- Exports = exactly what the canvas shows.

## STATUS — Stage 1 is DONE (built by Claude on claude.ai, 2026-09-26)
The editor lives in `editor/` of this project (Next.js 16 + React 19 + zustand). Read `editor/README.md`.
Built on the a83a844d build, with these changes:
- Removed Google Fonts; fonts are scanned from `studio.config.json` → `fontsDirs` with fontkit
  (`src/lib/server/fonts.ts`), classified arabic / arabic-no-tashkeel / latin, served same-origin
  (`/api/fonts`, `/api/fonts/css`, `/api/fonts/file/[id]`). New `FontPicker` (favorites first, live samples).
- Posts saved as files `data/posts/<id>.json` with debounced autosave (`src/lib/editor/sync.ts`);
  browser storage only keeps view preferences. Exports written to `data/exports/` (never overwritten).
- QA gate (`src/lib/editor/qa.ts`) measures the live DOM: overflow, off-canvas, safe zones per format,
  real text-on-text overlap, missing glyphs (server checks each character against the font), contrast.
  Errors block export (`exportCurrentPost` in `renderPng.ts` is the only export path). QA badge + list.
- FIXED inherited bugs: element x/y are now the CENTER (styles were placed off-canvas before);
  heuristic auto-fit replaced by real DOM measurement; the stacked/side-by-side bayt toggle
  actually renders now; highlight colour separate from accent; selected element no longer hidden in
  exports; editor labels kept out of exports; left panel scrolls; grid format is 1080×1440.
- Styles: `normalizeLayout()` in `src/lib/styles/presets.ts` keeps text in safe zones, right-aligns
  Arabic blocks, uses design font size as the auto-fit maximum. Sample bayt is al-Mutanabbi.
  All 15 styles pass QA (Coral Glossary has 3 low-contrast notes — faithful to the reference).
- `npm run test:click`: 16-step Playwright test operating the UI like a user — 16/16 PASS.

## STATUS — Stage 2 progress (Claude in Cowork, 2026-09-27) — click test 33/33
Done (each with a click-test step):
- Fonts: tatweel no longer required for "Arabic"; favorites = 42 master fonts (`master_fonts_registry.json`); font list no longer widens the inspector.
- Handles: 8 resize handles + rotate knob (`SelectionHandles.tsx`), edge/centre/safe-margin snapping (`lib/editor/snap.ts`), nudge 2px / 20px.
- On-canvas editing: double-click selects the word; toolbar writes markers (bold, accent, highlight, tag, palette colours `{muted|…}`, clear) — `RichEditable.tsx`, `lib/editor/richEdit.ts`, `markers.ts`.
- Profile presets ported from the old social-studio (`lib/styles/profilePresets.ts`): one active look for all posts (`data/profile.json`), per-post override, grid preview, palette edits recolour elements (`lib/styles/recolor.ts`). Fonts a preset can't draw are reverted automatically.
- Highlight bar colour/height/position per element; tashkeel with/without (display only); export 1080 or 2× (2160).
- AI control: `scripts/mcp-server.mjs` (MCP, no deps) + `/api/agent` + SSE bridge (`lib/editor/agent.ts`), `npm run agent`. See `editor/AGENT.md`.
- Taste memory: hide fonts, rules, 👍/👎 with notes (`data/taste.json`, `data/feedback.jsonl`); agents read it via `state` / `taste`.
- Fonts: ⭐ star a font → it goes to the very top of the list (`favoriteFonts`, newest first). Hiding a font (eye icon) also replaces it in every post with the top starred/master Arabic font, and it is swept out of posts on startup and after any style/reset. Agent actions `favorite_font` / `unfavorite_font`. Omar hid Amiri.
- AI chat inside the studio (✦ AI button): `/api/assistant` spawns the Antigravity CLI (`agy -p … --output-format stream-json`, stdin closed) in `data/agy-workspace/` (its `.agents/mcp_config.json` → scripts/mcp-server.mjs). Replies stream to `AssistantPanel`, and the conversation continues via `--conversation`. **Allow** adds `mcp(qabas-studio/*)` to `~/.gemini/antigravity-cli/settings.json`. The click test uses `scripts/agy-stub.mjs`. Real agy has not been run by me (no account here), so verify it on Omar's laptop.
Not done yet: new-post flow (content type → style), content library/import from the Arabic AI's daily posts, new styles from the accounts Omar follows (no people photos, no copying logos/handles/text), add-element polish + "apply font to all", full inspector audit, `.agents` rules/skill for Antigravity.

## STATUS — Stage 3 Scholar Layouts & Precision Port (2026-09-27) — click test 42/42
Done (all 42 steps passing end-to-end):
- Photo Library: integrated `photosDirs` (`templates/`, `static_posts/templates/`), endpoints `/api/photos` and `/api/photos/file/[id]`, image picker grid with transparent cutouts, circular halos (`haloSize` clamped to ≤85%, `haloY` centered), and soft drop shadows.
- 4 Scholar Layouts ported from `static_posts`:
  1. `scholar-portrait` (Layout A): Centered scholar cutout with halo disc, category pill with garnet diamond, source header, centered quote with yellow marker bar, and sand bottom band.
  2. `scholar-side` (Layout B): Left-aligned quote and translation column with right-side scholar bust portrait.
  3. `scholar-podcast` (Layout C): Circular podcast halo cutout with prominent headline verse and speaker card.
  4. `scholar-card` (Layout D): Compact avatar card with framed citation, diamond hairlines, and author title.
- 50 Scholar Quotes Pipeline: `content/quotes/al-tarefe.json` and `content/scholars.json` integrated with search, category filtering, and review status persistence (✅ / ⚠️ / ❌) in `data/quotes_review.json`. "Use" button auto-maps quotes to scholar layout roles.
- Typography & Anti-Collision: Amiri fully eradicated; boxed element contrast fallbacks resolved; geometric safe margins (≥50px) and vertical separation rules enforced in `data/taste.json` and `scripts/mcp-server.mjs`.
- 6 Showcase Book Introduction Posts rendered with Playwright to `exports/showcase_previews/`.

## Stage 2 — editing experience (original plan)
1. Selection handles: resize/rotate with the mouse (use Moveable or similar, installed locally).
2. Rich in-place editing: double-click to edit on canvas; select part of a text → floating mini
   toolbar (bold / accent / highlight / tag / palette colors / clear) writing the inline markers.
3. Add-element toolbar polish; layers panel check; "Apply font to all similar elements".
4. New-post flow: content type (Poetry, Quote, Word explanation, Story, Question, Carousel cover,
   Image post) → style thumbnails → editor.
5. Styles vs references: compare each of the 15 styles with Omar's 17 reference images
   (`social-studio/references/inspiration/`) and polish spacing/typography. Never copy others'
   logos, handles, text or illustrations.
6. Profile presets: one active preset (palette + fonts + texture) for all posts, per-post override;
   grid preview of the profile.
7. Inspector audit: every control must visibly change something (remove dead ones). Extend the
   click-test to cover every new control.

## Rules for you
- Arabic text is ALWAYS laid out by the browser DOM (`dir="rtl"`, `lang="ar"`, line-height ≥ 1.6). Never draw Arabic with canvas `fillText` or PIL.
- Commit to git before starting and after each working step (init a repo in `social-studio/` if none exists). Never `rm` Omar's files; move anything obsolete to `_to_delete/`.
- **Test like a user**: use Playwright to open the running app and click, drag, type, select text. For every control, take before/after screenshots and assert the canvas pixels AND the saved JSON changed. A control that changes nothing = FAIL. Look at the screenshots yourself.
- Report honestly: Done / Partly done / Not done per item, with screenshots. Never claim success without proof.
- Keep it simple to run: `npm install` once, then `npm run studio` starts it and opens the browser.

## After the build
Write `.agents/rules/social-studio.md` (short) and `.agents/skills/social-studio/SKILL.md` for the Antigravity agent: how to run the editor, where posts/styles/presets/fonts live, how to create posts by writing post JSON + rendering, and that it must never modify the editor's source code.


## STATUS — Stage 4 Poetry designs port (Claude Code, 2026-09-28) — click test 44/44
Brief: `media_and_design_studio/3_poetry_and_reflections/PROMPT-poetry-designs-port.md`.
- Part 1 DONE — style `night-archive` ("الأرشيف الليلي"), numbers from `render_qabas_launch_pack.py`.
  New: image **Blur** / **Darken** settings (`blur`, `darken`, `darkenColor`), text `shadow`, roles
  (background, frame, brand, counter-label, location-label, poet, theme, seal-caption), DejaVu Sans / Mono
  (open licence) in `editor/fonts/`, background photo `editor/templates/backgrounds/poetry_bg_scholar_study.jpg`
  (photo id alias `study-night`). Not matched: the 2% film grain (the full-bleed photo covers the texture layer).
- Part 2 DONE — format `avatar` "Profile picture / صورة الحساب" (1080×1080), dashed circle guide
  (`data-editor-only`, never exported), QA warning when text leaves the circle, 5 styles `avatar-*` made by
  one factory (`AVATAR_VARIANTS` in presets.ts) — chose 5 small styles over profile looks because profile looks
  recolour every post. Format buttons now have `data-testid="format-<id>"`.
- Part 3 NOT STARTED — carousel articles (`seriesId`, "Add slide", `[ NN / TT ]` counters, export carousel).
  Sources still in place: `render_qabas_story_carousel.py`, `render_qabas_biocomputing_unified.py`, `social-studio/render_qabas_intro.py`.
- Moved (not deleted) to `3_poetry_and_reflections/_to_delete/ported-to-qabas-studio-2026-09-28/`: the launch-pack and
  avatar generator scripts and the old avatar PNGs (README there says how to undo).
- Still needed by the studio, do not move: `social-studio/brand/fonts` (listed in `studio.config.json` fontsDirs).
- The studio now runs in dev mode (`npm run studio`); the old `next start` production server did not pick up code changes.

## STATUS — Stage 5 Taking the good parts of GLM's design-brain build (2026-09-28) — click test 45/45
Source: `workspace-a83a844d-…(2).tar` (GLM/Z.ai's own copy of the editor). Review: measuring code good, its design score unreliable;
rule breaks: 6 API routes use GLM's z-ai key, Google Fonts, a git-push endpoint that takes a GitHub token — none of that is imported.
- DONE #1 — `src/lib/editor/layoutReport.ts` (+ `bgPixels.ts`): agent action `layout_report` / MCP `studio_layout_report`.
  Fixed vs GLM: ink boxes, live font size, contrast against pixels sampled from a text-less render, decorative photos/frames
  excluded, empty space = union on a 4px grid, studio safe zones.
- QA now samples the background on posts with a photo; contrast < 1.5:1 = error (blocks export). It caught Night Archive
  recoloured to dark ink by the active profile look "Warm Paper & Ink" (fix for the user: Look → style colours).
- NEXT (proposed, in order): #2 design rules from `design-grammar.json` checked one by one against Omar's real posts;
  #3 carousel (their SlidesPanel as a reference); #4 one undo per AI batch; #5 MediaPipe background removal; #6 research cards.
- DONE (2026-09-28) content library (`src/lib/content/*`, `ContentPanel.tsx`, `/api/content`, data in `data/content/`):
  paste the content AI's reply → checked → "Make post" fills the suggested style (all 11 content styles have role
  slots; unused slots hidden; sample scholar photos hidden). Photo styles + avatars `keepsOwnLook`. Agent actions
  content_import / content_list / content_make_post / content_caption. Test fixture `scripts/fixtures/content-sample.md`.
  Tests now run with `CHROME_PATH=/usr/bin/google-chrome` (the Playwright browser cache was wiped on 2026-09-28).
- DONE (2026-09-28) Telegram bot: `npm run telegram` (`scripts/telegram-bot.mjs` + `telegram-core.mjs`). Send a bayt → PNG file back.
  Token + allowed ids in `editor/.env.local` (git-ignored, written by Omar only). Opens a hidden studio page if none is open.
  Tested end to end against a stand-in Telegram server (`TELEGRAM_API_BASE`), click test 51/51.
- DONE (2026-09-28) second pass on GLM's build (its content database + night-1 work):
  content importer reads GLM's day-object JSON and CSV; style rotation per day / no repeat within a day; "Another style";
  "Make every post of day"; 4 measured design rules as QA notes + truth-table test; Arabic never letter-spaced;
  QA 'checking' state; agent bridge ack/proceed (frozen tabs skipped, busy tabs kept); lazy memoized previews
  (Posts 9 s → 0.3 s with 268 posts); click test cleans up its own posts. Click test 55/55.
  Omar's content database (46 days, 230 posts) imported into data/content/library.json — needs his review.

## STATUS — Stage 6 Moving around the studio (2026-09-28) — click test 60/60
- Switching style keeps your words (`lib/editor/carryText.ts`): main text, poet, theme/heading/body/meta move into the
  new layout; sample-only slots and sample scholar photos hidden; untouched posts show the new sample.
- Style picker: search (EN/AR), chips (Poetry, Quote, Word, Question, With photo, Dark, Carousel, Profile picture),
  2-column lazy grid whose previews show YOUR text. Posts panel: grid, newest first, search, PageUp/PageDown.
- Canvas: backdrops (frames, empty panels, full-page photos) let clicks through; Ctrl+click walks down the layers.
- Top bar fits at 1280/1440/1920 (icon formats, compact Add). Ctrl+K quick switcher (`CommandPalette.tsx`).
- Agent bridge: pages register with ids; commands go to the named page / last-focused tab; the Telegram bot talks only
  to its own hidden page (`?agentTab=bot&page=…`). Post id = file name (book.json duplicate fixed).
- Click test restores Omar's profile look at the end (also on crash) and moves its posts to data/_to_delete/.
- Known: Next dev "1 Issue" badge = an occasional 404 console error I could not reproduce yet.
