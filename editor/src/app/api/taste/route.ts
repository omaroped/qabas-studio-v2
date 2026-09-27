import { NextResponse } from 'next/server';
import { readTaste, writeTaste, feedbackSummary } from '@/lib/server/taste';

export const dynamic = 'force-dynamic';
// GET -> { bannedFonts, rules, feedback: summary }   PUT { bannedFonts?, rules? } -> saved taste
export async function GET() { return NextResponse.json({ ...readTaste(), feedback: feedbackSummary() }); }
export async function PUT(req: Request) {
  const body = await req.json();
  const cur = readTaste();
  return NextResponse.json(writeTaste({ bannedFonts: Array.isArray(body.bannedFonts) ? body.bannedFonts : cur.bannedFonts, rules: Array.isArray(body.rules) ? body.rules : cur.rules }));
}
