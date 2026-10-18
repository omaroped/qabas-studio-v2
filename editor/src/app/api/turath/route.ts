import { NextResponse, type NextRequest } from 'next/server';
import { searchTurath } from '@/lib/server/turath';

export const dynamic = 'force-dynamic';

// GET /api/turath?q=الصبر&page=1&all=1 -> verses found in Turath's books (poetry shelf unless all=1)
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const q = (sp.get('q') || '').trim();
  if (q.length < 2) return NextResponse.json({ error: 'Type at least two letters to search.' }, { status: 400 });
  const page = Math.max(1, Math.min(50, Number(sp.get('page')) || 1));
  try {
    return NextResponse.json(await searchTurath({ q, page, all: sp.get('all') === '1' }));
  } catch (err) {
    console.error(`Turath search failed for "${q}" page ${page}`, err);
    return NextResponse.json({ error: `Turath search failed: ${(err as Error).message}` }, { status: 502 });
  }
}
