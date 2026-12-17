"""An open tab on an old release must not pin the next navigation to old HTML."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    old = browser.new_context().new_page()
    origin = "http://127.0.0.1:8794"
    old.goto(origin + "/")
    old.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    old.evaluate("""async () => {
        const key = (await caches.keys()).find(k => k.startsWith("haq-"));
        const cache = await caches.open(key);
        await cache.put("/", new Response("<h1>Previous release</h1>", {headers:{"Content-Type":"text/html"}}));
        localStorage.setItem("upgrade-marker","keep");
    }""")
    page = old.context.new_page()
    page.set_default_timeout(12000)
    for path in ["/", "/refresh"]:
        page.goto(origin + path)
        expect(page.get_by_role("heading",name="Welcome back")).to_be_visible()
        assert page.evaluate('localStorage.getItem("upgrade-marker")') == "keep"
    assert page.evaluate("navigator.serviceWorker.controller!==null")
    page.context.set_offline(True)
    page.goto(origin + "/")
    expect(page.get_by_role("heading",name="Previous release")).to_be_visible()
    browser.close()
    print("Fresh navigation, recovery URL, retained storage and offline fallback passed")
