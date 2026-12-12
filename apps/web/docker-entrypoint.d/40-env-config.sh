#!/bin/sh
set -eu

escape_js_string() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\r//g' | tr '\n' ' '
}

if [ -n "${VITE_SERVER_URL:-}" ]; then
  escaped_url=$(escape_js_string "$VITE_SERVER_URL")
  cat <<EOF > /usr/share/nginx/html/env-config.js
window.__KIROKU_ENV__ = {
  VITE_SERVER_URL: "${escaped_url}"
};
EOF
else
  cat <<EOF > /usr/share/nginx/html/env-config.js
window.__KIROKU_ENV__ = {};
EOF
fi
