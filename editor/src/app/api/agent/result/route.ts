import { NextResponse } from 'next/server';
import { bus } from '@/lib/server/agentBus';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const { id, ...result } = await req.json();
  bus.waiting.get(id)?.(result);
  return NextResponse.json({ ok: true });
}
