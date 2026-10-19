# GitHub + Cloudflare Pages: deploy on every push

After this one-time setup, every push to `main` rebuilds and publishes the web edition by itself.
Pushes to other branches get their own preview link. Nothing to upload by hand.

How it works: Cloudflare Pages' own Git connection (free). Cloudflare pulls the repo, runs the build in
`editor/` and publishes `editor/out`. No GitHub Actions, and no Cloudflare token stored in GitHub.

## What stays out of the repo (already set in `.gitignore`)
- **Fonts:** only open-licence fonts are tracked (Amiri, Aref Ruqaa, Cairo, DejaVu, El Messiri, Geist, Inter,
  Lateef, Markazi Text, Noto Naskh Arabic, Reem Kufi, Scheherazade New, Kasem, Tajawal, DigitalKhatt Old Madina, AMoshref Naskh, IBM Plex Sans Arabic, Noto Sans Arabic). Any other font file dropped into
  `editor/fonts/` is ignored on purpose. Georgia (Microsoft) stays on the laptop only.
  To publish a new font: check its licence allows web embedding, then add a `!editor/fonts/<file>` line to
  `.gitignore` and add it to `editor/hosted.config.json`.
- **Photos of people:** scholar photos, cutouts and renders that show them (`editor/templates/user_prepared_photos/`
  except the two paper textures, `editor/templates/cutouts/`, `editor/exports/`). They stay on the laptop.
- **Settings and keys:** every `.env*` file, `editor/data/`, `backups/`, `*.zip`, `*.tar`, `_to_delete/`.

Older commits still contain Georgia and the scholar photos. That is fine for a **private** repo. Before ever
making the repo public, start a fresh history (ask an agent to do it) so old commits are not published.

## Omar's one-time steps

### 1. Create the GitHub repo (in the browser)
github.com → **New repository** → name `qabas-studio` → **Private** → do NOT add a README, .gitignore or licence → **Create**.

### 2. Connect this folder and push (in a terminal, in the `qabas-studio` folder)
Replace `YOUR-USERNAME` with your GitHub username:

```bash
git remote add origin https://github.com/YOUR-USERNAME/qabas-studio.git
```

```bash
git push -u origin main
```

GitHub asks you to sign in the first time (browser window or `gh auth login`). Never paste a token into a chat.

### 3. Connect it in Cloudflare (in the browser)
dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** tab → **Connect to Git** → sign in to GitHub
and allow access to the `qabas-studio` repo only → pick it → **Begin setup**.

| Setting | Value |
|---|---|
| Project name | `qabas` (the site becomes `qabas.pages.dev`) |
| Production branch | `main` |
| Framework preset | None |
| Build command | `npm ci && npm run build:web` |
| Build output directory | `out` |
| Root directory (advanced) | `editor` |
| Environment variable | `NODE_VERSION` = `22` |

Click **Save and Deploy**. The first build takes a few minutes. The address appears at the end.

## Every day after that
Commit and `git push`. Cloudflare builds and publishes within minutes. Watch it under
Workers & Pages → qabas → **Deployments**. A failed build keeps the last good site online.

## Free plan limits (checked 2026-10-18)
500 builds a month, 20,000 files and 25 MiB per file per site, unlimited bandwidth. The web edition is far below these.

## Check before pushing (optional)
In `editor/`: `npm run build:web` then `npm run preview:web` → http://127.0.0.1:8790.
The build stops by itself if a server route or secret-looking text ends up in `out/`.
