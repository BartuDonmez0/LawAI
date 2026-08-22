import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { termFrequency, cosineSimilarity } from "./chunker.js";

/** @typedef {{ tenantId: string, userId: string, role?: string }} AclContext */

export class VectorStore {
  constructor(dbPath) {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    this.db = new Database(dbPath);
    this.db.pragma("journal_mode = WAL");
    this._init();
    this._rowCache = null;
    this._invertedIndex = null;
  }

  _init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS chunks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doc_id TEXT NOT NULL,
        title TEXT,
        category TEXT,
        chunk_index INTEGER NOT NULL,
        content TEXT NOT NULL,
        tf_json TEXT NOT NULL,
        visibility TEXT NOT NULL DEFAULT 'global',
        tenant_id TEXT,
        owner_user_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_doc_id ON chunks(doc_id);
      CREATE INDEX IF NOT EXISTS idx_tenant ON chunks(tenant_id);
    `);

    this._migrate();

    this._stmtInsert = this.db.prepare(`
      INSERT INTO chunks (doc_id, title, category, chunk_index, content, tf_json, visibility, tenant_id, owner_user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this._stmtAll = this.db.prepare("SELECT * FROM chunks");
    this._stmtCount = this.db.prepare("SELECT COUNT(*) as cnt FROM chunks");
    this._stmtListDocs = this.db.prepare(`
      SELECT doc_id, title, category, visibility, tenant_id, owner_user_id, COUNT(*) as chunks
      FROM chunks GROUP BY doc_id ORDER BY title
    `);
    this._stmtDeleteDoc = this.db.prepare("DELETE FROM chunks WHERE doc_id = ?");
  }

  _migrate() {
    const cols = this.db.prepare("PRAGMA table_info(chunks)").all().map((c) => c.name);
    if (!cols.includes("visibility")) {
      this.db.exec("ALTER TABLE chunks ADD COLUMN visibility TEXT NOT NULL DEFAULT 'global'");
    }
    if (!cols.includes("tenant_id")) {
      this.db.exec("ALTER TABLE chunks ADD COLUMN tenant_id TEXT");
    }
    if (!cols.includes("owner_user_id")) {
      this.db.exec("ALTER TABLE chunks ADD COLUMN owner_user_id TEXT");
    }
  }

  _invalidateCache() {
    this._rowCache = null;
    this._invertedIndex = null;
  }

  _canAccess(row, acl) {
    if (!acl) return true;
    if (row.visibility === "global") return true;
    if (row.visibility === "tenant") {
      return row.tenant_id === acl.tenantId;
    }
    if (row.visibility === "user") {
      return row.tenant_id === acl.tenantId && row.owner_user_id === acl.userId;
    }
    return false;
  }

  _ensureCache() {
    if (this._rowCache) return;

    const rows = this._stmtAll.all();
    this._rowCache = rows.map((row) => ({
      id: row.id,
      doc_id: row.doc_id,
      title: row.title,
      category: row.category,
      content: row.content,
      visibility: row.visibility || "global",
      tenant_id: row.tenant_id,
      owner_user_id: row.owner_user_id,
      tf: new Map(JSON.parse(row.tf_json)),
    }));

    this._invertedIndex = new Map();
    for (let i = 0; i < this._rowCache.length; i++) {
      for (const term of this._rowCache[i].tf.keys()) {
        if (!this._invertedIndex.has(term)) {
          this._invertedIndex.set(term, new Set());
        }
        this._invertedIndex.get(term).add(i);
      }
    }
  }

  clear() {
    this.db.exec("DELETE FROM chunks");
    this._invalidateCache();
  }

  insert(docId, title, category, chunkIndex, content, meta = {}) {
    const tf = termFrequency(content);
    const visibility = meta.visibility || "global";
    const tenantId = meta.tenantId || null;
    const ownerUserId = meta.ownerUserId || null;
    this._stmtInsert.run(
      docId,
      title,
      category,
      chunkIndex,
      content,
      JSON.stringify([...tf]),
      visibility,
      tenantId,
      ownerUserId
    );
    this._invalidateCache();
  }

  search(query, topK = 5, acl = null) {
    const queryTf = termFrequency(query);
    this._ensureCache();

    const candidateIndices = new Set();
    for (const term of queryTf.keys()) {
      const indices = this._invertedIndex.get(term);
      if (indices) {
        for (const idx of indices) candidateIndices.add(idx);
      }
    }

    const scored = [];
    for (const idx of candidateIndices) {
      const row = this._rowCache[idx];
      if (!this._canAccess(row, acl)) continue;
      const score = cosineSimilarity(queryTf, row.tf);
      if (score > 0) {
        scored.push({ ...row, score, tf: undefined });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  }

  listDocs(acl = null, scope = "all") {
    const docs = this._stmtListDocs.all();
    return docs.filter((d) => {
      if (scope === "global") return d.visibility === "global";
      if (scope === "mine" && acl) {
        return (
          d.visibility === "global" ||
          (d.visibility === "tenant" && d.tenant_id === acl.tenantId) ||
          (d.visibility === "user" &&
            d.tenant_id === acl.tenantId &&
            d.owner_user_id === acl.userId)
        );
      }
      return this._canAccess(
        {
          visibility: d.visibility,
          tenant_id: d.tenant_id,
          owner_user_id: d.owner_user_id,
        },
        acl
      );
    });
  }

  removeByDocId(docId) {
    this._stmtDeleteDoc.run(docId);
    this._invalidateCache();
  }

  categoryStats() {
    const rows = this.db
      .prepare("SELECT category, COUNT(DISTINCT doc_id) as docs FROM chunks GROUP BY category")
      .all();
    const out = {};
    for (const r of rows) out[r.category || "Diğer"] = r.docs;
    return out;
  }

  count(acl = null) {
    if (!acl) return this._stmtCount.get().cnt;
    this._ensureCache();
    return this._rowCache.filter((r) => this._canAccess(r, acl)).length;
  }

  close() {
    this.db.close();
  }
}
