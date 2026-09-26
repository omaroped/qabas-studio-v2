import fs from 'fs';
import path from 'path';
import { exportsDir } from '@/lib/server/storage';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const file = path.join(exportsDir(), path.basename(decodeURIComponent(name)));
  if (!fs.existsSync(file)) return new Response('not found', { status: 404 });
  return new Response(new Uint8Array(fs.readFileSync(file)), { headers: { 'Content-Type': 'image/png' } });
}
