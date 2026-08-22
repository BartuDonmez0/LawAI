import test from "node:test";
import assert from "node:assert/strict";
import {
  buildIstinafDocument,
  buildIstinafPlainText,
  extractMaddeSnippets,
  stripExportMarkdown,
} from "../src/export/dilekceBuilder.js";
import { createDocxBuffer, createOfficialDocx, parseDocxText } from "../src/export/docxWriter.js";
import { createPdfBuffer, createOfficialPdf } from "../src/export/pdfWriter.js";
import { buildPetitionMarkdown, buildEditedPetitionDocument, buildEditedPetitionPlainText } from "../src/export/petitionBuilder.js";
import { parsePetitionSections, classifySectionHeading } from "../src/export/editedPetitionParser.js";

test("istinaf dilekce realistic structure", () => {
  const text = buildIstinafPlainText(
    {
      mahkeme: "Ankara 12. Asliye Hukuk Mahkemesi",
      esasNo: "2023/890",
      muvekkil: "ABC Ltd. Şti.",
      vekil: "Av. Test",
      olayOzeti: "Mahkeme davanın reddine karar verdi.",
    },
    [{ doc_id: "HMK-345", title: "HMK m.345", content: "istinaf süresi 2 haftadır" }]
  );
  assert.match(text, /BÖLGE ADLİYE MAHKEMESİ/);
  assert.match(text, /BAŞVURU SEBEPLERİ VE GEREKÇESİ/);
  assert.match(text, /USUL YÖNÜNDEN BAŞVURU SEBEPLERİMİZ/);
  assert.match(text, /ESAS YÖNÜNDEN BAŞVURU SEBEPLERİMİZ/);
  assert.match(text, /SONUÇ VE İSTEM/);
  assert.doesNotMatch(text, /Otomatik madde atıfları/);
});

test("docx roundtrip", () => {
  const plain = "T.C.\nTest Mahkemesi\nEsas No: 2024/1";
  const buf = createDocxBuffer(plain);
  assert.ok(buf.subarray(0, 2).toString() === "PK");
  const parsed = parseDocxText(buf);
  assert.match(parsed, /Test Mahkemesi/);
});

test("pdf export", async () => {
  const buf = await createPdfBuffer("LawAI test PDF\nİstinaf dilekçesi");
  assert.ok(buf.length > 100);
  assert.match(buf.subarray(0, 4).toString(), /PDF/);
});

test("strip export markdown", () => {
  const out = stripExportMarkdown("## Başlık\n**Kalın** metin\n---\n*Mock mod*");
  assert.doesNotMatch(out, /\*\*/);
  assert.match(out, /Kalın/);
});

test("rag madde extraction", () => {
  const maddeler = extractMaddeSnippets(
    [
      {
        doc_id: "HMK-6100",
        title: "HMK",
        content: "MADDE 345 - (1) İstinaf yoluna başvuru süresi iki haftadır.",
        score: 0.9,
      },
    ],
    3
  );
  assert.ok(maddeler.length >= 1);
  assert.match(maddeler[0].label, /HMK/);
});

test("official docx structure", () => {
  const doc = buildIstinafDocument(
    { mahkeme: "Ankara 12. Asliye Hukuk Mahkemesi", esasNo: "2023/890" },
    [{ doc_id: "HMK", content: "MADDE 345 istinaf süresi", score: 0.8 }]
  );
  const buf = createOfficialDocx(doc);
  assert.ok(buf.subarray(0, 2).toString() === "PK");
  const parsed = parseDocxText(buf);
  assert.match(parsed, /BÖLGE ADLİYE MAHKEMESİ/);
  assert.match(parsed, /BAŞVURU SEBEPLERİ/);
  assert.doesNotMatch(parsed, /AVUKAT TAMAMLAYACAK/);
  assert.doesNotMatch(parsed, /Otomatik madde/);
});

test("official pdf export", async () => {
  const doc = buildIstinafDocument({ mahkeme: "Test Mahkemesi", esasNo: "2024/1" }, []);
  const buf = await createOfficialPdf(doc);
  assert.ok(buf.length > 200);
  assert.match(buf.subarray(0, 4).toString(), /PDF/);
});

test("classifySectionHeading recognizes standard + istinaf headings", () => {
  assert.equal(classifySectionHeading("KONU"), "konu");
  assert.equal(classifySectionHeading("AÇIKLAMALAR"), "aciklamalar");
  assert.equal(classifySectionHeading("HUKUKİ SEBEP"), "hukukiSebep");
  assert.equal(classifySectionHeading("SONUÇ VE TALEP"), "sonuc");
  assert.equal(classifySectionHeading("1) DAVANIN ÖZETİ"), "davaninOzeti");
  assert.equal(classifySectionHeading("2) USUL YÖNÜNDEN BAŞVURU SEBEPLERİMİZ"), "usul");
  assert.equal(classifySectionHeading("3) ESASA YÖNÜNDEN BAŞVURU SEBEPLERİMİZ".replace("ESASA", "ESAS")), "esas");
  assert.equal(classifySectionHeading("SONUÇ VE İSTEM"), "sonuc");
  assert.equal(classifySectionHeading("DELİLLER"), "deliller");
  assert.equal(classifySectionHeading("EK"), "ek");
});

test("parsePetitionSections extracts bold-heading blocks from generated markdown", () => {
  const md = buildPetitionMarkdown(
    "genel-hukuk",
    { mahkeme: "İstanbul Asliye Hukuk", muvekkil: "Ali Veli", olayOzeti: "Borç ödenmedi." },
    []
  );
  const sections = parsePetitionSections(md);
  const keys = sections.map((s) => s.key);
  assert.ok(keys.includes("konu"));
  assert.ok(keys.includes("aciklamalar"));
  assert.ok(keys.includes("sonuc"));
  assert.ok(keys.includes("deliller"));
});

test("edited petition export honors user edits (standard type)", () => {
  const original = buildPetitionMarkdown(
    "genel-hukuk",
    { mahkeme: "İstanbul Asliye Hukuk", muvekkil: "Ali Veli", olayOzeti: "Borç ödenmedi." },
    []
  );
  // Avukat SONUÇ VE TALEP bölümünü kendi cümlesiyle değiştirdi
  const edited = original.replace(
    /\*\*SONUÇ VE TALEP :\*\*[\s\S]*?(?=\n\n\*\*DELİLLER)/,
    "**SONUÇ VE TALEP :**\nDavanın MÜVEKKİLİM LEHİNE VE FAİZİYLE BİRLİKTE kabulüne karar verilmesini özellikle talep ederiz."
  );
  assert.notEqual(edited, original);

  const plain = buildEditedPetitionPlainText("genel-hukuk", { mahkeme: "İstanbul Asliye Hukuk" }, edited);
  assert.match(plain, /MÜVEKKİLİM LEHİNE VE FAİZİYLE BİRLİKTE/);

  const doc = buildEditedPetitionDocument("genel-hukuk", { mahkeme: "İstanbul Asliye Hukuk" }, edited);
  const buf = createOfficialDocx(doc);
  const parsedDocx = parseDocxText(buf);
  assert.match(parsedDocx, /MÜVEKKİLİM LEHİNE VE FAİZİYLE BİRLİKTE/);
});

test("edited petition export honors user edits (istinaf)", () => {
  const original = buildIstinafPlainText(
    { mahkeme: "Ankara 12. Asliye Hukuk Mahkemesi", esasNo: "2023/890", olayOzeti: "Karar hatalı." },
    []
  );
  const edited = original.replace(
    /ESAS YÖNÜNDEN BAŞVURU SEBEPLERİMİZ :[\s\S]*?(?=\n\nSONUÇ VE İSTEM)/,
    "ESAS YÖNÜNDEN BAŞVURU SEBEPLERİMİZ :\na) Bilirkişi raporu APAÇIK ŞEKİLDE müvekkil lehine hesap içermektedir ve mahkeme bunu görmezden gelmiştir."
  );
  assert.notEqual(edited, original);

  const doc = buildEditedPetitionDocument("istinaf", { mahkeme: "Ankara 12. Asliye Hukuk Mahkemesi", esasNo: "2023/890" }, edited);
  assert.match(doc.sebepler.esas.lines.join(" "), /APAÇIK ŞEKİLDE/);

  const buf = createOfficialDocx(doc);
  const parsedDocx = parseDocxText(buf);
  assert.match(parsedDocx, /APAÇIK ŞEKİLDE/);
});

test("mevzuatHint boost keeps citations on-topic even when an unrelated law scores higher", () => {
  // Genel bir kelimeyle (m.25) TCK yanlışlıkla yüksek TF-IDF skoru alsa da,
  // boşanma dilekçesinde TMK kaynağı öne çıkmalı.
  const chunks = [
    { doc_id: "TCK-5237", title: "TCK", content: "MADDE 25 - (1) Gerek kendisine ve gerek başkasına ait bir hakka yönelik saldırı.", score: 0.9 },
    { doc_id: "TMK-4721", title: "TMK", content: "MADDE 166 - (1) Evlilik birliği, ortak hayatı sürdürmeleri kendilerinden beklenmeyecek derecede temelinden sarsılmış olursa boşanma davası açılabilir.", score: 0.3 },
  ];
  const md = buildPetitionMarkdown("bosanma", { mahkeme: "İzmir Aile Mahkemesi", muvekkil: "Test" }, chunks);
  const hukukiSebepIdx = md.indexOf("HUKUKİ SEBEP");
  const hukukiSebepBlock = md.slice(hukukiSebepIdx, hukukiSebepIdx + 300);
  assert.match(hukukiSebepBlock, /TMK/);
  assert.match(hukukiSebepBlock, /m\.166/);
});
