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
    CREATE TABLE IF NOT EXISTS perf_log (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      agent TEXT,
      latency_ms INTEGER NOT NULL,
      cached INTEGER NOT NULL DEFAULT 0,
      local_hits INTEGER NOT NULL DEFAULT 0,
      web_hits INTEGER NOT NULL DEFAULT 0,
      ok INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_perf_tenant_time ON perf_log(tenant_id, created_at);
  `);
  return db;
}

export function logPerf({ tenantId, agent, latencyMs, cached, localHits, webHits, ok = true }) {
  try {
    getDb()
      .prepare(
        `INSERT INTO perf_log (id, tenant_id, agent, latency_ms, cached, local_hits, web_hits, ok)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        `perf-${crypto.randomUUID().slice(0, 12)}`,
        tenantId || "unknown",
        agent || "",
        Math.max(0, Math.round(latencyMs || 0)),
        cached ? 1 : 0,
        localHits || 0,
        webHits || 0,
        ok ? 1 : 0
      );
  } catch (err) {
    console.warn("[PerfLog]", err.message);
  }
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

/** @param {string|null} tenantId null => tüm tenant'lar (super-admin panosu) */
export function perfStats(tenantId, { days = 7 } = {}) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const where = tenantId ? "WHERE tenant_id = ? AND created_at >= ?" : "WHERE created_at >= ?";
  const params = tenantId ? [tenantId, since] : [since];

  const rows = getDb()
    .prepare(`SELECT latency_ms, cached, local_hits, web_hits, ok FROM perf_log ${where}`)
    .all(...params);

  if (!rows.length) {
    return { count: 0, avgMs: null, p95Ms: null, cacheHitRate: null, localHitRate: null, errorRate: null };
  }

  const latencies = rows.map((r) => r.latency_ms).sort((a, b) => a - b);
  const avgMs = Math.round(latencies.reduce((s, v) => s + v, 0) / latencies.length);
  const p95Ms = percentile(latencies, 95);
  const cacheHitRate = rows.filter((r) => r.cached).length / rows.length;
  const localHitRate = rows.filter((r) => r.local_hits > 0).length / rows.length;
  const errorRate = rows.filter((r) => !r.ok).length / rows.length;

  return {
    count: rows.length,
    avgMs,
    p95Ms,
    cacheHitRate: Math.round(cacheHitRate * 1000) / 1000,
    localHitRate: Math.round(localHitRate * 1000) / 1000,
    errorRate: Math.round(errorRate * 1000) / 1000,
  };
}

export function clearOldPerfLogs(days = 30) {
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();
  getDb().prepare("DELETE FROM perf_log WHERE created_at < ?").run(cutoff);
}
