import { savePost } from '@/lib/server/storage';

export const dynamic = 'force-dynamic';
// sendBeacon target used when the tab closes with unsaved changes
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  savePost(id, JSON.parse(await req.text()));
  return new Response('ok');
}
