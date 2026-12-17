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
