# Qabas Studio upgrade — 29 September 2026

Scope: upgrade Qabas Studio; review DeepWire without changing it. Preserve Arabic DOM shaping, existing designs, local fonts, user files, and the single QA-gated export path.

## Findings and implementation order

1. **Protect work.** Autosave forgets failed writes, permits concurrent writes to the same post, and can resurrect deleted posts. Startup has no recovery screen. Add a serialized retry queue, explicit conflict handling between tabs, validation at the disk boundary, recovery download, and startup retry.
2. **Make the workspace adaptable.** Fixed 260px + 288px panels consume small viewports. Add responsive, separately selectable panels, a usable narrow toolbar, stronger focus/contrast and localized status messages. Keep the established quiet paper-and-ink identity.
3. **Reduce wasted work.** Avoid full-post serialization during canvas renders, skip no-op edits, remove duplicate drag writes, bound expensive background checks, and defer optional panels/render libraries.
4. **Make automation reviewable.** Serialize agent commands, validate unsafe arguments, group a successful editing batch into one undo step per changed post, and report partial batch failure accurately.
5. **Make exports trustworthy.** Report failed disk writes accurately, avoid filename collisions, and refuse an export if the document changes during its asynchronous capture.
6. **Verify and document.** Run type checking, fix existing lint failures without suppressing their rules, exercise original workflows and new failure cases in isolated data, inspect desktop/mobile and Arabic/English screenshots, run a production build, and deliver a change-by-change report with limitations and a further roadmap.

## Evidence rules

- Baseline: TypeScript passes; lint has 10 errors and 8 warnings.
- Capture before/after screenshots and browser measurements; separate cold development compilation from steady-state timings.
- Browser tests use disposable copies of the data via `QABAS_DATA_DIR`; never run mutation tests against Omar's library.
- Preserve the pre-existing change to `editor/tsconfig.tsbuildinfo` and the untracked source archive.
- Checkpoint commit before work: `9f074ea`.

## Design direction

Retain the actual Qabas palette: paper `#FAFAF8`, canvas `#ECECEC`, ink `#1A1A1A`, border `#E4E4E0`; deepen utility text to `#64645F`, with a restrained garnet selection accent `#8A3F45`. Existing local Arabic display fonts remain in the artwork; Inter/system UI and Arabic fallbacks serve the controls. Desktop keeps rail → library → canvas → inspector. Small screens show canvas or one chosen panel, with labeled navigation and a persistent export/save toolbar. The artwork remains the visual focus.
