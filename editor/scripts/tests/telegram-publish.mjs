// Telegram /publish picks the right post (npm run test:telegram-publish). Needs no studio and no Telegram:
// the studio's "open post" is played by a small stand-in, so nothing is exported or published.
// The bug this guards: /publish used the content id (TG-…), which the studio does not know; select_post ignored
// it, and whatever post was open went to Instagram.
import { publishTarget, openForPublish } from '../servers/telegram-publish.mjs';

const results = [];
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

// a stand-in studio: posts it knows, one open; select_post ignores unknown ids, like store.selectPost
function studio(known, open) {
  const s = { open, selects: [] };
  s.openPostId = async () => s.open;
  s.select = async (id) => { s.selects.push(id); if (known.includes(id)) s.open = id; };
  return s;
}

const sess = { post: { id: 'TG-1700000000000' }, studioId: 'P-quick-7' };
check('Quick mode publishes the studio id of the last design, never the content id', publishTarget('quick', sess, { postId: 'P-ai-3' }) === 'P-quick-7');
check('AI mode publishes the post the AI last worked on', publishTarget('ai', sess, { postId: 'P-ai-3' }) === 'P-ai-3');
check('Quick mode with no design this run falls back to the remembered post', publishTarget('quick', undefined, { postId: 'P-ai-3' }) === 'P-ai-3');
check('Nothing made yet: no target', publishTarget('quick', undefined, {}) === null && publishTarget('ai', sess, {}) === null);

let s = studio(['P-quick-7', 'P-other'], 'P-other');
let r = await openForPublish('P-quick-7', s);
check('A known post that is not open gets opened, then publishing may go on', r.ok && s.open === 'P-quick-7' && s.selects.length === 1);

s = studio(['P-other'], 'P-other');
r = await openForPublish('TG-1700000000000', s);
check('An id the studio does not know stops the publish (the open post is NOT sent)', !r.ok && r.why === 'not-open' && s.open === 'P-other', JSON.stringify(r));

s = studio(['P-other'], 'P-other');
r = await openForPublish(null, s);
check('No target stops the publish without touching the studio', !r.ok && r.why === 'no-post' && s.selects.length === 0);

s = studio(['P-quick-7'], 'P-quick-7');
r = await openForPublish('P-quick-7', s);
check('Already open: no extra select, publishing may go on', r.ok && s.selects.length === 0);

const broken = { openPostId: async () => { throw new Error('the studio page did not answer'); }, select: async () => {} };
const errs = []; const origError = console.error; console.error = (...a) => errs.push(a);
r = await openForPublish('P-quick-7', broken);
console.error = origError;
check('A studio that does not answer stops the publish, and the error is logged', !r.ok && r.why === 'error' && errs.length === 1);

const failed = results.filter((x) => !x.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
