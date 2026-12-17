#!/usr/bin/env bash
set -eu
"$1" dev --local --ip 127.0.0.1 --port 8794 > "$RUNNER_TEMP/worker-test.log" 2>&1 &
pid=$!
trap 'kill "$pid" || true' EXIT
curl -fsS --retry 20 --retry-delay 1 --retry-connrefused http://127.0.0.1:8794/ >/dev/null
python tests/worker_smoke.py
