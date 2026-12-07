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

  assert.equal(reply.result.saved, true, 'compose_images reports the whole set saved: ' + JSON.stringify(reply.result.saveError));
  const onDisk = new Set((await fetch(new URL('/api/posts', url)).then((r) => r.json())).posts.map((p) => p.id));
  assert.deepEqual(composed.filter((s) => !onDisk.has(s.id)).map((s) => s.id), [], 'every slide is on disk when compose_images answers');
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

  // A slide the server refuses: the chat must not say "ready", and Retry save must store it afterwards.
  const serverIds = async () => new Set((await fetch(new URL('/api/posts', url)).then((r) => r.json())).posts.map((p) => p.id));
  const known = await serverIds();
  const refuse = (route) => {
    const body = route.request().method() === 'PUT' ? route.request().postDataJSON() : null;
    if (body?.title?.endsWith('· 3')) return route.fulfill({ status: 400, json: { ok: false, error: 'Test: slide 3 refused' } });
    return route.fallback();
  };
  await page.route('**/api/posts/*', refuse);
  await page.getByTestId('assistant-input').fill('صمّم كاروسيل آخر من عشر شرائح.');
  await page.getByTestId('assistant-send').click();
  await page.getByTestId('assistant-reply').filter({ hasText: 'not all of them are saved yet' }).filter({ hasText: '(1 of 10 not saved: Test: slide 3 refused)' }).waitFor();
  assert.equal(await page.getByTestId('assistant-reply').filter({ hasText: 'Your 10 editable slides are ready.' }).count(), 1, 'no second "ready" receipt for a half-saved set');
  const newIds = (await page.evaluate(() => window.__studio.getState().posts.map((p) => p.id))).filter((id) => !known.has(id));
  assert.equal(newIds.length, 10);
  const missing = () => serverIds().then((ids) => newIds.filter((id) => !ids.has(id)));
  assert.equal((await missing()).length, 1, 'exactly the refused slide is missing on disk');
  console.log('PASS a refused slide: the chat says not all slides are saved, the other nine are stored');

  await page.unroute('**/api/posts/*', refuse);
  await page.getByTestId('retry-save').click();
  const retryDeadline = Date.now() + 12000;
  let left = await missing();
  while (left.length && Date.now() < retryDeadline) { await new Promise((resolve) => setTimeout(resolve, 150)); left = await missing(); }
  assert.deepEqual(left, [], 'Retry save stores the refused slide');
  console.log('PASS Retry save completes the slide set');

  // The profile's identity: its colours, texture and (allowed) fonts are what the composer builds with.
  const { presets, fonts: allowedFonts } = (await agent('catalog', {})).result;
  const identity = presets.find((p) => p.id === 'midnight-brass');
  assert.ok((await agent('set_profile_preset', { preset: identity.id })).ok);
  const viewBefore = visible.size;
  const own = await agent('compose_images', { title: 'هوية', look: 'ink', format: 'feed', slides: [
    { layout: 'cover', title: 'ليل الديار' }, { layout: 'editorial', title: 'نحاس الذاكرة', body: 'كلّما عاد المرء إلى مكانٍ قديم، استعاد شيئًا من ذاكرته.' },
  ] });
  assert.ok(own.ok, JSON.stringify(own));
  assert.deepEqual(own.result.identity, { id: identity.id, name: identity.name });
  const allowedNames = new Set(allowedFonts.map((f) => f.family));
  const wanted = [identity.fonts.display, identity.fonts.brand].find((f) => allowedNames.has(f));
  assert.ok(allowedNames.has(own.result.fonts.title), 'the title font is an allowed font: ' + own.result.fonts.title);
  if (wanted) assert.equal(own.result.fonts.title, wanted, 'the identity\'s own title font is used when it is allowed');
  if (allowedNames.has(identity.fonts.body)) assert.equal(own.result.fonts.body, identity.fonts.body);
  const made = await page.evaluate((ids) => window.__studio.getState().posts.filter((p) => ids.includes(p.id)), own.result.slides.map((s) => s.id));
  const [cover, inside] = own.result.slides.map((s) => made.find((p) => p.id === s.id));
  assert.equal(inside.palette.paper, identity.palette.paper, 'a light slide wears the identity colours');
  assert.equal(inside.palette.accent, identity.palette.accent);
  assert.equal(cover.palette.paper, identity.palette.paper, 'a dark (ink) cover of a dark identity keeps its dark paper');
  assert.ok(made.every((p) => p.presetId === identity.id && p.textureId === 'fine-dark-grain'));
  console.log('PASS the composer builds with the active identity (' + identity.name + ', ' + own.result.fonts.title + ')');

  assert.equal(own.result.saved, true);
  assert.equal(own.result.ready, !own.result.slides.some((s) => s.errors.length), '"ready" means saved and no slide has an export error');
  assert.ok(own.result.slides.every((s) => Array.isArray(s.errors) && Array.isArray(s.warnings)), 'every slide was checked');
  assert.equal(visible.size, viewBefore + 1, 'the check does not flip through the slides on screen');
  for (const s of own.result.slides) {
    await page.evaluate((id) => window.__studio.getState().selectPost(id), s.id);
    await page.locator('.studio-canvas[data-post-id="' + s.id + '"]').waitFor();
    await page.waitForFunction(() => document.fonts.status === 'loaded');
    await new Promise((resolve) => setTimeout(resolve, 700));
    const live = await agent('qa', {});
    assert.deepEqual(live.result.issues.filter((i) => i.severity === 'error').map((i) => i.message), s.errors, 'the off-screen check agrees with the canvas on ' + s.id);
  }
  console.log('PASS ready only after save and a check of every slide (off screen agrees with the canvas)');

  // The quality panel says "Ready to export" only for a stored post: an unsaved one shows Retry save instead.
  const clean = own.result.slides.find((s) => !s.errors.length && !s.warnings.length);
  assert.ok(clean, 'a composed slide has no issues: ' + JSON.stringify(own.result.slides));
  await page.evaluate((id) => window.__studio.getState().selectPost(id), clean.id);
  await page.getByTestId('assistant-close').click();
  await page.getByTestId('qa-badge').first().click();
  await page.getByTestId('qa-ok').waitFor();
  const refuseClean = (route) => route.request().method() === 'PUT' ? route.fulfill({ status: 400, json: { ok: false, error: 'Test: refused' } }) : route.fallback();
  await page.route('**/api/posts/' + clean.id, refuseClean);
  await page.evaluate((id) => window.__studio.setState((s) => ({ posts: s.posts.map((p) => (p.id === id ? { ...p, title: p.title + ' ·' } : p)) })), clean.id);
  await page.getByTestId('qa-unsaved').filter({ hasText: 'Retry save' }).waitFor();
  assert.equal(await page.getByTestId('qa-ok').count(), 0, 'no "Ready to export" while the post is not saved');
  await page.unroute('**/api/posts/' + clean.id, refuseClean);
  await page.getByTestId('retry-save').click();
  await page.getByTestId('qa-ok').waitFor();
  console.log('PASS the quality panel shows "Ready to export" only once the post is saved');
  const light = presets.find((p) => p.id === 'warm-paper-ink');
  assert.ok((await agent('set_profile_preset', { preset: light.id })).ok);
  const lit = await agent('compose_images', { title: 'ورق', look: 'ink', format: 'feed', slides: [{ layout: 'cover', title: 'ورق وحبر' }] });
  assert.ok(lit.ok, JSON.stringify(lit));
  const litPost = await page.evaluate((id) => window.__studio.getState().posts.find((p) => p.id === id), lit.result.slides[0].id);
  assert.deepEqual([litPost.palette.paper, litPost.palette.ink], [light.palette.ink, light.palette.paper], 'a dark cover of a light identity swaps its paper and ink');
  assert.equal(litPost.followProfile, false, 'the inverted slide keeps its own look');
  console.log('PASS a light identity: its dark cover is the identity inverted');
  assert.ok((await agent('set_profile_preset', { preset: null })).ok);
} finally {
  await browser.close();
}
