import { NextResponse } from 'next/server';
import { bus } from '@/lib/server/agentBus';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const { id, ack, ...result } = await req.json();
  if (ack) {
    // the tab received the command: it may run it only if the studio has not given it to another tab meanwhile
    const confirm = bus.acks.get(id);
    confirm?.();
    return NextResponse.json({ ok: true, proceed: !!confirm });
  }
  bus.waiting.get(id)?.(result);
  return NextResponse.json({ ok: true });
}
