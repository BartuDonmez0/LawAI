import test from "node:test";
import assert from "node:assert/strict";
import { EVRAK_TYPES } from "../src/ingest/evrakCatalog.js";
import { KARAR_TOPICS } from "../src/ingest/kararCatalog.js";
import {
  buildPetitionMarkdown,
  buildPetitionForExport,
  buildEditedPetitionDocument,
} from "../src/export/petitionBuilder.js";
import { buildIstinafDocument, buildIstinafMarkdown } from "../src/export/dilekceBuilder.js";
import { createOfficialDocx, parseDocxText } from "../src/export/docxWriter.js";
import { createOfficialPdf } from "../src/export/pdfWriter.js";
import { toKararMarkdown } from "../src/ingest/kararFetcher.js";

const STANDARD_TYPE_IDS = EVRAK_TYPES.map((t) => t.id).filter((id) => id !== "istinaf");
const ALL_TYPE_IDS = ["istinaf", ...STANDARD_TYPE_IDS];

const REALISTIC_CASE = {
  mahkeme: "İstanbul 7. Asliye Hukuk Mahkemesi",
  esasNo: "2024/512",
  kararNo: "2025/88",
  muvekkil: "Mehmet Yılmaz",
  vekil: "Av. Zeynep Kaya",
  karsiTaraf: "Ahmet Demir",
  olayOzeti: "Taraflar arasındaki uyuşmazlık dosya kapsamındaki belgelerle sabittir.",
};

const REALISTIC_CHUNKS = [
  { doc_id: "TBK-6098", title: "TBK", content: "MADDE 112 - (1) Borç hiç veya gereği gibi ifa edilmezse borçlu, kendisine hiçbir kusurun yüklenemeyeceğini ispat etmedikçe zarardan sorumludur.", score: 0.82 },
  { doc_id: "HMK-6100", title: "HMK", content: "MADDE 345- (1) İstinaf yoluna başvuru süresi iki haftadır. Bu süre, ilamın usulen taraflardan her birine tebliğiyle işlemeye başlar.", score: 0.7 },
];

test("every standard petition type builds valid markdown + docx + pdf with realistic data", async () => {
  for (const typeId of STANDARD_TYPE_IDS) {
    const md = buildPetitionMarkdown(typeId, REALISTIC_CASE, REALISTIC_CHUNKS);
    assert.doesNotMatch(md, /undefined/, `${typeId}: markdown 'undefined' içermemeli`);
    assert.match(md, /SONUÇ VE TALEP/i, `${typeId}: SONUÇ VE TALEP eksik`);
    assert.match(md, new RegExp(REALISTIC_CASE.muvekkil), `${typeId}: müvekkil adı işlenmemiş`);

    const doc = buildPetitionForExport(typeId, REALISTIC_CASE, REALISTIC_CHUNKS);
    const docxBuf = createOfficialDocx(doc);
    assert.equal(docxBuf.subarray(0, 2).toString(), "PK", `${typeId}: geçersiz DOCX`);
    const parsed = parseDocxText(docxBuf);
    assert.doesNotMatch(parsed, /\*\*/, `${typeId}: DOCX'te ham markdown sızmış`);
    assert.doesNotMatch(parsed, /undefined/, `${typeId}: DOCX 'undefined' içermemeli`);

    const pdfBuf = await createOfficialPdf(doc);
    assert.ok(pdfBuf.length > 200, `${typeId}: PDF çok küçük`);
    assert.match(pdfBuf.subarray(0, 4).toString(), /PDF/);
  }
});

test("istinaf builds valid markdown + docx + pdf with realistic data", async () => {
  const md = buildIstinafMarkdown(REALISTIC_CASE, REALISTIC_CHUNKS);
  assert.match(md, /BÖLGE ADLİYE MAHKEMESİ/);
  assert.match(md, new RegExp(REALISTIC_CASE.muvekkil));

  const doc = buildIstinafDocument(REALISTIC_CASE, REALISTIC_CHUNKS);
  const docxBuf = createOfficialDocx(doc);
  const parsed = parseDocxText(docxBuf);
  assert.doesNotMatch(parsed, /\*\*/);
  const pdfBuf = await createOfficialPdf(doc);
  assert.ok(pdfBuf.length > 200);
});

test("no fabricated legal citations when no RAG sources are available", () => {
  for (const typeId of STANDARD_TYPE_IDS) {
    const doc = buildPetitionForExport(typeId, REALISTIC_CASE, []);
    // chunks boşsa hukukiSebep bölümü hiç eklenmemeli (uydurma madde atfı yok)
    assert.equal(doc.hukukiSebep, null, `${typeId}: kaynak yokken hukukiSebep uydurulmamalı`);
  }

  const istinafDoc = buildIstinafDocument(REALISTIC_CASE, []);
  // Kaynak yokken esas sebeplerinde uydurma madde atfı olmamalı
  const esasText = istinafDoc.sebepler.esas.lines.join(" ");
  assert.doesNotMatch(esasText, /MADDE \d+/i);
});

test("edited petition export honors user edits across ALL petition types", () => {
  for (const typeId of ALL_TYPE_IDS) {
    const original =
      typeId === "istinaf" ? buildIstinafMarkdown(REALISTIC_CASE, REALISTIC_CHUNKS) : buildPetitionMarkdown(typeId, REALISTIC_CASE, REALISTIC_CHUNKS);

    const marker = `BENZERSİZ_TEST_IMZASI_${typeId.toUpperCase().replace(/-/g, "_")}`;
    const sonucHeadingRe = /\*\*SONUÇ VE (?:TALEP|İSTEM) :\*\*/;
    assert.match(original, sonucHeadingRe, `${typeId}: SONUÇ başlığı bulunamadı`);

    // SONUÇ bölümünün hemen altına benzersiz bir işaret satırı ekleyelim
    const edited = original.replace(sonucHeadingRe, (m) => `${m}\n${marker}`);
    assert.notEqual(edited, original);

    const doc = buildEditedPetitionDocument(typeId, REALISTIC_CASE, edited);
    const docxBuf = createOfficialDocx(doc);
    const parsedDocx = parseDocxText(docxBuf);
    assert.match(parsedDocx, new RegExp(marker), `${typeId}: düzenlenmiş metin DOCX'e yansımadı`);
  }
});

test("karar markdown is well-formed across all practice-area topics", () => {
  let i = 0;
  for (const topic of KARAR_TOPICS) {
    i += 1;
    const md = toKararMarkdown({
      topic,
      entry: {
        documentId: `sim-${i}`,
        birimAdi: topic.birimAdi === "YARGITAYKARARI" ? "YARGITAY 3. HUKUK DAİRESİ" : "İSTANBUL BÖLGE ADLİYE MAHKEMESİ 4. HUKUK DAİRESİ",
        esasNo: `202${i % 5}/${100 + i}`,
        kararNo: `202${i % 5}/${900 + i}`,
        kararTarihi: `2024-0${(i % 9) + 1}-15`,
      },
      plainText: `Taraflar arasındaki ${topic.title} konulu davada mahkemece verilen karar aşağıdaki gerekçelerle onanmıştır. `.repeat(5),
    });

    assert.match(md, /^---/, `${topic.id}: frontmatter eksik`);
    assert.match(md, /category: Karar/);
    assert.match(md, new RegExp(`konu: ${topic.id}`));
    assert.match(md, /Esas No:/);
    assert.match(md, /Karar No:/);
    assert.doesNotMatch(md, /undefined/);
  }
});
