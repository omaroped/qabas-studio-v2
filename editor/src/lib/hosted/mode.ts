// The public web edition (Cloudflare Pages / Vercel) is a static site: no server, no disk.
// Posts, taste and the content library live in the visitor's own browser (IndexedDB), fonts and
// photos are open-licence files copied at build time (hosted.config.json). Set by `npm run build:web`.
export const HOSTED = process.env.NEXT_PUBLIC_QABAS_HOSTED === '1';
