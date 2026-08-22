import Database from "better-sqlite3";
import crypto from "crypto";
import { config, ensureDataDirs } from "../config.js";

let db;

function getDb() {
  if (db) return db;
  ensureDataDirs();
  db = new Database(config.usersDbPath);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_prefs (
      user_id TEXT PRIMARY KEY,
      prefs_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS saved_cases (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      case_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS saved_snippets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      agent TEXT,
      message TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS query_log (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      agent TEXT,
      query TEXT NOT NULL,
      rating INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_saved_cases_user ON saved_cases(user_id);
    CREATE INDEX IF NOT EXISTS idx_snippets_user ON saved_snippets(user_id);
    CREATE INDEX IF NOT EXISTS idx_query_log_user ON query_log(user_id);
  `);
  return db;
}

function uid(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function getPrefs(userId) {
  const row = getDb().prepare("SELECT prefs_json FROM user_prefs WHERE user_id = ?").get(userId);
  if (!row) {
    return { defaultAgent: "mevzuat", autoFillVekil: true, compactSidebar: false };
  }
  try {
    return { defaultAgent: "mevzuat", autoFillVekil: true, compactSidebar: false, ...JSON.parse(row.prefs_json) };
  } catch {
    return { defaultAgent: "mevzuat", autoFillVekil: true, compactSidebar: false };
  }
}

export function savePrefs(userId, prefs) {
  const merged = { ...getPrefs(userId), ...prefs };
  getDb()
    .prepare(
      `INSERT INTO user_prefs (user_id, prefs_json, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET prefs_json = excluded.prefs_json, updated_at = datetime('now')`
    )
    .run(userId, JSON.stringify(merged));
  return merged;
}

export function listCases(userId) {
  return getDb()
    .prepare("SELECT id, name, case_json, updated_at FROM saved_cases WHERE user_id = ? ORDER BY updated_at DESC")
    .all(userId)
    .map((r) => ({ id: r.id, name: r.name, caseInfo: JSON.parse(r.case_json), updatedAt: r.updated_at }));
}

export function saveCase(userId, { id, name, caseInfo }) {
  const d = getDb();

  // id başka bir kullanıcıya aitse (IDOR) sessizce üzerine yazmak yerine yeni kayıt açılır —
  // id'ler tahmin edilemez olsa da erişim kontrolü rastgeleliğe güvenmemeli.
  if (id) {
    const owner = d.prepare("SELECT user_id FROM saved_cases WHERE id = ?").get(id);
    if (owner && owner.user_id !== userId) {
      throw new Error("Bu dosya profiline erişim yok");
    }
  }

  const caseId = id || uid("case");
  d.prepare(
    `INSERT INTO saved_cases (id, user_id, name, case_json, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, case_json = excluded.case_json, updated_at = datetime('now')`
  ).run(caseId, userId, name, JSON.stringify(caseInfo));
  return { id: caseId, name, caseInfo };
}

export function deleteCase(userId, caseId) {
  getDb().prepare("DELETE FROM saved_cases WHERE id = ? AND user_id = ?").run(caseId, userId);
}

export function listSnippets(userId) {
  return getDb()
    .prepare("SELECT id, title, agent, message, created_at FROM saved_snippets WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId);
}

export function saveSnippet(userId, { title, agent, message }) {
  const id = uid("snip");
  getDb()
    .prepare("INSERT INTO saved_snippets (id, user_id, title, agent, message) VALUES (?, ?, ?, ?, ?)")
    .run(id, userId, title, agent || "", message);
  return { id, title, agent, message };
}

export function deleteSnippet(userId, snippetId) {
  getDb().prepare("DELETE FROM saved_snippets WHERE id = ? AND user_id = ?").run(snippetId, userId);
}

export function logQuery(userId, { agent, query, rating }) {
  const id = uid("q");
  getDb()
    .prepare("INSERT INTO query_log (id, user_id, agent, query, rating) VALUES (?, ?, ?, ?, ?)")
    .run(id, userId, agent || "", query, rating ?? null);
  return id;
}

export function rateQuery(userId, queryId, rating) {
  getDb().prepare("UPDATE query_log SET rating = ? WHERE id = ? AND user_id = ?").run(rating, queryId, userId);
}

export function recentQueries(userId, limit = 15) {
  return getDb()
    .prepare("SELECT id, agent, query, rating, created_at FROM query_log WHERE user_id = ? ORDER BY created_at DESC LIMIT ?")
    .all(userId, limit);
}

export function clearQueryLog(userId) {
  getDb().prepare("DELETE FROM query_log WHERE user_id = ?").run(userId);
}

export function workspaceStats(userId) {
  const d = getDb();
  return {
    savedCases: d.prepare("SELECT COUNT(*) AS c FROM saved_cases WHERE user_id = ?").get(userId).c,
    snippets: d.prepare("SELECT COUNT(*) AS c FROM saved_snippets WHERE user_id = ?").get(userId).c,
    queries: d.prepare("SELECT COUNT(*) AS c FROM query_log WHERE user_id = ?").get(userId).c,
    helpful: d.prepare("SELECT COUNT(*) AS c FROM query_log WHERE user_id = ? AND rating = 1").get(userId).c,
  };
}
