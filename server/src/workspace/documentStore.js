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
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      case_id TEXT,
      petition_type TEXT,
      agent TEXT,
      title TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS document_versions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      content_md TEXT NOT NULL,
      label TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(user_id);
    CREATE INDEX IF NOT EXISTS idx_versions_doc ON document_versions(document_id);
  `);
  return db;
}

function uid(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 10)}`;
}

function ownsDocument(userId, documentId) {
  const row = getDb().prepare("SELECT id FROM documents WHERE id = ? AND user_id = ?").get(documentId, userId);
  return !!row;
}

/** documentId verilmezse yeni bir belge grubu açar; verilirse üstüne yeni sürüm ekler. */
export function saveDocumentVersion(userId, { documentId, caseId, petitionType, agent, title, content, label }) {
  const d = getDb();
  const text = String(content || "");
  if (!text.trim()) throw new Error("İçerik boş olamaz");

  let docId = documentId;
  if (docId && !ownsDocument(userId, docId)) {
    throw new Error("Belge bulunamadı veya erişim yok");
  }

  if (!docId) {
    docId = uid("doc");
    d.prepare(
      `INSERT INTO documents (id, user_id, case_id, petition_type, agent, title)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(docId, userId, caseId || null, petitionType || null, agent || "", title || "Adsız taslak");
  } else {
    d.prepare(
      `UPDATE documents SET title = COALESCE(?, title), case_id = COALESCE(?, case_id), updated_at = datetime('now') WHERE id = ?`
    ).run(title || null, caseId || null, docId);
  }

  const versionId = uid("ver");
  d.prepare(`INSERT INTO document_versions (id, document_id, content_md, label) VALUES (?, ?, ?, ?)`).run(
    versionId,
    docId,
    text,
    label || null
  );

  return { documentId: docId, versionId };
}

export function listDocuments(userId) {
  const rows = getDb()
    .prepare(
      `SELECT d.id, d.title, d.petition_type, d.agent, d.case_id, d.updated_at,
              (SELECT COUNT(*) FROM document_versions v WHERE v.document_id = d.id) AS versionCount,
              (SELECT content_md FROM document_versions v WHERE v.document_id = d.id ORDER BY v.rowid DESC LIMIT 1) AS latestContent
       FROM documents d WHERE d.user_id = ? ORDER BY d.updated_at DESC, d.rowid DESC`
    )
    .all(userId);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    petitionType: r.petition_type,
    agent: r.agent,
    caseId: r.case_id,
    updatedAt: r.updated_at,
    versionCount: r.versionCount,
    preview: (r.latestContent || "").slice(0, 200),
  }));
}

export function listVersions(userId, documentId) {
  if (!ownsDocument(userId, documentId)) return [];
  return getDb()
    .prepare(
      `SELECT id, content_md, label, created_at FROM document_versions WHERE document_id = ? ORDER BY rowid DESC`
    )
    .all(documentId)
    .map((r) => ({ id: r.id, content: r.content_md, label: r.label, createdAt: r.created_at }));
}

/** Eski bir sürümü geri getirir — hiçbir şey silinmez, eski içerikten YENİ bir sürüm oluşur (restore da geri alınabilir) */
export function restoreVersion(userId, documentId, versionId) {
  if (!ownsDocument(userId, documentId)) throw new Error("Belge bulunamadı veya erişim yok");
  const version = getDb()
    .prepare("SELECT content_md FROM document_versions WHERE id = ? AND document_id = ?")
    .get(versionId, documentId);
  if (!version) throw new Error("Sürüm bulunamadı");

  return saveDocumentVersion(userId, {
    documentId,
    content: version.content_md,
    label: "restore",
  });
}

export function deleteDocument(userId, documentId) {
  if (!ownsDocument(userId, documentId)) return;
  const d = getDb();
  d.prepare("DELETE FROM document_versions WHERE document_id = ?").run(documentId);
  d.prepare("DELETE FROM documents WHERE id = ?").run(documentId);
}

export function getDocument(userId, documentId) {
  if (!ownsDocument(userId, documentId)) return null;
  const doc = getDb().prepare("SELECT * FROM documents WHERE id = ?").get(documentId);
  const latest = getDb()
    .prepare("SELECT content_md FROM document_versions WHERE document_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(documentId);
  return { id: doc.id, title: doc.title, petitionType: doc.petition_type, agent: doc.agent, content: latest?.content_md || "" };
}
