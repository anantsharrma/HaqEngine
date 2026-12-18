import { digest, random } from "./security.js";
import { reviewed, vapid } from "./scan.js";
export async function session(db, env, sec, row) {
  const id = row.id,
    now = Date.now();
  const profile = row.vault ? await sec.open(id, row.vault) : null;
  // Public Web Push key (safe to expose; the private key stays sealed server-side).
  const vapidPublicKey = env.VAPID_CONTACT ? await vapid(db, sec) : null;
  const token = random(),
    hash = await digest(token);
  if (!db.run("SELECT id FROM accounts WHERE id=?", id).length) throw Error();
  db.run("DELETE FROM sessions WHERE expires<=?", now);
  db.run("INSERT INTO sessions VALUES(?,?,?)", hash, id, now + 30 * 86400000);
  const openLabel = async (value) =>
    value ? await sec.open("links:" + id, value).catch(() => "") : "";
  const connected = await Promise.all(
    db
      .run(
        "SELECT requester AS id,at,from_label AS label FROM links WHERE target=? AND status='active' UNION ALL SELECT target AS id,at,to_label AS label FROM links WHERE requester=? AND status='active' ORDER BY at DESC LIMIT 24",
        id,
        id,
      )
      .map(async (r) => ({ ...r, label: await openLabel(r.label) })),
  );
  return {
    token,
    seen: db.run("SELECT seen FROM receipts WHERE account=?", id)[0]?.seen || 0,
    cloudVoice: !!env.SARVAM_API_KEY,
    ai: !!env.GEMINI_API_KEY,
    extras: reviewed(db),
    profile,
    due: row.due,
    checked: row.checked,
    push: !!row.subscription,
    vapidPublicKey,
    family: {
      pending: await Promise.all(
        db
          .run(
            "SELECT requester AS id,at,from_label AS label FROM links WHERE target=? AND status='pending' ORDER BY at DESC LIMIT 10",
            id,
          )
          .map(async (r) => ({ ...r, label: await openLabel(r.label) })),
      ),
      connected,
    },
  };
}
