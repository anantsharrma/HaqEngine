"""Provider fixtures exercise the UI without credentials or external requests."""
import os
from playwright.sync_api import sync_playwright, expect

def visible_control(control):
    expect(control).to_be_visible()
    expect(control).to_have_css("border-top-width","2px")
    expect(control).to_have_css("border-top-color","rgb(82, 103, 137)")
    expect(control).to_have_css("background-color","rgb(238, 244, 255)")
    assert control.bounding_box()["height"] >= 44

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(service_workers="block", viewport={"width": 375, "height": 812})
    page.set_default_timeout(7000)
    page.on("dialog", lambda dialog: (errors.append(dialog.message),dialog.dismiss()))
    errors, calls = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[]});
        window.MediaRecorder=class {
          static isTypeSupported(m){return m==='audio/webm'}
          constructor(stream){this.stream=stream}
          start(){this.state='recording'}
          stop(){this.state='inactive';this.ondataavailable({data:new Blob(['fixture audio bytes'])});this.onstop()}
        }""")

    def provider(route):
        path = route.request.url.split("/api/")[1]
        if path.startswith("audio?"):
            return route.abort()
        calls.append((path, route.request.post_data_json))
        if path=="speech" and sum(n=="speech" for n,_ in calls)==1:
            return route.fulfill(status=422,json={"error":"No speech detected"})
        if path=="verify-scheme":
            assert set(route.request.post_data_json)=={"url"}
            return route.fulfill(json={"sources":[],"clear":False})
        if path=="guest-assistant":
            b=route.request.post_data_json
            if "Jaipur" in b["message"]:
                return route.fulfill(json={"scope":"uncovered","facts":{},"uncovered":["Travel"]})
            if b["message"]=="I want solar on my roof":
                return route.fulfill(json={"scope":"focused","targets":["https://www.pmsuryaghar.gov.in/"],"facts":{"solar":"1","_state":"Maharashtra","_district":"Pune"}})
            if b["message"]=="My pay is stuck":
                return route.fulfill(json={"needs":["Receiving wages"],"scope":"clarify","question":"What prevents you from receiving wages?","facts":{}})
            assert b["context"]==["Receiving wages"]
            return route.fulfill(json={"needs":["Open an account"],"scope":"focused","targets":["https://www.pmjdy.gov.in/scheme"],"facts":{"bank":"0"}})
        data = {
            "coverage":{"sources":[],"count":0},
            "email/status": {"enabled": True},
            "email/start": {"challenge": "fixture"},
            "email/verify": {"token": "test", "ai": True, "cloudVoice": True, "extras": [],"checked":123,"profile":{"facts":{},"inbox":[{"url":"https://jansuraksha.gov.in/Forms-PMSBY.aspx","at":123,"title":"PMSBY"}]}},
            "seen":{"ok":True},
            "speech": {"transcript": "I am 40, male, with a bank account"},
            "assistant": {"facts": {"age": "40", "woman": "0", "debit": "1","everTax":"1","informal":"0"}, "nextTopic": "bank"},
        }
        route.fulfill(json=data[path])

    page.route("**/api/**", provider)
    page.goto("http://127.0.0.1:8794/")
    def click(text):
        page.get_by_text(text, exact=True).click()

    click("Continue with email")
    page.locator('[type=email]').fill("ci@example.org")
    click("Send code")
    page.locator('[autocomplete=one-time-code]').fill("12345678")
    click("Verify and sign in")
    page.get_by_text("Tell me about your situation", exact=False).wait_for()
    page.locator("nav button").nth(1).click()
    assert not page.locator(".result").count()
    page.locator("nav button").first.click()
    def button(name):
        page.get_by_role("button",name=name,exact=True).click()
    button("Voice mode")
    button("Start speaking")
    button("Pause voice mode")
    button("End voice mode")
    assert not any(path=="speech" for path,_ in calls)
    button("Voice mode")
    button("Start speaking")
    button("Send answer")
    expect(page.locator(".voiceNote")).to_contain_text("could not hear")
    expect(page.locator(".voiceRoom p[role=status]")).to_contain_text("Listening")
    button("Send answer")
    expect(page.locator(".voiceRoom h2")).to_contain_text("bank")
    assert calls[-1][1]["field"]=="situation"
    assert not page.locator(".finalReview").count()
    button("End voice mode")
    page.mouse.move(0, 0)
    visible_control(page.locator(".binaryAnswer").first)
    click("Yes")
    page.locator(".finalReview").wait_for()
    page.locator("nav button").nth(1).click()
    assert not page.locator(".listing .result").count()
    page.locator("nav button").first.click()
    visible_control(page.locator(".finalReview > label select").first)
    page.locator(".finalReview input").first.fill("39")
    click("Confirm answers")
    assert page.locator("nav .count").inner_text()=="1"
    page.locator("nav button").last.click()
    expect(page.locator("nav .count")).to_have_count(0)
    page.locator("nav button").first.click()
    click("View schemes")
    assert page.locator(".listing .result").count() == 2
    page.locator("nav button").nth(2).click()
    assert page.locator(".documentReview details").count() == 2
    assert page.locator(".proofRow").count() == 4
    before=len(calls)
    page.locator(".documentReview summary").first.click()
    page.locator(".proofRow input").first.set_input_files({"name":"invalid.pdf","mimeType":"application/pdf","buffer":b"unreadable file"})
    page.get_by_text("Unreadable or unsupported file").wait_for()
    assert len(calls)==before and not errors,errors
    # BFCache restores use the same privacy reset as inactivity.
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}))")
    expect(page.get_by_text("Continue as guest", exact=True)).to_be_visible()
    assert page.evaluate("sessionStorage.getItem('haq_session') === null")
    page.reload()
    click("Continue as guest")
    page.locator(".interview .line input").fill("My pay is stuck")
    click("Send")
    expect(page.locator(".interview h2")).to_contain_text("receiving wages")
    page.locator(".interview .line input").fill("I have no bank account")
    click("Send")
    page.locator(".finalReview").wait_for()
    assert page.locator(".finalReview > label").count()==1
    click("Confirm answers")
    click("View schemes")
    assert page.locator(".listing .result").count()==1
    assert not errors,errors
    page.reload()
    click("Continue as guest")
    page.locator(".interview .line input").fill("I want solar on my roof")
    click("Send")
    expect(page.locator(".profileFields select").first).to_have_value("Maharashtra")
    expect(page.locator(".profileFields input").first).to_have_value("Pune")
    assert not page.locator(".finalReview > label").filter(has_text="grid").count()
    click("Confirm answers")
    click("View schemes")
    expect(page.locator(".listing .result")).to_contain_text("More details needed")
    page.locator(".listing .result").click()
    page.mouse.move(0, 0)
    visible_control(page.locator(".schemeCheck select"))
    page.locator(".schemeCheck select").select_option("1")
    expect(page.locator(".schemeCheck [role=status]")).to_contain_text("unavailable")
    click("Update answers")
    expect(page.locator(".listing .result")).to_contain_text("Potential match")
    assert not errors,errors
    page.reload()
    click("Continue as guest")
    page.locator(".interview .line input").fill("Jaipur mein college jaane ke liye city bus ka kiraya kam ho sakta hai?")
    click("Send")
    expect(page.locator(".finalReview")).to_contain_text("Jaipur city bus")
    expect(page.get_by_text("Some needs have no reviewed scheme",exact=False)).to_have_count(0)
    click("Confirm answers")
    click("View schemes")
    result=page.locator(".listing .result")
    expect(result).to_have_count(1)
    expect(result).to_contain_text("More details needed")
    result.click()
    fields=page.locator(".schemeCheck select")
    expect(fields).to_have_count(4)
    fields.first.select_option("0")
    expect(page.locator(".schemeCheck")).to_contain_text("rule out")
    for field in fields.all():
        field.select_option("1")
    distance=page.locator(".schemeCheck input")
    distance.fill("76")
    expect(page.locator(".schemeCheck")).to_contain_text("rule out")
    distance.fill("१३")
    click("Update answers")
    expect(result).to_contain_text("Potential match")
    if not page.locator(".criteria").is_visible():
        result.click()
    expect(page.locator(".criteria")).to_contain_text("1 February 2026")
    page.locator(".criteria button.primary").click()
    expect(page.locator(".proofRow")).to_have_count(2)
    expect(page.locator(".documentReview")).to_contain_text("Student ID")
    expect(page.locator(".documentReview")).to_contain_text("Schedule III")
    before=len(calls)
    page.locator(".proofRow input").last.set_input_files({"name":"sample.pdf","mimeType":"application/pdf","buffer":b"bad file"})
    page.get_by_text("Unreadable or unsupported file").wait_for()
    assert len(calls)==before
    page.locator(".lang select").select_option("1")
    expect(page.locator(".documentReview")).to_contain_text("प्रमाणित")
    assert not errors,errors
    browser.close()
    print("Jaipur discovery, missing details, exclusion, local documents and language switch passed")
