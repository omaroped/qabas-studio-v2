# TASKS & INCOMING INSTRUCTIONS LEDGER — Qabas Studio (Design Brain)

> Autonomous Agent: Read this file at the start of every cycle BEFORE touching any code.
> Execute tasks in order of priority (P0 first). Commit and push after each completed task.

---

## 🚨 Priority Injections (Active Tasks)

| ID | Priority | Description | Target | Status |
| :--- | :--- | :--- | :--- | :--- |
| **TASK-01** | **P0** | **Fix 37 Template QA Violations** — Refine the 40 templates in `templates-brain.ts`. Adjust element positions so text stays within safe zones (3:4 feed crop) and tweak palette colors to pass WCAG 4.5:1 contrast. Run `design_score` to confirm all 40 templates score ≥85 with 0 errors. | `src/lib/templates/templates-brain.ts` | `OPEN` |
| **TASK-02** | **P0** | **Wire Settings Dialog for BYO-AI Keys** — Build the UI settings modal allowing Omar to select provider (OpenAI-compatible, Anthropic, Google, Ollama) and input their API key. Store strictly in `localStorage` (never send to backend or log). Add CORS helper notices. | `src/components/SettingsDialog.tsx` | `OPEN` |
| **TASK-03** | **P0** | **Background Removal UI Integration** — Wire the existing `@mediapipe/selfie_segmentation` utility into the canvas UI. Add an "Upload & Remove Background" button on portrait elements with real-time cutout preview and halo rendering. | `src/components/ImageControls.tsx` | `OPEN` |
| **TASK-04** | **P1** | **Atomic Undo for studio_batch** — Upgrade `studio_batch` in `controlApi.ts` so that multi-step batch mutations register as a single undo/redo transaction in the Zustand store instead of creating individual history steps. | `src/lib/editor/controlApi.ts` | `OPEN` |
| **TASK-05** | **P1** | **MCP Server Endpoint Wrapper** — Wrap the 8 existing `studio_*` tools into a standard MCP (Model Context Protocol) JSON-RPC endpoint so external MCP clients can drive the editor over standard stdio or SSE. | `src/app/api/mcp/route.ts` | `OPEN` |
| **TASK-06** | **P2** | **Full Visual Contact Sheet Test** — Run the agent loop across 10 sample briefs using the connected AI provider. Export the 20 generated variant images into a visual contact sheet in `proof/` to demonstrate consistent ≥85 design scores. | `scripts/test-agent-contact-sheet.ts` | `OPEN` |

---

## 📋 Autonomous Loop Constitution

```
1. git pull --rebase origin main
2. Read docs/plans/TASKS.md — pick the top P0 OPEN task.
3. Inspect relevant source files before editing.
4. Implement → verify with `npm run build` / `npm test` (must exit 0).
5. Mark the task DONE in docs/plans/TASKS.md: change `OPEN` to `DONE`.
6. git add . && git commit -m "feat(<subsystem>): <task description>"
7. git push origin main
8. Loop immediately to the next OPEN task.
```
