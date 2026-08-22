import PDFDocument from "pdfkit";
import fs from "fs";

function resolveFont() {
  const custom = process.env.LAWAI_PDF_FONT;
  if (custom && fs.existsSync(custom)) return custom;
  const candidates = [
    "C:\\Windows\\Fonts\\times.ttf",
    "C:\\Windows\\Fonts\\Times.ttf",
    "C:\\Windows\\Fonts\\timesi.ttf",
    "C:\\Windows\\Fonts\\arial.ttf",
    "C:\\Windows\\Fonts\\calibri.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function cleanLine(line) {
  return String(line || " ")
    .replace(/\r/g, "")
    .replace(/\uFFFD/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trimEnd();
}

function writeBlock(pdf, font, lines, opts = {}) {
  for (const line of lines) {
    pdf.font(font).fontSize(opts.size || 11);
    pdf.text(cleanLine(line) || " ", {
      align: opts.align || "left",
      indent: opts.indent || 0,
      underline: opts.underline || false,
      lineGap: 3,
    });
  }
}

export function createPdfBuffer(text) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 56, size: "A4" });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const fontPath = resolveFont();
    if (fontPath) doc.font(fontPath);
    else doc.font("Helvetica");

    doc.fontSize(11);
    for (const line of String(text || "").split("\n")) {
      doc.text(cleanLine(line) || " ", { lineGap: 4, align: "left" });
    }
    doc.end();
  });
}

export function createOfficialPdf(doc) {
  if (doc.header?.bolgeMahkeme) return createIstinafPdf(doc);
  if (doc.title || doc.typeId) return createStandartPdf(doc);
  return createIstinafPdf(doc);
}

function createIstinafPdf(doc) {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ margin: 56, size: "A4" });
    const chunks = [];
    pdf.on("data", (c) => chunks.push(c));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);

    const fontPath = resolveFont();
    const font = fontPath || "Helvetica";
    const h = doc.header;
    const p = doc.parties;
    const s = doc.sebepler;

    pdf.font(font).fontSize(12);
    writeBlock(pdf, font, [h.bolgeMahkeme], { align: "center", size: 12 });
    writeBlock(pdf, font, [h.sunulmakUzere], { align: "center", size: 12 });
    writeBlock(pdf, font, [h.ilkDereceMahkeme], { align: "center", size: 12, underline: true });
    pdf.moveDown(0.5);
    writeBlock(pdf, font, [h.sehir], { align: "right", size: 12, underline: true });
    pdf.moveDown(0.8);

    writeBlock(pdf, font, [p.baslik], { size: 11 });
    pdf.moveDown(0.3);
    writeBlock(pdf, font, [`${p.tarafEtiket} : ${p.taraf}`, `${p.vekilEtiket} : ${p.vekil}`]);
    pdf.moveDown(0.3);
    writeBlock(pdf, font, [
      `${p.karsiTarafEtiket} : ${p.karsiTaraf}`,
      `${p.karsiVekilEtiket} : ${p.karsiVekil || ""}`,
    ]);
    pdf.moveDown(0.5);

    writeBlock(pdf, font, [`KONUSU : ${doc.konu}`, `TEBLİĞ TARİHİ : ${doc.tebligTarihi}`]);
    pdf.moveDown(0.5);

    writeBlock(pdf, font, [`${s.baslik} :`], { underline: true });
    pdf.moveDown(0.2);
    writeBlock(pdf, font, [`${s.davaninOzeti.baslik} :`]);
    writeBlock(pdf, font, s.davaninOzeti.lines, { indent: 20 });
    pdf.moveDown(0.3);
    writeBlock(pdf, font, [`${s.usul.baslik} :`]);
    writeBlock(pdf, font, s.usul.lines, { indent: 20 });
    pdf.moveDown(0.3);
    writeBlock(pdf, font, [`${s.esas.baslik} :`]);
    writeBlock(pdf, font, s.esas.lines, { indent: 20 });
    pdf.moveDown(0.5);

    writeBlock(pdf, font, [`${doc.sonuc.baslik} :`], { underline: true });
    writeBlock(pdf, font, [doc.sonuc.giris, ...doc.sonuc.maddeler], { indent: 20 });
    pdf.moveDown(0.5);

    writeBlock(pdf, font, [`${doc.deliller.baslik} :`], { underline: true });
    writeBlock(pdf, font, [doc.deliller.metin], { indent: 20 });
    pdf.moveDown(0.3);
    writeBlock(pdf, font, [`${doc.ek.baslik} : ${doc.ek.metin}`]);
    pdf.moveDown(1.2);

    writeBlock(pdf, font, [doc.footer.date, "Vekil", doc.footer.vekil], { align: "right" });

    pdf.end();
  });
}

function createStandartPdf(doc) {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ margin: 56, size: "A4" });
    const chunks = [];
    pdf.on("data", (c) => chunks.push(c));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);

    const fontPath = resolveFont();
    const font = fontPath || "Helvetica";

    writeBlock(pdf, font, [doc.title], { align: "center", size: 12, underline: true });
    writeBlock(pdf, font, [doc.header.tc, doc.header.mahkeme], { align: "center", size: 12 });
    pdf.moveDown(0.5);
    writeBlock(pdf, font, [
      `Dosya No : ${doc.dosyaNo}`,
      `${doc.parties.basEtiket} : ${doc.parties.bas}`,
      `${doc.parties.vekilEtiket} : ${doc.parties.vekil}`,
      `${doc.parties.karsiEtiket} : ${doc.parties.karsi}`,
      `KONU : ${doc.konu}`,
    ]);
    pdf.moveDown(0.4);
    writeBlock(pdf, font, [`${doc.aciklamalar.baslik} :`], { underline: true });
    writeBlock(pdf, font, doc.aciklamalar.lines, { indent: 20 });
    if (doc.hukukiSebep) {
      pdf.moveDown(0.3);
      writeBlock(pdf, font, [`${doc.hukukiSebep.baslik} :`], { underline: true });
      writeBlock(pdf, font, doc.hukukiSebep.lines, { indent: 20 });
    }
    pdf.moveDown(0.4);
    writeBlock(pdf, font, [`${doc.sonuc.baslik} :`, doc.sonuc.giris, ...doc.sonuc.maddeler], { indent: 20 });
    pdf.moveDown(0.4);
    writeBlock(pdf, font, [`${doc.deliller.baslik} : ${doc.deliller.metin}`, `${doc.ek.baslik} : ${doc.ek.metin}`]);
    pdf.moveDown(1);
    writeBlock(pdf, font, [doc.footer.date, doc.footer.imza, doc.footer.vekil], { align: "right" });
    pdf.end();
  });
}
