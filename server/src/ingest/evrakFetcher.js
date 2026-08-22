import fs from "fs";
import path from "path";
import { config, ensureDataDirs } from "../config.js";
import { EVRAK_TYPES, EVRAK_WEB_SOURCES } from "./evrakCatalog.js";
import { htmlToText } from "./htmlToText.js";
import { sleep } from "./bedestenClient.js";

const SABLON_DIR = path.join(config.docsDir, "evrak", "sablonlar");
const INTERNET_DIR = path.join(config.docsDir, "evrak", "internet");

function getManifestPath() {
  return path.join(path.dirname(config.dbPath), "evrak-fetch-manifest.json");
}

export function loadEvrakManifest() {
  const p = getManifestPath();
  if (!fs.existsSync(p)) return { fetched: [], lastRun: null };
  return JSON.parse(fs.readFileSync(p, "utf-8"));
}

export function saveEvrakManifest(manifest) {
  ensureDataDirs();
  fs.writeFileSync(getManifestPath(), JSON.stringify(manifest, null, 2), "utf-8");
}

function seedLocalTemplates() {
  ensureDataDirs();
  fs.mkdirSync(SABLON_DIR, { recursive: true });
  const seeded = [];
  for (const type of EVRAK_TYPES) {
    const file = path.join(SABLON_DIR, type.templateFile);
    if (fs.existsSync(file)) seeded.push(type.id);
  }
  return seeded;
}

async function fetchUrlText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "LawAI/0.1 (legal research; +https://localhost)" },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  return htmlToText(html);
}

function toInternetMarkdown({ source, typeId, title, plainText, url }) {
  const id = `${source.id}-${typeId}`.replace(/[^a-zA-Z0-9_-]/g, "-");
  return `---
title: ${title}
category: Evrak-İnternet
id: ${id}
evrakType: ${typeId}
visibility: global
kaynak: ${url}
source: ${source.source}
fetchedAt: ${new Date().toISOString()}
---

# ${title}

**Kaynak:** ${url}

${plainText.slice(0, 120000)}
`;
}

/**
 * Yerel şablonları doğrula + allowlist URL'lerden evrak/mevzuat metni çek
 */
export async function fetchEvrakFromInternet(opts = {}) {
  const delayMs = opts.delayMs ?? 2000;
  const skipExisting = opts.skipExisting ?? true;
  const onProgress = opts.onProgress || ((msg) => console.log(msg));

  ensureDataDirs();
  fs.mkdirSync(INTERNET_DIR, { recursive: true });

  const manifest = loadEvrakManifest();
  const results = { ok: 0, fail: 0, skipped: 0, seeded: seedLocalTemplates(), outDir: INTERNET_DIR };

  onProgress(`${results.seeded.length} yerel evrak şablonu hazır.`);

  for (const src of EVRAK_WEB_SOURCES) {
    const outFile = path.join(INTERNET_DIR, `${src.id}.md`);
    if (skipExisting && fs.existsSync(outFile)) {
      results.skipped++;
      onProgress(`Atlandı (mevcut): ${src.title}`);
      continue;
    }

    try {
      onProgress(`Çekiliyor: ${src.title}`);
      await sleep(delayMs);
      const text = await fetchUrlText(src.url);
      const md = toInternetMarkdown({
        source: src,
        typeId: src.typeId,
        title: src.title,
        plainText: text,
        url: src.url,
      });
      fs.writeFileSync(outFile, md, "utf-8");
      manifest.fetched = manifest.fetched.filter((f) => f.id !== src.id);
      manifest.fetched.push({ id: src.id, typeId: src.typeId, file: `${src.id}.md`, at: new Date().toISOString() });
      results.ok++;
    } catch (err) {
      results.fail++;
      onProgress(`Hata (${src.id}): ${err.message}`);
    }
  }

  manifest.lastRun = new Date().toISOString();
  saveEvrakManifest(manifest);
  return results;
}

export function evrakCorpusStats() {
  const countMd = (dir) =>
    fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".md")).length : 0;
  return {
    sablonlar: countMd(SABLON_DIR),
    internet: countMd(INTERNET_DIR),
    types: EVRAK_TYPES.length,
    manifest: loadEvrakManifest(),
  };
}
