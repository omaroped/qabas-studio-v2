import { NextResponse } from 'next/server';
import { readTaste, writeTaste, feedbackSummary } from '@/lib/server/taste';
import { jsonObject, bad, isStringArray } from '../_body';

export const dynamic = 'force-dynamic';
// GET -> { bannedFonts, rules, feedback: summary }   PUT { bannedFonts?, rules? } -> saved taste
export async function GET() { return NextResponse.json({ ...readTaste(), feedback: feedbackSummary() }); }
export async function PUT(req: Request) {
  const body = await jsonObject(req);
  if (body instanceof Response) return body;
  const keys = ['bannedFonts', 'rules', 'favoriteFonts', 'unfavoriteFonts'] as const;
  // a list with a non-text entry would be saved as is, and every AI that reads the taste would trip on it
  const wrong = keys.find((k) => body[k] != null && !isStringArray(body[k]));
  if (wrong) return bad(`${wrong} must be a list of text.`);
  const cur = readTaste();
  const pick = (k: typeof keys[number]) => (isStringArray(body[k]) ? body[k] : cur[k]);
  return NextResponse.json(writeTaste({ bannedFonts: pick('bannedFonts'), rules: pick('rules'), favoriteFonts: pick('favoriteFonts'), unfavoriteFonts: pick('unfavoriteFonts') }));
}
