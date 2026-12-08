# Putting Qabas Studio on the internet

One codebase, two builds:

| | Laptop (Omar) | Web (public) |
|---|---|---|
| Run | `npm run build && npm start` (or `npm run studio`) | `npm run build:web` → static files in `out/` |
| Posts saved | `data/posts/*.json` on disk | IndexedDB in the visitor's browser (+ backup/restore buttons in the Posts panel) |
| Fonts | every font in `studio.config.json` folders | only the open-licence fonts listed in `hosted.config.json` |
| Photos | all scholar photos | only the photos listed in `hosted.config.json` |
| AI assistant | agy, or a key in AI settings | the visitor's own key (OpenRouter free models, Anthropic, Ollama, any OpenAI-compatible server) |
| Telegram bot, Quotes review, agent bridge | yes | no (they need the laptop server) |

Try the web build locally: `npm run build:web && npm run preview:web` → http://127.0.0.1:8790

## Cloudflare Pages (recommended: free, commercial use allowed, unlimited static bandwidth)
1. Push the repo to GitHub. Exact one-time steps: `docs/guides/github-and-cloudflare.md` (at the repo root).
2. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick the repo.
3. Settings:
   - Root directory: `editor`
   - Build command: `npm ci && npm run build:web`
   - Build output directory: `out`
   - Environment variable: `NODE_VERSION` = `22`
4. Deploy. Security and cache headers come from `public/_headers` (copied into `out/`).

Set `SITE_URL` to the final public origin in the build environment to include the Qabas social card in link previews. The card is in `editor/public/og-image.png`.

## Vercel (works too, but the free Hobby plan is for non-commercial use only)
Import the repo, set Root Directory to `editor`. `vercel.json` already sets the build command, output folder and headers.

## Before making the repo or site public — Omar must decide
- **Fonts:** Thmanyah, Asal, Panorama, Arsenica, Milan, Azahar and Georgia are NOT published. Posts that use them show an open-licence stand-in on the web (`fontAliases` in `hosted.config.json`). Add a font to `hosted.config.json` only after confirming its licence allows web embedding.
- **Scholar photos:** only `study-night`, `paper-canvas`, `paper-patch` are published. Photos of people and Georgia are no longer tracked (`.gitignore`), but older commits still hold them — keep the repo private, or start a fresh history before making it public.
- **AI keys:** never put a key in the code or the build. Each visitor enters their own in AI settings; it stays in their browser and goes only to the provider they picked.
