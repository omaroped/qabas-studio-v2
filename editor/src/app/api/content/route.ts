import { NextResponse } from 'next/server';
import { loadLibrary, loadReview, mergeLibrary, updateReview, removeFromLibrary, ReviewStatus } from '@/lib/server/content';
import type { ContentPost } from '@/lib/content/content';

export const dynamic = 'force-dynamic';

// GET  /api/content            → { posts, review }
// POST /api/content { posts }  → add/replace posts by id → { added, updated, total }
// PATCH /api/content { id, status?, postId? } → review status / link a studio post
// DELETE /api/content { ids } → take posts out of the library (kept in data/content/_removed.json)
export async function GET() {
  return NextResponse.json({ posts: loadLibrary(), review: loadReview() });
}

export async function POST(req: Request) {
  const body = (await req.json()) as { posts?: ContentPost[] };
  if (!Array.isArray(body.posts) || !body.posts.length) return NextResponse.json({ error: 'No posts to import.' }, { status: 400 });
  return NextResponse.json(mergeLibrary(body.posts));
}

const STATUSES: ReviewStatus[] = ['needs_checking', 'checked', 'wrong'];
export async function PATCH(req: Request) {
  const body = (await req.json()) as { id?: string; status?: ReviewStatus; postId?: string };
  if (!body.id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 });
  if (body.status && !STATUSES.includes(body.status)) return NextResponse.json({ error: 'Unknown status.' }, { status: 400 });
  return NextResponse.json(updateReview(body.id, { status: body.status, postId: body.postId }));
}

export async function DELETE(req: Request) {
  const body = (await req.json()) as { ids?: string[] };
  if (!Array.isArray(body.ids) || !body.ids.length) return NextResponse.json({ error: 'Missing ids.' }, { status: 400 });
  return NextResponse.json(removeFromLibrary(body.ids.map(String)));
}
