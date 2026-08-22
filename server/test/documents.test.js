import test from "node:test";
import assert from "node:assert/strict";
import {
  saveDocumentVersion,
  listDocuments,
  listVersions,
  restoreVersion,
  deleteDocument,
  getDocument,
} from "../src/workspace/documentStore.js";

const USER = "doc-test-user";
const OTHER_USER = "doc-test-user-2";

test("save creates new document group on first call", () => {
  const saved = saveDocumentVersion(USER, { petitionType: "genel-hukuk", title: "Test taslağı", content: "İlk sürüm metni" });
  assert.ok(saved.documentId);
  assert.ok(saved.versionId);

  const doc = getDocument(USER, saved.documentId);
  assert.equal(doc.content, "İlk sürüm metni");
  assert.equal(doc.title, "Test taslağı");
});

test("saving again with documentId adds a new version, keeps old one", () => {
  const first = saveDocumentVersion(USER, { title: "Sürümlü taslak", content: "v1" });
  const second = saveDocumentVersion(USER, { documentId: first.documentId, content: "v2" });
  assert.notEqual(first.versionId, second.versionId);

  const versions = listVersions(USER, first.documentId);
  assert.equal(versions.length, 2);
  assert.equal(versions[0].content, "v2"); // en yeni önce
  assert.equal(versions[1].content, "v1");
});

test("restore creates a NEW version instead of deleting history", () => {
  const first = saveDocumentVersion(USER, { title: "Geri al testi", content: "orijinal" });
  saveDocumentVersion(USER, { documentId: first.documentId, content: "değiştirildi" });

  const versionsBefore = listVersions(USER, first.documentId);
  const oldVersionId = versionsBefore[1].id; // "orijinal"

  restoreVersion(USER, first.documentId, oldVersionId);

  const versionsAfter = listVersions(USER, first.documentId);
  assert.equal(versionsAfter.length, 3);
  assert.equal(versionsAfter[0].content, "orijinal"); // restore edilen en yeni sürüm
  assert.equal(versionsAfter[2].content, "orijinal"); // eski sürüm hâlâ duruyor
});

test("listDocuments returns only the caller's own documents", () => {
  const mine = saveDocumentVersion(USER, { title: "Benimki", content: "..." });
  const theirs = saveDocumentVersion(OTHER_USER, { title: "Onunki", content: "..." });

  const myDocs = listDocuments(USER).map((d) => d.id);
  assert.ok(myDocs.includes(mine.documentId));
  assert.ok(!myDocs.includes(theirs.documentId));
});

test("cannot save a version onto another user's document (ownership check)", () => {
  const theirs = saveDocumentVersion(OTHER_USER, { title: "Erişilemez", content: "gizli" });
  assert.throws(() => saveDocumentVersion(USER, { documentId: theirs.documentId, content: "hack" }));
});

test("cannot restore or delete another user's document", () => {
  const theirs = saveDocumentVersion(OTHER_USER, { title: "Erişilemez 2", content: "gizli" });
  const versions = listVersions(OTHER_USER, theirs.documentId);
  assert.throws(() => restoreVersion(USER, theirs.documentId, versions[0].id));

  deleteDocument(USER, theirs.documentId); // sessizce hiçbir şey yapmamalı
  assert.ok(getDocument(OTHER_USER, theirs.documentId)); // hâlâ mevcut
});

test("deleteDocument removes document and its versions", () => {
  const doc = saveDocumentVersion(USER, { title: "Silinecek", content: "..." });
  deleteDocument(USER, doc.documentId);
  assert.equal(getDocument(USER, doc.documentId), null);
  assert.deepEqual(listVersions(USER, doc.documentId), []);
});

test("empty content is rejected", () => {
  assert.throws(() => saveDocumentVersion(USER, { title: "Boş", content: "   " }));
});
