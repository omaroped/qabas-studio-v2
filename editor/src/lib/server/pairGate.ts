import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// Phone pairing, the part the request gate (src/proxy.ts) needs: who may use the studio through the private link.
// The studio only answers its own computer (127.0.0.1). While Omar shares it with his phone, one more name is let in —
// the private link's host — and only for a browser that redeemed the one-time pairing code (it then holds a session
// cookie). The tunnel process itself lives in pairing.ts; both share this state through globalThis.

export const PAIR_COOKIE = 'qabas_pair';
export const CODE_LIFETIME_MS = 10 * 60 * 1000;
const MAX_PHONES = 3;

export type PairAgent = 'claude-code' | 'agy';
export interface PairState {
  host: string | null;      // the private link's host ("x-y-z.trycloudflare.com"), null when not shared
  origin: string | null;    // "https://x-y-z.trycloudflare.com"
  code: { hash: Buffer; expires: number } | null; // one-time code (only its hash is kept)
  sessions: Buffer[];       // hashes of paired browsers' cookies, newest last
  agent: PairAgent;         // the AI the phone is switched to when it joins
}

const g = globalThis as unknown as { __qabasPair?: PairState };
export const pairState = (): PairState => (g.__qabasPair ??= { host: null, origin: null, code: null, sessions: [], agent: 'claude-code' });

const hash = (value: string) => createHash('sha256').update(value).digest();
const token = (bytes: number) => randomBytes(bytes).toString('base64url');

/** Is this Host header the shared private link? */
export function isPairHost(host: string | null): boolean {
  const s = pairState();
  return !!host && !!s.host && host.toLowerCase() === s.host;
}

/** A fresh one-time code (the old one stops working). */
export function newPairCode(): { code: string; expires: number } {
  const code = token(16), expires = Date.now() + CODE_LIFETIME_MS;
  pairState().code = { hash: hash(code), expires };
  return { code, expires };
}

/** Trade the one-time code for a session cookie value; null when the code is wrong, used or expired. */
export function redeemPairCode(code: string | null): string | null {
  const s = pairState();
  if (!code || !s.code || Date.now() > s.code.expires || !timingSafeEqual(hash(code), s.code.hash)) return null;
  s.code = null; // works once
  const session = token(32);
  s.sessions = [...s.sessions, hash(session)].slice(-MAX_PHONES);
  return session;
}

export function validPairSession(cookie: string | undefined): boolean {
  if (!cookie) return false;
  const h = hash(cookie);
  return pairState().sessions.some((s) => timingSafeEqual(s, h));
}

/** Forget the link, the code and every paired phone. */
export function clearPairing(): void {
  const s = pairState();
  s.host = null; s.origin = null; s.code = null; s.sessions = [];
}
