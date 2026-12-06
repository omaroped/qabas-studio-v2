# Qabas Studio

Qabas Studio is an Arabic-first editor for social posts. Start with the [editor guide](editor/README.md).

- [Editor](editor/) contains the Next.js app, fonts, templates, and tools.
- [Project notes](docs/HANDOFF.md), [plans](docs/plans/), and [guides](docs/guides/) live under `docs/`.
- [Brand drafts](design/brand-drafts/) contain the logo studies and their sources.

Run the local studio with `cd editor && npm run studio`. Run `npm run typecheck` and `npm run lint` from `editor/`. The [test instructions](editor/README.md#test-it-like-a-user) explain how to run browser checks.

If you bring over code from a branch that uses the old layout, see the [path map](editor/scripts/tools/reorg-moves.json) and run `node scripts/tools/fix-imports.mjs --check` from `editor/`.
