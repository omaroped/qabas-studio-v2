import fs from 'fs';
import path from 'path';
import { exportsDir } from '@/lib/server/storage';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params; // already decoded once by Next: decoding again let "%25" crash and "%2F" sneak in
  const base = path.basename(name);
  if (base !== name || !base.toLowerCase().endsWith('.png')) return new Response('not found', { status: 404 });
  const file = path.join(exportsDir(), base);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response('not found', { status: 404 });
  return new Response(new Uint8Array(fs.readFileSync(file)), { headers: { 'Content-Type': 'image/png' } });
}
