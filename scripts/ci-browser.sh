#!/usr/bin/env bash
set -euo pipefail
# Hosted Ubuntu runners usually include Chrome. Avoid downloading a second browser.
if chrome=$(command -v google-chrome) && "$chrome" --version; then
  echo "CHROMIUM=$chrome" >> "$GITHUB_ENV"
else
  python -m playwright install --only-shell --with-deps chromium
fi
