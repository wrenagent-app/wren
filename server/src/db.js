import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

// Append-only list of migrations. Never edit a shipped migration; add a new one.
const MIGRATIONS = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    address TEXT NOT NULL UNIQUE,          -- lowercase EVM address used to sign in
    created_at INTEGER NOT NULL,
    last_login_at INTEGER
  );
  CREATE TABLE auth_nonces (
    nonce TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    user_agent TEXT
  );
  CREATE INDEX sessions_user ON sessions(user_id);
  CREATE TABLE api_keys (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT,
    key_hash TEXT NOT NULL UNIQUE,
    prefix TEXT NOT NULL,
    last4 TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER,
    revoked_at INTEGER
  );
  CREATE INDEX api_keys_user ON api_keys(user_id);
  CREATE TABLE memories (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '[]',
    source TEXT NOT NULL DEFAULT 'app',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX memories_user ON memories(user_id, created_at);
  CREATE TABLE vault_docs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    current_version INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX vault_docs_user ON vault_docs(user_id, updated_at);
  CREATE TABLE vault_versions (
    doc_id TEXT NOT NULL REFERENCES vault_docs(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'app',
    note TEXT,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (doc_id, version)
  );
  CREATE TABLE agents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    goal TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    schedule TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX agents_user ON agents(user_id);
  CREATE TABLE agent_notes (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'note',
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX agent_notes_agent ON agent_notes(agent_id, created_at);
  CREATE TABLE wallets (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    family TEXT NOT NULL,                  -- 'evm' | 'sol'
    address TEXT NOT NULL,
    enc_key TEXT NOT NULL,                 -- AES-256-GCM: base64(iv).base64(tag).base64(ciphertext)
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, family)
  );
  CREATE TABLE wallet_confirms (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,                    -- 'send' | 'swap'
    payload TEXT NOT NULL,
    usd REAL NOT NULL,
    expires_at INTEGER NOT NULL,
    used_at INTEGER
  );
  CREATE TABLE wallet_log (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    kind TEXT NOT NULL,                    -- 'send' | 'swap' (+ ':quote')
    chain TEXT,
    status TEXT NOT NULL,                  -- quoted | refused | broadcast | failed
    usd REAL,
    detail TEXT,
    tx_hash TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX wallet_log_user ON wallet_log(user_id, created_at);
  `,
  `
  CREATE TABLE chat_usage (
    user_id TEXT NOT NULL,
    day TEXT NOT NULL,                     -- UTC date, YYYY-MM-DD
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day)
  );
  `,
  // 3: the text the user's sign-in wallet must sign to execute a quoted send or swap
  `
  ALTER TABLE wallet_confirms ADD COLUMN message TEXT;
  `,
  // 4: scheduled agent runs
  `
  ALTER TABLE agents ADD COLUMN last_run_at INTEGER;
  ALTER TABLE agents ADD COLUMN last_run_status TEXT;
  `,
  // 5: per-key usage and an optional daily request limit per key
  `
  ALTER TABLE api_keys ADD COLUMN daily_limit INTEGER;
  CREATE TABLE api_key_usage (
    key_id TEXT NOT NULL,
    day TEXT NOT NULL,                     -- UTC date, YYYY-MM-DD
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (key_id, day)
  );
  `,
];

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db);
  return db;
}

export function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)');
  const applied = new Set(db.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version));
  MIGRATIONS.forEach((sql, i) => {
    const v = i + 1;
    if (applied.has(v)) return;
    db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(v, Date.now());
    })();
  });
}
