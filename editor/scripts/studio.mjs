// `npm run studio` — starts Qabas Studio on http://localhost:8765 and opens the browser.
import { spawn, exec } from 'node:child_process';

const PORT = process.env.PORT || 8765;
const HOST = process.env.QABAS_HOST || '127.0.0.1';
const url = `http://${HOST}:${PORT}`;
const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['next', 'dev', '-H', HOST, '-p', String(PORT)], { stdio: ['inherit', 'pipe', 'inherit'] });
let opened = false;
child.stdout.on('data', (buf) => {
  process.stdout.write(buf);
  if (!opened && /Ready|ready in/i.test(buf.toString())) {
    opened = true;
    // warm up the first page so the browser opens on a ready editor
    fetch(url).catch((e) => console.warn('Warm-up request failed:', e.message)).finally(() => {
      const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start ""' : 'xdg-open';
      if (!process.env.NO_OPEN) exec(`${cmd} ${url}`);
      console.log(`\n  Qabas Studio is running at ${url}\n`);
    });
  }
});
child.on('exit', (code) => process.exit(code ?? 0));
