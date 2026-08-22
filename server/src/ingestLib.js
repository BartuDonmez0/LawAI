import fs from "fs";
import path from "path";
import { parseFrontMatter, chunkText } from "./chunker.js";
import { VectorStore } from "./vectorStore.js";

function walkMarkdown(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMarkdown(full));
    else if (entry.name.endsWith(".md")) out.push(full);
  }
  return out.sort();
}

export function ingestDocuments({
  docsDir,
  dbPath,
  chunkSize,
  chunkOverlap,
  quiet = false,
  clearGlobal = true,
}) {
  const files = walkMarkdown(docsDir);
  if (files.length === 0) {
    throw new Error(`Markdown bulunamadı: ${docsDir}`);
  }

  const store = new VectorStore(dbPath);
  if (clearGlobal) {
    store.db.prepare("DELETE FROM chunks WHERE visibility = 'global'").run();
    store._invalidateCache();
  }

  let totalChunks = 0;
  let skipped = 0;
  for (const file of files) {
    const raw = fs.readFileSync(file, "utf-8");
    const { meta, body } = parseFrontMatter(raw);
    const rel = path.relative(docsDir, file).replace(/\\/g, "/");

    // noindex: true — kullanım rehberi / senaryo dokümanı gibi hukuki olmayan içerik
    // RAG'a girmesin (aksi halde "madde"/"kanun" atfı gibi yanlış anlaşılıp uydurma
    // atıf üretebilir). docId hesaplanmadan önce kontrol edilir; rag.db'ye hiç girmez.
    if (String(meta.noindex).toLowerCase() === "true") {
      skipped += 1;
      if (!quiet) console.log(`  ↷ ${rel} → noindex, atlandı`);
      continue;
    }

    const docId = meta.id || rel.replace(/\.md$/, "");
    const title = meta.title || path.basename(file, ".md");
    const category = meta.category || "Mevzuat";
    const visibility = meta.visibility || "global";
    const tenantId = meta.tenant_id || null;
    const ownerUserId = meta.owner_user_id || null;

    store.removeByDocId(docId);
    const chunks = chunkText(body, chunkSize, chunkOverlap);
    for (let i = 0; i < chunks.length; i++) {
      store.insert(docId, title, category, i, chunks[i], {
        visibility,
        tenantId,
        ownerUserId,
      });
    }
    if (!quiet) console.log(`  ✓ ${rel} → ${chunks.length} parça`);
    totalChunks += chunks.length;
  }

  store.close();
  return { files: files.length - skipped, chunks: totalChunks, skipped, dbPath };
}
