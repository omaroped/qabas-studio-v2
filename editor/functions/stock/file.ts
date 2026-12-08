// Cloudflare Pages Function (web edition): /stock/file. The key is the UNSPLASH_ACCESS_KEY secret of the Pages project.
import { stockFile, type StockEnv } from '../../src/lib/stock/unsplash';

export const onRequestGet = (ctx: { request: Request; env: StockEnv }) => stockFile(new URL(ctx.request.url), ctx.env);
