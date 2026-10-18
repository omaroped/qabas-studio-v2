import { NextResponse } from 'next/server';
import { addFeedback, readFeedback, type Feedback } from '@/lib/server/taste';
import { jsonObject, bad } from '../_body';

export const dynamic = 'force-dynamic';
export async function GET() { return NextResponse.json({ feedback: readFeedback() }); }
export async function POST(req: Request) {
  const f = await jsonObject(req);
  if (f instanceof Response) return f;
  if (f.rating !== 'like' && f.rating !== 'dislike') return NextResponse.json({ ok: false, error: 'rating must be like or dislike' }, { status: 400 });
  if (f.note != null && typeof f.note !== 'string') return bad('note must be text');
  // the taste summary reads Object.values(fonts) of every line: one line without it would break the summary for good
  if (f.fonts != null && (typeof f.fonts !== 'object' || Array.isArray(f.fonts))) return bad('fonts must be an object');
  // one line per rating in feedback.jsonl: keep a runaway client from filling the disk
  if (JSON.stringify(f).length > 100_000) return bad('Feedback is too large.');
  addFeedback({ ...f, fonts: f.fonts ?? {}, at: Date.now() } as unknown as Feedback);
  return NextResponse.json({ ok: true });
}
