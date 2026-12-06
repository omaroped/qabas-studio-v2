# Talk to the studio's AI from Telegram

Text your bot from your phone. The AI agent on your laptop (agy, the same one as the studio's ✦ chat) designs the post in the studio and the bot sends you the picture. Ask for changes in the same chat and the same post is changed.

The bot runs on your laptop and asks Telegram for new messages ("long polling"). You don't need a website, a webhook or an open port. It only works while the laptop is on and the studio and bot are running.

## Setup (once)

1. In Telegram, talk to **@BotFather**, send `/newbot` and copy the token it gives you.
2. Open `qabas-studio/editor/.env.local` (create it if it doesn't exist) and add this line:
   ```
   TELEGRAM_BOT_TOKEN=<the token>
   ```
   Git ignores this file. Don't paste the token anywhere else.
3. Start the studio and the bot (see below), then send your bot any message. It replies with your Telegram id.
4. Add your id to `.env.local` and restart the bot:
   ```
   TELEGRAM_ALLOWED_USER_IDS=<your id>
   ```
   The bot answers only the ids on this list. Everyone else gets "This is a private bot."

The AI also needs agy to be signed in and allowed to use the studio tools. If the studio's ✦ chat works with agy, the bot works too.

## Start it

In `qabas-studio/editor`, keep both running:

```bash
npm start
```

```bash
npm run telegram
```

(Use `npm run studio` instead of `npm start` if you use the dev studio.) The bot opens its own hidden studio page, so it never touches the tab you're working in.

## Use it

- **Ask in words.** For example: `make me a post with this verse, dark look`, with the verse on the next lines.
- **Ask for changes.** For example: `make the title bigger` or `another style`. The same post is changed and a new image comes back.
- **Carousels.** Ask for a carousel and the slides come back as one album.
- While the AI works you see `⏳ working… step 3`. When it finishes, that note changes to `✅ Done`. A new post can take agy several minutes (one test took about 10). Small changes are quicker.
- If something goes wrong, the bot says what happened, for example "the studio is not running", "the AI is busy with another message" or "the quality check stopped the export: …".

| Command | What it does |
|---|---|
| `/new` | Starts a new conversation. Your next message makes a new post. |
| `/quick` | Fast mode with no AI: send just a bayt or a quote and get a post back with style buttons. |
| `/ai` | Switches back to the AI. |
| `/help` | Shows the help. |

Notes:
- The bot handles one message at a time, and it shares agy with the studio's ✦ chat. If one of them is busy, the other says so.
- To make quick mode the default, add `TELEGRAM_MODE=quick` to `.env.local`.
- Settings for each chat (mode, conversation, current post) are saved in `editor/data/telegram.json`.

## Tests

- `npm run test:telegram` checks the AI mode end to end, using a stand-in Telegram and a stand-in agy. Run it against a test studio, not the one on 8765:
  `STUDIO_URL=http://127.0.0.1:8797 QABAS_DATA_DIR=<test data folder> npm run test:telegram`
- `npm run test:click` still checks quick mode.

Code: `editor/scripts/servers/telegram-bot.mjs` (the bot), `telegram-agent.mjs` (AI mode), `telegram-core.mjs` (quick mode).
