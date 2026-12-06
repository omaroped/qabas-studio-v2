import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium, devices } from 'playwright';

const url = process.env.STUDIO_URL || 'http://localhost:8765';
const data = path.resolve(process.env.QABAS_DATA_DIR || 'data');
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'qabas-video-test-'));
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const ffprobe = process.env.FFPROBE_PATH || 'ffprobe';
const sound = path.join(output, 'tone.wav');
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ids = [];

try {
  execFileSync(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', sound]);

  for (const [format, mobile] of [['reel', false], ['story', true]]) {
    const page = await browser.newPage(mobile ? devices['iPhone 13'] : { viewport: { width: 1440, height: 900 } });
    await page.goto(url);
    await page.waitForFunction(() => !!window.__studio?.getState().currentPost());
    const id = await page.evaluate((format) => {
      const store = window.__studio.getState();
      store.newPost('hairline-classic', format);
      return window.__studio.getState().currentPostId;
    }, format);
    ids.push(id);
    if (mobile) {
      await page.getByTestId('topbar-export').tap();
      await page.getByTestId('sheet-render').waitFor();
    } else {
      await page.getByRole('button', { name: 'Check & export', exact: true }).click();
    }

    await page.getByTestId('video-duration').fill('3');
    if (mobile) await page.getByTestId('video-audio').setInputFiles(sound);
    const responsePromise = page.waitForResponse((response) => response.url().endsWith('/api/exports/video'), { timeout: 45_000 });
    const downloadPromise = page.waitForEvent('download', { timeout: 45_000 }).catch((error) => error);
    await page.getByTestId('export-video').click();
    const response = await responsePromise;
    const saved = await response.json();
    assert.equal(response.status(), 200, JSON.stringify(saved));
    const download = await downloadPromise;
    if (download instanceof Error) throw download;
    const name = download.suggestedFilename();
    assert.equal(name, saved.fileName);
    assert.match(name, /\.mp4$/);
    const disk = path.join(data, 'exports', name);
    assert.equal(await download.failure(), null);
    assert.deepEqual(await fs.readFile(await download.path()), await fs.readFile(disk));

    const { streams, format: container } = JSON.parse(execFileSync(ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', disk], { encoding: 'utf8' }));
    const video = streams.find((stream) => stream.codec_type === 'video');
    assert.deepEqual([video.codec_name, video.width, video.height, video.avg_frame_rate, video.pix_fmt], ['h264', 1080, 1920, '30/1', 'yuv420p']);
    assert.ok(Math.abs(Number(container.duration) - 3) < 0.1);
    assert.equal(streams.find((stream) => stream.codec_type === 'audio')?.codec_name, mobile ? 'aac' : undefined);
    console.log(`PASS ${format}: 1080×1920, H.264, 30 fps, 3 seconds, ${mobile ? 'AAC audio' : 'silent'}, saved and downloaded`);
    await page.close();
  }

  const invalid = new FormData();
  invalid.set('frame', new Blob(['not a PNG'], { type: 'image/png' }), 'frame.png');
  invalid.set('seconds', '3');
  const response = await fetch(`${url}/api/exports/video`, { method: 'POST', body: invalid });
  assert.equal(response.status, 400);
  console.log('PASS invalid frame is rejected');
} finally {
  await browser.close();
  await Promise.all(ids.map((id) => fetch(`${url}/api/posts/${id}`, { method: 'DELETE' })));
  await fs.rm(output, { recursive: true, force: true });
}
