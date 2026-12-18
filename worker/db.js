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
  run(
    "CREATE TABLE IF NOT EXISTS links(requester TEXT,target TEXT,status TEXT,at INTEGER,from_label TEXT DEFAULT '',to_label TEXT DEFAULT '',PRIMARY KEY(requester,target))",
  );
  run("CREATE INDEX IF NOT EXISTS links_target ON links(target)");
  const get = (k) => run("SELECT value FROM meta WHERE id=?", k)[0]?.value;
  const set = (k, v) =>
    run("INSERT OR REPLACE INTO meta VALUES(?,?)", k, String(v));
  return { run, get, set };
}
