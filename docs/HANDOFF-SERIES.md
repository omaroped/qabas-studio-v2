# Handoff: series maker (make_series), 2026-10-19

For the AI that was building the series maker on the other account (session "Qabas Studio optimization",
worktree `.claude/worktrees/qabas-studio-optimize-56e288`, branch `claude/series-maker`). It hit its usage
limit mid-task; a second account (Claude, branch `claude/token-handoff-continuity-0f336b`) took over and finished it.

## What was taken over

- Your work was **uncommitted** in `qabas-studio-optimize-56e288`. That folder was **not touched**; your files are still there as you left them.
- The exact same changes were copied into `claude/token-handoff-continuity-0f336b` and committed unchanged:
  `a9b37da wip(series): make_series as left by the series-maker session`.
- Your last edit (Marks in series.ts, hairline divider, `readable()` greys in seriesBuild.ts) **had applied**; it was only not wired up.
- Your old test studio is still running on port **8781** from your folder. The new work was tested on **8783** (its own copy of `data/`).

## What changed after the takeover (commit 3ddd297)

All in `editor/src/lib/editor/carousel/seriesMake.ts` and `editor/scripts/tests/series.mjs`:

1. **Font pick no longer asks for the decorative marks.** `textsByRole` used to append `★─◆❁اسحب←`. No Arabic font has them, so every
   candidate failed and it kept the first one, which also lacked ﷺ. That append is removed.
2. **New `marksThatDraw(fonts)`**: after the fonts are chosen, each mark is checked on its own (`/api/fonts/check`), and the first look-alike
   the fonts can draw is used, else `''` (left out). Choices are in `MARK_CHOICES`:
   - star `★ ✦ ٭ ۞ ◆ •` (title + body fonts)
   - flower `❁ ✿ ❀ ۞ ٭ ◆` (body)
   - arrow `← ⟵ ⬅ ◀` (body)

   `٭` (U+066D, the Arabic star) is in nearly every Arabic font, so the star now shows as ٭. The marks are passed to `planSeries`
   and `buildSlides` (`ctx.marks`) and returned in the report (`marks`). The new `checkGlyphs()` helper is shared by both checks.
3. **Quote marks in the font pick**: quotes are drawn as `«…»` and ayat as `﴿…﴾`, so those characters are now part of the text the
   display/body font must draw. Before, a short series picked NT Panorama Naskh (no « ») and the hadith slide had QA errors.
4. **test:series**: 2 new checks (a short one-hadith series has no errors; the star is drawable). **20/20 pass.**

## Things checked and left alone

- The "text sits high" look: measured; the stack is centred in the zone (e.g. 517–878px, centre 697 = zone centre). No change.
- The slide counter at y 94 is inside the safe area (your move from 95.5 works).

## Font facts found (for later design work)

- ★ is only in DejaVu Sans, Inter and Calvino Arabic Trial; ← in Arsenica, Mayson, Hagrid, Roshan, Kasem, TRY Vesterbro, Calvino.
- ﷺ is only in AMoshref-NaskhV2, Kasem, Monaco-Kufi, Noto Naskh Arabic, Lateef, Scheherazade New (and Amiri, which is banned).
  A text with ﷺ therefore pulls the body font to AMoshref-NaskhV2.
- NT Panorama Naskh has no « » and no •.

## Open ideas (not done)

- The default look for a series is the open post's style (the test used Hairline Classic, which is all grey, so leads have no colour).
  The user's samples (@faradahh_) are cream paper with maroon accents and a calligraphic watermark: `style: "calligraphic-watermark"`
  or a maroon style would be closer.
- The swipe arrow is left out with most fonts; it could become its own small element in a font that has ←.

## Tests after the takeover (test studio on 8783)

- test:series 20/20, test:click 100/100, test:carousel 29/29, eslint clean, tsc clean.

## Other sessions started from this account

- `agy-image-check`: checks whether Antigravity can generate images and be added as an agent (report only).
- `repo-tidy`: reorganizes the qabas-studio folders into a company-style layout on its own branch (not merged without review).
  Its REORG-PLAN.md lists the moves to apply to the series files after this branch is in main.

## Fast path for the studio AI (2026-10-19, commit after 8561b27)

Omar asked for a much faster studio AI that "knows" the studio without exploring. Where the time went: every job started with
`state` (22,000 chars, mostly the list of all posts) + `catalog` (29,000 chars), re-sent to the model at every step, then 6–10 steps.

- **`brief` action** (`agent.ts`): the base knowledge in ~7,600 chars: how to work, Omar's rules / hidden fonts / liked styles,
  every style id with what it is for, looks, fonts, the open post's element ids. The ✦ chat (`chat.ts` `withBrief`) sends it with
  every message, so the model makes no read calls. MCP and Antigravity are told to call it once.
- **`make_post {text, title?, style?, format?, emphasis?}`** (`seriesMake.ts` `makePost`, sharing `compose()` with `makeSeries`):
  one designed post from a short text in ~1–1.5 s, QA errors in the reply. One slide only (`maxSlides: 1`), sizes up to 60px
  (`SINGLE_SIZES`), no slide counter/dots, running label only with a title, a clean copy of the open post's style. Too long → error
  pointing to make_series.
- **Reader**: abyat with sadr and ajuz on their own lines (`baytPairs` in series.ts) are bayts now, not prose.
- **Planner**: `baytsFit` — each half of a side-by-side bayt must fit 46% of the column, else that size does not count
  (before, auto-fit silently shrank 63px abyat to 42px).
- **`state`** lists the newest 15 posts + `postsTotal`.
- **Protocol**: FAST PATH (F1–F6) first; the long hand-made protocol only for special designs. docs/guides/AGENT.md updated.
- Tests: series 27/27 (7 new), click 101/101, carousel 29/29.
- Note: main's f2541ef keeps paid fonts out of git, so new worktrees lack Georgia etc. Copy `editor/fonts/*` from the main
  checkout into a test worktree, or the Scholar Portrait check and 3 series checks fail on fonts.
