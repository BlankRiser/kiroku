# Kiroku Automation Setup

1. Open **Settings → Integrations** in Kiroku (Web or Mobile).
2. Under **API Tokens & Webhooks**, create a token with `memos:write` (and `todos:write` if creating tasks).
3. Copy the generated `krk_...` token and use the matching setup below.

---

## Raycast (macOS)

For the simplest setup, install the **Kiroku** extension from the Raycast Store (once listed), then configure your server URL and API token in its preferences. See the [Raycast extension setup](../../extensions/raycast/README.md).

If you already have a local checkout, the script command remains available:

1. Open Raycast → **Extensions** → **Script Commands** → **Add Script Directory** and select `scripts/automations`.
2. Edit [raycast-quick-memo.sh](./raycast-quick-memo.sh) and set `KIROKU_URL` and `KIROKU_TOKEN`.
3. Trigger **Quick Memo** in Raycast (`text/plain` body, so `#tags` and quotes work without JSON escaping).

---

## Telegram Bot

Telegram requires a public `https://` URL for your Kiroku server.

1. Create a bot via `@BotFather` and copy the bot token.
2. Run:
   ```bash
   TELEGRAM_BOT_TOKEN="<bot_token>" \
   KIROKU_URL="https://your-kiroku-server.com" \
   KIROKU_TOKEN="krk_..." \
   ./scripts/automations/setup-telegram-webhook.sh
   ```
3. Send any text or captioned message to your bot to save it as a memo.

---

## iOS Shortcuts

1. Create a new Shortcut (e.g., **Quick Kiroku Memo**) with **Ask for Input** (or Share Sheet input).
2. Add **Get Contents of URL**:
   - **URL:** `https://your-kiroku-server.com/api/v1/memos`
   - **Method:** `POST`
   - **Headers:**
     - `Authorization`: `Bearer krk_...`
     - `Content-Type`: `application/json`
   - **Request Body:** JSON → `content` = `Provided Input`

---

## Android (Tasker / MacroDroid / HTTP Shortcuts)

- **URL:** `https://your-kiroku-server.com/api/v1/memos`
- **Method:** `POST`
- **Headers:**
  - `Authorization: Bearer krk_...`
  - `Content-Type: application/json`
- **Body:** `{"content": "%your_variable"}`
