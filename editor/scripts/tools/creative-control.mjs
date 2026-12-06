import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');
const DATA = path.resolve(ROOT, process.env.QABAS_DATA_DIR || 'data'); // the same data folder the studio uses
const EXPORTS = path.join(DATA, 'exports');
fs.mkdirSync(EXPORTS, { recursive: true });

let browser = null;
async function createMasterpiece() {
  console.log('Connecting to Qabas Studio...');
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // 1. Navigate to editor
  await page.goto(`http://localhost:${process.env.PORT || 8765}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  // 2. Programmatically create a new custom post with full creative control
  const newPost = {
    id: 'antigravity-qabas-masterpiece',
    title: 'أنوار الحكمة والشعر',
    format: 'feed',
    styleId: 'coral-glossary',
    textureId: 'stone-paper',
    textureConfig: {
      tint: '#D4AF37',
      intensity: 0.22,
      scale: 1.2,
      blend: 'multiply'
    },
    palette: {
      paper: '#0B1322',      // Midnight deep navy
      ink: '#F8F6F0',        // Pearl white
      accent: '#D4AF37',     // Andalusian gold
      muted: '#8E9AA8'       // Soft slate
    },
    elements: [
      {
        id: 'bg-card',
        type: 'card',
        x: 50,
        y: 50,
        width: 88,
        height: 86,
        rotation: 0,
        opacity: 0.15,
        zIndex: 1,
        color: '#D4AF37',
        borderWidth: 1.5,
        borderRadius: 8
      },
      {
        id: 'rotated-tag',
        type: 'label',
        x: 18,
        y: 18,
        width: 28,
        height: 4,
        rotation: -8,       // Creative dynamic rotation
        opacity: 0.95,
        zIndex: 4,
        fontFamily: 'Aref Ruqaa',
        fontSize: 22,
        fontSizeAuto: true,
        letterSpacing: 2,
        fontWeight: 700,
        textAlign: 'center',
        color: '#D4AF37',
        text: '✦ رَوَائِعُ القَبَس ✦'
      },
      {
        id: 'main-verse',
        type: 'verse',
        x: 50,
        y: 44,
        width: 82,
        height: 28,
        rotation: 0,
        opacity: 1,
        zIndex: 5,
        fontFamily: 'Amiri',
        fontSize: 54,
        fontSizeAuto: true,
        lineHeight: 2.1,
        letterSpacing: 0,
        fontWeight: 400,
        textAlign: 'center',
        color: '#F8F6F0',
        baytLayout: 'stacked',
        text: '{muted|أَعَزُّ مَكانٍ في الدُنى} *سَرجُ سابِحٍ*\n==وَخَيرُ جَليسٍ فِي الزَمانِ كِتابُ=='
      },
      {
        id: 'author-reflection',
        type: 'paragraph',
        x: 50,
        y: 68,
        width: 70,
        height: 10,
        rotation: 0,
        opacity: 0.9,
        zIndex: 4,
        fontFamily: 'Noto Naskh Arabic',
        fontSize: 24,
        fontSizeAuto: true,
        lineHeight: 1.6,
        letterSpacing: 0,
        fontWeight: 400,
        textAlign: 'center',
        color: '#8E9AA8',
        text: '— أَبُو الطَّيِّبِ المُتَنَبِّي —'
      },
      {
        id: 'footer-logo',
        type: 'logo',
        x: 50,
        y: 86,
        width: 25,
        height: 5,
        rotation: 0,
        opacity: 1,
        zIndex: 5,
        fontFamily: 'Reem Kufi',
        fontSize: 28,
        fontSizeAuto: false,
        lineHeight: 1.2,
        letterSpacing: 4,
        fontWeight: 600,
        textAlign: 'center',
        color: '#D4AF37',
        variant: 'text',
        text: 'قَـبَـس'
      }
    ],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    followProfile: false,
    presetId: 'midnight-brass'
  };

  // 3. Save post to disk and update state
  // temp file then rename: the running studio never reads a half-written post
  const postFile = path.join(DATA, 'posts', `${newPost.id}.json`);
  fs.mkdirSync(path.dirname(postFile), { recursive: true });
  fs.writeFileSync(`${postFile}.${process.pid}.tmp`, JSON.stringify(newPost, null, 2));
  fs.renameSync(`${postFile}.${process.pid}.tmp`, postFile);

  // 4. Reload page in Playwright to render live canvas
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // 5. Select this post
  await page.evaluate((id) => {
    const s = window.__studio.getState();
    s.selectPost(id);
  }, newPost.id);
  await page.waitForTimeout(1000);

  // 6. Capture rendered canvas screenshot
  const canvasEl = page.locator('.studio-canvas');
  const screenshotPath = path.join(EXPORTS, 'creative-qabas-showcase.png');
  await canvasEl.screenshot({ path: screenshotPath });

  console.log(`Successfully generated and exported: ${screenshotPath}`);
  await browser.close();
}

// a failed run must not look like success, nor leave Chrome running
createMasterpiece().catch(async (e) => { console.error(e); process.exitCode = 1; await browser?.close().catch((e2) => console.error('Closing Chrome:', e2)); });
