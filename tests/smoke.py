"""Run after starting FastAPI with a fresh demo database."""

import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(
        viewport={"width": 390, "height": 844}, accept_downloads=True
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8201/")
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
    page.context.set_offline(True)
    page.reload()
    page.locator("main summary").click()
    page.locator("[type=password]").fill("fictional demo phrase")
    page.get_by_text("Unlock", exact=True).click()
    page.wait_for_selector('.card:has-text("Potential match")')
    page.locator(".card").first.click()
    page.locator("main .primary").click()
    page.get_by_text("Example", exact=True).click()
    page.get_by_role("checkbox", name="I confirm both names").check()
    with page.expect_download() as d:
        page.get_by_text("Download draft", exact=False).click()
    assert d.value.suggested_filename == "Ujjwala-draft.pdf"
    assert not errors, errors
    browser.close()
