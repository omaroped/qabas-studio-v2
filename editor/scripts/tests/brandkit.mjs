// Brand kit test (run against a TEST studio, never Omar's live one on 8765):
//   QABAS_DATA_DIR=/tmp/qabas-agent-6 STUDIO_URL=http://127.0.0.1:8806 CHROME_PATH=/usr/bin/google-chrome npm run test:brandkit
// Exports the kit, refuses bad files (not JSON, wrong schema, too big, unknown field, path as logo, bad colour),
// imports a good kit with one missing font (summary first, nothing applied until Confirm), checks the post, disk and a reload.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8806';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test changes the profile look: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const profilePath = path.join(DATA, 'profile.json');
const profileText = () => fs.existsSync(profilePath) ? fs.readFileSync(profilePath, 'utf8') : '{}';
const profileBefore = profileText();

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 60000); await p.waitForTimeout(1500);
await p.evaluate(() => window.__studio.getState().setLeftDock('presets')); await p.waitForTimeout(600);
check('Brand kit section is in the Profile look panel', await p.locator('[data-testid=brandkit]').count() === 1);
const installed = await p.evaluate(() => fetch('/api/fonts').then((r) => r.json()).then((d) => d.families.map((f) => f.family)));
const knownFont = installed[0];

// ── export ──
await p.fill('[data-testid=brandkit-name]', 'Test Brand');
await p.fill('[data-testid=brandkit-logo]', 'logo.png');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-testid=brandkit-export]')]);
const exported = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
check('export downloads <name>.qabas-brand.json', /^Test-Brand\.qabas-brand\.json$/.test(dl.suggestedFilename()), dl.suggestedFilename());
check('exported kit has format, palette, 3 fonts, texture, logo by name', exported.format === 'qabas-brand' && /^#[0-9A-F]{6}$/.test(exported.palette.paper) && !!exported.fonts.body && !!exported.fonts.display && !!exported.fonts.brand && !!exported.texture.id && exported.logo === 'logo.png');
check('exported kit holds no path', !JSON.stringify(exported).includes('/') && !JSON.stringify(exported).includes('\\'));

// ── refused files ──
const pick = (name, content) => p.setInputFiles('[data-testid=brandkit-file]', { name, mimeType: 'application/json', buffer: Buffer.from(content) });
const errText = async () => { await p.waitForTimeout(400); return (await p.locator('[data-testid=brandkit-error]').count()) ? await p.locator('[data-testid=brandkit-error]').innerText() : null; };
const pendingShown = () => p.locator('[data-testid=brandkit-pending]').count();
const bad = [
  ['not JSON', 'this is { not json', /not valid JSON/],
  ['wrong schema', JSON.stringify({ hello: 'world' }), /not a Qabas brand kit/],
  ['too big', JSON.stringify({ ...exported, name: 'x'.repeat(40000) }), /too big/],
  ['unknown field (script)', JSON.stringify({ ...exported, onload: 'alert(1)' }), /unknown field: onload/],
  ['logo as a path', JSON.stringify({ ...exported, logo: '../../etc/passwd.png' }), /file name only/],
  ['absolute path as signature', JSON.stringify({ ...exported, signature: '/tmp/sig.png' }), /file name only/],
  ['bad colour', JSON.stringify({ ...exported, palette: { ...exported.palette, ink: 'red' } }), /colour "ink"/],
  ['font name with CSS', JSON.stringify({ ...exported, fonts: { ...exported.fonts, body: 'A"; } body { x' } }), /plain font name/],
  ['unknown texture', JSON.stringify({ ...exported, texture: { ...exported.texture, id: 'nope' } }), /Unknown texture/],
];
for (const [label, content, re] of bad) {
  await pick('bad.qabas-brand.json', content);
  const e = await errText();
  check(`refused: ${label}`, !!e && re.test(e) && (await pendingShown()) === 0, e ?? 'no message');
}
check('refused files changed nothing on disk', profileText() === profileBefore);

// ── good import with one unknown font ──
const kit = { format: 'qabas-brand', version: 1, name: 'Sea Kit', palette: { paper: '#0A1F2C', ink: '#F4F1E8', accent: '#E0A458', muted: '#7F95A3', panel: '#12303F', highlight: '#33414B' },
  fonts: { body: knownFont, display: 'Zzz Missing Font', brand: knownFont }, texture: { id: exported.texture.id, tint: '#FFFFFF', intensity: 0.2, scale: 1, blend: 'screen' }, logo: 'sea-logo.png' };
const presetBefore = await p.evaluate(() => window.__studio.getState().activePresetId);
await pick('sea.qabas-brand.json', JSON.stringify(kit));
await p.waitForSelector('[data-testid=brandkit-summary]', { timeout: 5000 });
const summary = await p.locator('[data-testid=brandkit-summary]').innerText();
check('summary says colours, fonts and the missing font', /7 colours/.test(summary) && /2 fonts/.test(summary) && /missing fonts \(1\): Zzz Missing Font/.test(summary), summary);
check('nothing applied before Confirm', (await p.evaluate(() => window.__studio.getState().activePresetId)) === presetBefore && profileText() === profileBefore);
await p.screenshot({ path: path.join(SHOTS, 'brandkit-summary.png') });
await p.click('[data-testid=brandkit-cancel]');
check('Cancel closes the summary and applies nothing', (await pendingShown()) === 0 && (await p.evaluate(() => window.__studio.getState().activePresetId)) === presetBefore);
await pick('sea.qabas-brand.json', JSON.stringify(kit));
await p.waitForSelector('[data-testid=brandkit-confirm]');
await p.click('[data-testid=brandkit-confirm]');
await waitFor(() => p.evaluate(() => window.__studio.getState().activePresetId === 'brand-kit'));
await p.waitForTimeout(1200);
const applied = await p.evaluate(() => { const s = window.__studio.getState(); return { id: s.activePresetId, pal: s.currentPost()?.palette, fonts: s.currentPost()?.elements.filter((e) => 'fontFamily' in e).map((e) => e.fontFamily) }; });
check('Confirm makes the kit the active look and recolours the post', applied.id === 'brand-kit' && applied.pal.paper.toUpperCase() === '#0A1F2C' && applied.pal.accent.toUpperCase() === '#E0A458', JSON.stringify(applied.pal));
check('the missing font is not put on any element', !applied.fonts.some((f) => /Zzz Missing Font/.test(f)));
const disk = JSON.parse(profileText());
check('saved in profile.json (active + kit, logo by name)', disk.activePresetId === 'brand-kit' && disk.brandKit?.name === 'Sea Kit' && disk.brandKit.logo === 'sea-logo.png');
check('the kit shows up in the look list', await p.locator('[data-testid=preset-brand-kit]').count() === 1);
await p.screenshot({ path: path.join(SHOTS, 'brandkit-applied.png') });

// survives a reload
await p.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 60000); await p.waitForTimeout(1200);
const afterReload = await p.evaluate(() => window.__studio.getState().activePresetId);
await p.evaluate(() => window.__studio.getState().setLeftDock('presets')); await p.waitForTimeout(600);
check('after a reload the kit is still the active look and listed', afterReload === 'brand-kit' && await p.locator('[data-testid=preset-brand-kit]').count() === 1);

// ── put the test data back ──
await p.evaluate((id) => window.__studio.getState().setActivePreset(id), presetBefore);
await p.waitForTimeout(800);
await p.evaluate(() => fetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ activePresetId: null, brandKit: null }) }));
await p.waitForTimeout(300);
check('no page errors', errors.length === 0, errors.join(' | '));
await b.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
