#!/usr/bin/env bash
# Prepares a fresh cloud (Linux) machine for an Anime Chai run: node deps, a headless Chrome, ffmpeg,
# and a .env built from the environment variables set in the Claude cloud environment (never committed).
# Usage: bash scripts/cloud-setup.sh
set -e
cd "$(dirname "$0")/.."

npm ci --silent || npm install --silent

if ! command -v ffmpeg >/dev/null 2>&1; then
  (sudo -n apt-get update -qq && sudo -n apt-get install -y -qq ffmpeg) >/dev/null 2>&1 \
    || (apt-get update -qq && apt-get install -y -qq ffmpeg) >/dev/null 2>&1 \
    || echo "WARN: ffmpeg not installed; trailer reels can't be built this run (cards still work)."
fi

if [ -z "$CHROME_PATH" ] && ! ls /usr/bin/google-chrome /usr/bin/chromium /usr/bin/chromium-browser >/dev/null 2>&1; then
  npx --yes @puppeteer/browsers install chrome-headless-shell@stable --path "$HOME/.cache/ac-chrome" >/tmp/chrome-install.log 2>&1 || true
  CH=$(find "$HOME/.cache/ac-chrome" -type f -name chrome-headless-shell 2>/dev/null | head -1)
  if [ -n "$CH" ]; then export CHROME_PATH="$CH"; else echo "ERROR: could not install Chrome (see /tmp/chrome-install.log)"; fi
fi
# Missing shared libraries for Chrome on minimal images
if [ -n "$CHROME_PATH" ] && ldd "$CHROME_PATH" 2>/dev/null | grep -q "not found"; then
  LIBS="libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 libpango-1.0-0 libcairo2"
  (sudo -n apt-get install -y -qq $LIBS || apt-get install -y -qq $LIBS) >/dev/null 2>&1 || true
fi

KEYS="META_APP_ID META_APP_SECRET META_ACCESS_TOKEN META_TOKEN_EXPIRES IG_USER_ID GRAPH_API_VERSION CLOUDINARY_CLOUD_NAME CLOUDINARY_API_KEY CLOUDINARY_API_SECRET APIFY_TOKEN CHROME_PATH"
: > .env
missing=""
for k in $KEYS; do
  v="${!k}"
  [ -n "$v" ] && echo "$k=$v" >> .env
  case "$k" in META_ACCESS_TOKEN|IG_USER_ID|CLOUDINARY_CLOUD_NAME|CLOUDINARY_API_KEY|CLOUDINARY_API_SECRET) [ -z "$v" ] && missing="$missing $k";; esac
done
grep -q '^GRAPH_API_VERSION=' .env || echo "GRAPH_API_VERSION=v21.0" >> .env
if [ -n "$missing" ]; then echo "ERROR: missing environment variables:$missing (add them in the Claude cloud environment settings)"; exit 1; fi
echo "Setup OK. Chrome: ${CHROME_PATH:-system}. ffmpeg: $(command -v ffmpeg || echo none)."
