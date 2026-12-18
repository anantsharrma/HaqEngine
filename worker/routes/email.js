import { limit, random } from "../services/security.js";
import { addressPattern, mailReady, deliver } from "../services/mail.js";
import { ensure } from "../errors.js";
import { session } from "../services/session.js";

function generateCode() {
  let value;
  do {
    value = crypto.getRandomValues(new Uint32Array(1))[0];
  } while (value >= 4200000000);
  return String(value % 100000000).padStart(8, "0");
}
export async function emailRoute(db, env, sec, ip, path, b) {
  const stage = { status, start, verify }[path.slice("email/".length)];
  ensure(stage, 404);
  return stage(db, env, sec, ip, b);
}
function status(db, env) {
  return { enabled: mailReady(env), fallback: "username" };
}
function start(db, env, sec, ip, b) {
  return verification(db, env, sec, ip, b, true);
}
async function verify(db, env, sec, ip, b) {
  const user = await verification(db, env, sec, ip, b, false);
  const notified = await deliver(env, user.email).then(
    () => true,
    () => false,
  );
  return { ...user, notified };
}
async function verification(db, env, sec, ip, b, starting) {
  ensure(
    mailReady(env),
    503,
    "Email sign-in is awaiting sender configuration. Use a username or guest access.",
  );
  limit(db, "mail-ip:" + ip, 10, 600000);
  ensure(typeof b.email === "string" && b.email.length <= 254);
  const email = b.email.trim().toLowerCase();
  ensure(addressPattern.test(email));
  const id = await sec.sign("email:" + email);
  const now = Date.now();
  db.run("DELETE FROM challenges WHERE expires<=?", now);
  if (starting) {
    limit(db, "mail-send:" + id, 1);
    limit(db, "mail-hour:" + id, 4, 3600000);
    limit(db, "mail-budget", 45, 86400000);
    const challenge = random(),
      code = generateCode();
    const proof = await sec.sign("otp:" + id + ":" + challenge + ":" + code);
    db.run(
      "INSERT INTO challenges VALUES(?,?,?,?,0)",
      challenge,
      id,
      proof,
      now + 600000,
    );
    try {
      await deliver(env, email, code);
    } catch (e) {
      db.run("DELETE FROM challenges WHERE challenge=?", challenge);
      throw e;
    }
    return { challenge };
  }
  ensure(
    typeof b.challenge === "string" &&
      b.challenge.length <= 64 &&
      typeof b.code === "string" &&
      /^\d{8}$/.test(b.code),
  );
  const proof = await sec.sign("otp:" + id + ":" + b.challenge + ":" + b.code);
  const attempt = db.run(
    "UPDATE challenges SET attempts=attempts+1 WHERE challenge=? AND account=? AND expires>? AND attempts<5 RETURNING proof",
    b.challenge,
    id,
    Date.now(),
  )[0];
  ensure(attempt?.proof === proof, 401, "Invalid or expired code");
  db.run("DELETE FROM challenges WHERE account=?", id);
  db.run(
    "INSERT OR IGNORE INTO accounts(id) SELECT ? WHERE (SELECT count(*) FROM accounts)<100",
    id,
  );
  const row = db.run("SELECT * FROM accounts WHERE id=?", id)[0];
  ensure(row, 429, "Registration is currently at capacity");
  return session(db, env, sec, row);
}
