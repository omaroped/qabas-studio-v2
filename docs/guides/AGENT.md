# Control Qabas Studio with an AI (Claude Code, Gemini CLI, Antigravity, …)

The studio has a live control channel. An AI sends a command, and the open studio tab applies it instantly,
exactly as if you had clicked. You see every change happen, and Ctrl+Z undoes it.

**Before you start:** run `npm run studio` and keep the browser tab open. The AI talks to that tab.

Project path used below (change it if you unzipped somewhere else):
`~/Desktop/programming/Daily activities/qabas-studio/editor`

## Chat inside the studio (Antigravity CLI)

Click **✦ AI** in the top bar and type what you want, in Arabic or English. The post changes while you watch.
Behind the scenes the studio runs `agy -p "<your message>" --output-format stream-json` on your computer.
It runs in `data/agy-workspace/`, whose `.agents/mcp_config.json` gives agy **only** the studio tools. Later messages continue
the same conversation (`--conversation <id>`). The ↺ button starts a new one.

One-time setup:
1. Install the Antigravity CLI and run `agy` once in a terminal to sign in.
2. Open the chat panel and click **Allow**. This adds `mcp(qabas-studio/*)` to `~/.gemini/antigravity-cli/settings.json`,
   so agy can use the studio tools without asking. Your other settings are kept, and the original file is copied to
   `settings.json.qabas-backup`.

Optional, in `studio.config.json`:
```json
"agy": { "command": "agy", "args": ["--model", "gemini-3.5-flash-medium"] }
```
Each message starts agy fresh, so a reply takes a few seconds. The time taken and the token count show under each answer.

## Connect an AI (one-time setup)

**Claude Code**
```bash
# From the repository root
claude mcp add qabas-studio -- node "$PWD/editor/scripts/servers/mcp-server.mjs"
```

**Gemini CLI**: add this to `~/.gemini/settings.json`:
```json
{
  "mcpServers": {
    "qabas-studio": {
      "command": "node",
      "args": ["/absolute/path/to/qabas-studio/editor/scripts/servers/mcp-server.mjs"]
    }
  }
}
```

**Antigravity / Cursor / Claude Desktop**: add the same `command` + `args` block to their MCP server settings.

**Any AI that can run terminal commands** (no MCP needed):
```bash
npm run agent -- help                                   # list actions, check the studio is open
npm run agent -- state                                  # what is on the canvas
npm run agent -- apply_style '{"style":"coral-glossary"}'
npm run agent -- batch '{"commands":[{"action":"set_profile_preset","args":{"preset":"midnight-brass"}},{"action":"export","args":{"scale":2}}]}'
```

## What the AI can do

It has 5 tools:
- `studio_state`: reads the open post in full (for a fast start use the `brief` action).
- `studio_catalog`: lists styles, presets, fonts and textures.
- `studio_do`: runs one action.
- `studio_batch`: runs many actions at once, as one unit: if one fails, every post edit of the batch is rolled back. `preview: true` returns what would change and changes nothing.
- `studio_export`: saves a PNG.

Actions: new post, switch style / format / profile preset / per-post look, texture and palette, change any element
(text, font, size, colour, position, rotation, bayt layout, highlight bar colour/height/position, with/without tashkeel),
style a word (bold / accent / highlight / tag / colour), add or remove elements, undo / redo, run QA, export.
Full list: `npm run agent -- help`.

## How the AI makes a post (the post protocol)

Every studio AI (MCP server, ✦ AI chat, Antigravity chat) gets the same plan from
`src/lib/ai/postProtocol.json`, so it builds instead of reading forever. The **fast path** comes first:

- `brief`: the base knowledge in one small read (about 8,000 characters instead of ~50,000 for state + catalog):
  Omar's rules, hidden fonts and liked styles, every style id with what it is for, the fonts, the open post's element ids.
  The ✦ AI chat sends it with every message, so the model makes no read calls at all.
- `make_post {text}`: one designed post from a short text (a bayt or a few abyat, a hadith, an ayah, a quote, a paragraph)
  in one call, about 1 second: layout, fonts that draw every letter, sizes, colours, QA.
- `make_series {text}`: a whole carousel from a long text in one call.
- a change to the open post: one `studio_batch` ending with `qa`.

A typical job is 1 to 3 tool calls. For a hand-made design it falls back to the long protocol:
brief → read (1 call) → one idea → layout plan → build in one batch → check and fix (2 rounds at most) → finish (10 calls at most).
Edit that file to change the plan for all of them.

## Example prompts

- "Make a new feed post in the Hairline Classic style with this bayt by al-Mutanabbi: … Use Amiri at 70, export at 2×."
- "Switch the whole profile to Midnight Brass and show me the QA issues."
- "Highlight the word العزم, make the highlight bar taller (70%) and gold, and hide the tashkeel on the footer."
- "Try the five profile presets one by one on this post and export each."

Safety: the AI only uses these actions. It cannot edit the studio's code, and exports stay blocked while QA finds problems.
