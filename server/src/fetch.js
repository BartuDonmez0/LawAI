import { fetchMevzuatFromInternet } from "./ingest/mevzuatFetcher.js";
import { ingestDocuments } from "./ingestLib.js";
import { config, ensureDataDirs } from "./config.js";

const quick = process.argv.includes("--quick");
const skipIngest = process.argv.includes("--no-ingest");

ensureDataDirs();

console.log("=== LawAI — İnternetten mevzuat çekme ===\n");
console.log(`Kaynak: bedesten.adalet.gov.tr (Adalet Bakanlığı Mevzuat Bilgi Sistemi)`);
console.log(`Mod: ${quick ? "hızlı (3 kanun)" : "tam (8 kanun)"}\n`);

const summary = await fetchMevzuatFromInternet({ quick });

console.log(`\nÖzet: ${summary.ok} başarılı, ${summary.fail} hata`);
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
