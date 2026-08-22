import fs from "fs";
import path from "path";
import { config } from "../config.js";
import { termFrequency, cosineSimilarity } from "../chunker.js";
import { searchByMevzuatNo, getDocumentContent, searchEmsalKarar, getEmsalKararContent, sleep } from "../ingest/bedestenClient.js";
import { htmlToText } from "../ingest/htmlToText.js";
import { searchLocalEvrakCorpus } from "./evrakRetriever.js";

const INTERNET_DIR = path.join(config.docsDir, "mevzuat", "internet");

/** Yerel internet corpus — API rate limit yok */
export function searchLocalInternetCorpus(query, limit = 3) {
  if (!fs.existsSync(INTERNET_DIR)) return [];

  const queryTf = termFrequency(query);
  const files = fs.readdirSync(INTERNET_DIR).filter((f) => f.endsWith(".md"));
  const scored = [];

  for (const file of files) {
    const full = fs.readFileSync(path.join(INTERNET_DIR, file), "utf-8");
    const body = full.replace(/^---[\s\S]*?---\n/, "");
    const chunks = body.match(/(?:^|\n)(?:MADDE|Madde|BÖLÜM|Bölüm|KISIM|Kısım)\s+[\d\-–]+[^\n]*/gim) || [];
    const candidates = chunks.length ? chunks : [body.slice(0, 2500)];

    for (const chunk of candidates) {
      const score = cosineSimilarity(queryTf, termFrequency(chunk));
      if (score > 0.05) {
        scored.push({
          title: file.replace(".md", "").toUpperCase(),
          docId: `internet/${file.replace(".md", "")}`,
          content: chunk.trim().slice(0, 600),
          score: Math.round(score * 100) / 100,
          origin: "local-internet",
        });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const seen = new Set();
  const out = [];
  for (const s of scored) {
    if (seen.has(s.docId)) continue;
    seen.add(s.docId);
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}

function extractMevzuatNo(query) {
  const m =
    query.match(/\b(6100|6098|5271|5237|4721|6102|1136|2709)\b/) ||
    query.match(/(?:HMK|TBK|CMK|TCK|TMK|TTK)[^\d]*(\d{3,4})/i);
  return m ? m[1] : null;
}

/** Bedesten — yavaş, cache miss durumunda; tek kanun snippet */
export async function searchLiveMevzuat(query) {
  const no = extractMevzuatNo(query);
  if (!no) return [];

  try {
    await sleep(800);
    const doc = await searchByMevzuatNo(no);
    if (!doc?.mevzuatId) return [];

    await sleep(800);
    const { html } = await getDocumentContent(doc.mevzuatId);
    const text = htmlToText(html);
    const queryTf = termFrequency(query);
    const parts = text.split(/(?=MADDE\s+\d+)/i).filter((p) => p.trim().length > 50);
    const scored = parts
      .map((p) => ({
        content: p.trim().slice(0, 700),
        score: cosineSimilarity(queryTf, termFrequency(p)),
      }))
      .sort((a, b) => b.score - a.score);

    const best = scored[0];
    if (!best || best.score < 0.03) {
      return [
        {
          title: doc.mevzuatAdi || `Kanun ${no}`,
          docId: `bedesten-${doc.mevzuatId}`,
          content: text.slice(0, 500),
          score: 0.1,
          origin: "bedesten.adalet.gov.tr",
        },
      ];
    }

    return [
      {
        title: `${doc.mevzuatAdi || "Kanun"} (canlı)`,
        docId: `bedesten-${doc.mevzuatId}`,
        content: best.content,
        score: Math.round(best.score * 100) / 100,
        origin: "bedesten.adalet.gov.tr",
      },
    ];
  } catch (err) {
    console.warn("[Brain/Web]", err.message);
    return [];
  }
}

/** Bedesten emsal-karar — canlı içtihat arama (yavaş, cache miss durumunda) */
export async function searchLiveKarar(query) {
  const q = String(query || "").trim();
  if (q.length < 8) return [];

  try {
    await sleep(800);
    const entries = await searchEmsalKarar({ phrase: q, birimAdi: "ALL", pageSize: 2, pageNumber: 1 });
    if (!entries?.length) return [];

    const out = [];
    for (const entry of entries.slice(0, 2)) {
      await sleep(800);
      const { raw, mimeType } = await getEmsalKararContent(entry.documentId);
      if (!raw) continue;
      const buf = Buffer.from(raw, "base64");
      let text = "";
      if (mimeType === "application/pdf") {
        try {
          const { default: pdfParse } = await import("pdf-parse");
          text = (await pdfParse(buf)).text || "";
        } catch {
          continue;
        }
      } else {
        text = htmlToText(buf.toString("utf-8"));
      }
      if (text.length < 200) continue;

      out.push({
        title: `${entry.birimAdi || "Karar"} — Esas ${entry.esasNo || "?"} K. ${entry.kararNo || "?"} (canlı)`,
        docId: `karar-${entry.documentId}`,
        content: text.slice(0, 700),
        score: 0.15,
        origin: "bedesten.adalet.gov.tr/emsal-karar",
        category: "Karar",
      });
    }
    return out;
  } catch (err) {
    console.warn("[Brain/Web]", err.message);
    return [];
  }
}

export async function gatherWebSources(query, { liveWeb = false } = {}) {
  const mevzuat = searchLocalInternetCorpus(query, 3);
  const evrak = searchLocalEvrakCorpus(query, 3);
  const merged = [...evrak, ...mevzuat];

  if (!liveWeb) return merged.slice(0, 6);

  const [liveMevzuat, liveKarar] = await Promise.all([searchLiveMevzuat(query), searchLiveKarar(query)]);
  for (const l of [...liveMevzuat, ...liveKarar]) {
    if (!merged.some((m) => m.docId === l.docId)) merged.push(l);
  }
  return merged.slice(0, 9);
}
