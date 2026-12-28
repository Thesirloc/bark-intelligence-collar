import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { DATA } from "./config.js";

export const db = new Database(path.join(DATA, "barks.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Times are UTC milliseconds on this laptop's clock. Sound and motion are files named after the clip ID.
db.exec(`
  CREATE TABLE IF NOT EXISTS alerts (
    clip_id     TEXT PRIMARY KEY,
    device_id   TEXT NOT NULL,
    barked_at   INTEGER NOT NULL,
    score       REAL NOT NULL,
    received_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS clips (
    id          TEXT PRIMARY KEY,
    device_id   TEXT NOT NULL,
    started_at  INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    place       TEXT NOT NULL,
    lat         REAL,
    lon         REAL,
    accuracy_m  REAL,
    motion      TEXT NOT NULL,
    score       REAL NOT NULL,
    barks       TEXT NOT NULL,
    hints       TEXT NOT NULL,
    received_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS clips_by_time ON clips (started_at);

  -- A changed label is a new row, so the history stays. The newest row counts.
  CREATE TABLE IF NOT EXISTS labels (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    clip_id     TEXT NOT NULL REFERENCES clips (id),
    cause       TEXT NOT NULL,
    extras      TEXT NOT NULL,
    note        TEXT NOT NULL,
    labelled_by TEXT NOT NULL,
    labelled_at INTEGER NOT NULL,
    emotions    TEXT NOT NULL DEFAULT '[]'
  );
  CREATE INDEX IF NOT EXISTS labels_by_clip ON labels (clip_id);

  -- Causes the owner added. The built-in ones are in clips.ts.
  CREATE TABLE IF NOT EXISTS own_causes (
    key         TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    added_by    TEXT NOT NULL,
    added_at    INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    created_at  INTEGER NOT NULL
  );
`);

// Databases from before emotions were added get the new column. A copy is made first.
const hasEmotions = (db.pragma("table_info(labels)") as { name: string }[]).some((column) => column.name === "emotions");
if (!hasEmotions) {
  const copy = path.join(DATA, "barks-before-emotions.db");
  if (!fs.existsSync(copy)) db.prepare("VACUUM INTO ?").run(copy);
  db.exec("ALTER TABLE labels ADD COLUMN emotions TEXT NOT NULL DEFAULT '[]'");
  console.log(`Labels can now hold emotions. A copy of the old database is in ${copy}`);
}

db.exec(`
  DROP VIEW IF EXISTS newest_labels;
  CREATE VIEW newest_labels AS
    SELECT * FROM labels WHERE id IN (SELECT MAX(id) FROM labels GROUP BY clip_id);
`);
