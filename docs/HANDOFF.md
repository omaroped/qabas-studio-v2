# HANDOFF — Qabas Social Studio (Arabic poetry post editor)

You are continuing a project planned in a long conversation with Claude on claude.ai. Read this whole file before doing anything. It is the complete brief.

## ▶ NEXT AI — START HERE (written 2026-10-18 by Claude in Cowork; Omar is switching accounts)
Read this section, then the Stage 7–10 notes at the bottom, then the rest.

**Where everything is (Omar's laptop "omen", Linux):**
- Project root: `/home/omar/Desktop/programming/Daily activities/qabas-studio/` → `editor/` = the app (Next.js 16 Turbopack, React 19, zustand). `docs/HANDOFF.md` (this), `docs/plans/TASKS.md`, `docs/plans/UPGRADE-PLAN.md`.
- Source backup copy (no node_modules/data): `qabas-studio/backups/qabas-studio-source-2026-10-18.zip`.
- Data (Omar's real posts, exports, taste): `editor/data/` (posts/*.json, exports/*.png). Config: `editor/studio.config.json` (font + photo folders). Never delete his files; move to `_to_delete/`.
- Run: `cd editor && npm run studio` (dev, slow) or **`npm run build && npm start`** (fast, use this; rebuild after code changes) → http://localhost:8765. Tests: `npm run test:click` (must stay green, currently **64/64**), `npm run typecheck`.
- AI chat inside the studio = Antigravity CLI `agy` spawned by `src/app/api/assistant/route.ts`, tools via `scripts/servers/mcp-server.mjs` → `/api/agent` → open tab. Telegram bot: `npm run telegram` (needs the studio running).

**Omar's standing rules:** prove everything by using the app like he does (click/type/drag + screenshots); never say "done" without proof; smallest change that fixes the problem; don't rewrite what works; commit after each working step; add a click-test step per feature; be direct and short (he dislikes long talk and slowness). Never ask for / handle his passwords, tokens, API keys; never read `qab_asa_session.json`. Amiri font is hidden (he dislikes it). His paid/trial fonts must never be published.

**Latest decisions & fixes (2026-10-14…15):** "Export anyway" button for a person in the Render panel (AI/bot stay blocked by QA); "Decoration mark" role (`ornament`) = no contrast check, may overlap text; canvas root `isolation:isolate` so elements sent to the back (negative z-index) are no longer missing from exported PNGs; texture cache + 270px tiled grain (big speed-up). Uncommitted in git until Omar runs: `git add -A && git commit -m "Export anyway, ornament role, send-to-back export fix, perf"`.

**PUBLIC WEB EDITION — built 2026-10-18, see Stage 11 at the bottom and `docs/guides/DEPLOY.md`. Not deployed yet (Omar deploys himself).** Original request: turn Qabas Studio into a public website product "like Canva/Photoshop that anyone can use", deployed for **free**. Steps he wants: (1) a plan first, (2) study the other AI's workspace `/home/omar/Downloads/workspace-a83a844d-c8f9-4826-8b8e-ca18ba756916 (3).tar` (86 MB, newest version of a workspace he has sent before) and adopt its best *real* ideas, (3) fix every error / rough edge, faster AI, nothing fake, (4) deploy.
- Hosting verdict (checked 2026-10-18): **Cloudflare Pages** — free plan has unlimited static bandwidth, commercial use allowed, 500 builds/month, 20,000 files, 25 MiB/file; Workers/Pages Functions free = 100k requests/day, 10 ms CPU each. Vercel Hobby is free but "for personal, non-commercial use" with 100 GB/month bandwidth — avoid for a public product.
- What must change for the public edition (the local studio keeps working as is): 14 server files use `fs`/`child_process` → replace with browser storage (IndexedDB) for posts/taste, export = download only, photos = user uploads, fonts = **open-licence only** (bundle e.g. OFL Arabic fonts; never his paid fonts or Georgia), no `agy`/MCP/Telegram on the public site (the Telegram bot needs a long-running process + headless browser → stays on the laptop). Build as a static export (`next build` with `output: 'export'`) to Cloudflare Pages. AI on the public site would need a paid API or bring-your-own-key — ask Omar before adding any.
- Known open items: QA re-renders the canvas ~0.8–1.2 s after each edit on photo styles (throttle it); carousel feature (seriesId, `[ NN / TT ]`, export carousel); the in-studio AI used `view_file` 21× in one reply (2.4M tokens) although its preamble forbids file reads — tighten agy's allowed tools.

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
- Posts saved as files `data/posts/<id>.json` with debounced autosave (`src/lib/editor/persistence/sync.ts`);
  browser storage only keeps view preferences. Exports written to `data/exports/` (never overwritten).
- QA gate (`src/lib/editor/quality/qa.ts`) measures the live DOM: overflow, off-canvas, safe zones per format,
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
- Handles: 8 resize handles + rotate knob (`SelectionHandles.tsx`), edge/centre/safe-margin snapping (`lib/editor/canvas/snap.ts`), nudge 2px / 20px.
- On-canvas editing: double-click selects the word; toolbar writes markers (bold, accent, highlight, tag, palette colours `{muted|…}`, clear) — `RichEditable.tsx`, `lib/editor/text/richEdit.ts`, `markers.ts`.
- Profile presets ported from the old social-studio (`lib/styles/profilePresets.ts`): one active look for all posts (`data/profile.json`), per-post override, grid preview, palette edits recolour elements (`lib/styles/recolor.ts`). Fonts a preset can't draw are reverted automatically.
- Highlight bar colour/height/position per element; tashkeel with/without (display only); export 1080 or 2× (2160).
- AI control: `scripts/servers/mcp-server.mjs` (MCP, no deps) + `/api/agent` + SSE bridge (`lib/editor/agent/agent.ts`), `npm run agent`. See `docs/guides/AGENT.md`.
- Taste memory: hide fonts, rules, 👍/👎 with notes (`data/taste.json`, `data/feedback.jsonl`); agents read it via `state` / `taste`.
- Fonts: ⭐ star a font → it goes to the very top of the list (`favoriteFonts`, newest first). Hiding a font (eye icon) also replaces it in every post with the top starred/master Arabic font, and it is swept out of posts on startup and after any style/reset. Agent actions `favorite_font` / `unfavorite_font`. Omar hid Amiri.
- AI chat inside the studio (✦ AI button): `/api/assistant` spawns the Antigravity CLI (`agy -p … --output-format stream-json`, stdin closed) in `data/agy-workspace/` (its `.agents/mcp_config.json` → scripts/servers/mcp-server.mjs). Replies stream to `AssistantPanel`, and the conversation continues via `--conversation`. **Allow** adds `mcp(qabas-studio/*)` to `~/.gemini/antigravity-cli/settings.json`. The click test uses `scripts/tests/stubs/agy-stub.mjs`. Real agy has not been run by me (no account here), so verify it on Omar's laptop.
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
- Typography & Anti-Collision: Amiri fully eradicated; boxed element contrast fallbacks resolved; geometric safe margins (≥50px) and vertical separation rules enforced in `data/taste.json` and `scripts/servers/mcp-server.mjs`.
- 6 Showcase Book Introduction Posts rendered with Playwright to `docs/showcase/showcase_previews/`.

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
- DONE #1 — `src/lib/editor/quality/layoutReport.ts` (+ `bgPixels.ts`): agent action `layout_report` / MCP `studio_layout_report`.
  Fixed vs GLM: ink boxes, live font size, contrast against pixels sampled from a text-less render, decorative photos/frames
  excluded, empty space = union on a 4px grid, studio safe zones.
- QA now samples the background on posts with a photo; contrast < 1.5:1 = error (blocks export). It caught Night Archive
  recoloured to dark ink by the active profile look "Warm Paper & Ink" (fix for the user: Look → style colours).
- NEXT (proposed, in order): #2 design rules from `design-grammar.json` checked one by one against Omar's real posts;
  #3 carousel (their SlidesPanel as a reference); #4 one undo per AI batch; #5 MediaPipe background removal; #6 research cards.
- DONE (2026-09-28) content library (`src/lib/content/*`, `ContentPanel.tsx`, `/api/content`, data in `data/content/`):
  paste the content AI's reply → checked → "Make post" fills the suggested style (all 11 content styles have role
  slots; unused slots hidden; sample scholar photos hidden). Photo styles + avatars `keepsOwnLook`. Agent actions
  content_import / content_list / content_make_post / content_caption. Test fixture `scripts/tests/fixtures/content-sample.md`.
  Tests now run with `CHROME_PATH=/usr/bin/google-chrome` (the Playwright browser cache was wiped on 2026-09-28).
- DONE (2026-09-28) Telegram bot: `npm run telegram` (`scripts/servers/telegram-bot.mjs` + `telegram-core.mjs`). Send a bayt → PNG file back.
  Token + allowed ids in `editor/.env.local` (git-ignored, written by Omar only). Opens a hidden studio page if none is open.
  Tested end to end against a stand-in Telegram server (`TELEGRAM_API_BASE`), click test 51/51.
- DONE (2026-09-28) second pass on GLM's build (its content database + night-1 work):
  content importer reads GLM's day-object JSON and CSV; style rotation per day / no repeat within a day; "Another style";
  "Make every post of day"; 4 measured design rules as QA notes + truth-table test; Arabic never letter-spaced;
  QA 'checking' state; agent bridge ack/proceed (frozen tabs skipped, busy tabs kept); lazy memoized previews
  (Posts 9 s → 0.3 s with 268 posts); click test cleans up its own posts. Click test 55/55.
  Omar's content database (46 days, 230 posts) imported into data/content/library.json — needs his review.

## STATUS — Stage 6 Moving around the studio (2026-09-28) — click test 60/60
- Switching style keeps your words (`lib/editor/text/carryText.ts`): main text, poet, theme/heading/body/meta move into the
  new layout; sample-only slots and sample scholar photos hidden; untouched posts show the new sample.
- Style picker: search (EN/AR), chips (Poetry, Quote, Word, Question, With photo, Dark, Carousel, Profile picture),
  2-column lazy grid whose previews show YOUR text. Posts panel: grid, newest first, search, PageUp/PageDown.
- Canvas: backdrops (frames, empty panels, full-page photos) let clicks through; Ctrl+click walks down the layers.
- Top bar fits at 1280/1440/1920 (icon formats, compact Add). Ctrl+K quick switcher (`CommandPalette.tsx`).
- Agent bridge: pages register with ids; commands go to the named page / last-focused tab; the Telegram bot talks only
  to its own hidden page (`?agentTab=bot&page=…`). Post id = file name (book.json duplicate fixed).
- Click test restores Omar's profile look at the end (also on crash) and moves its posts to data/_to_delete/.
- Known: Next dev "1 Issue" badge = an occasional 404 console error I could not reproduce yet.

## STATUS — Stage 7 Night Archive · Paper (Claude in Cowork, 2026-10-03)
- NEW style `night-archive-paper` ("الأرشيف الليلي · ورقي") — the light version of the launch pack on cream paper
  (paper #F4EEE2, ink #1C1A17, garnet #8E1B1B). Same frame / label / seal geometry as `night-archive`; garnet corner ticks,
  « » marks, garnet diamond, "QABAS ◆ قَبَس" top-right, "poet • diwan" bottom-right. Searchable as "night" / "الأرشيف", in the Poetry chip.
- « » are two separate `ornament` labels placed OUTSIDE the bayt box (x 12.5% / 87.5%): "NT Panorama Naskh" has no guillemets, so QA
  would block the export if they were inside the bayt text. Auto-fit keeps any bayt inside its 68% box, so they never collide.
- The dark Night Archive and "Illustrated Insight" (MIRACLES OF CREATION · 03 cover) were already in the studio (Stage 4); the
  portrait/glitch collage of that cover is still an empty image slot — drop the photo in.
- Test step added (click-test.mjs): apply Night Archive · Paper → cream paper, no photo, words carried over, QA 0 errors, saved with
  styleId. Style-search step now expects 2 results for الأرشيف.
- Not done: carousel Part 3 (`seriesId`, Add slide, counters, Export carousel).

## Stage 8 — Performance fix (texture cache + tiled grain)
- `textures.ts`: `textureDataUrl()` + `textureBackgroundSize()`. The four grain textures (cotton-paper, stone-paper, fine-dark-grain, stucco-plaster) are now built once as a 270px tile and repeated, instead of one full-canvas SVG filter (much cheaper to paint).
- `Canvas.tsx`: texture data-URL is memoised (`useMemo`) — no longer rebuilt on every render/drag/keystroke. `StaticCanvas.tsx` uses the same helper so export matches the editor.
- Result (production build, Night Archive, drag): p95 frame 16.8 ms, 1 slow frame. Grain look unchanged (see grain-before-after.png).
- `npm run test:click` 61/61.
- Biggest remaining lag cause is dev mode (`next dev`). For smooth editing run `npm run build && npm start`.
- Not done: QA background render after each edit on photo styles still blocks ~0.8–1.2 s.

## Stage 9 — The checker no longer traps you
- Render panel: when QA blocks an export, an **Export anyway** button appears under the main button (a person only). The AI chat, MCP agents and the Telegram bot still get a hard stop (`exportCurrentPost({ force })`, only the panel passes it).
- New **Decoration mark** role (`ornament`) in the Role list: skips the contrast check and may overlap text (◆, a ق monogram). `qa.ts` skips overlap pairs that include an ornament.
- Why: Omar's mint ق (a bayt-type element on cream paper) raised "can hardly be seen (1.3:1)" + "◆ overlaps ق" and blocked a design he likes.
- Click-test: 63/63 (two new steps reproduce exactly those two errors).

## Stage 10 — Elements sent to the back were missing from the exported PNG
- Cause: "send to back" gives an element a negative layer (z-index −1, −2…). The export removes the canvas scale transform, which was the only thing making the canvas its own stacking context, so negative layers fell behind the paper and vanished from the PNG (they still showed in the editor). Found in Omar's post af31cbbb: logo z −2 and photo z −3.
- Fix: `isolation: 'isolate'` on the canvas root (Canvas.tsx). Proof: export had 0 logo/photo pixels before, 15876/10011 after. New click-test step "Send to back" counts those pixels in the exported PNG.
- Render panel: "Export anyway" now shows whenever QA has errors (also when the top-bar Export button was the one that hit the block).
- Click-test: 64/64.

## Stage 11 — Public web edition (2026-10-18, branch `claude/qabas-studio-optimize-56e288`)
**Decision: one codebase, two builds** (Omar asked; features stay in both). `npm run build && npm start` = laptop studio, unchanged. `npm run build:web` = static site in `editor/out/` for Cloudflare Pages / Vercel. How to deploy: `docs/guides/DEPLOY.md`.
- How the web build works: `NEXT_PUBLIC_QABAS_HOSTED=1` → `output:'export'`, `pageExtensions:['tsx']` (drops every `route.ts`). `src/lib/hosted/browserApi.ts` wraps `fetch` and answers `/api/*` from IndexedDB (`src/lib/hosted/idb.ts`) with the same rules as the server (If-Match revisions, tombstones, trash). `scripts/tools/build-web.mjs` copies only fonts/photos allowed by `hosted.config.json` and writes `out/fonts/fonts.css`, `out/hosted/{fonts,coverage,photos}.json`. Font aliases swap commercial fonts for open-licence ones on the web.
- AI assistant, both editions: gear button in the chat → `AiSettings.tsx`. Providers: OpenRouter (default; "Show free models" lists free tool-capable models), Anthropic (direct browser call), Ollama (local), any OpenAI-compatible server, and agy (laptop only). Loop in `src/lib/ai/chat.ts`, same six tools as the MCP server, run through `runAgentAction` in `agent.ts`. Keys stay in the visitor's browser (`localStorage` key `qabas-ai`). The click test keeps the agy path via its stub.
- From the other AI's work, adopted: posts **backup/restore** (Posts panel, `src/lib/editor/persistence/backup.ts`, store `importPosts` gives a fresh id on clash), crash screen `src/app/error.tsx`, web-only notice bar (`BrowserNotice.tsx`: "saved in this browser only" + offline warning), image upload downscale to 2160px (`imageUpload.ts`), SEO/social metadata + `manifest.webmanifest`, security headers (`public/_headers`, `vercel.json`).
- Hidden on the web: Quotes panel, font rescan, agent bridge, Telegram.
- Proof: web build in browser — post created, edits survive reload, PNG export, backup → restore (1→2 posts, survives reload), bad file refused, AI settings lists 15 free OpenRouter models. Laptop `npm run test:click` **64/64**.
- Test note: the worktree needs `editor/data/user_favorite_fonts.json` (personal, git-ignored) or the two font-star tests fail; copy it from the main checkout.
- NOT verified: a real AI chat with a key (needs Omar's own key, entered by him). Not deployed.
- Omar must decide before going public: commercial fonts stay off the web until licences are confirmed; the 33 scholar photos are in git, so keep the GitHub repo private or move them out.

## Stage 12 — v2 Phase 1 merged: precise controls, touch, text power (2026-10-18)
Plan: `docs/plans/ROADMAP-V2.md`. Three tracks built in parallel worktrees, all merged into `main`.
- **Track A, precise controls** (`src/components/editor/controls/*`, `Inspector.tsx`, `FontPicker.tsx`): drag a number's label to change it (Shift ×10, Alt ÷10, arrows, wheel; one undo step per drag), colour picker (post colours, last 12 recent colours saved, hex, opacity, eyedropper, contrast hint), font picker ↑/↓ live trial with Enter keeps / Escape restores and recent fonts, inspector sections remember open/closed, S/M/L/XL sizes. Test: `npm run test:track-a`.
- **Track B, touch and phone** (`Canvas.tsx`, `SelectionHandles.tsx`, `MobileBar.tsx`, `BottomSheet.tsx`, `gaps.ts`, `touchUi.ts`): pinch/wheel zoom, big touch handles + rotate handle, double-tap edits text, long-press menu, snapping with distance labels (Alt turns it off), phone bottom bar with sheets. Test: `npm run test:track-b`.
- **Track C, text and design power** (`TextEffectsSection.tsx`, `Arrange.tsx`, `LayersPanel.tsx`, `agentActions.ts`): tashkeel colour (derived COLR font; woff/woff2 fonts can't be recoloured), outline, shadow, arc text; Shift+click multi-select, align ×6, distribute ×2; copy/paste style Ctrl+Alt+C/V; Layers drag/rename/lock/hide; AI actions for all of it. Test: `npm run test:track-c`.
- Proof after the final merge, studio on 8765: click 64/64, track-a 20/20, track-b 23/23 (one 22/23 on the first run against a cold server, then 4 clean runs), track-c 23/23; tsc + eslint clean; `build:web` ok; scrub, one-step undo and colour picker checked by hand in the web edition.
- Left over: box-select (drag a rectangle) needs a hook in `Canvas.tsx`; Layers row hover buttons are invisible but still clickable; the inspector is hidden at phone width, so Track A's controls reach phones only through Track B's bottom sheets.
- Next: ROADMAP-V2 Phase 2.

## Stage 13 — Open problems fixed (2026-10-18)
A sweep for errors and loose ends left after Phase 1. Test for all of it: `npm run test:fixes` (18 checks, desktop + 375×812 touch phone).
- **Studio stuck on "Loading studio…"**: `npm run build:web` replaced the `.next` folder of a running studio. The laptop studio now builds into `.next-studio` (`next.config.ts`), the web edition keeps `.next` → `out/`. After pulling this, run `npm run build` once before `npm start`.
- **No silent errors**: every empty `catch {}` / `.catch(() => {})` now logs what failed (store, sync, agent, qa, AssistantPanel, quotes route, studio.mjs, telegram-bot.mjs). `tsconfig.tsbuildinfo` is no longer tracked.
- **Box-select** (`lib/editor/canvas/marquee.ts`, `Canvas.tsx`): drag with the mouse from empty paper or the grey workspace to select every element the box touches; Shift adds; a backdrop that covers the whole box is skipped; the front-most pick is primary. A plain click on the grey workspace now clears the selection too. Events from portals (the text style toolbar) are no longer treated as empty space — before, a double-click on the toolbar could trigger "fit" and a drag on it could start a pan.
- **Layers rows**: Forward / Backward / Duplicate / Delete take no room and cannot be clicked until the row is hovered, focused or selected, so names show in full.
- **iPhone keyboard on double-tap** (`touchUi.ts` `openKeyboardNow`): a hidden 16px textarea is focused inside the tap itself (iOS only opens the keyboard from a user gesture), then the text editor takes the focus.
- **Phone Colour sheet**: Text / Tashkeel colour tabs, "Same as text", post colours, the full colour picker and recent colours.
- **Phone More menu**: the six Format buttons sat beside their label and wrapped at 375px; now the label is on top and the buttons fill one even row.
- Proof, worktree studio on 8765: fixes 18/18, click 64/64, track-a 20/20, track-b 23/23, track-c 23/23; tsc + eslint clean; `build:web` ok while the studio kept serving. Screenshots: `editor/data/test-shots/fixes/`.
- Still open: woff/woff2 fonts can't take a tashkeel colour (needs a font converter); the QA background render blocks ~1 s on photo styles; Carousel Part 3; Telegram on other ports and a real AI-key chat test need Omar.

## Stage 14 — QA background check no longer stutters on photo styles (2026-10-18)
- **What blocked**: the QA contrast check renders the post without its text (`lib/editor/canvas/bgPixels.ts`, html-to-image) to read the pixels behind each text. That render was a 5.2 MB SVG: 1.4 MB of embedded fonts (never drawn: the text is left out) + the photo as a 3 MB base64 PNG. Chrome parses and draws it in one main-thread task: 154–162 ms per edit here, ~870 ms with the CPU slowed 4× (Performance trace on `scholar-portrait`).
- **Fix** (`bgPixels.ts` only, same function for QA and the layout report):
  - Fonts are embedded only for letters still drawn outside the text nodes (the seal's «ق» in night-archive); most posts embed none.
  - Photos bigger than 100 KB of base64 are swapped, in this SVG only, for a copy at most 2× the render size (made with `createImageBitmap` + `OffscreenCanvas`, cached). html-to-image keeps its own full-size copy, so the PNG export is unchanged.
  - The steps (render, swap, draw) yield to the browser between them, so each is its own short task.
- **Result**: after an edit on `scholar-portrait`, no long task over 50 ms (4 edits in a row); the SVG is 1.65 MB.
- **Same QA**: all 12 photo styles × feed / story / square (36 posts), old build vs new: identical QA messages and severities. Fonts part: pixel-identical. Photo copy: background pixels differ by 0.03–1.8 of 255 on average (resampling), which moves no QA result.
- Proof, worktree studio on 8766 (stopping the 8765 studio was blocked by a permission check; data from a copy of `editor/data`): fixes 18/18, track-a 20/20, track-b 23/23, track-c 23/23, click 62/64; tsc + eslint clean.
- The 2 click failures (⭐ star a font, 🚫 hide a font) are not from this change: the old code fails the same two on the same data copy (62/64 both ways). Not looked into further. The Telegram check needs `PORT=8766` set as well as `STUDIO_URL` when the studio is not on 8765.
