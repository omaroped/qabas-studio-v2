import fs from 'fs';
import { photoFileById } from '@/lib/server/photos';

export const dynamic = 'force-dynamic';
const MIME: Record<string, string> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const p = photoFileById(id);
  if (!p || !fs.existsSync(p.file)) return new Response('photo not found', { status: 404 });
  const buf = fs.readFileSync(p.file);
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': MIME[p.format] ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
