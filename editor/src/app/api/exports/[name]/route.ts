import fs from 'fs';
import path from 'path';
import { Readable } from 'node:stream';
import { exportsDir } from '@/lib/server/storage';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params; // already decoded once by Next: decoding again let "%25" crash and "%2F" sneak in
  const base = path.basename(name);
  const extension = path.extname(base).toLowerCase();
  if (base !== name || (extension !== '.png' && extension !== '.mp4')) return new Response('not found', { status: 404 });
  const file = path.join(exportsDir(), base);
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) return new Response('not found', { status: 404 });
  if (extension === '.mp4') {
    return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream<Uint8Array>, {
      headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(stat.size) },
    });
  }
  return new Response(new Uint8Array(fs.readFileSync(file)), { headers: { 'Content-Type': 'image/png' } });
}
