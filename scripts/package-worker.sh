#!/usr/bin/env bash
set -euo pipefail
cli=$1
mkdir -p candidate
"$cli" deploy --dry-run --outdir "$RUNNER_TEMP/bundle"
sed '/^\/\/# sourceMappingURL=/d' "$RUNNER_TEMP/bundle/index.js" > candidate/index.js
cp -r dist candidate/
node --input-type=module <<'JS'
import fs from "node:fs";
const config=JSON.parse(fs.readFileSync("wrangler.jsonc","utf8"));
delete config.build;
config.main="index.js";
config.no_bundle=true;
config.vars={RELEASE_SHA:process.env.GITHUB_SHA};
fs.writeFileSync("candidate/wrangler.json",JSON.stringify(config,null,2));
JS
