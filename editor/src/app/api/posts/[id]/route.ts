import { NextResponse } from 'next/server';
import { savePost, trashPost } from '@/lib/server/storage';
import { expectedRevision, postError } from '@/lib/server/postRequest';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const saved = savePost(id, await req.json(), expectedRevision(req));
    return NextResponse.json({ ok: true, ...saved });
  } catch (error) { return postError(error); }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    trashPost(id, expectedRevision(req));
    return NextResponse.json({ ok: true });
  } catch (error) { return postError(error); }
}
