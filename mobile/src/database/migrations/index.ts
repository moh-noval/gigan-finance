/**
 * Local SQLite migrations. Each entry is applied once, in order, tracked with
 * PRAGMA user_version. NEVER edit or remove an existing migration and never drop
 * tables holding user data: app updates must keep offline transactions and the
 * sync queue intact. Add a new migration instead.
 */
export const MIGRATIONS: readonly string[] = [
  // v1 — initial schema
  `
  CREATE TABLE IF NOT EXISTS entities (
    entity TEXT NOT NULL,
    id TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    data TEXT NOT NULL,
    sync_status TEXT NOT NULL DEFAULT 'pending',
    base TEXT,
    sort_key TEXT NOT NULL DEFAULT '',
    deleted INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (entity, id)
  );
  CREATE INDEX IF NOT EXISTS entities_ws_sort ON entities (workspace_id, entity, sort_key);
  CREATE INDEX IF NOT EXISTS entities_status ON entities (sync_status);

  CREATE TABLE IF NOT EXISTS sync_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    remote_snapshot TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (entity, entity_id)
  );
  CREATE INDEX IF NOT EXISTS sync_queue_ws ON sync_queue (workspace_id, status);

  CREATE TABLE IF NOT EXISTS aggregates (
    workspace_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    target_id TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (workspace_id, kind, target_id)
  );

  CREATE TABLE IF NOT EXISTS sync_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT,
    level TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ocr_queue (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    local_uri TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'waiting',
    result TEXT,
    error TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
];

