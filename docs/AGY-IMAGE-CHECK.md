# Can Antigravity (agy) make images for Qabas posts?

## Update: built (same branch)

`studio_do { action: "generate_image", args: { prompt, target?, aspect? } }` now works from the in-studio chat, MCP and `/api/agent`.

- `editor/src/lib/server/agyImage.ts`: runs agy headless in an empty folder (`data/agy-images/work`, so this agy has no studio tools), finds the picture in `brain/<conversation id>/`, and copies it to `data/generated/`.
- `editor/src/app/api/generate-image/route.ts`: `POST { prompt, aspect }`. Local only; one picture at a time.
- `editor/src/lib/server/config.ts`: `data/generated` is always a photo folder, so the picture gets an `/api/photos/file/<id>` link and shows up in the photo library.
- `editor/src/lib/editor/agent/agent.ts` + `agentActions.ts`: the action. With no target (default), the picture becomes a full-canvas background behind everything, as one undo step. Or it fills an image element (`target: <id>`). Any other element type is refused before the minute-long wait.
- Time limits: 240 s for the action (300 s in a batch); agy's MCP `timeoutSeconds: 300`.
- `scripts/tests/stubs/agy-stub.mjs` fakes the image run (a small PNG, written only into `data/agy-images/stub-brain`). `scripts/tests/click.mjs` has a new check.

Verified:
- `tsc` and eslint pass.
- Click test: 99/101. The new `generate_image` check passes. The 2 failures are font-favorite checks; they need Omar's favorites file, and this worktree's fresh `data/` folder has none. Nothing in this change touches fonts.
- Real run: `generate_image { prompt: "old stone arches of a quiet mosque courtyard at dawn…" }` on a feed post gave an 896×1200 JPEG in 45 s. It became the full-canvas background behind the verse.

Checked 2026-10-19 with agy 1.4.2 (`~/.local/bin/agy`). No keys or tokens were read or printed; the test used the agy sign-in already on this computer.

## 1. Can agy generate images? — Yes

Evidence:

- The changelog says agy "hands image requests to a built-in `image-generator` subagent … and saves the images to the conversation's artifacts" (`agy changelog`).
- The binary contains a `generate_image` tool (`strings ~/.local/bin/agy | grep generate_image`).
- Older agy chats already hold generated images, e.g. `~/.gemini/antigravity-cli/brain/72f0…/aqsa_background_1784031795690.jpg` (1376×768 JPEG).
- **Real test, headless, the same way the studio calls agy:**

  ```bash
  cd "$(mktemp -d)" && agy -p "Generate one image: a calm desert dunes background at dusk, soft warm light, no text, square. Save it as dunes.jpg in the current folder and reply with its absolute path only." --output-format stream-json --print-timeout 280s
  ```

  Result: `status: SUCCESS` in 44 s, exit code 0. Steps in the stream: `invoke_subagent` (the image generator) → agy saved
  `~/.gemini/antigravity-cli/brain/<conversation_id>/dunes_1792371198660.jpg` → `run_command cp …` into the temp folder.
  Output: a 1024×1024 JPEG, 623 KB, a clean photo-like dune scene with no text. (Saved at `/tmp/agyimg.cH94/dunes.jpg`, outside the repo.)

Output format: **a file on disk** (JPEG), in `~/.gemini/antigravity-cli/brain/<conversation_id>/<name>_<ms>.jpg`. Not base64. The stream-json `result` gives the `conversation_id`, so the file can be found without asking the model to copy it.

Cost: it uses Omar's Antigravity plan quota / AI credits (no separate key). It's not a local model. When the quota runs out, agy says "Your AI credits balance is too low to continue."

## 2. Does it work through the studio's current agy setup? — Partly

What already works:
- The studio already runs agy headless (`src/app/api/assistant/route.ts`: `agy -p … --output-format stream-json`, in `data/agy-workspace`). So in the chat panel, agy *can* already make an image if you ask it to.
- Image elements already take any `src` URL: `add_element {type:"image", src, x, y, width, height, fit:"cover"}` goes through `makeElement` → `imageSlot` (`src/lib/editor/agent/agent.ts:101`).
- The photo library serves any file inside `photosDirs` as `/api/photos/file/<id>` (`src/lib/server/photos.ts`).

What's missing:
1. **No way to get the file to the studio.** agy saves into its own `brain/` folder. The studio's agy only has permission for `mcp(qabas-studio/*)`, and none of those tools takes a file path or upload, so agy can't hand the picture over. (My test copied it with `run_command`, a shell tool the studio doesn't explicitly allow, and we shouldn't depend on it.)
2. **No `generate_image` studio action.** Nothing in `agentActions.ts` / `agent.ts` asks for an image or puts one into the post.
3. **Timeout.** `/api/agent` gives each action 30 s (`src/app/api/agent/route.ts:25`). One image takes about 45–90 s.
4. agy is only available locally (`HOSTED` hides it in `src/lib/ai/settings.ts`), so this only works on Omar's computer, not on the hosted build.

## 3. Plan: a small `generate_image` studio action

The server runs agy itself for the picture, so it works from every agent path (in-studio chat, MCP, `/api/agent`). The model never has to move files.

1. **`editor/src/lib/server/agyImage.ts`** (new): `generateImage(prompt, aspect)`
   - Runs `agy -p "<fixed instruction + prompt + aspect, no text in image>" --output-format stream-json --print-timeout 180s` in an empty folder `data/agy-images/work`, with stdin closed (same as `assistant/route.ts`) and `cfg.agyArgs`.
   - Reads `conversation_id` from the `result` line and fails if the status isn't SUCCESS (shows the `AGY_ERROR` / credits message).
   - Takes the newest `.jpg/.png/.webp` in `<dirname(agySettingsFile())>/brain/<conversation_id>/` and copies it to `data/generated/<slug>-<time>.jpg`.
   - Returns `{ file, url }`.
2. **`editor/src/app/api/generate-image/route.ts`** (new): `POST {prompt, aspect}` → `generateImage` → `{ ok, url }`. Local only (return 404 when `HOSTED`). Allow one run at a time.
3. **Serve the file**: add `data/generated` to the scanned `photosDirs` in `loadConfig` (`src/lib/server/config.ts`), so it gets an `/api/photos/file/<id>` URL and shows up in the photo picker too. Call `scanPhotos(true)` after saving.
4. **Action** in `src/lib/editor/agent/agent.ts` + its line in `agentActions.ts`:
   `generate_image { prompt, target?: "background" | <element id>, aspect? }`
   - Calls `/api/generate-image`.
   - `target` = an existing image element id → `update_element` its `src`.
   - `target: "background"` (default) → `add_element {type:"image", src, x:50, y:50, width:100, height:100, fit:"cover", fadeMask:false}`, then sends it to the back (`reorder_layer`).
   - Returns `{ id, url }`, so it can be undone like any other action.
5. **Timeout**: in `src/app/api/agent/route.ts` give `generate_image` 240000 ms (like `export_carousel`).
6. **Tell the agents**: add it to the `studio_do` description in `src/lib/ai/chat.ts` and the MCP tool text in `scripts/servers/mcp-server.mjs`.
7. **Tests**: let `scripts/tests/stubs/agy-stub.mjs` handle an "image" prompt by writing a small JPEG into a fake `brain/<conv>/` (point `QABAS_AGY_SETTINGS_FILE` at a temp folder), then add a click test: `generate_image` → the post has an image element whose `src` loads with status 200. The real test stays manual because it uses credits.

Risks: each image uses AI credits and takes about 1 minute. The model sometimes adds text in the image, so the fixed instruction must say "no text, no letters". Never ask it to write Arabic inside the picture; the studio draws the text.
