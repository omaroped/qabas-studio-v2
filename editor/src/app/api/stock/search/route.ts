import { stockSearch } from '@/lib/stock/unsplash';
import { stockEnv } from '@/lib/server/stockKey';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return stockSearch(new URL(req.url), stockEnv());
}
