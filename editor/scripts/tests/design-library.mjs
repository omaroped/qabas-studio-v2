// Run against an isolated studio (the test creates a carousel and component variants).
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { chromium } from 'playwright';

const url = new URL(process.env.STUDIO_URL || 'http://127.0.0.1:8822');
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname) && url.port && url.port !== '8765' && process.env.QABAS_DATA_DIR, 'Use an isolated test studio.');
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url.href);
  const ready = () => page.waitForFunction(() => window.__studio?.getState().currentPost());
  async function waitForSaved(predicate, argument) {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      if (await page.evaluate(predicate, argument)) return;
      await page.waitForTimeout(100);
    }
    assert.fail('Timed out waiting for saved test data');
  }
  await ready();
  const select = (post, element) => page.evaluate(([post, element]) => {
    const s = window.__studio.getState();
    s.selectPost(post);
    s.selectElement(element);
  }, [post, element]);
  const domColor = (id, value) => page.waitForFunction(([id, value]) => {
    const text = document.querySelector('.studio-canvas [data-el-id="' + id + '"] [data-text-inner]');
    return text && getComputedStyle(text).color === value;
  }, [id, value]);
  const current = () => page.evaluate(() => window.__studio.getState().currentPost());
  const cover = await page.evaluate(() => {
    const s = window.__studio.getState();
    s.newPost();
    const post = s.currentPost();
    const text = post.elements.find((e) => 'fontSize' in e && e.type !== 'seal');
    const template = { ...text, type: 'headline', hidden: false, locked: false, stack: undefined, boxed: false, width: 65, height: 12, x: 50, color: '#222222', fontSize: 40, fontSizeAuto: false };
    const elements = [{ ...template, id: 'named', text: 'عنوان', y: 30 }, { ...template, id: 'literal', text: 'توقيع', y: 65 }];
    // A legacy document with literal colours and no token / variant metadata goes through real persistence.
    window.__studio.setState((state) => ({ posts: state.posts.map((p) => p.id === post.id ? { ...p, stacks: [], elements } : p) }));
    return post.id;
  });
  await waitForSaved(async (id) => (await (await fetch('/api/posts')).json()).posts.find((p) => p.id === id)?.elements?.length === 2, cover);
  await page.reload();
  await ready();
  await select(cover, 'named');
  await domColor('named', 'rgb(34, 34, 34)');
  await page.getByTestId('section-Design tokens').click();
  await page.getByRole('textbox', { name: 'Token name' }).fill('ink');
  await page.locator('[data-section="Design tokens"]').getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByTestId('token-binding').selectOption('ink');
  const second = await page.evaluate(() => window.__studio.getState().addSlide('شريحة ثانية'));
  const child = await current();
  const named = child.elements.find((el) => el.colorToken === 'ink').id;
  const literal = child.elements.find((el) => !el.colorToken).id;
  await select(cover, 'named');
  await page.getByTestId('token-swatch').fill('#126543');
  await domColor('named', 'rgb(18, 101, 67)');
  await domColor('literal', 'rgb(34, 34, 34)');
  await select(second, named);
  await domColor(named, 'rgb(18, 101, 67)');
  await domColor(literal, 'rgb(34, 34, 34)');
  assert.equal((await current()).colorTokens, undefined, 'only one slide stores the definitions');
  await waitForSaved(async (id) => (await (await fetch('/api/posts')).json()).posts.find((p) => p.id === id)?.colorTokens?.ink === '#126543', cover);
  await waitForSaved(async (id) => (await (await fetch('/api/posts')).json()).posts.find((p) => p.id === id)?.elements?.some((e) => e.colorToken === 'ink'), second);
  await page.reload();
  await ready();
  await select(second, named);
  await domColor(named, 'rgb(18, 101, 67)');
  await page.getByTestId('token-binding').selectOption('');
  assert.equal((await current()).elements.find((el) => el.id === named).color, '#126543');
  await page.evaluate(() => window.__studio.getState().undo());
  assert.equal((await current()).elements.find((el) => el.id === named).colorToken, 'ink');
  console.log('PASS legacy load, named colour across slides, fixed colour, reload, unlink and undo');

  await select(cover, 'literal');
  await page.getByTestId('component-make').click();
  const original = (await current()).elements.find((e) => e.id === 'literal').component.id;
  await page.locator('summary').filter({ hasText: 'Create variant' }).click();
  await page.getByRole('textbox', { name: 'Variant name' }).fill('صغير');
  await page.getByLabel('Variant size').selectOption('0.75');
  await page.getByRole('button', { name: 'Create variant', exact: true }).click();
  const small = (await current()).elements.find((e) => e.id === 'literal');
  assert.equal(small.fontSize, 30);
  assert.equal(small.width, 48.75);
  assert.equal(small.x, 50);
  const variant = small.component.id;
  assert.notEqual(variant, original);
  await page.getByLabel('Variant', { exact: true }).selectOption(original);
  assert.equal((await current()).elements.find((e) => e.id === 'literal').width, 65);
  await page.evaluate(() => window.__studio.getState().setLeftDock('components'));
  const insert = (id) => page.locator('[data-component-id="' + id + '"]').getByTestId('component-insert').click();
  await select(second, null);
  await insert(variant);
  await insert(original);
  const placements = await current();
  const smallCopy = placements.elements.find((e) => e.component?.id === variant).id;
  const originalCopy = placements.elements.find((e) => e.component?.id === original).id;
  await select(cover, 'literal');
  await page.evaluate(() => window.__studio.getState().updateElement('literal', { text: 'الأصل الجديد' }));
  await select(second, smallCopy);
  assert.equal((await current()).elements.find((e) => e.id === originalCopy).text, 'الأصل الجديد');
  assert.equal((await current()).elements.find((e) => e.id === smallCopy).text, 'توقيع');
  await page.evaluate((id) => window.__studio.getState().updateElement(id, { text: 'التوقيع الصغير' }), smallCopy);
  await select(cover, 'literal');
  await page.getByLabel('Variant', { exact: true }).selectOption(variant);
  assert.equal((await current()).elements.find((e) => e.id === 'literal').text, 'التوقيع الصغير');
  await page.evaluate(() => window.__studio.getState().undo());
  assert.equal((await current()).elements.find((e) => e.id === 'literal').component.id, original);
  await waitForSaved(async ({ variant, original }) => {
    const { components } = await (await fetch('/api/components')).json();
    return components.some((c) => c.id === variant && c.variant?.name === 'صغير' && c.parts[0].text === 'التوقيع الصغير') &&
      components.some((c) => c.id === original && c.parts[0].text === 'الأصل الجديد');
  }, { variant, original });
  await waitForSaved(async ({ second, originalCopy }) => {
    const { posts } = await (await fetch('/api/posts')).json();
    return posts.find((p) => p.id === second)?.elements.some((e) => e.id === originalCopy && e.text === 'الأصل الجديد');
  }, { second, originalCopy });
  await page.reload();
  await ready();
  await select(second, smallCopy);
  assert.equal(await page.getByLabel('Variant', { exact: true }).inputValue(), variant);
  try {
    await page.waitForFunction((id) => window.__studio.getState().currentPost()?.elements.some((e) => e.id === id && e.text === 'الأصل الجديد'), originalCopy, { timeout: 8000 });
  } catch (error) {
    console.error(await page.evaluate(async ({ second, originalCopy, original }) => {
      const current = window.__studio.getState().currentPost();
      const { components } = await (await fetch('/api/components')).json();
      const { posts } = await (await fetch('/api/posts')).json();
      return { current: current?.id, expected: second, open: current?.elements.find((e) => e.id === originalCopy)?.text,
        saved: posts.find((p) => p.id === second)?.elements.find((e) => e.id === originalCopy)?.text,
        master: components.find((c) => c.id === original)?.parts[0]?.text,
        recovery: (JSON.parse(sessionStorage.getItem('qabas-unsaved-v1') || '[]')).map((e) => ({ id: e.id, revision: e.revision })),
      };
    }, { second, originalCopy, original }));
    throw error;
  }
  console.log('PASS variant creation, size, independent edits, original propagation, switching, undo, reload');
  // Paint an isolated post to inspect the downloaded PNG, including the shape's transparent corners.
  const painted = await page.evaluate(() => {
    const s = window.__studio.getState();
    s.newPost();
    const post = s.currentPost();
    const tile = document.createElement('canvas');
    tile.width = tile.height = 40;
    const ctx = tile.getContext('2d');
    ctx.fillStyle = '#00ff00'; ctx.fillRect(0, 0, 40, 40);
    const box = { x: 50, y: 50, width: 40, height: 40, rotation: 0, opacity: 1, zIndex: 1 };
    const elements = [
      { ...box, type: 'image', id: 'photo', src: tile.toDataURL(), fit: 'cover', objectPosition: 'center', borderRadius: 0, fadeMask: false },
      { ...box, type: 'rule', id: 'bar', y: 80, height: 4, color: '#222222', colorToken: 'ink', thickness: 20 },
    ];
    window.__studio.setState((state) => ({ posts: state.posts.map((p) => p.id === post.id ? { ...p, elements, stacks: [], colorTokens: { ink: '#123456' }, textureConfig: { ...p.textureConfig, intensity: 0 } } : p) }));
    return post.id;
  });
  await select(painted, 'photo');
  for (const shape of ['arch', 'mihrab', 'star']) {
    await page.getByTestId('photo-mask').selectOption(shape);
    await page.waitForFunction(() => [...document.querySelectorAll('.studio-canvas [data-el-id="photo"] div')].some((el) => getComputedStyle(el).clipPath !== 'none'));
  }
  await select(painted, null);
  await page.getByTestId('paper-gradient').click();
  await page.locator('input[aria-label="Start colour"]').fill('#ff0000');
  await page.locator('input[aria-label="End colour"]').fill('#0000ff');
  await waitForSaved(async (id) => (await (await fetch('/api/posts')).json()).posts.find((p) => p.id === id)?.paperGradient?.to === '#0000ff', painted);
  await page.reload();
  await ready();
  await select(painted, null);
  assert.equal((await current()).elements.find((e) => e.id === 'photo').maskShape, 'star');
  await page.evaluate(() => window.__studio.getState().setLeftDock('render'));
  const download = page.waitForEvent('download', { timeout: 60000 });
  await page.getByTestId('export-btn').click();
  const png = sharp(await (await download).path());
  const { data, info } = await png.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  function pixel(x, y) {
    const at = (Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * info.channels;
    return Array.from(data.subarray(at, at + 3));
  }
  assert.deepEqual(pixel(0.5, 0.5), [0, 255, 0], 'star centre');
  assert.ok(pixel(0.32, 0.32)[1] < 15, 'star corner clips the photo');
  assert.deepEqual(pixel(0.5, 0.8), [18, 52, 86], 'export uses the token');
  assert.ok(pixel(0.02, 0.1)[0] > 230 && pixel(0.98, 0.1)[2] > 230, 'both ends of the gradient reach PNG');
  console.log('PASS photo masks and gradient persist; exported pixels match mask, gradient and colour token');

  await page.evaluate(() => window.__studio.getState().setLeftDock('versions'));
  await page.getByTestId('version-name').fill('قبل التعديل');
  await page.getByTestId('version-save').click();
  await page.getByTestId('version-row').waitFor();
  await page.evaluate(() => window.__studio.getState().updatePost({ colorTokens: { ink: '#abcdef' } }));
  await waitForSaved(async (id) => (await (await fetch('/api/posts')).json()).posts.find((p) => p.id === id)?.colorTokens?.ink === '#abcdef', painted);
  await page.reload();
  await ready();
  await page.evaluate(() => window.__studio.getState().setLeftDock('versions'));
  await page.getByTestId('version-restore').click();
  await page.waitForFunction(() => window.__studio.getState().currentPost()?.colorTokens?.ink === '#123456');
  console.log('PASS restoring a version recovers the token value');

  await select(cover, null);
  await page.evaluate(() => window.__studio.getState().setLeftDock('presets'));
  const kitFile = page.waitForEvent('download');
  await page.getByTestId('brandkit-name').fill('هوية الاختبار');
  await page.getByTestId('brandkit-export').click();
  await page.getByTestId('brandkit-file').setInputFiles(await (await kitFile).path());
  await page.getByTestId('brandkit-confirm').click();
  await waitForSaved(async () => (await (await fetch('/api/profile')).json()).brandKit?.name === 'هوية الاختبار');
  await page.reload();
  await ready();
  assert.equal(await page.evaluate(async () => (await (await fetch('/api/profile')).json()).brandKit.name), 'هوية الاختبار');
  console.log('PASS imported brand kit survives profile changes and reload');
  await select(painted, 'photo');
  await page.evaluate(() => window.__studio.getState().setShowShortcuts(true));
  const lockKey = page.getByTestId('shortcut-lock');
  assert.equal(await lockKey.locator('option').filter({ hasText: /^H$/ }).isDisabled(), true);
  await lockKey.selectOption('J');
  await page.reload();
  await ready();
  await select(painted, 'photo');
  await page.locator('.studio-canvas [data-el-id="photo"]').focus();
  await page.keyboard.press('j');
  await page.waitForFunction(() => window.__studio.getState().selectedElement()?.locked === true);
  await page.evaluate(() => window.__studio.getState().setShowShortcuts(true));
  await page.getByRole('button', { name: 'Reset shortcuts' }).click();
  assert.equal(await lockKey.inputValue(), 'L');
  await page.evaluate(() => window.__studio.getState().setShowShortcuts(false));
  console.log('PASS custom shortcut survives reload, disables conflicts and can reset');

  await page.getByTestId('toggle-rulers').click();
  await page.getByTestId('ruler-x').waitFor();
  const ruler = await page.getByTestId('ruler-x').boundingBox();
  const canvas = await page.locator('.studio-canvas').boundingBox();
  await page.mouse.move(ruler.x + ruler.width * 0.4, ruler.y + ruler.height / 2);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width * 0.4, canvas.y + canvas.height * 0.3, { steps: 6 });
  await page.mouse.up();
  const guide = page.getByTestId('manual-guide');
  await guide.waitFor();
  assert.ok(Math.abs((await current()).guides[0].at - 30) < 1);
  await waitForSaved(async (id) => (await (await fetch('/api/posts')).json()).posts.find((p) => p.id === id)?.guides?.length === 1, painted);
  await page.reload();
  await ready();
  await select(painted, null);
  await guide.focus();
  await page.keyboard.press('Delete');
  assert.equal((await current()).guides.length, 0);
  await page.evaluate(() => window.__studio.getState().undo());
  assert.equal((await current()).guides.length, 1);
  console.log('PASS ruler drag creates a saved guide; keyboard delete and undo work');
  await page.getByTestId('toggle-freehand').click();
  const drawing = page.getByTestId('freehand-surface');
  const bounds = await drawing.boundingBox();
  assert.ok(bounds);
  await page.mouse.move(bounds.x + bounds.width * 0.24, bounds.y + bounds.height * 0.18);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.58, bounds.y + bounds.height * 0.28, { steps: 7 });
  await page.mouse.move(bounds.x + bounds.width * 0.66, bounds.y + bounds.height * 0.7, { steps: 9 });
  await page.mouse.up();
  const path = (await current()).elements.find((e) => e.type === 'path');
  assert.ok(path?.points.length > 10);
  await page.evaluate(() => window.__studio.getState().undo());
  assert.ok(!(await current()).elements.some((e) => e.id === path.id));
  await page.evaluate(() => window.__studio.getState().redo());
  await waitForSaved(async ({ id, pathId }) => (await (await fetch('/api/posts')).json()).posts.find((p) => p.id === id)?.elements.some((e) => e.id === pathId), { id: painted, pathId: path.id });
  await page.reload();
  await ready();
  await select(painted, path.id);
  const stroke = page.locator('.studio-canvas [data-el-id="' + path.id + '"] path');
  await stroke.waitFor();
  assert.equal(await stroke.getAttribute('stroke-width'), '5');
  await page.locator('[data-section="Freehand path"] input[aria-label="Hex colour"]').fill('#ff0088');
  await page.locator('[data-section="Freehand path"] input[aria-label="Hex colour"]').press('Enter');
  await page.waitForFunction((id) => window.__studio.getState().currentPost()?.elements.find((e) => e.id === id)?.color.toUpperCase() === '#FF0088', path.id);
  await page.evaluate(() => window.__studio.getState().setLeftDock('render'));
  const strokeDownload = page.waitForEvent('download', { timeout: 60000 });
  await page.getByTestId('export-btn').click();
  const raster = await sharp(await (await strokeDownload).path()).removeAlpha().raw().toBuffer();
  let magenta = 0;
  for (let i = 0; i < raster.length; i += 3) if (raster[i] > 245 && raster[i + 1] < 12 && Math.abs(raster[i + 2] - 136) < 10) magenta++;
  assert.ok(magenta > 400, 'the coloured vector stroke reaches the PNG');
  console.log('PASS drawn vector persists, supports undo and redo, recolours and exports');

  if (process.env.QABAS_TEST_FONT) {
    const fontPost = await page.evaluate(() => {
      const state = window.__studio.getState();
      state.newPost('hairline-classic', 'feed');
      const p = state.currentPost();
      const text = p.elements.find((e) => e.type === 'verse' || e.type === 'headline');
      const sample = { ...text, id: 'named', text: 'عُنْوَانٌ', x: 50, y: 45, width: 70, height: 20,
        fontSize: 64, color: '#222222', colorToken: undefined, boxed: false, stack: undefined };
      window.__studio.setState((s) => ({ posts: s.posts.map((post) => post.id !== p.id ? post :
        { ...post, elements: [sample], stacks: [], followProfile: false, palette: { ...p.palette, paper: '#FFFFFF' } }) }));
      return p.id;
    });
    await select(fontPost, 'named');
    await page.getByTestId('font-picker').click();
    const uploader = page.getByTestId('upload-font');
    await uploader.setInputFiles({ name: 'invalid.ttf', mimeType: 'font/ttf', buffer: Buffer.from('not a font') });
    await page.getByText('Could not upload the font', { exact: true }).waitFor();
    await uploader.setInputFiles(process.env.QABAS_TEST_FONT);
    await page.locator('[data-font-row="Qabas Test Upload"]').click();
    await waitForSaved(() => document.fonts.load('40px "Qabas Test Upload"', 'عنوان').then((faces) => faces.length > 0));
    await waitForSaved(async (id) => (await (await fetch('/api/posts')).json()).posts.find((p) => p.id === id)?.elements.some((e) => e.id === 'named' && e.fontFamily === 'Qabas Test Upload'), fontPost);
    await page.reload();
    await ready();
    await select(fontPost, 'named');
    await waitForSaved(() => document.fonts.load('40px "Qabas Test Upload"', 'عنوان').then((faces) => faces.length > 0));
    const coverage = await page.evaluate(async () => (await (await fetch('/api/fonts/check', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ id: 'title', family: 'Qabas Test Upload', text: 'عُنْوَانٌ' }] }),
    })).json()).results.title);
    assert.deepEqual(coverage, []);
    const exportFont = page.waitForEvent('download', { timeout: 30000 }).catch(async (error) => {
      console.error(await page.getByTestId('export-blocked').count() ? await page.getByTestId('export-blocked').textContent() : 'No export-blocked banner');
      console.error(await page.getByRole('status').allTextContents());
      throw error;
    });
    await page.evaluate(() => window.__studio.getState().setLeftDock('render'));
    await page.getByTestId('export-btn').click();
    assert.ok((await sharp(await (await exportFont).path()).metadata()).width >= 1080);
    console.log('PASS invalid font refused; uploaded Arabic font persists, loads and exports');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
