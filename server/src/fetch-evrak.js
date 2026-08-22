import { fetchEvrakFromInternet } from "./ingest/evrakFetcher.js";
import { ingestDocuments } from "./ingestLib.js";
import { config, ensureDataDirs } from "./config.js";

const skipIngest = process.argv.includes("--no-ingest");

ensureDataDirs();

console.log("=== LawAI — Evrak / dilekçe örnekleri ===\n");
console.log("Kaynak: yerel şablonlar + mevzuat.gov.tr (allowlist)\n");

const summary = await fetchEvrakFromInternet({});

console.log(`\nÖzet: ${summary.ok} internet, ${summary.skipped} atlandı, ${summary.fail} hata`);
console.log(`Yerel şablon: ${summary.seeded?.length || 0} tür`);
console.log(`Çıktı: ${summary.outDir}\n`);

if (!skipIngest) {
  console.log("Ingest başlıyor...\n");
  const ing = ingestDocuments({
    docsDir: config.docsDir,
    dbPath: config.dbPath,
    chunkSize: config.chunkSize,
    chunkOverlap: config.chunkOverlap,
  });
  console.log(`\nIndex: ${ing.files} belge, ${ing.chunks} parça`);
}

console.log("\nTamam.");
