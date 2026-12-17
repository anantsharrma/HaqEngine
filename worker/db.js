export function database(sql) {
  const run = (q, ...args) => [...sql.exec(q, ...args)];
  run(
    "CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, verifier TEXT, vault TEXT, endpoint TEXT UNIQUE, subscription TEXT, due INTEGER, checked INTEGER, pending INTEGER DEFAULT 0)",
  );
  run(
    "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, account TEXT, expires INTEGER)",
  );
  run("CREATE TABLE IF NOT EXISTS meta (id TEXT PRIMARY KEY, value TEXT)");
  run(
    "CREATE TABLE IF NOT EXISTS candidates (url TEXT PRIMARY KEY, title TEXT, rules TEXT, rev INTEGER DEFAULT 0)",
  );
  run(
    "CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, hits INTEGER, expires INTEGER)",
  );
  run(
    "CREATE TABLE IF NOT EXISTS challenges (challenge TEXT PRIMARY KEY,account TEXT,proof TEXT,expires INTEGER,attempts INTEGER)",
  );
  run("CREATE INDEX IF NOT EXISTS by_due ON accounts(due)");
  run(
    "CREATE TABLE IF NOT EXISTS receipts(account TEXT PRIMARY KEY, seen INTEGER)",
  );
  run(
    "CREATE TABLE IF NOT EXISTS watch(url TEXT PRIMARY KEY,owner TEXT,kind TEXT,hash TEXT,checked INTEGER DEFAULT 0,due INTEGER DEFAULT 0,failed INTEGER DEFAULT 0,changed INTEGER DEFAULT 0)",
  );
  run("CREATE INDEX IF NOT EXISTS watch_due ON watch(due)");
  const get = (k) => run("SELECT value FROM meta WHERE id=?", k)[0]?.value;
  const set = (k, v) =>
    run("INSERT OR REPLACE INTO meta VALUES(?,?)", k, String(v));
  return { run, get, set };
}

// Invoked inside a synchronous storage transaction. Never reset a second time,
// including on cold starts, retries, rollbacks and subsequent deployments.
export function migrateAccounts(db, release) {
  const marker = "accounts:voice-launch-v1";
  if (db.get(marker)) return db.get(marker);
  const tables = ["sessions", "challenges", "receipts", "accounts", "limits"];
  for (const table of tables) db.run("DELETE FROM " + table);
  for (const table of tables)
    if (db.run("SELECT 1 FROM " + table + " LIMIT 1").length)
      throw Error("Incomplete account migration");
  db.set(marker, release);
  return db.get(marker);
}
