import { NextResponse } from 'next/server';
import { bus } from '@/lib/server/agentBus';
import { jsonObject, bad } from '../../_body';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = await jsonObject(req);
  if (body instanceof Response) return body;
  const { id, ...result } = body;
  if (typeof id !== 'string') return bad('Missing command id.');
  bus.waiting.get(id)?.(result as { ok: boolean });
  return NextResponse.json({ ok: true });
}
