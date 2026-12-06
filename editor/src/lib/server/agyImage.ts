import fs from 'fs';
import path from 'path';
import { spawn, ChildProcess } from 'child_process';
import { loadConfig, ensureDir } from './config';
import { agySettingsFile } from './agy';
import { scanPhotos } from './photos';

// generate_image: the studio runs Antigravity (agy) headless with ONE job, "make this picture".
// agy's built-in image-generator saves the picture in its own folder: <agy settings dir>/brain/<conversation id>/.
// The conversation id comes back in agy's stream-json result, so the studio copies the file itself into
// data/generated/ (one of the photo folders → /api/photos/file/<id>). agy never needs shell or file tools.

export const ASPECTS = { square: 'square, 1:1', portrait: 'portrait, 4:5', story: 'tall portrait, 9:16', landscape: 'landscape, 16:9' } as const;
export type Aspect = keyof typeof ASPECTS;
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const TIME_LIMIT_S = 180;

export interface GeneratedImage { url: string; fileName: string; conversationId: string; seconds: number }

export function generatedDir(): string { return path.join(loadConfig().dataDir, 'generated'); }

/** Where agy keeps each conversation's files. The click test's stand-in writes into its own folder, never into Omar's agy data. */
function brainDir(stub: boolean): string {
  return stub ? path.join(loadConfig().dataDir, 'agy-images', 'stub-brain') : path.join(path.dirname(agySettingsFile()), 'brain');
}

function instruction(prompt: string, aspect: Aspect): string {
  return `Generate exactly ONE image with your image generator, then reply "done".
Picture: ${prompt}
Shape: ${ASPECTS[aspect]}.
It is the background photo of an Arabic poetry post; the studio adds the words later. So: no text, no letters, no words, no calligraphy, no logos, no watermarks, no frames.
Do not run commands, do not read or write files.`;
}

/** agy's image model has a free quota. When it is used up, agy only SAYS so in its answer (HTTP 429): turn that into
 *  one plain sentence with the reset time, so the chat tells Omar and does not retry with "a simpler description". */
export function quotaMessage(text: string): string | null {
  if (!/\b429\b|RESOURCE_EXHAUSTED|exhausted your capacity|quota (?:is )?(?:currently )?exhausted|quota exhaustion/i.test(text)) return null;
  const m = /reset(?:s)? (?:after|in) (?:approx(?:imately|\.)? )?(\d+h ?\d+m|\d+ hours?(?: and \d+ minutes?)?|\d+ minutes?)/i.exec(text);
  const when = m ? m[1].replace(/(\d+)h ?(\d+)m/, '$1 h $2 min') : 'a while';
  return `Google's free picture quota is used up for now (429): it resets in about ${when}. No picture was made. Do not try again before then; choose a fitting photo already in the library instead (list_photos, then use_photo), and tell Omar.`;
}

const g = globalThis as unknown as { __qabasAgyImage?: ChildProcess | null };
export const isGenerating = () => !!g.__qabasAgyImage;

/** Runs agy once and copies the picture it made into data/generated/. Throws a plain-language Error on failure. */
export function generateImage(prompt: string, aspect: Aspect, stub = false): Promise<GeneratedImage> {
  if (g.__qabasAgyImage) return Promise.reject(new Error('A picture is already being made. Wait for it first.'));
  const cfg = loadConfig();
  const cwd = ensureDir(path.join(cfg.dataDir, 'agy-images', 'work')); // empty folder: no .agents config, so this agy has no studio tools
  const brain = brainDir(stub);
  const [cmd, pre] = stub ? [process.execPath, [path.join(process.cwd(), 'scripts', 'tests', 'stubs', 'agy-stub.mjs')]] : [cfg.agyCommand, [] as string[]];
  const args = [...pre, '-p', instruction(prompt, aspect), '--output-format', 'stream-json', '--print-timeout', `${TIME_LIMIT_S}s`, ...(stub ? [] : cfg.agyArgs)];
  const t0 = Date.now();

  return new Promise<GeneratedImage>((resolve, reject) => {
    let child: ChildProcess;
    try {
      // stdin closed: agy waits forever on an open stdin pipe
      child = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...(stub ? { QABAS_AGY_BRAIN: brain } : {}) } });
    } catch (e) { reject(new Error(`Could not start "${cmd}": ${(e as Error).message}`)); return; }
    g.__qabasAgyImage = child;
    const killer = setTimeout(() => { try { child.kill('SIGTERM'); } catch (e) { console.error('agy image: could not stop agy', e); } }, (TIME_LIMIT_S + 20) * 1000);
    let buf = '', stderr = '', conv: string | null = null, status = '', agyError = '', said = '';
    const onLine = (line: string) => {
      if (!line.trim()) return;
      let ev: Record<string, any>;
      try { ev = JSON.parse(line); } catch { if (/AGY_ERROR/.test(line)) agyError = line.trim(); said += line + '\n'; return; }
      if (ev.event === 'init') conv = ev.conversation_id ?? conv;
      else if (ev.event === 'step_update' && ev.step_update?.text_delta) said = (said + ev.step_update.text_delta).slice(-8000);
      else if (ev.event === 'result') { const r = ev.result ?? {}; conv = r.conversation_id ?? conv; status = String(r.status ?? ''); agyError = r.error ? String(r.error) : agyError; said += `\n${r.response ?? ''}`; }
    };
    child.stdout!.on('data', (d: Buffer) => { buf += d.toString('utf8'); let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1); } });
    child.stderr!.on('data', (d: Buffer) => { stderr = (stderr + d.toString('utf8')).slice(-4000); });
    const done = (fn: () => void) => { clearTimeout(killer); g.__qabasAgyImage = null; fn(); };
    child.on('error', (e: NodeJS.ErrnoException) => done(() => reject(new Error(e.code === 'ENOENT' ? `The Antigravity CLI ("${cmd}") was not found. Install it and run "agy" once in a terminal to sign in.` : e.message))));
    child.on('close', (code) => done(() => {
      if (buf.trim()) onLine(buf);
      const why = agyError || stderr.trim().split('\n').filter((l) => /AGY_ERROR|error/i.test(l)).slice(-2).join(' ');
      if (!conv) return reject(new Error(why || `agy stopped (exit ${code}) without starting a conversation.`));
      if (status && !/success|ok|done|complete/i.test(status)) return reject(new Error(quotaMessage(`${said}\n${agyError}\n${stderr}`) || why || `agy status: ${status}`));
      const dir = path.join(brain, path.basename(conv)); // basename: the id names a folder, never a path
      let files: { p: string; t: number }[] = [];
      try {
        files = fs.readdirSync(dir).filter((f) => IMAGE_EXT.has(path.extname(f).toLowerCase()))
          .map((f) => ({ p: path.join(dir, f), t: fs.statSync(path.join(dir, f)).mtimeMs })).filter((f) => f.t >= t0 - 1000).sort((a, b) => b.t - a.t);
      } catch (e) { console.error('agy image: cannot read', dir, e); }
      if (!files.length) return reject(new Error(quotaMessage(`${said}\n${agyError}\n${stderr}`) || why || 'agy answered but made no picture. Try again with a simpler description.'));
      const src = files[0].p;
      const slug = prompt.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';
      const fileName = `${slug}-${Date.now()}${path.extname(src).toLowerCase()}`;
      const dest = path.join(ensureDir(generatedDir()), fileName);
      fs.copyFileSync(src, dest);
      const item = scanPhotos(true).find((x) => x.file === dest);
      if (!item) return reject(new Error(`The picture was saved (${dest}) but the photo library does not list it.`));
      resolve({ url: item.url, fileName, conversationId: conv, seconds: Math.round((Date.now() - t0) / 1000) });
    }));
  });
}
