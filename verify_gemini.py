"""Optional live test with a fictional notice. Run after npm run build."""
import getpass
import os
import secrets
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient
from dotenv import load_dotenv
import server


def main():
    load_dotenv()
    if not os.getenv("GEMINI_API_KEY"):
        os.environ["GEMINI_API_KEY"] = getpass.getpass("Gemini API key (hidden): ").strip()
    if not os.getenv("GEMINI_API_KEY"):
        raise SystemExit("No key supplied. No request sent.")
    with tempfile.TemporaryDirectory() as folder:
        os.environ.update(DB_PATH=str(Path(folder) / "demo.db"), MONITOR="0",
                          ADMIN_TOKEN=secrets.token_urlsafe(32))
        with TestClient(server.app) as client:
            with server.closing(server.db()) as db:
                db.execute("insert into notices(topic,body,status) values(0,?,'pending')",
                           ("Fictional demonstration only. The example programme is for residents aged 65 and above.",))
            response = client.post("/api/summarize/1", json={}, headers={
                "Authorization": "Bearer " + os.environ["ADMIN_TOKEN"]})
            if response.status_code != 200:
                raise SystemExit(f"Live test failed ({response.status_code}). Check key, model access, quota and connection.")
            print("Live response received. Check both languages and the age threshold.")
            print(ascii(response.json()) if not response.json().isprintable() else response.json())


if __name__ == "__main__":
    main()
