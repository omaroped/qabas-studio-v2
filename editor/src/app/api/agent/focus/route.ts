import { NextResponse } from 'next/server';
import { setFocused } from '@/lib/server/agentBus';

export const dynamic = 'force-dynamic';

// A studio tab says "I am the one Omar is using" (it got focus): AI commands go to it.
export async function POST(req: Request) {
  const { page } = await req.json();
  if (typeof page === 'string') setFocused(page);
  return NextResponse.json({ ok: true });
}
