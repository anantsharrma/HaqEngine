"""Post-deployment live smoke check: HTTP health/version plus a real browser pass.

No accounts, documents or personal data are sent; only public pages are loaded.
Usage: python tests/live_smoke.py <https-url> <expected-sha>
"""
import json
import os
import sys
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright

url = (
    sys.argv[1] if len(sys.argv) > 1 else os.getenv("LIVE_URL", "")
).rstrip("/")
expected = (sys.argv[2] if len(sys.argv) > 2 else os.getenv("EXPECTED_SHA", "")).strip()
local = url.startswith(("http://127.0.0.1:", "http://localhost:"))
if not (url.startswith("https://") or local):
    raise SystemExit("LIVE_URL must be an https:// address")


def fetch(path):
    request = urllib.request.Request(
        url + path, headers={"User-Agent": "HaqEngine-live-smoke"}
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        return response.status, response.read().decode("utf-8", "replace")


last = ""
for _ in range(18):
    try:
        status, body = fetch("/api/health")
        health = json.loads(body)
        if (
            status == 200
            and health.get("status") == "ok"
            and (not expected or health.get("revision") == expected)
        ):
            break
    except Exception as error:  # noqa: BLE001
        last = str(error)
    time.sleep(5)
else:
    raise SystemExit(
        f"Live health never reported revision {expected[:12] or '(any)'}: {last}"
    )

status, html = fetch("/")
assert status == 200 and 'id="root"' in html, "Home page is missing the app shell"
status, script = fetch("/sw.js")
assert status == 200 and len(script) > 50, "Service worker asset is unavailable"

errors = []
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    try:
        for width in (390, 1280):
            context = browser.new_context(
                viewport={"width": width, "height": 820}, service_workers="block"
            )
            page = context.new_page()
            page.set_default_timeout(15000)
            page.on("pageerror", lambda e: errors.append(f"{width}px page: {e}"))
            page.on(
                "console",
                lambda m: errors.append(f"{width}px console: {m.text}")
                if m.type == "error"
                else None,
            )
            page.goto(url, wait_until="domcontentloaded")
            expect(page.get_by_role("button", name="Continue as guest")).to_be_visible()
            expect(
                page.get_by_role("button", name="Create account", exact=True)
            ).to_be_visible()
            assert not page.evaluate(
                "document.documentElement.scrollWidth > window.innerWidth + 1"
            ), f"Horizontal overflow at {width}px"
            page.get_by_role("button", name="Continue as guest").click()
            expect(
                page.get_by_text("Tell me about your situation", exact=False)
            ).to_be_visible()
            context.close()
    finally:
        browser.close()

assert not errors, errors
print(
    f"live smoke passed: {url} revision {expected[:12] or '(any)'} "
    "(HTTP, service worker, browser at 390px and 1280px)"
)
