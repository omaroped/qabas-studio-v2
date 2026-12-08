import { spawn, ChildProcess } from 'child_process';
import { Resolver } from 'node:dns/promises';
import https from 'node:https';
import { clearPairing, newPairCode, pairState, type PairAgent } from './pairGate';

// Phone pairing, the tunnel part: a Cloudflare quick tunnel (cloudflared, free, no account) gives this studio a private
// https link for as long as Omar shares it. The phone opens the studio through it, so the assistant there runs on this
// computer's Claude Code / Antigravity sign-in — no key on the phone. Who may use the link is decided in pairGate.ts.

const TUNNEL_WAIT_S = 45;
const env = (k: string) => (process.env[k] ?? '').trim();
const cloudflared = () => env('QABAS_CLOUDFLARED') || 'cloudflared';
// test only: no tunnel; the test phone reaches the studio under this name (mapped to 127.0.0.1 in its browser)
const testHost = () => (env('QABAS_PAIR_TUNNEL') === 'off' ? env('QABAS_PAIR_HOST') || null : null);

// While the link's name is new, ask Cloudflare's own DNS, not this network's: a lookup that comes too early is
// remembered as "no such name" (for 60 s) by the router, and the phone on the same Wi-Fi would get that stale answer.
const publicDns = new Resolver({ timeout: 3000, tries: 2 });
publicDns.setServers(['1.1.1.1', '1.0.0.1']);

/** Does the private link reach this studio yet? Any answer from the studio (403 included) has its header. */
async function answersAsStudio(origin: string): Promise<boolean> {
  const name = new URL(origin).hostname;
  let address: string;
  try { [address] = await publicDns.resolve4(name); }
  catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOTFOUND' || code === 'ENODATA') return false; // not published yet
    console.warn('pairing: public DNS unreachable, asking this network instead', e); // e.g. port 53 blocked
    const r = await fetch(`${origin}/pair`, { signal: AbortSignal.timeout(8000), redirect: 'manual' });
    return !!r.headers.get('x-qabas-studio');
  }
  return new Promise((ok, fail) => {
    const req = https.get({ host: address, servername: name, headers: { host: name }, path: '/pair', timeout: 8000 }, (res) => { res.resume(); ok(!!res.headers['x-qabas-studio']); });
    req.on('timeout', () => req.destroy(new Error('no answer in 8 s')));
    req.on('error', fail);
  });
}

const g = globalThis as unknown as { __qabasPairTunnel?: ChildProcess | null; __qabasPairStarting?: Promise<string> | null };

export interface PairInfo { active: boolean; joinUrl: string | null; expires: number | null; phones: number; agent: PairAgent }

export function pairInfo(joinCode?: string): PairInfo {
  const s = pairState();
  const live = !!s.code && Date.now() < s.code.expires;
  return { active: !!s.origin, joinUrl: joinCode && s.origin ? `${s.origin}/pair?c=${joinCode}` : null, expires: live ? s.code!.expires : null, phones: s.sessions.length, agent: s.agent };
}

async function openTunnel(port: string): Promise<string> {
  const local = `http://127.0.0.1:${port}`;
  let child: ChildProcess;
  try { child = spawn(cloudflared(), ['tunnel', '--no-autoupdate', '--url', local], { stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { throw new Error(`Could not start cloudflared: ${(e as Error).message}`); }
  const stop = () => { try { child.kill('SIGTERM'); } catch (e) { console.error('pairing: stopping cloudflared', e); } };
  try {
    const origin = await new Promise<string>((ok, fail) => {
      let log = '';
      const timer = setTimeout(() => fail(new Error(`cloudflared gave no link within ${TUNNEL_WAIT_S} s. Check the internet connection.`)), TUNNEL_WAIT_S * 1000);
      const read = (d: Buffer) => { log = (log + d.toString('utf8')).slice(-8000); const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(log); if (m) { clearTimeout(timer); ok(m[0]); } };
      child.stdout!.on('data', read); child.stderr!.on('data', read);
      child.once('error', (e: NodeJS.ErrnoException) => { clearTimeout(timer); fail(new Error(e.code === 'ENOENT' ? 'cloudflared is not installed. It makes the private link the phone opens (docs/instagram-setup.md, step 6 installs it).' : e.message)); });
      child.once('exit', (code) => { clearTimeout(timer); fail(new Error(`cloudflared stopped (exit ${code}) before giving a link.`)); });
    });
    // a new quick-tunnel name takes a few seconds to be published
    const until = Date.now() + TUNNEL_WAIT_S * 1000;
    let last = '';
    for (;;) {
      try { if (await answersAsStudio(origin)) break; last = 'not reachable yet'; }
      catch (e) { last = (e as Error).message; }
      if (Date.now() > until) throw new Error(`The private link did not open in time (${last}). Check the internet connection.`);
      await new Promise((r) => setTimeout(r, 1500));
    }
    g.__qabasPairTunnel = child;
    child.once('exit', (code) => {
      if (g.__qabasPairTunnel !== child) return;
      console.error(`pairing: cloudflared stopped (exit ${code}); the phone link is closed`);
      g.__qabasPairTunnel = null; clearPairing();
    });
    return origin;
  } catch (e) { stop(); throw e; }
}

/** Share the studio with a phone: open the private link if needed and make a new one-time code. */
export async function startPairing(port: string, agent: PairAgent): Promise<PairInfo> {
  const s = pairState();
  s.agent = agent;
  if (!s.origin) {
    const host = testHost();
    if (host) { s.origin = `http://${host}`; }
    else {
      g.__qabasPairStarting ??= openTunnel(port).finally(() => { g.__qabasPairStarting = null; });
      s.origin = await g.__qabasPairStarting;
    }
    s.host = new URL(s.origin).host;
  }
  const { code } = newPairCode();
  return pairInfo(code);
}

/** Stop sharing: close the link and sign every phone out. */
export function stopPairing(): PairInfo {
  const child = g.__qabasPairTunnel;
  g.__qabasPairTunnel = null;
  if (child) { try { child.kill('SIGTERM'); } catch (e) { console.error('pairing: stopping cloudflared', e); } }
  clearPairing();
  return pairInfo();
}

process.once('exit', () => { g.__qabasPairTunnel?.kill('SIGTERM'); });
