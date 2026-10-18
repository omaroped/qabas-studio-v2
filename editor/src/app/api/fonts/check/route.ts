import { NextResponse } from 'next/server';
import { missingGlyphs } from '@/lib/server/fonts';
import { jsonObject, bad } from '../../_body';

export const dynamic = 'force-dynamic';

// POST { items: [{ id, family, text }] } -> { results: { [id]: string[] } }  (characters the font cannot draw)
export async function POST(req: Request) {
  const body = await jsonObject(req);
  if (body instanceof Response) return body;
  const items = body.items ?? [];
  if (!Array.isArray(items) || items.length > 5000 || items.some((it) => !it || typeof it.id !== 'string' || typeof it.family !== 'string' || typeof it.text !== 'string')) return bad('items must be a list of { id, family, text } with text values.');
  const results: Record<string, string[]> = {};
  for (const it of items as { id: string; family: string; text: string }[]) results[it.id] = missingGlyphs(it.family, it.text);
  return NextResponse.json({ results });
}
