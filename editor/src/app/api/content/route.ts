import { NextResponse } from 'next/server';
import { loadLibrary, loadReview, mergeLibrary, updateReview, removeFromLibrary, ReviewStatus } from '@/lib/server/content';
import type { ContentPost } from '@/lib/content/content';
import { jsonObject, bad, isStringArray } from '../_body';

export const dynamic = 'force-dynamic';

// GET  /api/content            → { posts, review }
// POST /api/content { posts }  → add/replace posts by id → { added, updated, total }
// PATCH /api/content { id, status?, postId? } → review status / link a studio post
// DELETE /api/content { ids } → take posts out of the library (kept in data/content/_removed.json)
export async function GET() {
  return NextResponse.json({ posts: loadLibrary(), review: loadReview() });
}

export async function POST(req: Request) {
  const body = await jsonObject(req);
  if (body instanceof Response) return body;
  if (!Array.isArray(body.posts) || !body.posts.length) return NextResponse.json({ error: 'No posts to import.' }, { status: 400 });
  // the library sorts by id: a post without a text id would break every later load
  if (body.posts.some((p) => !p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id)) return bad('Every post needs a text id.');
  return NextResponse.json(mergeLibrary(body.posts as ContentPost[]));
}

const STATUSES: ReviewStatus[] = ['needs_checking', 'checked', 'wrong'];
export async function PATCH(req: Request) {
  const body = await jsonObject(req);
  if (body instanceof Response) return body;
  if (typeof body.id !== 'string' || !body.id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 });
  if (body.status != null && !STATUSES.includes(body.status as ReviewStatus)) return NextResponse.json({ error: 'Unknown status.' }, { status: 400 });
  if (body.postId != null && typeof body.postId !== 'string') return bad('postId must be text.');
  return NextResponse.json(updateReview(body.id, { status: body.status as ReviewStatus | undefined, postId: body.postId as string | undefined }));
}

export async function DELETE(req: Request) {
  const body = await jsonObject(req);
  if (body instanceof Response) return body;
  if (!isStringArray(body.ids, 10000) || !body.ids.length) return NextResponse.json({ error: 'Missing ids.' }, { status: 400 });
  return NextResponse.json(removeFromLibrary(body.ids));
}
