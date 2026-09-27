import { NextResponse } from 'next/server';
import { scanPhotos } from '@/lib/server/photos';
import { loadConfig } from '@/lib/server/config';

export const dynamic = 'force-dynamic';

// GET /api/photos            -> list of photo items in templates / cutouts
// GET /api/photos?rescan=1   -> force a rescan of photo folders
export async function GET(req: Request) {
  const rescan = new URL(req.url).searchParams.get('rescan') === '1';
  if (rescan) scanPhotos(true);
  return NextResponse.json({ photos: scanPhotos(), folders: loadConfig().photosDirs });
}
