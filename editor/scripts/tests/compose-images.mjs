import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL(process.env.STUDIO_URL || 'http://127.0.0.1:8822');
assert.ok(url.hostname === '127.0.0.1' && url.port && url.port !== '8765' && process.env.QABAS_DATA_DIR, 'Use an isolated test studio.');
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript((base) => {
    localStorage.setItem('qabas-ai', JSON.stringify({
      state: { provider: 'custom', models: { custom: 'test-composer' }, keys: {}, baseUrls: { custom: base } }, version: 0,
    }));
  }, new URL('/mock-model', url).href);
  await page.goto(url.href);
  await page.waitForFunction(() => window.__agentPage && window.__studio?.getState().currentPost());
  const tab = await page.evaluate(() => window.__agentPage);
  const agent = (action, args) => fetch(new URL('/api/agent', url), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page: tab }),
  }).then((res) => res.json());
  const current = () => page.evaluate(() => window.__studio.getState().currentPost());
  const visible = new Set();
  await page.exposeFunction('trackCompositionSlide', (id) => visible.add(id));
  await page.evaluate(() => {
    window.__studio.subscribe((state, before) => {
      if (state.currentPostId !== before.currentPostId) window.trackCompositionSlide(state.currentPostId);
    });
  });
  const photos = await fetch(new URL('/api/photos', url)).then((r) => r.json());
  assert.ok(photos.photos[0]?.id, 'A library photo is available');
  const layouts = ['cover', 'editorial', 'quote', 'photo', 'editorial', 'quote', 'editorial', 'photo', 'editorial', 'closing'];
  const titles = ['أثر المكان', 'الجدار شاهد', 'ما الذي بقي؟', 'نافذة على الرمل', 'ذاكرة الطريق',
    'يعود بعض الأمس', 'على العتبة', 'باب من حجر', 'عين القارئ', 'مكان لا يغيب'];
  const slides = layouts.map((layout, i) => ({
    layout, title: titles[i], body: 'كلّما عاد المرء إلى مكانٍ قديم، استعاد شيئًا من ذاكرته.',
    ...(layout === 'photo' ? { photoId: photos.photos[0].id } : {}),
  }));
  const before = await page.evaluate(() => window.__studio.getState().posts.length);
  const bad = await agent('compose_images', { title: 'تجربة', slides: [{ layout: 'photo', title: 'خطأ', photoId: 'absent' }] });
  assert.equal(bad.ok, false, JSON.stringify(bad));
  const unknown = await agent('compose_images', { title: 'تجربة', slides: [{ layout: 'wrong', title: 'خطأ' }] });
  assert.equal(unknown.ok, false);
  assert.equal(await page.evaluate(() => window.__studio.getState().posts.length), before);

  const started = Date.now();
  const reply = await agent('compose_images', { title: 'أثر المكان', look: 'ink', format: 'feed', slides });
  assert.ok(reply.ok, JSON.stringify(reply));
  const { open, set, slides: composed, fonts } = reply.result;
  assert.ok(set && composed.length === 10 && open === composed[0].id);
  assert.deepEqual(composed.map((s) => s.layout), layouts);
  assert.equal(await page.evaluate(() => window.__studio.getState().posts.length), before + 10);
  assert.equal((await current()).id, open);
  assert.deepEqual([...visible], [open], 'the composer opens the cover only');
  console.log('PASS one composition call for ten editable slides (' + (Date.now() - started) + ' ms, ' + fonts.title + ')');

  const pending = new Set(composed.map((s) => s.id));
  const deadline = Date.now() + 12000;
  while (pending.size && Date.now() < deadline) {
    const { posts } = await fetch(new URL('/api/posts', url)).then((r) => r.json());
    for (const p of posts) pending.delete(p.id);
    if (pending.size) await new Promise((resolve) => setTimeout(resolve, 150));
  }
  assert.equal(pending.size, 0, 'all ten slides are saved');
  for (const [i, slide] of composed.entries()) {
    await page.evaluate((id) => window.__studio.getState().selectPost(id), slide.id);
    await page.locator('.studio-canvas[data-post-id="' + slide.id + '"]').waitFor();
    await page.waitForFunction(() => document.fonts.status === 'loaded');
    const post = await current();
    assert.equal(post.carousel.index, i);
    assert.ok(post.elements.some((e) => e.text === titles[i] && e.fontFamily === fonts.title));
    assert.equal(post.elements.some((e) => e.type === 'image'), layouts[i] === 'photo');
    const qa = await agent('qa', {});
    assert.ok(qa.ok, JSON.stringify(qa));
    assert.deepEqual(qa.result.issues.filter((issue) => issue.severity === 'error'), [], 'slide ' + (i + 1));
  }
  console.log('PASS save, exact slide order, photo IDs, native layers and visual export checks');

  let modelCalls = 0;
  await page.route('**/mock-model/chat/completions', (route) => {
    modelCalls++;
    const request = route.request().postDataJSON();
    assert.ok(request.tools.find((t) => t.function.name === 'studio_compose_images'));
    return route.fulfill({ json: {
      choices: [{ message: { role: 'assistant', tool_calls: [{ id: 'one', type: 'function', function: {
        name: 'studio_compose_images', arguments: JSON.stringify({ title: 'ذاكرة الديار', look: 'paper', slides }),
      } }] } }],
      usage: { total_tokens: 110 },
    } });
  });
  await page.getByTestId('assistant-open').click();
  await page.getByTestId('assistant-input').fill('صمّم كاروسيل عربي من عشر شرائح عن ذاكرة الديار.');
  await page.getByTestId('assistant-send').click();
  await page.getByTestId('assistant-reply').filter({ hasText: 'Your 10 editable slides are ready.' }).waitFor();
  assert.equal(modelCalls, 1, 'a successful composition does not ask the model to write a receipt');
  assert.equal(await page.evaluate(() => window.__studio.getState().posts.length), before + 20);
  console.log('PASS chat → one mock model request → editable ten-slide carousel → local receipt');
} finally {
  await browser.close();
}
