#!/bin/bash
set -euo pipefail

# Usage:
#   TELEGRAM_BOT_TOKEN=123456:ABC... KIROKU_URL=https://api.example.com KIROKU_TOKEN=krk_... ./scripts/automations/setup-telegram-webhook.sh

: "${TELEGRAM_BOT_TOKEN:?Set TELEGRAM_BOT_TOKEN}"
: "${KIROKU_URL:?Set KIROKU_URL (must be public HTTPS for Telegram)}"
: "${KIROKU_TOKEN:?Set KIROKU_TOKEN (must have memos:write scope)}"

WEBHOOK_URL="${KIROKU_URL%/}/api/webhooks/telegram?token=${KIROKU_TOKEN}"

curl -sS -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  --data-urlencode "url=${WEBHOOK_URL}"
echo ""
