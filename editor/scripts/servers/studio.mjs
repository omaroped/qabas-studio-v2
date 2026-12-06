// `npm run studio` — starts Qabas Studio on http://localhost:8765 and opens the browser.
import { spawn, exec } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = process.env.PORT || 8765;
const HOST = process.env.QABAS_HOST || '127.0.0.1';
const url = `http://${HOST}:${PORT}`;
// next's own bin under node (not npx): npx does not pass a stop on, so `kill` left next dev holding the port
const NEXT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'node_modules', 'next', 'dist', 'bin', 'next');
const child = spawn(process.execPath, [NEXT, 'dev', '-H', HOST, '-p', String(PORT)], { stdio: ['inherit', 'pipe', 'inherit'] });
let opened = false;
child.stdout.on('data', (buf) => {
  process.stdout.write(buf);
  if (!opened && /Ready|ready in/i.test(buf.toString())) {
    opened = true;
    // warm up the first page so the browser opens on a ready editor
    fetch(url).catch((e) => console.warn('Warm-up request failed:', e.message)).finally(() => {
      const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start ""' : 'xdg-open';
      if (!process.env.NO_OPEN) exec(`${cmd} ${url}`, (e) => { if (e) console.warn(`Could not open the browser (${e.message}). Open ${url} yourself.`); });
      console.log(`\n  Qabas Studio is running at ${url}\n`);
    });
  }
});
child.on('exit', (code) => process.exit(code ?? 0));
// `kill <pid>` of this script stops next dev too
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { if (child.exitCode === null) child.kill(sig); });
