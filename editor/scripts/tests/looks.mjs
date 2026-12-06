// `npm run test:looks` — every content style × every profile look, with a real bayt and a highlighted word:
// fails if any text is hard to read against what is behind it, or a highlight bar does not read under its text.
// Uses its own studio page (never your tab) and removes what it makes. Run with the studio open.
import { chromium } from 'playwright';
const STUDIO = process.env.STUDIO_URL || 'http://localhost:8765'; // a test studio can be named, like the other tests
const STY = ['night-archive', 'hairline-classic', 'highlighter-quote', 'coral-glossary', 'explainer-bayt', 'calligraphic-watermark', 'reflection-question', 'panel-card', 'carousel-cover', 'cinematic-midnight', 'luxury-parchment', 'maroon-blush'];
const LOOKS = ['style', 'warm-paper-ink', 'cinematic-midnight', 'luxury-parchment', 'midnight-brass', 'andalusian-twilight', 'andalusian-olive', 'editorial-mono'];
const OWN = new Set(['night-archive']); // styles that keep their own colours
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto(STUDIO); await p.waitForFunction(() => window.__studio?.getState().posts.length >= 0 && window.__agentPage, null, { timeout: 90000 }); await p.waitForTimeout(2500);
const PAGE = await p.evaluate(() => window.__agentPage);
const agent = (action, args = {}) => fetch(`${STUDIO}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page: PAGE }) }).then((r) => r.json());
const base = { day: 1, type: 'bayt', format: 'feed', text: { sadr: 'السَّيْفُ أَصْدَقُ أَنْبَاءً مِنَ الكُتُبِ', ajuz: 'فِي حَدِّهِ الحَدُّ بَيْنَ الجِدِّ وَاللَّعِبِ' }, highlight: ['أَنْبَاءً', 'الجِدِّ'], poet: 'أَبُو تَمَّام', theme: 'العزيمة', occasion: 'فَتْحُ عَمُّورِيَّةَ', bahr: 'البسيط', source: 'ديوانه', confidence: 'عالية' };
await agent('content_import', { text: JSON.stringify({ day: 1, posts: STY.map((s) => ({ ...base, id: `LOOKS-${s}`, style_hint: s })) }) });
const problems = [], made = [];
let n = 0;
for (const st of STY) {
  const r = await agent('content_make_post', { id: `LOOKS-${st}` }); made.push(r.result?.postId); await p.waitForTimeout(900);
  for (const look of OWN.has(st) ? ['style'] : LOOKS) {
    n++;
    await agent('set_post_look', { mode: look }); await p.waitForTimeout(700);
    const qa = (await agent('qa')).result.issues.filter((i) => /contrast|hardly/.test(i.message)).map((i) => i.message);
    const bars = await p.evaluate(() => {
      const rgb = (c) => { const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c.trim()); if (m) { const v = parseInt(m[1], 16); return [[(v >> 16) & 255, (v >> 8) & 255, v & 255], m[2] ? parseInt(m[2], 16) / 255 : 1]; } const n = (c.match(/[\d.]+/g) || []).map(Number); return [n.slice(0, 3), 1]; };
      const lum = ([r, g, b]) => { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const paper = rgb(window.__studio.getState().currentPost().palette.paper)[0];
      return [...document.querySelectorAll('.studio-canvas .marker-highlight')].map((e) => {
        const cs = getComputedStyle(e); const [bar, a] = rgb(cs.getPropertyValue('--marker-color')); const [txt] = rgb(cs.color);
        const seen = bar.map((v, i) => paper[i] + (v - paper[i]) * a); const x = lum(seen), y = lum(txt);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      });
    });
    for (const m of qa) problems.push(`${st} × ${look}: ${m}`);
    for (const r2 of bars) if (r2 < 3) problems.push(`${st} × ${look}: highlight bar only ${r2.toFixed(1)}:1 under its text`);
  }
}
for (const id of made) if (id) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
await fetch(`${STUDIO}/api/content`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: STY.map((s) => `LOOKS-${s}`) }) });
await p.waitForTimeout(1000); await b.close();
problems.forEach((x) => console.log('✗', x));
console.log(`\n${n - new Set(problems.map((x) => x.split(':')[0])).size}/${n} style × look combinations readable`);
process.exit(problems.length ? 1 : 0);
