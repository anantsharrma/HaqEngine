import fs from "node:fs";
import { execFileSync } from "node:child_process";
fs.rmSync("dist/review.js", { force: true });
execFileSync(process.execPath, ["cache.mjs"]);
// An older cache-first worker cannot intercept this new entry point.
fs.copyFileSync("dist/index.html", "dist/refresh.html");
fs.writeFileSync("dist/404.html", "Page unavailable");
fs.writeFileSync(
  "dist/_headers",
  `/*
  Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; font-src 'self'; media-src 'self' data:; img-src 'self' blob: data:; connect-src 'self' blob:; worker-src 'self' blob:; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), geolocation=(), microphone=(self), on-device-speech-recognition=(self), payment=()
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin
  X-Robots-Tag: noindex
/sw.js
  Cache-Control: no-cache
/
  Cache-Control: no-cache
/refresh
  Cache-Control: no-cache
/refresh.html
  Cache-Control: no-cache
`,
);
