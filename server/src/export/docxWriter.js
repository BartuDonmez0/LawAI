import { zipStore, zipReadEntry } from "../uyap/zipMinimal.js";

function escapeXml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const FONT = `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>`;
const SZ = `<w:sz w:val="24"/><w:szCs w:val="24"/>`;

function para(text, opts = {}) {
  const t = escapeXml(text);
  if (!t && !opts.spacer) return "<w:p/>";

  let pPr = "<w:pPr>";
  if (opts.center) pPr += `<w:jc w:val="center"/>`;
  if (opts.right) pPr += `<w:jc w:val="right"/>`;
  if (opts.indent) pPr += `<w:ind w:firstLine="567"/>`;
  pPr += `<w:spacing w:after="160" w:line="360" w:lineRule="auto"/>`;
  pPr += "</w:pPr>";

  let rPr = `<w:rPr>${FONT}${SZ}`;
  if (opts.bold) rPr += `<w:b/><w:bCs/>`;
  if (opts.underline) rPr += `<w:u w:val="single"/>`;
  rPr += "</w:rPr>";

  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
}

function labelPara(label, value = "", opts = {}) {
  return para(`${label}${value ? ` : ${value}` : " :"}`, { bold: true, ...opts });
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const WORD_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`;

export function createOfficialDocx(doc) {
  if (doc.header?.bolgeMahkeme) return createIstinafDocx(doc);
  if (doc.title || doc.typeId) return createStandartDocx(doc);
  return createIstinafDocx(doc);
}

function createIstinafDocx(doc) {
  const parts = [];
  const h = doc.header;
  const p = doc.parties;
  const s = doc.sebepler;

  parts.push(para(h.bolgeMahkeme, { center: true, bold: true }));
  parts.push(para(h.sunulmakUzere, { center: true }));
  parts.push(para(h.ilkDereceMahkeme, { center: true, bold: true }));
  parts.push(para(""));
  parts.push(para(h.sehir, { right: true, bold: true, underline: true }));
  parts.push(para(""));

  parts.push(para(p.baslik, { bold: true }));
  parts.push(para(""));
  parts.push(labelPara(p.tarafEtiket, p.taraf));
  parts.push(labelPara(p.vekilEtiket, p.vekil));
  parts.push(para(""));
  parts.push(labelPara(p.karsiTarafEtiket, p.karsiTaraf));
  parts.push(labelPara(p.karsiVekilEtiket, p.karsiVekil));
  parts.push(para(""));

  parts.push(labelPara("KONUSU", doc.konu));
  parts.push(labelPara("TEBLİĞ TARİHİ", doc.tebligTarihi));
  parts.push(para(""));

  parts.push(para(`${s.baslik} :`, { bold: true, underline: true }));
  parts.push(para(""));
  parts.push(para(`${s.davaninOzeti.baslik} :`, { bold: true }));
  for (const line of s.davaninOzeti.lines) parts.push(para(line, { indent: true }));
  parts.push(para(""));
  parts.push(para(`${s.usul.baslik} :`, { bold: true }));
  for (const line of s.usul.lines) parts.push(para(line, { indent: true }));
  parts.push(para(""));
  parts.push(para(`${s.esas.baslik} :`, { bold: true }));
  for (const line of s.esas.lines) parts.push(para(line, { indent: true }));
  parts.push(para(""));

  parts.push(para(`${doc.sonuc.baslik} :`, { bold: true, underline: true }));
  parts.push(para(doc.sonuc.giris, { indent: true }));
  for (const line of doc.sonuc.maddeler) parts.push(para(line, { indent: true }));
  parts.push(para(""));

  parts.push(para(`${doc.deliller.baslik} :`, { bold: true, underline: true }));
  parts.push(para(doc.deliller.metin, { indent: true }));
  parts.push(para(""));
  parts.push(labelPara(doc.ek.baslik, doc.ek.metin));
  parts.push(para(""));
  parts.push(para(doc.footer.date, { right: true }));
  parts.push(para(""));
  parts.push(para("Vekil", { right: true }));
  parts.push(para(doc.footer.vekil, { right: true, bold: true }));

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${parts.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1701"/></w:sectPr></w:body>
</w:document>`;

  return zipStore([
    { name: "[Content_Types].xml", data: CONTENT_TYPES },
    { name: "_rels/.rels", data: ROOT_RELS },
    { name: "word/document.xml", data: documentXml },
    { name: "word/_rels/document.xml.rels", data: WORD_RELS },
  ]);
}

function createStandartDocx(doc) {
  const parts = [];
  parts.push(para(doc.title, { center: true, bold: true }));
  parts.push(para(doc.header.tc, { center: true, bold: true }));
  parts.push(para(doc.header.mahkeme, { center: true, bold: true }));
  parts.push(para(""));
  parts.push(labelPara("Dosya No", doc.dosyaNo));
  parts.push(labelPara(doc.parties.basEtiket, doc.parties.bas));
  parts.push(labelPara(doc.parties.vekilEtiket, doc.parties.vekil));
  parts.push(labelPara(doc.parties.karsiEtiket, doc.parties.karsi));
  parts.push(para(""));
  parts.push(labelPara("KONU", doc.konu));
  parts.push(para(""));
  parts.push(para(`${doc.aciklamalar.baslik} :`, { bold: true, underline: true }));
  for (const line of doc.aciklamalar.lines) parts.push(para(line, { indent: true }));
  if (doc.hukukiSebep) {
    parts.push(para(""));
    parts.push(para(`${doc.hukukiSebep.baslik} :`, { bold: true, underline: true }));
    for (const line of doc.hukukiSebep.lines) parts.push(para(line, { indent: true }));
  }
  parts.push(para(""));
  parts.push(para(`${doc.sonuc.baslik} :`, { bold: true, underline: true }));
  parts.push(para(doc.sonuc.giris, { indent: true }));
  for (const line of doc.sonuc.maddeler) parts.push(para(line, { indent: true }));
  parts.push(para(""));
  parts.push(para(`${doc.deliller.baslik} :`, { bold: true, underline: true }));
  parts.push(para(doc.deliller.metin, { indent: true }));
  parts.push(labelPara(doc.ek.baslik, doc.ek.metin));
  parts.push(para(""));
  parts.push(para(doc.footer.date, { right: true }));
  parts.push(para(doc.footer.imza, { right: true, bold: true }));
  parts.push(para(doc.footer.vekil, { right: true, bold: true }));

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${parts.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1701"/></w:sectPr></w:body>
</w:document>`;

  return zipStore([
    { name: "[Content_Types].xml", data: CONTENT_TYPES },
    { name: "_rels/.rels", data: ROOT_RELS },
    { name: "word/document.xml", data: documentXml },
    { name: "word/_rels/document.xml.rels", data: WORD_RELS },
  ]);
}

export function createDocxBuffer(text) {
  const lines = String(text || "").split("\n");
  const body = lines.map((line) => para(line)).join("");

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${body}<w:sectPr/></w:body>
</w:document>`;

  return zipStore([
    { name: "[Content_Types].xml", data: CONTENT_TYPES },
    { name: "_rels/.rels", data: ROOT_RELS },
    { name: "word/document.xml", data: documentXml },
    { name: "word/_rels/document.xml.rels", data: WORD_RELS },
  ]);
}

export function parseDocxText(buffer) {
  const entry = zipReadEntry(buffer, "word/document.xml");
  if (!entry) throw new Error("word/document.xml bulunamadı — geçerli DOCX değil");
  const xml = entry.toString("utf-8");
  return xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
