import { savePost } from '@/lib/server/storage';
import { postError } from '@/lib/server/postRequest';

export const dynamic = 'force-dynamic';
// sendBeacon target used when the tab closes with unsaved changes
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const post = JSON.parse(await req.text());
    savePost(id, post, post.revision ?? 0);
    return new Response('ok');
  } catch (error) { return postError(error); }
}
