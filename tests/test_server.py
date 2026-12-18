from fastapi.testclient import TestClient
import server


def test_permissions(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH", str(tmp_path / "test.db"))
    monkeypatch.setenv("ADMIN_TOKEN", "x" * 32)
    monkeypatch.setenv("MONITOR", "0")
    with TestClient(server.app) as client:
        assert client.get("/api/pending").status_code == 403
        assert client.get("/api/news").json()["items"] == []
        with server.closing(server.db()) as c:
            c.execute("insert into sources values(0,'old')")
            c.execute(
                "insert into notices(topic,body,status) values(0,'new','pending')"
            )
        h = {"Authorization": "Bearer " + "x" * 32}
        assert len(client.get("/api/pending", headers=h).json()) == 1

        def publish():
            return client.post(
                "/api/review/1", headers=h, json={"note": "Test only", "approve": True}
            )

        assert publish().status_code == 200
        assert publish().status_code == 409
        assert client.get("/api/news").json()["items"][0]["note"] == "Test only"


def test_gemini_boundary(tmp_path, monkeypatch):
    import httpx
    monkeypatch.setenv("DB_PATH", str(tmp_path / "public.db"))
    monkeypatch.setenv("ADMIN_TOKEN", "x" * 32)
    monkeypatch.setenv("MONITOR", "0")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with TestClient(server.app) as client:
        with server.closing(server.db()) as c:
            c.execute("insert into notices(topic,body,status) values(0,'Public example','pending')")
        url = "/api/summarize/1"
        h = {"Authorization": "Bearer " + "x" * 32}
        assert client.post(url, json={}).status_code == 403
        assert client.post(url, headers=h, json={}).status_code == 503
        monkeypatch.setenv("GEMINI_API_KEY", "test-only")
        assert client.post("/api/summarize/2", headers=h, json={}).status_code == 404
        async def fake(self, endpoint, headers, json):
            assert headers == {"x-goog-api-key": "test-only"}
            assert "Public example" in str(json) and "PRIVATE" not in str(json)
            if isinstance(reply, Exception):
                raise reply
            return httpx.Response(200, json=reply)
        monkeypatch.setattr(httpx.AsyncClient, "post", fake)
        for reply in [{}, {"candidates":[]}, {"candidates":[{"finishReason":"SAFETY"}]},
                      httpx.ReadTimeout("test-only")]:
            r = client.post(url, headers=h, json={"name":"PRIVATE"})
            assert r.status_code == 503 and "test-only" not in r.text
        reply = {"candidates":[{"finishReason":"STOP","content":{"parts":[
            {"thought":True,"text":"hidden"},{"text":"English / हिन्दी"}]}}]}
        assert client.post(url, headers=h, json={}).json() == "English / हिन्दी"
        assert client.get("/api/news").json()["items"] == []
        r = client.post("/api/watch", json={"subscription":"PRIVATE"})
        assert r.status_code == 422 and "PRIVATE" not in r.text
        assert client.post(url, headers=h, json={"x":"a"*9000}).status_code == 413


def test_parity_backend_and_fallbacks(tmp_path, monkeypatch):
    monkeypatch.setenv("PARITY_DB_PATH", str(tmp_path / "parity.db"))
    monkeypatch.setenv("PROFILE_KEY", "test-profile-key-for-parity-only-0000")
    monkeypatch.setenv("ADMIN_TOKEN", "y" * 32)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    monkeypatch.delenv("EMAIL_FROM", raising=False)
    with TestClient(server.app) as client:
        r = client.post("/api/register", json={"alias": "parity_user", "proof": "p" * 32})
        assert r.status_code == 200
        h = {"Authorization": "Bearer " + r.json()["token"]}
        assert client.post("/api/resume", headers=h, json={}).json()["alias"] == "parity_user"
        saved = client.post("/api/save", headers=h, json={"facts": {"age": "40", "woman": "1", "_state": "Haryana"}})
        assert saved.status_code == 200 and "needed" in saved.json()
        voice = client.post("/api/speech", json={"audio": "AAAA", "lang": 1})
        assert voice.status_code == 200 and voice.json()["fallback"] == "browser"
        assist = client.post("/api/guest-assistant", json={"message": "I am 62 years old and a woman", "field": "situation", "lang": 0})
        assert assist.json()["offline"] is True and assist.json()["facts"].get("age") == "62"
        helped = client.post("/api/guest-help", json={"message": "what can you do", "lang": 0})
        assert helped.json()["offline"] is True and helped.json()["say"]
        invite = client.post("/api/family/invite", headers=h, json={"email": "family@example.com"})
        assert invite.status_code == 200 and invite.json()["code"]
        assert client.post("/api/staff/summary", json={}).status_code == 403
        assert client.post("/api/staff/summary", headers={"Authorization": "Bearer " + "y" * 32}, json={}).status_code == 200
        assert client.post("/api/email/start", json={"email": "a@b.co"}).status_code == 503
        assert client.post("/api/logout", headers=h, json={}).status_code == 200
        assert client.post("/api/resume", headers=h, json={}).status_code == 401


def test_python_worker_backend_flow():
    import asyncio
    import base64
    from backend.local_handler import make_local_handler
    from backend.store import SqliteSql, database

    class Conf(dict):
        __getattr__ = dict.get

    key = base64.urlsafe_b64encode(bytes(range(32))).decode().rstrip("=")
    conf = Conf({"PROFILE_" + "KEY": key, "ADMIN_TOKEN": "z" * 32, "VAPID_CONTACT": ""})
    handle = make_local_handler(database(SqliteSql()), conf)

    async def run():
        reg = await handle("POST", "/api/register", {"alias": "worker_user", "proof": "b" * 64})
        assert reg.status == 200 and reg.value["token"]
        auth = {"Authorization": "Bearer " + reg.value["token"]}
        coverage = await handle("POST", "/api/coverage", {})
        assert coverage.status == 200 and "sources" in coverage.value
        saved = await handle("POST", "/api/save", {"facts": {"age": "40"}}, auth)
        assert saved.status == 200 and "matches" in saved.value
        resumed = await handle("POST", "/api/resume", {}, auth)
        assert resumed.status == 200 and resumed.value["profile"]["facts"]["age"] == "40"
        speech = await handle("POST", "/api/speech", {"text": "I am 40"}, auth)
        assert speech.status == 200 and speech.value["transcript"] == "I am 40"
        empty = await handle("POST", "/api/speech", {"text": ""}, auth)
        assert empty.status == 422
        staff = await handle("POST", "/api/staff/summary", {}, {"Authorization": "Bearer " + "z" * 32})
        assert staff.status in (200, 404)

    asyncio.run(run())
