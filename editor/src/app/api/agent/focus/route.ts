import { NextResponse } from 'next/server';
import { setFocused } from '@/lib/server/agentBus';
import { jsonObject } from '../../_body';

export const dynamic = 'force-dynamic';

// A studio tab says "I am the one Omar is using" (it got focus): AI commands go to it.
export async function POST(req: Request) {
  const body = await jsonObject(req);
  if (body instanceof Response) return body;
  if (typeof body.page === 'string') setFocused(body.page);
  return NextResponse.json({ ok: true });
}
