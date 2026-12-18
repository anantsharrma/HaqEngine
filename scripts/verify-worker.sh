#!/usr/bin/env bash
set -euo pipefail
root=$PWD
log="${RUNNER_TEMP:-/tmp}/worker-test.log"
cd candidate
node "$root/scripts/local.mjs"
uv sync --python 3.13 --locked
uv run --locked pywrangler dev --local --ip 127.0.0.1 --port 8794 --inspector-port 0 > "$log" 2>&1 &
pid=$!
cleanup() {
  kill "$pid" 2>/dev/null || true
  rm -f .env
}
fail() {
  echo "Worker failed to start:" >&2
  tail -80 "$log" >&2 || true
  exit 1
}
trap cleanup EXIT
ready=0
for _ in $(seq 1 120); do
  if ! kill -0 "$pid" 2>/dev/null; then
    fail
  fi
  if curl -fsS -o /dev/null http://127.0.0.1:8794/ 2>/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
if [ "$ready" != 1 ]; then
  fail
fi
node --env-file=.env "$root/tests/http/worker_api.mjs"
# Browser scenarios share the HTTP tests' loopback address and 60-second quota.
next_window=$((SECONDS + 61))
python "$root/tests/worker_smoke.py"
python "$root/tests/conversation.py"
python "$root/tests/upgrade.py"
python "$root/tests/read_aloud.py"
if (( SECONDS < next_window )); then sleep "$((next_window - SECONDS))"; fi
python "$root/tests/features.py"
