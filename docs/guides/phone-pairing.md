# Use the studio on your phone (pair with the computer)

The phone opens the studio that runs on your computer. Its assistant then uses the computer's
**Claude Code** or **Antigravity** sign-in, so you need no API key on the phone.

## How to pair

1. On the computer, open the studio (`http://127.0.0.1:8765`).
2. Open the assistant, then **AI settings**, and choose **Claude Code** or **Antigravity**.
3. Under **Use it on your phone**, press **Show pairing code**. A private link opens (about 10 seconds).
4. Scan the QR code with the phone camera. The studio opens on the phone, already set to that agent.

The code works **once**, for **10 minutes**. To add another phone, press **Pair another phone** (up to 3).
**Stop sharing** closes the link and signs every phone out. Closing the studio does the same.

## How it is kept private

- The link is a free Cloudflare quick tunnel (`cloudflared`, no account). Its address is random and
  changes every time you share.
- Without the one-time code, the link only answers "This studio is private".
- The code is traded for a private session cookie (httpOnly, Secure). Only its hash is kept on the computer.
- Other websites cannot use the studio API through the phone's session.
- Only the computer itself can show codes or stop sharing.

`cloudflared` must be installed. See [instagram-setup.md, step 6](../instagram-setup.md).

## Test

```bash
QABAS_PAIR_TUNNEL=off QABAS_PAIR_HOST=phone.test:8823 npx next start -H 127.0.0.1 -p 8823
STUDIO_URL=http://127.0.0.1:8823 npm run test:phone-pair
```

The test uses no tunnel and no real AI. It shows a code on the computer, joins from an emulated Pixel 7,
and then checks the one-time code, the API guards and "Stop sharing".
