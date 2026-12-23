#!/bin/bash

# Required parameters:
# @raycast.schemaVersion 1
# @raycast.title Quick Memo
# @raycast.mode silent

# Optional parameters:
# @raycast.icon 🪶
# @raycast.packageName Kiroku
# @raycast.argument1 { "type": "text", "placeholder": "Write a memo..." }

# Set these two variables (or export them in your shell profile):
KIROKU_URL="${KIROKU_URL:-http://192.168.68.168:9951}"
KIROKU_TOKEN="${KIROKU_TOKEN:-krk_your_token_here}"

if [ -z "$1" ]; then
  echo "Memo content is required"
  exit 1
fi

if [ "$KIROKU_TOKEN" = "krk_your_token_here" ]; then
  echo "Set KIROKU_TOKEN in raycast-quick-memo.sh first"
  exit 1
fi

RESPONSE=$(curl -sS -w "\n%{http_code}" -X POST "${KIROKU_URL%/}/api/v1/memos" \
  -H "Authorization: Bearer ${KIROKU_TOKEN}" \
  -H "Content-Type: text/plain; charset=utf-8" \
  --data-binary "$1")

HTTP_CODE=$(printf '%s\n' "$RESPONSE" | tail -n1)

if [ "$HTTP_CODE" -ge 200 ] && [ "$HTTP_CODE" -lt 300 ]; then
  echo "Saved to Kiroku"
else
  echo "Failed ($HTTP_CODE): $(printf '%s\n' "$RESPONSE" | sed '$d')"
  exit 1
fi
