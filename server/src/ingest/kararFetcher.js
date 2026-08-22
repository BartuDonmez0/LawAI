import fs from "fs";
import path from "path";
import { config, ensureDataDirs } from "../config.js";
import { KARAR_TOPICS } from "./kararCatalog.js";
import { searchEmsalKarar, getEmsalKararContent, sleep } from "./bedestenClient.js";
import { htmlToText } from "./htmlToText.js";

const OUT_DIR = path.join(config.docsDir, "kararlar");

function getManifestPath() {
  return path.join(path.dirname(config.dbPath), "karar-fetch-manifest.json");
}

export function loadKararManifest() {
  const p = getManifestPath();
  if (!fs.existsSync(p)) return { fetched: [], lastRun: null };
  return JSON.parse(fs.readFileSync(p, "utf-8"));
}

export function saveKararManifest(manifest) {
  ensureDataDirs();
  fs.writeFileSync(getManifestPath(), JSON.stringify(manifest, null, 2), "utf-8");
}

async function pdfToText(buf) {
  try {
    const { default: pdfParse } = await import("pdf-parse");
    const data = await pdfParse(buf);
    return data.text || "";
  } catch (err) {
    console.warn("[KararFetch] PDF ayrıştırma başarısız:", err.message);
    return "";
  }
}

async function extractDecisionText(raw, mimeType) {
  const buf = Buffer.from(raw, "base64");
  if (mimeType === "application/pdf") {
    return pdfToText(buf);
  }
  return htmlToText(buf.toString("utf-8"));
}

export function toKararMarkdown({ topic, entry, plainText }) {
  const id = `karar-${entry.documentId}`;
  const title = `${entry.birimAdi || topic.title} — Esas ${entry.esasNo || "?"} Karar ${entry.kararNo || "?"}`;

  return `---
title: ${title}
category: Karar
id: ${id}
konu: ${topic.id}
birimAdi: ${entry.birimAdi || ""}
esasNo: ${entry.esasNo || ""}
kararNo: ${entry.kararNo || ""}
kararTarihi: ${entry.kararTarihi || ""}
visibility: global
kaynak: bedesten.adalet.gov.tr/emsal-karar
documentId: ${entry.documentId}
fetchedAt: ${new Date().toISOString()}
---

# ${title}

**Daire/Birim:** ${entry.birimAdi || "—"}
**Esas No:** ${entry.esasNo || "—"} · **Karar No:** ${entry.kararNo || "—"} · **Karar Tarihi:** ${entry.kararTarihi || "—"}

${plainText.slice(0, 60000)}
`;
}

function existingFilePath(topic, documentId) {
  return path.join(OUT_DIR, topic.id, `${documentId}.md`);
}

/**
 * @param {object} opts
 * @param {boolean} [opts.quick] daha az konu/sonuç
 * @param {number} [opts.delayMs] ardışık kararlar arası bekleme
 * @param {number} [opts.requestGapMs] arama/getir arası bekleme
 * @param {boolean} [opts.skipExisting]
 * @param {function} [opts.onProgress]
 */
export async function fetchKararlarFromBedesten(opts = {}) {
  const quick = opts.quick ?? false;
  const delayMs = opts.delayMs ?? 2500;
  const requestGapMs = opts.requestGapMs ?? 1500;
  const skipExisting = opts.skipExisting ?? true;
  const onProgress = opts.onProgress || ((msg) => console.log(msg));
  const perTopic = quick ? 2 : 5;
  const topics = quick ? KARAR_TOPICS.slice(0, 3) : KARAR_TOPICS;

  ensureDataDirs();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const manifest = loadKararManifest();
  const results = [];

  onProgress("Not: Bedesten emsal-karar API rate limit uygular; istekler arasında bekleniyor.");

  for (const topic of topics) {
    const topicDir = path.join(OUT_DIR, topic.id);
    fs.mkdirSync(topicDir, { recursive: true });

    for (const phrase of topic.phrases) {
      onProgress(`Aranıyor: ${topic.title} — "${phrase}"`);
      await sleep(requestGapMs);

      let entries = [];
      try {
        entries = await searchEmsalKarar({
          phrase,
          birimAdi: topic.birimAdi,
          pageSize: perTopic,
          pageNumber: 1,
        });
      } catch (err) {
        results.push({ topic: topic.id, ok: false, error: err.message });
        onProgress(`  ✗ ${topic.id} arama hatası: ${err.message}`);
        if (String(err.message).includes("429")) {
          onProgress(`  ⏳ Rate limit — 15 sn bekleniyor...`);
          await sleep(15000);
        }
        continue;
      }

      for (const entry of entries.slice(0, perTopic)) {
        const filePath = existingFilePath(topic, entry.documentId);
        if (skipExisting && fs.existsSync(filePath)) {
          results.push({ topic: topic.id, ok: true, skipped: true, documentId: entry.documentId });
          onProgress(`  ↷ ${entry.documentId} zaten mevcut — atlandı`);
          continue;
        }

        await sleep(requestGapMs);
        try {
          const { raw, mimeType } = await getEmsalKararContent(entry.documentId);
          if (!raw) {
            results.push({ topic: topic.id, ok: false, documentId: entry.documentId, error: "İçerik boş" });
            onProgress(`  ✗ ${entry.documentId} içerik boş`);
            continue;
          }

          const plainText = await extractDecisionText(raw, mimeType);
          if (plainText.length < 200) {
            results.push({ topic: topic.id, ok: false, documentId: entry.documentId, error: "Metin çok kısa" });
            onProgress(`  ✗ ${entry.documentId} metin ayrıştırılamadı (${mimeType})`);
            continue;
          }

          const md = toKararMarkdown({ topic, entry, plainText });
          fs.writeFileSync(filePath, md, "utf-8");

          manifest.fetched = manifest.fetched.filter((f) => f.documentId !== entry.documentId);
          manifest.fetched.push({
            documentId: entry.documentId,
            topic: topic.id,
            file: path.relative(config.docsDir, filePath).replace(/\\/g, "/"),
            chars: plainText.length,
            at: new Date().toISOString(),
          });

          results.push({ topic: topic.id, ok: true, documentId: entry.documentId, chars: plainText.length });
          onProgress(`  ✓ ${entry.documentId} (${plainText.length.toLocaleString()} karakter)`);
        } catch (err) {
          results.push({ topic: topic.id, ok: false, documentId: entry.documentId, error: err.message });
          onProgress(`  ✗ ${entry.documentId}: ${err.message}`);
          if (String(err.message).includes("429")) {
            onProgress(`  ⏳ Rate limit — 15 sn bekleniyor...`);
            await sleep(15000);
          }
        }

        await sleep(delayMs);
      }
    }
  }

  manifest.lastRun = new Date().toISOString();
  saveKararManifest(manifest);

  return {
    ok: results.filter((r) => r.ok && !r.skipped).length,
    skipped: results.filter((r) => r.skipped).length,
    fail: results.filter((r) => !r.ok).length,
    results,
    outDir: OUT_DIR,
  };
}

export function kararCorpusStats() {
  const countMd = (dir) => {
    if (!fs.existsSync(dir)) return 0;
    let n = 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) n += countMd(path.join(dir, entry.name));
      else if (entry.name.endsWith(".md")) n += 1;
    }
    return n;
  };
  return {
    kararlar: countMd(OUT_DIR),
    topics: KARAR_TOPICS.length,
    manifest: loadKararManifest(),
  };
}
