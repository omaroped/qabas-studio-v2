import { NextResponse } from 'next/server';
import { readTaste, writeTaste, feedbackSummary } from '@/lib/server/taste';

export const dynamic = 'force-dynamic';
// GET -> { bannedFonts, rules, feedback: summary }   PUT { bannedFonts?, rules? } -> saved taste
export async function GET() { return NextResponse.json({ ...readTaste(), feedback: feedbackSummary() }); }
export async function PUT(req: Request) {
  const body = await req.json();
  const cur = readTaste();
  const pick = (k: 'bannedFonts' | 'rules' | 'favoriteFonts' | 'unfavoriteFonts') => (Array.isArray(body[k]) ? body[k] : cur[k]);
  return NextResponse.json(writeTaste({ bannedFonts: pick('bannedFonts'), rules: pick('rules'), favoriteFonts: pick('favoriteFonts'), unfavoriteFonts: pick('unfavoriteFonts') }));
}
