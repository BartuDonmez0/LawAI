import test from "node:test";
import assert from "node:assert/strict";
import { detectPetitionType } from "../src/export/petitionTypes.js";
import { buildPetitionMarkdown } from "../src/export/petitionBuilder.js";
import { searchLocalEvrakCorpus } from "../src/brain/evrakRetriever.js";

test("detect uzaklastirma type", () => {
  assert.equal(detectPetitionType("6284 uzaklaştırma dilekçesi hazırla", "dilekce"), "uzaklastirma");
});

test("build uzaklastirma markdown format", () => {
  const md = buildPetitionMarkdown(
    "uzaklastirma",
    { mahkeme: "Ankara Sulh Ceza", muvekkil: "A.Y.", vekil: "Av. X", olayOzeti: "Şiddet olayı." },
    [{ doc_id: "6284", content: "MADDE 4 koruma kararı", score: 0.8 }]
  );
  assert.match(md, /UZAKLAŞTIRMA/i);
  assert.match(md, /AÇIKLAMALAR/i);
  assert.match(md, /SONUÇ VE TALEP/i);
  assert.doesNotMatch(md, /Otomatik madde/i);
});

test("evrak corpus search", () => {
  const hits = searchLocalEvrakCorpus("uzaklaştırma 6284 koruma", 2);
  assert.ok(Array.isArray(hits));
});

const NEW_TYPES = [
  { id: "bosanma", query: "anlaşmalı boşanma dilekçesi hazırla nafaka velayet", heading: /BOŞANMA/i },
  { id: "kira-tahliye", query: "kira bedelinin ödenmemesi nedeniyle tahliye dilekçesi", heading: /TAHLİYE/i },
  { id: "is-davasi", query: "haksız fesih kıdem tazminatı ihbar tazminatı dilekçesi", heading: /İŞ DAVASI|İŞ MAHKEMESİ/i },
  { id: "tuketici", query: "ayıplı mal tüketici hakem heyeti başvurusu", heading: /TÜKETİCİ/i },
  { id: "miras", query: "miras veraset tenkis izale-i şüyu dilekçesi", heading: /MİRAS|VERASET/i },
  { id: "idari-iptal", query: "idari işlemin iptali davası yürütmenin durdurulması", heading: /İDARİ İŞLEMİN İPTALİ|İDARE MAHKEMESİ/i },
];

for (const t of NEW_TYPES) {
  test(`detect + build: ${t.id}`, () => {
    assert.equal(detectPetitionType(t.query, "dilekce"), t.id);

    const md = buildPetitionMarkdown(
      t.id,
      { mahkeme: "İstanbul Asliye Hukuk", muvekkil: "Test Kişi", olayOzeti: "Test olay özeti." },
      []
    );
    assert.match(md, /SONUÇ VE TALEP/i);
    assert.match(md, /AÇIKLAMALAR/i);
    assert.match(md, t.heading);
    assert.doesNotMatch(md, /undefined/);
  });
}

test("new petition types have a matching local template on disk", () => {
  for (const t of NEW_TYPES) {
    const hits = searchLocalEvrakCorpus(t.query, 3);
    assert.ok(hits.some((h) => h.evrakType === t.id), `${t.id} için yerel şablon eşleşmedi`);
  }
});
