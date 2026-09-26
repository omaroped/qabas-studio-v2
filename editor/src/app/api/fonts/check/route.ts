import { NextResponse } from 'next/server';
import { missingGlyphs } from '@/lib/server/fonts';

export const dynamic = 'force-dynamic';

// POST { items: [{ id, family, text }] } -> { results: { [id]: string[] } }  (characters the font cannot draw)
export async function POST(req: Request) {
  const { items } = (await req.json()) as { items: { id: string; family: string; text: string }[] };
  const results: Record<string, string[]> = {};
  for (const it of items ?? []) results[it.id] = missingGlyphs(it.family, it.text);
  return NextResponse.json({ results });
}
