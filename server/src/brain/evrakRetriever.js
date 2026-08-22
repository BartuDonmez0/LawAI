import fs from "fs";
import path from "path";
import { config } from "../config.js";
import { termFrequency, cosineSimilarity } from "../chunker.js";
import { detectPetitionType } from "../export/petitionTypes.js";

const EVRAK_DIRS = [
  path.join(config.docsDir, "evrak", "sablonlar"),
  path.join(config.docsDir, "evrak", "internet"),
  path.join(config.docsDir, "sablonlar"),
];

function readSections(body) {
  const sections =
    body.match(
      /(?:^|\n)\*{0,2}(KONU|AÇIKLAMALAR|HUKUKİ SEBEP|HUKUKİ SEBEPLER|SONUÇ VE TALEP|SONUÇ VE İSTEM|BAŞVURU SEBEPLERİ|DELİLLER|EK)[^:\n]*\*{0,2}\s*:[^\n]*(?:\n(?!\*{0,2}(?:KONU|AÇIKLAMALAR|HUKUKİ|SONUÇ|BAŞVURU|DELİLLER|EK|T\.C\.|DAVACI))[^\n]*)*/gim
    ) || [];
  return sections.length ? sections : [body.slice(0, 2000)];
}

/** Yerel evrak/dilekçe corpus araması */
export function searchLocalEvrakCorpus(query, limit = 4) {
  const queryTf = termFrequency(query);
  const scored = [];

  for (const dir of EVRAK_DIRS) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) {
      const full = fs.readFileSync(path.join(dir, file), "utf-8");
      const metaMatch = full.match(/^---([\s\S]*?)---/);
      const meta = metaMatch ? metaMatch[1] : "";
      const evrakType = meta.match(/evrakType:\s*(\S+)/)?.[1] || "";
      const title = meta.match(/title:\s*(.+)/)?.[1]?.trim() || file.replace(".md", "");
      const body = full.replace(/^---[\s\S]*?---\n/, "");
      const candidates = readSections(body);

      for (const chunk of candidates) {
        const score = cosineSimilarity(queryTf, termFrequency(chunk));
        if (score > 0.04) {
          scored.push({
            title,
            docId: `evrak/${file.replace(".md", "")}`,
            content: chunk.trim().slice(0, 700),
            score: Math.round(score * 100) / 100,
            origin: "evrak-local",
            evrakType,
            category: "Evrak",
          });
        }
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const seen = new Set();
  const out = [];
  for (const s of scored) {
    const key = s.docId + s.content.slice(0, 40);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}

/** Sorguya en uygun evrak türünü corpus + anahtar kelime ile bul */
export function matchEvrakTypeFromCorpus(query, evrakChunks = []) {
  const fromQuery = detectPetitionType(query);
  if (fromQuery !== "genel-hukuk") return fromQuery;

  const typeScores = {};
  for (const c of evrakChunks) {
    if (c.evrakType) typeScores[c.evrakType] = (typeScores[c.evrakType] || 0) + (c.score ?? 0);
  }
  const best = Object.entries(typeScores).sort((a, b) => b[1] - a[1])[0];
  return best?.[0] || fromQuery;
}
