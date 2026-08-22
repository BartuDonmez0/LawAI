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
    CREATE TABLE IF NOT EXISTS brain_cache (
      id TEXT PRIMARY KEY,
      query_hash TEXT NOT NULL,
      tenant_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      agent TEXT NOT NULL DEFAULT '',
      query TEXT NOT NULL,
      decision_text TEXT NOT NULL,
      local_sources TEXT NOT NULL DEFAULT '[]',
      web_sources TEXT NOT NULL DEFAULT '[]',
      meta_json TEXT NOT NULL DEFAULT '{}',
      hit_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      last_used_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_brain_lookup ON brain_cache(query_hash, tenant_id, agent);
  `);
  return db;
}

export function hashBrainQuery(query, agent = "") {
  const norm = String(query || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return crypto.createHash("sha256").update(`${agent}::${norm}`).digest("hex");
}

export function getBrainCache({ queryHash, tenantId, agent }) {
  const row = getDb()
    .prepare(
      `SELECT * FROM brain_cache WHERE query_hash = ? AND tenant_id = ? AND agent = ? ORDER BY last_used_at DESC LIMIT 1`
    )
    .get(queryHash, tenantId, agent || "");

  if (!row) return null;

  getDb()
    .prepare(`UPDATE brain_cache SET hit_count = hit_count + 1, last_used_at = datetime('now') WHERE id = ?`)
    .run(row.id);

  return {
    id: row.id,
    text: row.decision_text,
    localSources: JSON.parse(row.local_sources || "[]"),
    webSources: JSON.parse(row.web_sources || "[]"),
    meta: JSON.parse(row.meta_json || "{}"),
    hitCount: row.hit_count + 1,
    cached: true,
  };
}

export function saveBrainCache({
  queryHash,
  tenantId,
  userId,
  agent,
  query,
  decisionText,
  localSources,
  webSources,
  meta,
}) {
  const id = `brain-${crypto.randomUUID().slice(0, 12)}`;
  getDb()
    .prepare(
      `INSERT INTO brain_cache (id, query_hash, tenant_id, user_id, agent, query, decision_text, local_sources, web_sources, meta_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      queryHash,
      tenantId,
      userId,
      agent || "",
      query,
      decisionText,
      JSON.stringify(localSources || []),
      JSON.stringify(webSources || []),
      JSON.stringify(meta || {})
    );
  return id;
}

export function brainCacheStats(tenantId) {
  const d = getDb();
  return {
    entries: d.prepare("SELECT COUNT(*) AS c FROM brain_cache WHERE tenant_id = ?").get(tenantId).c,
    hits: d.prepare("SELECT COALESCE(SUM(hit_count),0) AS c FROM brain_cache WHERE tenant_id = ?").get(tenantId).c,
  };
}

export function clearBrainCache(tenantId) {
  getDb().prepare("DELETE FROM brain_cache WHERE tenant_id = ?").run(tenantId);
}
