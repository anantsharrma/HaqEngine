import os, secrets
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(viewport={"width":390,"height":844},accept_downloads=True)
    page.set_default_timeout(9000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("response",lambda r:print(r.status,r.url) if r.status>=400 else None)
    page.on("dialog",lambda d:d.accept())
    page.goto("http://127.0.0.1:8794/")
    def click(txt):
        page.get_by_text(txt,exact=True).first.click()
    def login():
        page.locator('[autocomplete=username]').fill(alias)
        page.locator('[type=password]').fill(password)
        page.locator('form button.primary').click()
    alias="family_"+secrets.token_hex(4)
    password=secrets.token_urlsafe(16)
    click("Create account")
    login()
    try:
        page.locator(".interview").wait_for()
    except Exception:
        print(page.locator("body").inner_text()[:550],errors)
        raise
    for width in (1366,390):
        page.set_viewport_size({"width":width,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    for l in ["1","2","3","0"]:
        page.locator(".lang select").select_option(l)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.locator(".interview input").fill("I am 65 years old, pension 2000")
    click("Send")
    page.locator(".interview .why").wait_for()
    page.locator(".accountMenu > summary").click()
    click("Use sample answers")
    page.locator(".stats button").first.click()
    assert page.locator(".listing .result").count()==3
    page.locator("nav button").last.click()
    click("Save & monitor")
    page.get_by_text("Scan complete").wait_for()
    assert page.locator(".tracker .notice").count()==3
    page.locator(".accountMenu > summary").click()
    click("Sign out")
    page.locator("form").wait_for()
    login()
    page.locator("nav button").last.click()
    page.get_by_text("Rescan saved profile").wait_for()
    click("Rescan saved profile")
    page.get_by_text("Scan complete").wait_for()
    assert page.locator(".tracker .notice").count()==3
    page.locator("nav button").nth(1).click()
    page.locator(".tools input").fill("ujjwala")
    assert page.locator(".card").count()==1
    page.locator(".card").first.click()
    page.locator("main .primary").click()
    click("Example")
    page.locator("[type=checkbox]").first.check()
    with page.expect_download() as download:
        page.get_by_text("Download draft",exact=False).click()
    assert download.value.suggested_filename=="Ujjwala-draft.pdf"
    page.locator("nav button").last.click()
    click("Account settings")
    click("Delete account")
    page.locator("form").wait_for()
    assert not errors,errors
    print("Worker account, profile restore, multilingual layout, rescan, PDF and deletion passed")
    browser.close()
