import { digest, random } from "./security.js";
import { reviewed, vapid } from "./scan.js";
export async function session(db, env, sec, row) {
  const id = row.id,
    now = Date.now();
  const profile = row.vault ? await sec.open(id, row.vault) : null;
  const key = env.VAPID_CONTACT ? await vapid(db, sec) : null;
  const token = random(),
    hash = await digest(token);
  if (!db.run("SELECT id FROM accounts WHERE id=?", id).length) throw Error();
  db.run("DELETE FROM sessions WHERE account=?", id);
  db.run("INSERT INTO sessions VALUES(?,?,?)", hash, id, now + 3600000);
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
    key,
  };
}
