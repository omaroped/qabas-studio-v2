import { NextResponse } from 'next/server';

// Shared by the route handlers (a non-route file: Next does not serve it).
// A request body that is not a JSON object gets a clear 400 instead of a crash (500).
export type Body = Record<string, unknown>;

export async function jsonObject(req: Request): Promise<Body | Response> {
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'Invalid JSON.' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ ok: false, error: 'Send a JSON object.' }, { status: 400 });
  return body as Body;
}

export const bad = (error: string) => NextResponse.json({ ok: false, error }, { status: 400 });
export const isStringArray = (v: unknown, max = 1000): v is string[] => Array.isArray(v) && v.length <= max && v.every((s) => typeof s === 'string');
