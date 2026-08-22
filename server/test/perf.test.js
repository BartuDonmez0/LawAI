import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { logPerf, perfStats } from "../src/workspace/perfLog.js";

// Testler kalıcı dev veritabanını (data/users.db) kullanır — her çalıştırmada temiz sayım
// için rastgele bir tenant id üretilir (aksi halde tekrarlı çalıştırmalarda sayaçlar birikir).
const TENANT = `perf-test-tenant-${crypto.randomUUID().slice(0, 8)}`;

test("perf stats aggregate latency + rates", () => {
  logPerf({ tenantId: TENANT, agent: "mevzuat", latencyMs: 100, cached: false, localHits: 2, webHits: 0, ok: true });
  logPerf({ tenantId: TENANT, agent: "mevzuat", latencyMs: 200, cached: true, localHits: 2, webHits: 0, ok: true });
  logPerf({ tenantId: TENANT, agent: "dilekce", latencyMs: 50, cached: false, localHits: 0, webHits: 0, ok: false });

  const stats = perfStats(TENANT, { days: 7 });
  assert.equal(stats.count, 3);
  assert.equal(stats.avgMs, Math.round((100 + 200 + 50) / 3));
  assert.ok(stats.p95Ms >= 100);
  assert.ok(stats.cacheHitRate > 0 && stats.cacheHitRate <= 1);
  assert.ok(stats.localHitRate > 0);
  assert.ok(stats.errorRate > 0);
});

test("perf stats empty for unknown tenant", () => {
  const stats = perfStats("no-such-tenant-xyz", { days: 7 });
  assert.equal(stats.count, 0);
  assert.equal(stats.avgMs, null);
});

test("perf stats tenantId=null aggregates across tenants", () => {
  const stats = perfStats(null, { days: 7 });
  assert.ok(stats.count >= 3);
});
