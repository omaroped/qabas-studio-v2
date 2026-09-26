import { NextResponse } from 'next/server';
import { savePost, trashPost } from '@/lib/server/storage';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  savePost(id, await req.json());
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  trashPost(id);
  return NextResponse.json({ ok: true });
}
