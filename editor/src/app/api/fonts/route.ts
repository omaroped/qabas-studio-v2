import { NextResponse } from 'next/server';
import { fontFamilies, scanFonts } from '@/lib/server/fonts';
import { loadConfig } from '@/lib/server/config';

export const dynamic = 'force-dynamic';

// GET /api/fonts            -> list of font families (favorites first, Arabic before Latin)
// GET /api/fonts?rescan=1   -> force a rescan of the font folders
export async function GET(req: Request) {
  const rescan = new URL(req.url).searchParams.get('rescan') === '1';
  if (rescan) scanFonts(true);
  return NextResponse.json({ families: fontFamilies(), folders: loadConfig().fontsDirs });
}
