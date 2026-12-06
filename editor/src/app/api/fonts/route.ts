import { NextResponse } from 'next/server';
import { fontFamilies, installFont, scanFonts } from '@/lib/server/fonts';
import { loadConfig } from '@/lib/server/config';

import { MAX_FONT_BYTES } from '@/lib/editor/text/fontUpload';

export const dynamic = 'force-dynamic';

// GET /api/fonts            -> list of font families (favorites first, Arabic before Latin)
// GET /api/fonts?rescan=1   -> force a rescan of the font folders
export async function GET(req: Request) {
  const rescan = new URL(req.url).searchParams.get('rescan') === '1';
  if (rescan) scanFonts(true);
  return NextResponse.json({ families: fontFamilies(), folders: loadConfig().fontsDirs });
}

export async function POST(req: Request) {
  const error = (text: string, status: number) => NextResponse.json({ error: text }, { status });
  if (Number(req.headers.get('content-length')) > MAX_FONT_BYTES + 16 * 1024) return error('Font files must be 8 MB or smaller.', 413);
  let file: FormDataEntryValue | null;
  try { file = (await req.formData()).get('font'); }
  catch { return error('Choose a valid font file.', 400); }
  if (!(file instanceof File)) return error('Choose a valid font file.', 400);
  if (file.size > MAX_FONT_BYTES) return error('Font files must be 8 MB or smaller.', 413);
  const family = installFont(file.name, Buffer.from(await file.arrayBuffer()));
  if (!family) return error('Choose a valid TTF, OTF, WOFF or WOFF2 font.', 400);
  return NextResponse.json({ family, families: fontFamilies(), folders: loadConfig().fontsDirs });
}
