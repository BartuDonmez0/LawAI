import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { ingestDocuments } from "../src/ingestLib.js";
import { VectorStore } from "../src/vectorStore.js";

function mkTmpDocsDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "lawai-ingest-test-"));
}

test("noindex: true documents are excluded from the RAG index", () => {
  const docsDir = mkTmpDocsDir();
  const dbPath = path.join(mkTmpDocsDir(), "test-rag.db");

  fs.writeFileSync(
    path.join(docsDir, "rehber.md"),
    `---\ntitle: Kullanım Rehberi\nnoindex: true\n---\n\nBu bir kullanım rehberidir, hukuki içerik değildir. AVUKAT-SENARYOLARI benzeri metin.`
  );
  fs.writeFileSync(
    path.join(docsDir, "kanun.md"),
    `---\ntitle: Örnek Kanun\ncategory: Mevzuat\n---\n\nMADDE 1 - Bu kanunun amacı örnek vermektir.`
  );

  const result = ingestDocuments({ docsDir, dbPath, chunkSize: 220, chunkOverlap: 30, quiet: true });
  assert.equal(result.skipped, 1);
  assert.equal(result.files, 1);

  const store = new VectorStore(dbPath);
  const hits = store.search("rehber kullanım avukat senaryoları", 10);
  assert.ok(!hits.some((h) => h.title === "Kullanım Rehberi"));

  const kanunHits = store.search("örnek kanun madde", 10);
  assert.ok(kanunHits.some((h) => h.title === "Örnek Kanun"));
  store.close();

  fs.rmSync(docsDir, { recursive: true, force: true });
  fs.rmSync(path.dirname(dbPath), { recursive: true, force: true });
});
