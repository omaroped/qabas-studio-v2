import { stockFile } from '@/lib/stock/pexels';
import { stockEnv } from '@/lib/server/stockKey';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return stockFile(new URL(req.url), stockEnv());
}
