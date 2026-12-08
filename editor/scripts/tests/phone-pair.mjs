#!/usr/bin/env node
// Phone pairing test: the computer shows a one-time code, a phone opens the studio with it, and only that phone gets in.
// No tunnel and no real AI: start the studio with QABAS_PAIR_TUNNEL=off QABAS_PAIR_HOST=phone.test:<port>; the test
// phone's browser maps phone.test to 127.0.0.1, so it reaches the studio under a name that is not local (like the link).
//   QABAS_PAIR_TUNNEL=off QABAS_PAIR_HOST=phone.test:8823 npx next start -H 127.0.0.1 -p 8823
//   STUDIO_URL=http://127.0.0.1:8823 npm run test:phone-pair
import { chromium, devices } from 'playwright';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8765';
const PORT = new URL(STUDIO_URL).port || '80';
const PHONE = `http://phone.test:${PORT}`;
const SHOTS = path.join(DATA, 'test-shots', 'phone-pair');
fs.mkdirSync(SHOTS, { recursive: true });

let failures = 0;
// Node side requests reach 127.0.0.1 but say they are for phone.test (the browser maps the name, Node cannot)
const asPhone = (pathname, headers = {}) => new Promise((ok, fail) => {
  http.get({ host: '127.0.0.1', port: PORT, path: pathname, headers: { host: `phone.test:${PORT}`, ...headers } }, (res) => { res.resume(); ok(res.statusCode); }).on('error', fail);
});
const check = (step, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); };

const b = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  args: ['--host-resolver-rules=MAP phone.test 127.0.0.1'],
});
try {
  // a stranger (not paired) gets nothing
  const stranger = await b.newContext();
  const sp = await stranger.newPage();
  const page403 = await sp.goto(`${PHONE}/`);
  check('an unpaired phone is refused', page403?.status() === 403 && (await sp.textContent('body')).includes('private'), `HTTP ${page403?.status()}`);
  const api403 = await asPhone('/api/posts');
  check('an unpaired phone cannot use the API', api403 === 403, `HTTP ${api403}`);
  const guess = await sp.goto(`${PHONE}/pair?c=guess`);
  check('a guessed code is refused', guess?.status() === 403, `HTTP ${guess?.status()}`);

  // the computer: local agent chosen, AI settings open
  const desk = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await desk.addInitScript(() => localStorage.setItem('qabas-ai', JSON.stringify({ state: { provider: 'claude-code', keys: {}, models: {}, baseUrls: {} }, version: 0 })));
  const dp = await desk.newPage();
  const errors = []; dp.on('pageerror', (e) => errors.push(e.message));
  await dp.goto(STUDIO_URL, { waitUntil: 'load' });
  await dp.waitForFunction(() => window.__studio?.getState().currentPost(), null, { timeout: 30_000 });
  await dp.getByTestId('assistant-open').first().click();
  await dp.getByTestId('assistant-settings').click();
  const card = dp.getByTestId('phone-pairing');
  await card.waitFor({ timeout: 8000 });
  check('the computer shows "Use it on your phone"', await card.isVisible());
  await dp.getByTestId('pair-start').click();
  await dp.getByTestId('pair-qr').waitFor({ timeout: 8000 });
  const link = await dp.getByTestId('pair-link').inputValue();
  check('a QR code and a one-time link appear', new RegExp(`^${PHONE.replace(/\./g, '\\.')}/pair\\?c=[\\w-]{20,}$`).test(link), link.replace(/c=.*/, 'c=…'));
  await card.screenshot({ path: path.join(SHOTS, 'computer-code.png') });

  // the phone scans it
  const { defaultBrowserType: _engine, ...pixel } = devices['Pixel 7'];
  const phone = await b.newContext(pixel);
  const pp = await phone.newPage();
  const phoneErrors = []; pp.on('pageerror', (e) => phoneErrors.push(e.message));
  await pp.goto(link, { waitUntil: 'load' });
  await pp.waitForFunction(() => window.__studio?.getState().currentPost(), null, { timeout: 30_000 });
  check('the phone opens the studio', new URL(pp.url()).pathname === '/' && !pp.url().includes('paired='), pp.url());
  const provider = await pp.evaluate(() => JSON.parse(localStorage.getItem('qabas-ai') || '{}').state?.provider);
  check("the phone's assistant uses the computer's Claude Code", provider === 'claude-code', String(provider));
  const cookie = (await phone.cookies(PHONE)).find((c) => c.name === 'qabas_pair');
  check('the phone holds a private session (httpOnly)', !!cookie?.httpOnly && cookie.sameSite === 'Lax');
  check('the phone page has no errors', phoneErrors.length === 0, phoneErrors.join(' | '));
  await pp.screenshot({ path: path.join(SHOTS, 'phone-joined.png') });

  const posts = await pp.evaluate(() => fetch('/api/posts').then((r) => r.status));
  check('the phone can use the studio API', posts === 200, `HTTP ${posts}`);
  const status = await pp.evaluate(() => fetch('/api/assistant?agent=claude-code').then((r) => r.status));
  check('the phone can reach the local agent', status === 200, `HTTP ${status}`);
  const pairApi = await pp.evaluate(() => fetch('/api/pair').then((r) => r.status));
  check('the phone cannot manage pairing', pairApi === 403, `HTTP ${pairApi}`);
  const foreign = await asPhone('/api/posts', { cookie: `qabas_pair=${cookie?.value}`, origin: 'https://evil.example' });
  check('another website cannot use the phone session', foreign === 403, `HTTP ${foreign}`);
  const sameCookie = await asPhone('/api/posts', { cookie: `qabas_pair=${cookie?.value}` });
  check('the session itself works without a browser Origin', sameCookie === 200, `HTTP ${sameCookie}`);

  // the code works once
  const again = await b.newContext();
  const ap = await again.newPage();
  const reused = await ap.goto(link);
  check('the code works only once', reused?.status() === 403 && (await ap.textContent('body')).includes('already used'), `HTTP ${reused?.status()}`);

  // the computer notices the phone, then stops sharing
  await dp.getByTestId('pair-phones').waitFor({ timeout: 8000 });
  check('the computer shows "1 phone connected"', (await dp.getByTestId('pair-phones').textContent()).includes('1'));
  check('the code leaves the screen once used', (await dp.getByTestId('pair-qr').count()) === 0);
  await card.screenshot({ path: path.join(SHOTS, 'computer-paired.png') });
  await dp.getByTestId('pair-stop').click();
  await dp.getByTestId('pair-stop').waitFor({ state: 'detached', timeout: 8000 });
  const after = await pp.goto(`${PHONE}/`);
  check('"Stop sharing" signs the phone out', after?.status() === 403, `HTTP ${after?.status()}`);
  check('the computer page has no errors', errors.length === 0, errors.join(' | '));
} finally {
  await b.close();
}
console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
