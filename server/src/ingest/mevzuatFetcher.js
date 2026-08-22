import fs from "fs";
import path from "path";
import { config, ensureDataDirs } from "../config.js";
import { DEFAULT_LAWS, QUICK_LAWS } from "./fetchCatalog.js";
import { resolveDocument, getDocumentContent, sleep } from "./bedestenClient.js";
import { htmlToText } from "./htmlToText.js";

const OUT_DIR = path.join(config.docsDir, "mevzuat", "internet");

function getManifestPath() {
  return path.join(path.dirname(config.dbPath), "fetch-manifest.json");
}

export function loadManifest() {
  const p = getManifestPath();
  if (!fs.existsSync(p)) return { fetched: [], lastRun: null };
  return JSON.parse(fs.readFileSync(p, "utf-8"));
}

export function saveManifest(manifest) {
  ensureDataDirs();
  fs.writeFileSync(getManifestPath(), JSON.stringify(manifest, null, 2), "utf-8");
}

function toMarkdownFile({ law, doc, plainText }) {
  const docId = `${law.alias}-${law.no}`;
  const kaynak = doc.url || `https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=${law.no}&MevzuatTur=1&MevzuatTertip=5`;

  return `---
title: ${doc.mevzuatAdi || law.title}
category: Mevzuat
id: ${docId}
kanun: ${law.alias}
mevzuatNo: ${law.no}
mevzuatId: ${doc.mevzuatId}
visibility: global
kaynak: ${kaynak}
fetchedAt: ${new Date().toISOString()}
source: bedesten.adalet.gov.tr
---

# ${doc.mevzuatAdi || law.title}

**Kanun No:** ${law.no}  
**Kaynak:** [mevzuat.gov.tr](${kaynak})

${plainText}
`;
}

function existingFilePath(law) {
  return path.join(OUT_DIR, `${law.alias.toLowerCase()}-${law.no}.md`);
}

/**
 * @param {object} opts
 * @param {boolean} [opts.quick]
 * @param {number} [opts.delayMs] ms between kanunlar
 * @param {number} [opts.requestGapMs] ms between ardışık API çağrıları
 * @param {boolean} [opts.skipExisting] mevcut dosyayı atla
 * @param {boolean} [opts.force] mevcut dosyayı yeniden indir
 * @param {function} [opts.onProgress]
 */
export async function fetchMevzuatFromInternet(opts = {}) {
  const quick = opts.quick ?? false;
  const delayMs = opts.delayMs ?? 2800;
  const requestGapMs = opts.requestGapMs ?? 1800;
  const skipExisting = opts.skipExisting ?? true;
  const force = opts.force ?? false;
  const laws = quick ? QUICK_LAWS : DEFAULT_LAWS;
  const onProgress = opts.onProgress || ((msg) => console.log(msg));

  ensureDataDirs();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const manifest = loadManifest();
  const results = [];

  onProgress("Not: Bedesten API rate limit uygular; istekler arasında bekleniyor.");

  for (const law of laws) {
    const filename = `${law.alias.toLowerCase()}-${law.no}.md`;
    const filePath = existingFilePath(law);

    if (skipExisting && !force && fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      if (stat.size > 5000) {
        results.push({ law: law.alias, ok: true, file: filename, skipped: true, chars: stat.size });
        onProgress(`  ↷ ${filename} zaten mevcut — atlandı`);
        continue;
      }
    }

    onProgress(`Hazırlanıyor: ${law.alias} (${law.no})...`);
    await sleep(requestGapMs);

    try {
      const doc = await resolveDocument(law);
      if (!doc) {
        results.push({ law: law.alias, ok: false, error: "Bulunamadı" });
        onProgress(`  ✗ ${law.alias} bulunamadı`);
        await sleep(delayMs);
        continue;
      }

      onProgress(`  İndiriliyor: ${(doc.mevzuatAdi || law.title).slice(0, 50)}...`);
      await sleep(requestGapMs);

      const { html } = await getDocumentContent(doc.mevzuatId);
      const plainText = htmlToText(html);

      if (plainText.length < 100) {
        results.push({ law: law.alias, ok: false, error: "Metin çok kısa" });
        onProgress(`  ✗ ${law.alias} metin alınamadı`);
        await sleep(delayMs);
        continue;
      }

      const md = toMarkdownFile({ law, doc, plainText });
      fs.writeFileSync(filePath, md, "utf-8");

      manifest.fetched = manifest.fetched.filter((f) => f.id !== `${law.alias}-${law.no}`);
      manifest.fetched.push({
        id: `${law.alias}-${law.no}`,
        file: path.relative(config.docsDir, filePath).replace(/\\/g, "/"),
        mevzuatId: doc.mevzuatId,
        chars: plainText.length,
        at: new Date().toISOString(),
      });

      results.push({
        law: law.alias,
        ok: true,
        file: filename,
        chars: plainText.length,
      });
      onProgress(`  ✓ ${filename} (${plainText.length.toLocaleString()} karakter)`);
    } catch (err) {
      results.push({ law: law.alias, ok: false, error: err.message });
      onProgress(`  ✗ ${law.alias}: ${err.message}`);
      if (String(err.message).includes("429")) {
        onProgress(`  ⏳ Rate limit — 15 sn bekleniyor...`);
        await sleep(15000);
      }
    }

    await sleep(delayMs);
  }

  manifest.lastRun = new Date().toISOString();
  saveManifest(manifest);

  return {
    ok: results.filter((r) => r.ok).length,
    fail: results.filter((r) => !r.ok).length,
    skipped: results.filter((r) => r.skipped).length,
    results,
    outDir: OUT_DIR,
  };
}
