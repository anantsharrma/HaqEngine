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
