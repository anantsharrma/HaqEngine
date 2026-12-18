#!/usr/bin/env bash
set -euo pipefail
root=$PWD
cd candidate
node "$root/scripts/local.mjs"
uv sync --python 3.13 --locked
uv run --locked pywrangler dev --local --ip 127.0.0.1 --port 8794 --inspector-port 0 > "$RUNNER_TEMP/worker-test.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -f .env' EXIT
curl -fsS --retry 20 --retry-delay 1 --retry-connrefused http://127.0.0.1:8794/ >/dev/null
node --env-file=.env "$root/tests/http/worker_api.mjs"
python "$root/tests/worker_smoke.py"
python "$root/tests/conversation.py"
python "$root/tests/upgrade.py"
python "$root/tests/read_aloud.py"
python "$root/tests/features.py"
