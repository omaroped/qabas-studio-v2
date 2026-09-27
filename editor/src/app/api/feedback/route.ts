import { NextResponse } from 'next/server';
import { addFeedback, readFeedback } from '@/lib/server/taste';

export const dynamic = 'force-dynamic';
export async function GET() { return NextResponse.json({ feedback: readFeedback() }); }
export async function POST(req: Request) {
  const f = await req.json();
  if (f.rating !== 'like' && f.rating !== 'dislike') return NextResponse.json({ ok: false, error: 'rating must be like or dislike' }, { status: 400 });
  addFeedback({ ...f, at: Date.now() });
  return NextResponse.json({ ok: true });
}
