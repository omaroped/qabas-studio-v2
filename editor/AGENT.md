# Control Qabas Studio with an AI (Claude Code, Gemini CLI, Antigravity, …)

The studio has a live control channel. An AI sends a command, and the open studio tab applies it instantly,
exactly as if you had clicked. You see every change happen, and Ctrl+Z undoes it.

**Before you start:** run `npm run studio` and keep the browser tab open. The AI talks to that tab.

Project path used below (change it if you unzipped somewhere else):
`~/Desktop/programming/Daily activities/media_and_design_studio/3_poetry_and_reflections/qabas-studio/editor`

## Connect an AI (one-time setup)

**Claude Code**
```bash
claude mcp add qabas-studio -- node "$HOME/Desktop/programming/Daily activities/media_and_design_studio/3_poetry_and_reflections/qabas-studio/editor/scripts/mcp-server.mjs"
```

**Gemini CLI**: add this to `~/.gemini/settings.json`:
```json
{
  "mcpServers": {
    "qabas-studio": {
      "command": "node",
      "args": ["/home/omar/Desktop/programming/Daily activities/media_and_design_studio/3_poetry_and_reflections/qabas-studio/editor/scripts/mcp-server.mjs"]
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
- `studio_state`: reads the open post.
- `studio_catalog`: lists styles, presets, fonts and textures.
- `studio_do`: runs one action.
- `studio_batch`: runs many actions at once.
- `studio_export`: saves a PNG.

Actions: new post, switch style / format / profile preset / per-post look, texture and palette, change any element
(text, font, size, colour, position, rotation, bayt layout, highlight bar colour/height/position, with/without tashkeel),
style a word (bold / accent / highlight / tag / colour), add or remove elements, undo / redo, run QA, export.
Full list: `npm run agent -- help`.

## Example prompts

- "Make a new feed post in the Hairline Classic style with this bayt by al-Mutanabbi: … Use Amiri at 70, export at 2×."
- "Switch the whole profile to Midnight Brass and show me the QA issues."
- "Highlight the word العزم, make the highlight bar taller (70%) and gold, and hide the tashkeel on the footer."
- "Try the five profile presets one by one on this post and export each."

Safety: the AI only uses these actions. It cannot edit the studio's code, and exports stay blocked while QA finds problems.
