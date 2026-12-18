#!/usr/bin/env bash
set -euo pipefail
mkdir -p candidate
cp -r dist candidate/
cp -r backend candidate/
find candidate/backend -name '__pycache__' -type d -prune -exec rm -rf {} +
cp pyproject.toml uv.lock candidate/
node --input-type=module <<'JS'
import fs from "node:fs";
const config=JSON.parse(fs.readFileSync("wrangler.jsonc","utf8"));
delete config.build;
config.vars={RELEASE_SHA:process.env.GITHUB_SHA || "local"};
fs.writeFileSync("candidate/wrangler.jsonc",JSON.stringify(config,null,2));
JS
