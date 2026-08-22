import { fetchKararlarFromBedesten } from "./ingest/kararFetcher.js";
import { ingestDocuments } from "./ingestLib.js";
import { config, ensureDataDirs } from "./config.js";

const quick = process.argv.includes("--quick");
const skipIngest = process.argv.includes("--no-ingest");

ensureDataDirs();

console.log("=== LawAI — İçtihat (emsal karar) çekme ===\n");
console.log(`Kaynak: bedesten.adalet.gov.tr/emsal-karar (Yargıtay/Danıştay/yerel mahkeme)`);
console.log(`Mod: ${quick ? "hızlı (3 konu)" : "tam (9 konu)"}\n`);

const summary = await fetchKararlarFromBedesten({ quick });

console.log(`\nÖzet: ${summary.ok} yeni, ${summary.skipped} atlandı, ${summary.fail} hata`);
console.log(`Çıktı: ${summary.outDir}\n`);

if (!skipIngest && summary.ok > 0) {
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
