"""Run after npm run pages. Emulate Pages headers for the demo flow."""
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

headers = Path("dist/_headers").read_text().split("/sw.js")[0].splitlines()[1:]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory="dist", **kwargs)

    def end_headers(self):
        for line in headers:
            self.send_header(*line.strip().split(": ", 1))
        super().end_headers()

    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 8212), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(
        viewport={"width": 390, "height": 844}, accept_downloads=True
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    requests = []
    page.context.on("request", lambda r: requests.append((r.method, r.url)))
    page.on("console", lambda m: errors.append(m.text) if "Content Security Policy" in m.text else None)
    page.set_default_timeout(10000)
    page.goto("http://127.0.0.1:8212/")
    page.wait_for_selector(".card")
    page.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    for lang in ["1", "2", "3", "0"]:
        page.locator(".lang select").select_option(lang)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator(".card").first.click()
    page.get_by_text("Load fictional example").click()
    assert "Potential match" in page.locator(".summary").inner_text()
    page.locator("#kcc").fill("50001")
    assert "Exclusion found" in page.locator(".summary").inner_text()
    page.locator("#kcc").fill("50000")
    page.locator("nav button").first.click()
    page.locator("main summary").click()
    page.locator("[type=password]").fill("fictional demo phrase")
    page.get_by_text("Save", exact=True).click()
    page.wait_for_selector('details:has-text("✓")')
    vault = page.evaluate("localStorage.getItem('haq.vault.1')")
    assert vault and "50000" not in vault and "fictional" not in vault
    page.context.set_offline(True)
    page.reload()
    page.locator("main summary").click()
    page.locator("[type=password]").fill("fictional demo phrase")
    page.get_by_text("Unlock", exact=True).click()
    page.wait_for_selector('.card:has-text("Potential match")')
    page.locator(".card").first.click()
    page.locator("main .primary").click()
    import base64
    image = page.evaluate("""() => {
        const canvas = document.createElement('canvas');
        canvas.width = 800; canvas.height = 160;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle='white';ctx.fillRect(0,0,800,160);
        ctx.fillStyle='black';ctx.font='54px Arial';
        ctx.fillText('Name: DEMO TEST',40,90);
        return canvas.toDataURL().split(',')[1];
    }""")
    page.locator('[type=file]').set_input_files({
        'name':'sample.png', 'mimeType':'image/png','buffer':base64.b64decode(image)})
    page.wait_for_function("() => document.querySelector('textarea')?.value.includes('DEMO')", timeout=30000)
    page.get_by_text("Example", exact=True).click()
    page.get_by_role("checkbox", name="I confirm both names").check()
    with page.expect_download() as d:
        page.get_by_text("Download draft", exact=False).click()
    assert d.value.suggested_filename == "Ujjwala-draft.pdf"
    assert not errors, errors
    for method, url in requests:
        assert method == "GET" and url.startswith(("http://127.0.0.1:8212/", "blob:", "data:")), url
        assert "fictional" not in url and "50000" not in url and "/api/" not in url
    print("Offline profile, PDF, CSP and request checks passed")
    browser.close()
