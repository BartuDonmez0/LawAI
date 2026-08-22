import test from "node:test";
import assert from "node:assert/strict";
import { createUdfBuffer, parseUdfText } from "../src/uyap/udf.js";
import { createRtfBuffer } from "../src/uyap/rtf.js";
import { extractCaseFromText, applyCasePlaceholders, normalizeCaseInfo, formatEkler } from "../src/uyap/caseInfo.js";
import { buildPetitionMarkdown } from "../src/export/petitionBuilder.js";

test("UDF roundtrip", () => {
  const text = "T.C.\nİSTANBUL MAHKEMESİ\nEsas No: 2024/123\n\nİstinaf dilekçesi metni.";
  const buf = createUdfBuffer(text);
  assert.ok(buf.subarray(0, 2).toString() === "PK");
  const parsed = parseUdfText(buf);
  assert.equal(parsed, text);
});

test("RTF contains text", () => {
  const buf = createRtfBuffer("Merhaba\nDünya");
  const s = buf.toString("utf-8");
  assert.match(s, /Merhaba/);
});

test("case placeholders", () => {
  const out = applyCasePlaceholders("Mahkeme: [MAHKEME ADI]\nEsas: [ESAS NO]", {
    mahkeme: "Ankara 1. ACM",
    esasNo: "2025/99",
  });
  assert.match(out, /Ankara 1\. ACM/);
  assert.match(out, /2025\/99/);
});

test("extract case from text", () => {
  const info = extractCaseFromText("Mahkeme: İstanbul 5. Asliye\nEsas No: 2024/456\nVekil: Av. Test");
  assert.equal(info.esasNo, "2024/456");
  assert.match(info.mahkeme, /İstanbul/);
});

test("ekler (attachments) normalize from array or string", () => {
  const fromArray = normalizeCaseInfo({ mahkeme: "Test", ekler: ["Kira sözleşmesi", "", "Dekont"] });
  assert.deepEqual(fromArray.ekler, ["Kira sözleşmesi", "Dekont"]);

  const fromString = normalizeCaseInfo({ mahkeme: "Test", ekler: "Kira sözleşmesi\nDekont" });
  assert.deepEqual(fromString.ekler, ["Kira sözleşmesi", "Dekont"]);

  const none = normalizeCaseInfo({ mahkeme: "Test" });
  assert.deepEqual(none.ekler, []);
});

test("formatEkler renders numbered list or fallback text", () => {
  assert.equal(formatEkler([]), "Dilekçe eki yoktur.");
  assert.equal(formatEkler(["Kira sözleşmesi", "Dekont"]), "1. Kira sözleşmesi 2. Dekont");
});

test("petition markdown reflects real ekler instead of hardcoded 'eki yoktur'", () => {
  const md = buildPetitionMarkdown(
    "kira-tahliye",
    { mahkeme: "Ankara Sulh Hukuk", muvekkil: "Test", ekler: ["Kira sözleşmesi örneği", "Ödeme dekontları"] },
    []
  );
  assert.match(md, /Kira sözleşmesi örneği/);
  assert.doesNotMatch(md, /Dilekçe eki yoktur/);
});
