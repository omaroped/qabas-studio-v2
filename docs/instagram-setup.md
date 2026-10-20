# Publish to Instagram — setup (your own token)

The studio publishes through **Meta's official Instagram API** (the "Instagram API with Instagram Login").
You make the token yourself and put it in one file on your laptop. Nobody else sees it: not Claude, not the chat, not Telegram.
It is free. You do not need App Review for your own account.

Once set up:
- **Studio:** Export panel → Instagram box → caption → **Publish to Instagram…** → **Yes, publish now**.
- **Telegram:** send `/publish` → send the caption (or `/nocaption`) → tap **✅ نعم، انشر**.

Nothing is posted without that second "yes". The AI chat and the MCP tools cannot publish.

---

## 1. Make your Instagram account a professional account (2 minutes)

The API only works with **Business** or **Creator** accounts. Switching is free and reversible.

Instagram app → your profile → ☰ → **Settings and activity** → **Account type and tools** → **Switch to professional account** → pick **Creator** (or Business).

## 2. Create a Meta developer account

1. Open <https://developers.facebook.com> and log in with your Facebook account.
2. If asked, finish **Register as a developer** (verify your phone or email).

## 3. Create an app

1. **My Apps** → **Create App**.
2. App name: anything, e.g. `Qabas Studio`.
3. Use case: **Manage messaging & content on Instagram** (this is the Instagram API).
4. If asked for an app type, choose **Business**.
5. Create it. It stays in **Development mode**. That is fine: in Development mode it works for accounts that have a role on the app, which means you.

## 4. Connect your Instagram account to the app

1. In the app dashboard, open **Instagram** → **API setup with Instagram login**.
2. Under **Generate access tokens**, click **Add account**, then log in to your Instagram account and allow it.
3. If Meta says the account needs a role first:
   - Go to **App roles** → **Roles** → **Add People** → **Instagram Tester**, and type your Instagram username.
   - Then, in the Instagram app (or instagram.com), go to **Settings** → **Website permissions** → **Apps and websites** → **Tester invites**, and accept.
   - Go back to step 2.

When asked for permissions, allow at least:
- `instagram_business_basic` (read your username)
- `instagram_business_content_publish` (publish posts)

## 5. Make the token and put it in `.env.local` (only you do this)

1. On the same page, click **Generate token** next to your account.
2. Copy the token. A token made here is **long-lived: about 60 days**.
3. Open this file in a text editor on the laptop. It is in the main studio folder, not a worktree:
   `qabas-studio/editor/.env.local`
   (It already holds the Telegram token. Git ignores it: it is never committed or pushed.)
4. Add one line, and paste your token after the `=`:

   ```
   INSTAGRAM_ACCESS_TOKEN=paste-your-token-here
   ```

5. Save, then restart the studio and the Telegram bot so they read it.
6. Open the Export panel. The Instagram box should say **INSTAGRAM · @your_username**.
   If it says the token is not accepted, copy it again (no spaces, the whole line).

Keep the token secret:
- Never paste it into a chat (Claude, Telegram, anywhere).
- Never paste it into a screenshot or a commit.
- If you ever leak it, go to the same page and generate a new one. The old one keeps working until it expires, so also remove the app's access in Instagram → **Settings** → **Website permissions** → **Apps and websites**.

**Every ~50 days:** generate a new token on the same page and replace the line. When it expires, the studio tells you in plain words: "Instagram does not accept the token…".

## 6. cloudflared (the short-lived public link)

Instagram does not accept an uploaded file. Meta's servers **download** each picture from a public `https://` link. The studio is on your laptop, so for each publish it:

1. serves only those pictures (from memory, under a random secret address);
2. opens a free **Cloudflare quick tunnel** (`cloudflared`, no account) to them;
3. closes both as soon as Meta has the pictures, usually within a minute.

So `cloudflared` must be installed. Install the official build from Cloudflare (<https://github.com/cloudflare/cloudflared/releases>, file `cloudflared-linux-amd64.deb`):

```bash
sudo dpkg -i cloudflared-linux-amd64.deb
```

Or ask Claude to put the official binary in `~/.local/bin`. If it lives somewhere else, add `QABAS_CLOUDFLARED=/path/to/cloudflared` to `.env.local`.

## What gets posted

- **One post**, or a **carousel** (every slide of the open set, in order, 2–10 slides) as one Instagram post.
- **Pictures:** sent as high-quality JPEGs (full colour detail, so thin Arabic strokes and tashkeel stay sharp).
- **Shape:** feed posts must be between **4:5** (portrait) and **1.91:1** (landscape), so Feed 4:5 and Square work. Story/Reel shapes (9:16) are refused before anything is sent.
- **Caption:** up to 2,200 characters and up to 30 hashtags. Arabic, tashkeel and emoji arrive exactly as typed.
- **Quality check:** it runs first, as with Export PNG. If it finds problems, nothing is published.
- **Record:** every publish is kept in `editor/data/instagram/published.json` (time, files, caption, link; no token).
- **Limit:** Instagram allows 100 API posts a day.
- **Deleting:** you can only delete a post in the Instagram app.

## Optional settings (`.env.local`)

| Line | What it does |
|---|---|
| `INSTAGRAM_USER_ID=…` | Pin the account id (normally read from the token). |
| `INSTAGRAM_GRAPH_VERSION=v25.0` | The Graph API version to call. |
| `QABAS_CLOUDFLARED=/path/to/cloudflared` | Where cloudflared is, if it is not on the PATH. |

## Tests

`npm run test:instagram` runs against a **fake** Meta server on this computer, never the real Instagram.
It needs the `instagram-test-studio` entry in `.claude/launch.json` (port 8797) to be running.
