import { config, ensureDataDirs } from "./config.js";
import { ingestDocuments } from "./ingestLib.js";

ensureDataDirs();
console.log("LawAI ingest başlıyor...\n");
const result = ingestDocuments({
  docsDir: config.docsDir,
  dbPath: config.dbPath,
  chunkSize: config.chunkSize,
  chunkOverlap: config.chunkOverlap,
});
console.log(`\nTamam: ${result.files} belge, ${result.chunks} parça → ${result.dbPath}`);
