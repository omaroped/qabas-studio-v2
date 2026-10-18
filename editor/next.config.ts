import type { NextConfig } from "next";

// `npm run build:web` sets NEXT_PUBLIC_QABAS_HOSTED=1: a static site for Cloudflare Pages / Vercel.
// Only .tsx files become pages there, so every server route (route.ts) and proxy.ts stay out of it;
// the browser answers the studio's /api calls itself (src/lib/hosted/browserApi.ts).
const HOSTED = process.env.NEXT_PUBLIC_QABAS_HOSTED === "1";

const nextConfig: NextConfig = HOSTED
  ? { reactStrictMode: false, devIndicators: false, output: "export", pageExtensions: ["tsx"], images: { unoptimized: true }, trailingSlash: false }
  : { reactStrictMode: false, serverExternalPackages: ["fontkit"], devIndicators: false };

export default nextConfig;
