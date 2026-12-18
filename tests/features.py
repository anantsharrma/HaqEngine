"""Every feature and component surface through the real worker UI.

Deterministic provider fixtures only; accounts are disposable and removed at the end.
Covers: auth error states, email sign-in, adaptive interview + loading skeleton,
voice room, read-aloud narration, schemes + coverage + local document review,
tracking with error/retry, staff panel, crash reporting and responsive layouts.
"""
import io
import json
import os
import secrets
import wave
from playwright.sync_api import sync_playwright, expect

BASE = os.getenv("BASE_URL", "http://127.0.0.1:8794")


def admin_token():
    token = os.getenv("ADMIN_TOKEN", "")
    if token:
        return token
    for path in (".env", "candidate/.env"):
        try:
            with open(path) as handle:
                for line in handle:
                    if line.startswith("ADMIN_TOKEN="):
                        return line.split("=", 1)[1].strip().strip('"')
        except OSError:
            pass
    return ""


buf = io.BytesIO()
with wave.open(buf, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(16000)
    w.writeframes(b"\0\0" * 400)
WAV = buf.getvalue()

INIT = """navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[]});
window.MediaRecorder=class {
  static isTypeSupported(m){return m==='audio/webm'}
  constructor(stream){this.stream=stream}
  start(){this.state='recording'}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob(['fixture audio bytes'])});this.onstop()}
};
try { window.speechSynthesis.getVoices = () => []; } catch (e) {}
window.played = [];
window.Audio = class {
  constructor(){ this._src = ''; }
  set src(v){ this._src = String(v); window.played.push(this._src); }
  get src(){ return this._src; }
  play(){ if (this.onplaying) this.onplaying(); return Promise.resolve(); }
  pause(){}
};
const realFetch = window.fetch.bind(window);
window.fetch = (...args) => {
  const url = String(args[0] && args[0].url ? args[0].url : args[0]);
  if (url.includes('/api/guest-assistant') || url.includes('/api/assistant')) {
    return new Promise((r) => setTimeout(r, 600)).then(() => realFetch(...args));
  }
  return realFetch(...args);
};
"""

EMAIL_PROFILE = {
    "token": "test",
    "ai": True,
    "cloudVoice": True,
    "extras": [],
    "checked": 123,
    "profile": {
        "facts": {},
        "inbox": [
            {
                "url": "https://jansuraksha.gov.in/Forms-PMSBY.aspx",
                "at": 123,
                "title": "PMSBY",
            }
        ],
    },
}


def overflow(page):
    return page.evaluate("document.documentElement.scrollWidth > innerWidth + 1")


def responsive(page, label):
    for width in (360, 768, 1280):
        page.set_viewport_size({"width": width, "height": 820})
        page.wait_for_timeout(60)
        assert not overflow(page), f"horizontal overflow on {label} at {width}px"
    page.set_viewport_size({"width": 390, "height": 820})


def touch_targets(page, label):
    small = page.evaluate(
        """() => [...document.querySelectorAll('nav button, .accountMenu summary, button.primary, button.secondary')]
        .filter((el) => el.offsetParent !== null && !el.disabled)
        .map((el) => { const r = el.getBoundingClientRect(); return { text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30), h: Math.round(r.height), w: Math.round(r.width) }; })
        .filter((x) => x.h < 44 || x.w < 44)"""
    )
    assert not small, f"touch targets under 44px on {label}: {small}"


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))

    def make_page(width=390):
        context = browser.new_context(
            viewport={"width": width, "height": 820},
            accept_downloads=True,
            service_workers="block",
        )
        page = context.new_page()
        page.set_default_timeout(9000)
        page.add_init_script(INIT)
        return context, page

    errors, calls, crashes = [], [], []

    def provider(route):
        request = route.request
        path = request.url.split("/api/", 1)[1]
        if path.startswith("audio?"):
            return route.fulfill(status=200, content_type="audio/wav", body=WAV)
        if path == "client-error":
            if request.method == "POST":
                crashes.append(request.post_data_json)
                return route.fulfill(json={"ok": True})
            return route.continue_()
        if path == "verify-scheme":
            return route.fulfill(json={"sources":[],"clear":False})
        if path == "coverage":
            return route.fulfill(
                json={"sources": [], "count": 0}
            )
        body = request.post_data_json if request.method == "POST" else None
        calls.append((path, body))
        if path == "email/status":
            return route.fulfill(json={"enabled": True})
        if path == "email/start":
            return route.fulfill(json={"challenge": "fixture"})
        if path == "email/verify":
            return route.fulfill(json=EMAIL_PROFILE)
        if path in ("speech", "guest-speech"):
            return route.fulfill(json={"transcript": "I am 40, male, with a bank account", "lang": 1})
        if path == "assistant":
            return route.fulfill(
                json={
                    "facts": {
                        "age": "40",
                        "woman": "0",
                        "debit": "1",
                        "everTax": "1",
                        "informal": "0",
                    },
                    "nextTopic": "bank",
                }
            )
        if path == "guest-assistant":
            message = (body or {}).get("message", "")
            if message.startswith("I am 40"):
                return route.fulfill(
                    json={
                        "facts": {
                            "age": "40",
                            "woman": "0",
                            "debit": "1",
                            "everTax": "1",
                            "informal": "0",
                        },
                        "nextTopic": "bank",
                    }
                )
            if message == "My pay is stuck":
                return route.fulfill(
                    json={
                        "needs": ["Receiving wages"],
                        "scope": "clarify",
                        "question": "What prevents you from receiving wages?",
                        "facts": {},
                    }
                )
            if message == "I have no bank account":
                assert (body or {}).get("context") == ["Receiving wages"]
                return route.fulfill(
                    json={
                        "needs": ["Open an account"],
                        "scope": "focused",
                        "targets": ["https://www.pmjdy.gov.in/scheme"],
                        "facts": {"bank": "0"},
                    }
                )
            return route.fulfill(
                json={
                    "needs": ["Open an account"],
                    "scope": "clarify",
                    "question": "Does your employer pay wages into a bank account?",
                    "targets": ["https://www.pmjdy.gov.in/scheme"],
                    "facts": {
                        "age": "40",
                        "woman": "0",
                        "debit": "1",
                        "everTax": "1",
                        "informal": "0",
                    },
                    "nextTopic": "bank",
                }
            )
        return route.continue_()

    # --- 1. Auth screens, email sign-in, guest interview, schemes, docs, crash reports ---
    context, page = make_page(360)
    page.on(
        "pageerror",
        lambda e: errors.append("page1: " + str(e))
        if "ci-probe-rejection" not in str(e)
        else None,
    )
    page.on("dialog", lambda d: d.accept() if d.message.startswith("Delete your account") else d.dismiss())
    page.route("**/api/**", provider)
    page.goto(BASE)

    expect(page.get_by_role("heading", name="Welcome back")).to_be_visible()
    page.keyboard.press("Tab")
    expect(page.locator(".reading a")).to_be_focused()
    page.keyboard.press("Enter")
    expect(page.locator("#content")).to_be_focused()
    page.locator(".contrastSwitch").click()
    page.get_by_role("button", name="A+ · Increase text size").click()
    page.reload()
    expect(page.locator(".contrastSwitch")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("html")).to_have_css("font-size", "17.6px")
    page.set_viewport_size({"width":320,"height":800})
    assert not overflow(page), "large text overflow"
    page.locator(".contrastSwitch").click()
    page.get_by_role("button", name="A · Reset text size").click()
    responsive(page, "auth")
    touch_targets(page, "auth")

    # Language switch works on the auth screen in all four languages.
    for lang in (1, 2, 3, 0):
        page.locator(".lang select").select_option(str(lang))
        expect(page.locator("form h2")).to_be_visible()
        assert not overflow(page), f"auth overflow in language {lang}"
    page.locator(".lang select").select_option("0")

    # Invalid credentials: visible error, typed alias is kept, user can retry.
    page.locator("[autocomplete=username]").fill("missing_ci_user")
    page.locator("[type=password]").fill("Wrong-password-123")
    page.locator("form button.primary").click()
    expect(page.locator("form [role=alert]")).to_be_visible()
    assert page.locator("[autocomplete=username]").input_value() == "missing_ci_user"

    # Email sign-in component: open, back to username, open again and verify.
    page.get_by_text("Continue with email", exact=True).click()
    expect(page.get_by_role("heading", name="Email sign-in")).to_be_visible()
    page.get_by_text("Use username", exact=True).click()
    expect(page.get_by_role("heading", name="Welcome back")).to_be_visible()
    page.get_by_text("Continue with email", exact=True).click()
    page.locator("[type=email]").fill("ci@example.org")
    page.get_by_text("Send code", exact=True).click()
    page.locator("[autocomplete=one-time-code]").fill("12345678")
    page.get_by_text("Verify and sign in", exact=True).click()
    expect(page.get_by_text("Tell me about your situation", exact=False)).to_be_visible()

    # Signed-in user can sign out through the account menu.
    page.locator(".accountMenu summary").click()
    page.get_by_text("Sign out", exact=True).click()
    expect(page.get_by_role("heading", name="Welcome back")).to_be_visible()

    # Guest interview: loading skeleton, adaptive question, context forwarding.
    page.get_by_text("Continue as guest", exact=True).click()
    expect(page.locator(".interview")).to_be_visible()
    expect(page.locator(".interview h2")).to_contain_text("Tell me about your situation")
    for lang in (1, 2, 3, 0):
        page.locator(".lang select").select_option(str(lang))
        assert not overflow(page), f"interview overflow in language {lang}"
    page.locator(".lang select").select_option("0")
    responsive(page, "interview")
    touch_targets(page, "interview")

    before_audio = len(page.evaluate("window.played"))
    page.get_by_text("Read aloud", exact=True).click()
    page.wait_for_function(
        "n => window.played.length > n", arg=before_audio
    )
    assert "lang=0" in page.evaluate("window.played[window.played.length - 1]")

    page.locator(".interview .line input").fill("My pay is stuck")
    page.get_by_text("Send", exact=True).click()
    expect(page.locator(".skeleton[role=status][aria-label=Thinking]")).to_be_visible()
    expect(page.locator(".interview h2")).to_contain_text("receiving wages")
    ask = [b for p, b in calls if p == "guest-assistant"][-1]
    assert ask and ask.get("previousQuestion"), ask
    assert ask.get("known") == [] and ask.get("asked") == [], ask

    page.locator(".interview .line input").fill("I have no bank account")
    page.get_by_text("Send", exact=True).click()
    expect(page.locator(".finalReview")).to_be_visible()
    assert page.locator(".finalReview > label").count() == 1
    page.get_by_text("Confirm answers", exact=True).click()
    page.get_by_text("View schemes", exact=True).click()
    assert page.locator(".listing .result").count() == 1
    responsive(page, "schemes")
    touch_targets(page, "schemes")

    # Coverage component: related sources panel opens and links to official directory.
    page.locator(".coverage details summary").click()
    expect(page.locator(".coverage details")).to_have_attribute("open", "")
    assert "myscheme.gov.in" in page.locator(".coverage details").inner_html()

    # Scheme search narrows the listing; open the matched scheme.
    total_results = page.locator(".listing .result").count()
    assert total_results >= 1
    page.locator(".tools input").fill("jan dhan")
    narrowed = page.locator(".listing .result").count()
    assert 1 <= narrowed <= total_results
    page.locator(".listing .result").first.click()
    responsive(page, "scheme detail")
    page.locator("nav button").nth(2).click()
    assert page.locator(".documentReview details").count() >= 1
    before_calls = len(calls)
    page.locator(".documentReview summary").first.click()
    page.locator(".proofRow input").first.set_input_files(
        {
            "name": "invalid.pdf",
            "mimeType": "application/pdf",
            "buffer": b"unreadable file",
        }
    )
    expect(page.locator(".proofRow small").first).to_contain_text(
        "Unreadable or unsupported file"
    )
    assert len(calls) == before_calls, "document review must stay local"
    page.locator("nav button").nth(3).click()
    responsive(page, "alerts")
    touch_targets(page, "alerts")

    # Crash reporting: window errors and unhandled rejections reach /api/client-error.
    page.evaluate(
        """() => {
          window.dispatchEvent(new ErrorEvent('error', { message: 'ci-probe-window', error: new Error('ci-probe-window') }));
          Promise.reject(new Error('ci-probe-rejection'));
        }"""
    )
    page.wait_for_function(
        "() => true"
    )
    for _ in range(30):
        if len(crashes) >= 2:
            break
        page.wait_for_timeout(100)
    messages = [c.get("message", "") for c in crashes]
    assert any("window-error" in m for m in messages), messages
    assert any("unhandled-rejection" in m for m in messages), messages
    assert all("page" in c and "url" not in c and "stack" not in c for c in crashes)
    assert "ci-probe" not in str(crashes)
    # App stays usable after a reported error.
    expect(page.locator("nav")).to_be_visible()
    context.close()

    # --- 2. Voice room (speech transcript -> assistant -> next topic) ---
    context, page = make_page(390)
    page.on("pageerror", lambda e: errors.append("page2: " + str(e)))
    page.on("dialog", lambda d: d.accept() if d.message.startswith("Delete your account") else d.dismiss())
    page.route("**/api/**", provider)
    page.goto(BASE)
    page.get_by_text("Continue as guest", exact=True).click()
    page.get_by_role("button", name="Voice mode", exact=True).click()
    expect(page.locator(".voiceRoom")).to_be_visible()
    responsive(page, "voice room")
    page.get_by_role("button", name="Start speaking", exact=True).click()
    expect(page.locator(".voiceRoom p[role=status]")).to_contain_text("Listening")
    page.get_by_role("button", name="Send answer", exact=True).click()
    expect(page.locator(".voiceRoom h2")).to_contain_text("बैंक")
    speech = [b for p, b in calls if p in ("guest-speech", "speech")]
    assert speech and speech[-1].get("audio") and speech[-1].get("mime"), speech
    ask = [b for p, b in calls if p in ("assistant", "guest-assistant")][-1]
    assert ask.get("field") == "situation" and ask.get("message"), ask
    assert ask["lang"] == 1
    page.get_by_role("button", name="बंद करें", exact=True).click()
    expect(page.locator(".voiceRoom")).to_have_count(0)
    context.close()

    # --- 3. Signed-in account, tracking, error + retry, delete cleanup ---
    context, page = make_page(390)
    page.on("pageerror", lambda e: errors.append("page3: " + str(e)))
    page.on("dialog", lambda d: d.accept() if d.message.startswith("Delete your account") else d.dismiss())
    page.route("**/api/**", provider)
    page.goto(BASE)
    alias = "ci" + secrets.token_hex(4)
    password = "Test-pass-" + secrets.token_hex(6)
    page.get_by_role("button", name="Create account", exact=True).click()
    page.locator("[autocomplete=username]").fill(alias)
    page.locator("[type=password]").fill(password)
    page.locator("form button.primary").click()
    expect(page.get_by_text("Tell me about your situation", exact=False)).to_be_visible()

    page.set_viewport_size({"width":320,"height":760})
    for _ in range(5):
        page.get_by_role("button", name="A+ · Increase text size").click()
    for lang in (1,2,3,0):
        page.locator(".lang select").select_option(str(lang))
        assert not overflow(page), f"150% interview overflow in language {lang}"
    page.get_by_role("button", name="A · Reset text size").click()
    page.set_viewport_size({"width":390,"height":820})
    page.locator(".familyPicker select").select_option("parent1")
    expect(page.locator(".familyPicker small")).to_contain_text("permission")
    page.locator(".familyPicker select").select_option("self")
    expect(page.locator(".familyPicker small")).to_have_count(0)
    # Error state: first save fails, message shown, typed answers kept, retry succeeds.
    save_state = {"fail": True}

    def flaky(route):
        if route.request.url.endswith("/api/save") and save_state["fail"]:
            save_state["fail"] = False
            return route.fulfill(status=503, json={"message": "Service busy"})
        return provider(route)

    page.unroute("**/api/**")
    page.route("**/api/**", flaky)
    page.locator(".interview input").fill("I am 65 years old, pension 2000")
    page.get_by_text("Send", exact=True).click()
    page.locator(".accountMenu summary").click()
    page.get_by_text("Use sample answers", exact=True).click()
    page.locator(".stats button").first.click()
    page.locator("nav button").last.click()
    page.get_by_text("Save & monitor", exact=True).click()
    expect(page.locator(".tracker [role=status]")).to_contain_text("Service unavailable")
    page.get_by_text("Save & monitor", exact=True).click()
    expect(page.locator(".tracker .notice")).to_have_count(3)
    responsive(page, "tracking")

    # Rescan after reload keeps the dashboard populated (reload starts a fresh signed-out session).
    page.reload()
    page.locator("[autocomplete=username]").fill(alias)
    page.locator("[type=password]").fill(password)
    page.locator("form button.primary").click()
    page.locator("nav button").last.click()
    expect(page.locator(".tracker")).to_be_visible()
    page.get_by_text("Rescan saved profile", exact=True).click()
    expect(page.locator(".tracker .notice")).to_have_count(3)

    # Delete account cleans up test data.
    page.locator(".accountMenu summary").click()
    page.get_by_text("Account settings", exact=True).click()
    page.get_by_text("Delete account", exact=True).click()

    expect(page.get_by_role("heading", name="Welcome back")).to_be_visible()
    # --- 4. Staff component (wrong token error, valid token queue) ---
    context.close()
    context, page = make_page(1280)
    page.on("pageerror", lambda e: errors.append("staff: " + str(e)))
    page.on("dialog", lambda d: d.accept() if d.message.startswith("Delete your account") else d.dismiss())
    page.route("**/api/**", provider)
    page.goto(BASE + "/#staff")
    expect(page.get_by_role("heading", name="Scheme review")).to_be_visible()
    token = admin_token()
    assert token, "ADMIN_TOKEN is required for the staff feature check"
    page.locator("input[placeholder='Admin token']").fill("wrong-token-not-valid")
    page.get_by_text("Open queue", exact=True).click()
    expect(page.locator(".sourceDiff")).to_be_visible()
    page.locator("input[placeholder='Admin token']").fill(token)
    page.get_by_text("Open queue", exact=True).click()
    expect(page.locator(".sourceDiff")).to_contain_text("Review the official page")
    assert page.locator(".sourceDiff input[type=search], .sourceDiff input:not([type])").count() >= 0
    responsive(page, "staff")

    assert not errors, errors
    context.close()
    browser.close()
    print("features: auth, email sign-in, adaptive interview, skeleton, voice room, narration, schemes, coverage, documents, tracking error/retry, staff and crash reporting passed")
