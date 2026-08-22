import test from "node:test";
import assert from "node:assert/strict";
import { classifyQuery, casualReply, isTemplateChunk } from "../src/intent/queryIntent.js";

test("classify casual greeting", () => {
  const r = classifyQuery("naber");
  assert.equal(r.casual, true);
  assert.equal(r.legal, false);
});

test("classify casual greeting variants (nasılsın vb.)", () => {
  for (const msg of ["nasılsın", "nasılsınız", "Nasılsın?", "naber", "iyi misin"]) {
    const r = classifyQuery(msg);
    assert.equal(r.casual, true, `"${msg}" casual olarak tanınmalı`);
  }
});

test("classify istinaf intent", () => {
  const r = classifyQuery("istinaf dilekçesi hazırla faiz hatası var");
  assert.equal(r.istinaf, true);
  assert.equal(r.legal, true);
});

test("casual reply mentions case when present", () => {
  const text = casualReply("naber", { mahkeme: "Ankara 12. Asliye Hukuk", esasNo: "2023/890" });
  assert.match(text, /Ankara 12/);
  assert.doesNotMatch(text, /AVUKAT TAMAMLAYACAK/);
});

test("template chunk filter", () => {
  assert.equal(isTemplateChunk({ category: "Şablon", doc_id: "SABLON-ISTINAF" }), true);
  assert.equal(isTemplateChunk({ category: "Kanun", doc_id: "HMK-6100" }), false);
});
