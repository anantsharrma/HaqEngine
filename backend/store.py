"""SQLite storage adapter: Durable Object sql storage or local sqlite3."""

import sqlite3

SCHEMA = [
    "CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, verifier TEXT, vault TEXT, endpoint TEXT UNIQUE, subscription TEXT, due INTEGER, checked INTEGER, pending INTEGER DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, account TEXT, expires INTEGER)",
    "CREATE TABLE IF NOT EXISTS meta (id TEXT PRIMARY KEY, value TEXT)",
    "CREATE TABLE IF NOT EXISTS candidates (url TEXT PRIMARY KEY, title TEXT, rules TEXT, rev INTEGER DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, hits INTEGER, expires INTEGER)",
    "CREATE TABLE IF NOT EXISTS challenges (challenge TEXT PRIMARY KEY,account TEXT,proof TEXT,expires INTEGER,attempts INTEGER)",
    "CREATE INDEX IF NOT EXISTS by_due ON accounts(due)",
    "CREATE TABLE IF NOT EXISTS receipts(account TEXT PRIMARY KEY, seen INTEGER)",
    "CREATE TABLE IF NOT EXISTS watch(url TEXT PRIMARY KEY,owner TEXT,kind TEXT,hash TEXT,checked INTEGER DEFAULT 0,due INTEGER DEFAULT 0,failed INTEGER DEFAULT 0,changed INTEGER DEFAULT 0)",
    "CREATE INDEX IF NOT EXISTS watch_due ON watch(due)",
    "CREATE TABLE IF NOT EXISTS links(requester TEXT,target TEXT,status TEXT,at INTEGER,from_label TEXT DEFAULT '',to_label TEXT DEFAULT '',PRIMARY KEY(requester,target))",
    "CREATE INDEX IF NOT EXISTS links_target ON links(target)",
]


def _row_to_dict(row):
    if isinstance(row, dict):
        return row
    for attr in ("to_py", "to_dict"):
        fn = getattr(row, attr, None)
        if callable(fn):
            try:
                value = fn()
                if isinstance(value, dict):
                    return value
                return dict(value)
            except Exception:
                pass
    try:
        from pyodide.ffi import to_py

        return dict(to_py(row))
    except Exception:
        pass
    try:
        return dict(row)
    except Exception:
        keys = getattr(row, "keys", None)
        if callable(keys):
            return {k: row[k] for k in keys()}
        raise


def _cursor_rows(cursor):
    if cursor is None:
        return []
    if isinstance(cursor, list):
        return [_row_to_dict(r) for r in cursor]
    arr = None
    to_array = getattr(cursor, "toArray", None)
    if callable(to_array):
        try:
            arr = to_array()
        except Exception:
            arr = None
    if arr is None:
        try:
            arr = list(cursor)
        except Exception:
            return []
    return [_row_to_dict(r) for r in arr]


class DoSql:
    """Wraps ctx.storage.sql for the database() helper."""

    def __init__(self, sql):
        self.sql = sql

    def exec(self, query, *args):
        cur = self.sql.exec(query, *args)
        return _cursor_rows(cur)


class SqliteSql:
    """Wraps a local sqlite3 connection with the same exec() interface."""

    def __init__(self, path=":memory:"):
        self.conn = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self.conn.row_factory = sqlite3.Row

    def exec(self, query, *args):
        args = [None if a is None else a for a in args]
        cur = self.conn.execute(query, args)
        if cur.description is not None:
            return [dict(r) for r in cur.fetchall()]
        return []

    def close(self):
        self.conn.close()


class Store:
    def __init__(self, sql):
        self.sql = sql
        self.run("SELECT 1")
        for statement in SCHEMA:
            self.run(statement)

    def run(self, query, *args):
        return self.sql.exec(query, *args)

    def get(self, key):
        rows = self.run("SELECT value FROM meta WHERE id=?", key)
        return rows[0]["value"] if rows else None

    def set(self, key, value):
        self.run("INSERT OR REPLACE INTO meta VALUES(?,?)", key, str(value))


def database(sql):
    return Store(sql)
