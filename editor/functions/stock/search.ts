// Cloudflare Pages Function (web edition): /stock/search. The key is the UNSPLASH_ACCESS_KEY secret of the Pages project.
import { stockSearch, type StockEnv } from '../../src/lib/stock/unsplash';

export const onRequestGet = (ctx: { request: Request; env: StockEnv }) => stockSearch(new URL(ctx.request.url), ctx.env);
