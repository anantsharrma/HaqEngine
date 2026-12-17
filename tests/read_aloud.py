"""Play actual PCM through the browser media element without installed speech voices."""
import io, os, wave, math, struct
from playwright.sync_api import sync_playwright, expect

buf = io.BytesIO()
with wave.open(buf, "wb") as wav:
    wav.setparams((1, 2, 16000, 0, "NONE", ""))
    wav.writeframes(b"".join(struct.pack("<h", int(800*math.sin(i/9))) for i in range(4800)))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(service_workers="block",viewport={"width":375,"height":812})
    page.set_default_timeout(7000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script("""window.speechSynthesis.getVoices=()=>[];
    window.played=[];const RealAudio=Audio;window.Audio=class extends RealAudio{
    constructor(){super();this.addEventListener("playing",()=>window.played.push(this.src))}
    }""")
    page.route("**/api/audio?*", lambda r:r.fulfill(status=200,content_type="audio/wav",body=buf.getvalue()))
    page.goto("http://127.0.0.1:8794/")
    page.get_by_text("Continue as guest",exact=True).click()
    page.get_by_text("Read aloud",exact=True).click()
    def heard(lang,field):
        page.wait_for_function("() => window.played.some(s=>s.endsWith('lang="+str(lang)+"&field="+field+"'))")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    heard(0,"situation")
    for lang in (1,2,3,0):
        page.locator(".lang select").select_option(str(lang))
        heard(lang,"situation")
    page.get_by_text("Guide me step by step",exact=False).click()
    heard(0,"age")
    for lang in (1,2,3):
        page.locator(".lang select").select_option(str(lang))
        heard(lang,"age")
    assert not errors,errors
    browser.close()
    print("Browser playback, automatic question changes and four languages passed")
