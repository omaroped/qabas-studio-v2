#!/usr/bin/env node
// Control the running studio from any terminal / any AI that can run shell commands.
//   npm run agent -- state
//   npm run agent -- apply_style '{"style":"coral-glossary"}'
//   npm run agent -- batch '{"commands":[{"action":"set_profile_preset","args":{"preset":"midnight-brass"}},{"action":"export"}]}'
//   npm run agent -- help
const PORT = process.env.PORT || 8765;
const base = `http://localhost:${PORT}/api/agent`;
const [action = 'help', json] = process.argv.slice(2);
try {
  if (action === 'help') {
    const r = await (await fetch(base)).json();
    console.log(`Studio ${r.connected ? 'is open' : 'is NOT open in a browser (run npm run studio)'}.\n\nActions:`);
    for (const [k, v] of Object.entries(r.actions)) console.log(`  ${k.padEnd(20)} ${v}`);
  } else {
    let args = {};
    try { args = json ? JSON.parse(json) : {}; } catch (e) { console.error(`The arguments are not valid JSON: ${e.message}`); process.exit(2); } // not "cannot reach the studio"
    const r = await (await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args }) })).json();
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  }
} catch (e) {
  console.error(`Cannot reach the studio on port ${PORT}. Start it with: npm run studio\n(${e.message})`);
  process.exit(2);
}
