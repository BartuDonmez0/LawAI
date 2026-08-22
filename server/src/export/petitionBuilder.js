import { normalizeCaseInfo, formatEkler } from "../uyap/caseInfo.js";
import {
  buildIstinafDocument,
  buildIstinafMarkdown,
  buildIstinafPlainText,
  renderIstinafPlainText,
  extractMaddeSnippets,
  sanitizeLegalText,
  truncateAtSentence,
} from "./dilekceBuilder.js";
import { getPetitionTypeMeta } from "./petitionTypes.js";
import { applyEditedSections } from "./editedPetitionParser.js";

function extractSehir(mahkeme) {
  const m = String(mahkeme || "").match(/^([A-Za-zÇçĞğİıÖöŞşÜü]+)/);
  return m ? m[1].toLocaleUpperCase("tr-TR") : "........";
}

/**
 * Dilekçe tipinin mevzuatHint'iyle eşleşen kaynaklara skor bonusu verir (ör. boşanma → TMK/4721)
 * — extractMaddeSnippets skora göre sıraladığı için, TF-IDF'e göre alakasız ama yüksek puanlı
 * madde atıflarının (ör. genel bir sorguda TCK m.25) öne çıkmasını engeller. Hiçbir kaynak elenmez.
 */
function preferByMevzuatHint(chunks, hints) {
  if (!hints?.length) return chunks;
  const matches = (c) => {
    const s = `${c.doc_id || c.docId || ""} ${c.title || ""}`.toUpperCase();
    return hints.some((h) => s.includes(String(h).toUpperCase()));
  };
  return chunks.map((c) => (matches(c) ? { ...c, score: (c.score ?? 0) + 1 } : c));
}

function maddeCumleleri(chunks, limit = 4, mevzuatHint = null) {
  const boosted = preferByMevzuatHint(chunks, mevzuatHint);
  return extractMaddeSnippets(boosted, limit).map((m, i) => {
    const govde = truncateAtSentence(
      sanitizeLegalText(m.text).replace(/^MADDE\s+[\d\-–]+\s*[-–.]?\s*/i, ""),
      280
    );
    return `${i + 1}- ${m.label} uyarınca ${govde || "hükümler uygulanmalıdır."}`;
  });
}

function buildStandartDocument(typeId, caseInfo, chunks = []) {
  const c = normalizeCaseInfo(caseInfo || {});
  const meta = getPetitionTypeMeta(typeId);
  const mahkeme = sanitizeLegalText(c.mahkeme || "........ Mahkemesi");
  const sehir = extractSehir(mahkeme);
  const muvekkil = sanitizeLegalText(c.muvekkil || "........");
  const vekil = sanitizeLegalText(c.vekil || "........");
  const karsi = sanitizeLegalText(c.karsiTaraf || "........");
  const esas = sanitizeLegalText(c.esasNo || "........");
  const olay = sanitizeLegalText(c.olayOzeti || "Dosya kapsamındaki olgular aşağıda özetlenmiştir.");
  const konu =
    sanitizeLegalText(c.konu) ||
    `${meta.title} kapsamında taleplerimizin sunulmasından ibarettir.`;
  const maddeSatirlari = maddeCumleleri(chunks, 5, meta.mevzuatHint);
  const today = new Date().toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const mahkemeUpper = mahkeme.toLocaleUpperCase("tr-TR");
  const mahkemeBaslik = {
    uzaklastirma: `${sehir} SULH CEZA HAKİMLİĞİ / ${mahkemeUpper}`,
    "icra-itiraz": `${mahkemeUpper} İCRA DAİRESİ'NE / MAHKEMESİ'NE`,
    "tutuklama-itiraz": `${mahkemeUpper} SULH CEZA HAKİMLİĞİ / AĞIR CEZA MAHKEMESİ'NE`,
    "genel-hukuk": `${mahkemeUpper} SAYIN HAKİMLİĞİ'NE`,
  }[typeId] || `${mahkemeUpper} SAYIN HAKİMLİĞİ'NE`;

  const tarafEtiket =
    typeId === "tutuklama-itiraz"
      ? { bas: "SANIK / ŞÜPHELİ", vekil: "MÜDAFİİ" }
      : typeId === "icra-itiraz"
        ? { bas: "İTİRAZ EDEN", vekil: "VEKİLİ", karsi: "ALACAKLI" }
        : { bas: "DAVACI", vekil: "VEKİLİ", karsi: "DAVALI" };

  const aciklamalar = [
    `1- ${olay}`,
    ...maddeSatirlari.slice(0, 3).map((line, i) => line.replace(/^\d+-/, `${i + 2}-`)),
  ];
  if (aciklamalar.length < 3) {
    aciklamalar.push(`${aciklamalar.length + 1}- Dosya kapsamındaki deliller talebimizi desteklemektedir.`);
  }

  const sonucBaslik = typeId === "uzaklastirma" ? "SONUÇ VE TALEP" : "SONUÇ VE TALEP";
  const sonucGiris = "Yukarıda açıklanan nedenlerle;";
  const sonucMaddeler =
    typeId === "uzaklastirma"
      ? [
          "1- Davalı hakkında uzaklaştırma kararı verilmesine,",
          "2- Gerekli koruyucu tedbirlerin uygulanmasına,",
          "karar verilmesini saygıyla arz ve talep ederim.",
        ]
      : typeId === "tutuklama-itiraz"
        ? [
            "1- Tutuklama kararının kaldırılmasına,",
            "2- Müvekkilin derhal TAHLİYESİNE,",
            "karar verilmesini vekaleten arz ve talep ederiz.",
          ]
        : typeId === "icra-itiraz"
          ? [
              "1- Ödeme emrinin iptaline / takibin durdurulmasına,",
              "2- Gerektiğinde dosyanın mahkemeye gönderilmesine,",
              "karar verilmesini vekaleten arz ve talep ederiz.",
            ]
          : [
              "1- Davanın kabulüne / talebimizin yerinde görülmesine,",
              "2- Yargılama giderleri ve vekalet ücretinin karşı tarafa yükletilmesine,",
              "karar verilmesini vekaleten arz ve talep ederiz.",
            ];

  return {
    typeId,
    title: meta.title.toLocaleUpperCase("tr-TR"),
    header: { tc: "T.C.", mahkeme: mahkemeBaslik, sehir },
    dosyaNo: esas,
    parties: {
      basEtiket: tarafEtiket.bas,
      bas: muvekkil,
      vekilEtiket: tarafEtiket.vekil,
      vekil,
      karsiEtiket: tarafEtiket.karsi || "DAVALI",
      karsi,
    },
    konu,
    aciklamalar: { baslik: "AÇIKLAMALAR", lines: aciklamalar },
    hukukiSebep: maddeSatirlari.length
      ? { baslik: "HUKUKİ SEBEP", lines: maddeSatirlari }
      : null,
    sonuc: { baslik: sonucBaslik, giris: sonucGiris, maddeler: sonucMaddeler },
    deliller: {
      baslik: "DELİLLER",
      metin: "Dosya kapsamı, tanık, bilirkişi, rapor ve her türlü yasal delil.",
    },
    ek: { baslik: "EK", metin: formatEkler(c.ekler) },
    footer: { date: today, imza: typeId === "tutuklama-itiraz" ? "Müdafii" : "Vekil", vekil },
  };
}

function renderStandartMarkdown(d) {
  const p = d.parties;
  const lines = [
    `# ${d.title}`,
    "",
    d.header.tc,
    `**${d.header.mahkeme}**`,
    "",
    `**Dosya No :** ${d.dosyaNo}`,
    "",
    `**${p.basEtiket} :** ${p.bas}`,
    ...(typeIdNeedsDetail(d.typeId)
      ? [
          "Adı Soyadı / Ünvanı : (yukarıda)",
          "T.C. Kimlik No / Vergi No : ........",
          "Adres : ........",
        ]
      : []),
    `**${p.vekilEtiket} :** ${p.vekil}`,
    "",
    `**${p.karsiEtiket} :** ${p.karsi}`,
    "",
    `**KONU :** ${d.konu}`,
    "",
    `**${d.aciklamalar.baslik} :**`,
    ...d.aciklamalar.lines,
    "",
  ];

  if (d.hukukiSebep) {
    lines.push(`**${d.hukukiSebep.baslik} :**`, ...d.hukukiSebep.lines, "");
  }

  lines.push(
    `**${d.sonuc.baslik} :**`,
    d.sonuc.giris,
    ...d.sonuc.maddeler,
    "",
    `**${d.deliller.baslik} :** ${d.deliller.metin}`,
    "",
    `**${d.ek.baslik} :** ${d.ek.metin}`,
    "",
    "---",
    d.footer.date,
    "",
    `**${d.footer.imza}**`,
    d.footer.vekil
  );

  return lines.join("\n");
}

function typeIdNeedsDetail(typeId) {
  return ["uzaklastirma", "genel-hukuk", "icra-itiraz"].includes(typeId);
}

function renderStandartPlainText(d) {
  const p = d.parties;
  return sanitizeLegalText(
    [
      d.title,
      "",
      d.header.tc,
      d.header.mahkeme,
      "",
      `Dosya No : ${d.dosyaNo}`,
      "",
      `${p.basEtiket} : ${p.bas}`,
      `${p.vekilEtiket} : ${p.vekil}`,
      `${p.karsiEtiket} : ${p.karsi}`,
      "",
      `KONU : ${d.konu}`,
      "",
      `${d.aciklamalar.baslik} :`,
      ...d.aciklamalar.lines,
      "",
      ...(d.hukukiSebep ? [`${d.hukukiSebep.baslik} :`, ...d.hukukiSebep.lines, ""] : []),
      `${d.sonuc.baslik} :`,
      d.sonuc.giris,
      ...d.sonuc.maddeler,
      "",
      `${d.deliller.baslik} : ${d.deliller.metin}`,
      `${d.ek.baslik} : ${d.ek.metin}`,
      "",
      d.footer.date,
      d.footer.imza,
      d.footer.vekil,
    ].join("\n")
  );
}

export function buildPetitionDocument(typeId, caseInfo, chunks = []) {
  if (typeId === "istinaf") return buildIstinafDocument(caseInfo, chunks);
  return buildStandartDocument(typeId, caseInfo, chunks);
}

export function buildPetitionMarkdown(typeId, caseInfo, chunks = []) {
  if (typeId === "istinaf") return buildIstinafMarkdown(caseInfo, chunks);
  return renderStandartMarkdown(buildStandartDocument(typeId, caseInfo, chunks));
}

export function buildPetitionPlainText(typeId, caseInfo, chunks = []) {
  if (typeId === "istinaf") return buildIstinafPlainText(caseInfo, chunks);
  return renderStandartPlainText(buildStandartDocument(typeId, caseInfo, chunks));
}

/** docx/pdf — istinaf buildIstinafDocument, diğerleri standart doc */
export function buildPetitionForExport(typeId, caseInfo, chunks = []) {
  return buildPetitionDocument(typeId, caseInfo, chunks);
}

/**
 * Avukatın chat balonunda düzenlediği metni resmi belge şablonuna işler.
 * Başlık/taraf/tarih bilgisi caseInfo'dan (chunk'sız) kurulur; içerik bölümleri
 * (KONU/AÇIKLAMALAR/HUKUKİ SEBEP/SONUÇ/DELİLLER/EK veya istinaf'ın 3 alt başlığı)
 * editedText'ten alınır — RAG chunk'ları yalnızca ilk taslakta kullanılmış olur,
 * dışa aktarımda kullanıcının düzenlemesi esas alınır.
 */
export function buildEditedPetitionDocument(typeId, caseInfo, editedText) {
  const base = buildPetitionDocument(typeId, caseInfo, []);
  return applyEditedSections(base, editedText);
}

export function buildEditedPetitionPlainText(typeId, caseInfo, editedText) {
  const doc = buildEditedPetitionDocument(typeId, caseInfo, editedText);
  return doc.sebepler ? renderIstinafPlainText(doc) : renderStandartPlainText(doc);
}

export function standartDocToOfficialBlocks(doc) {
  if (doc.header?.bolgeMahkeme) return null;
  const sections = [
    { title: "KONU", paragraphs: [doc.konu] },
    { title: doc.aciklamalar.baslik, paragraphs: doc.aciklamalar.lines },
  ];
  if (doc.hukukiSebep) {
    sections.push({ title: doc.hukukiSebep.baslik, paragraphs: doc.hukukiSebep.lines });
  }
  sections.push(
    { title: doc.sonuc.baslik, paragraphs: [doc.sonuc.giris, ...doc.sonuc.maddeler] },
    { title: doc.deliller.baslik, paragraphs: [doc.deliller.metin] },
    { title: doc.ek.baslik, paragraphs: [doc.ek.metin] }
  );

  return {
    header: { tc: doc.header.tc, mahkeme: doc.header.mahkeme, sehir: doc.header.sehir },
    meta: [
      { label: "Dosya No", value: doc.dosyaNo },
      { label: doc.parties.basEtiket, value: doc.parties.bas },
      { label: doc.parties.vekilEtiket, value: doc.parties.vekil },
      { label: doc.parties.karsiEtiket, value: doc.parties.karsi },
    ],
    sections,
    footer: { date: doc.footer.date, vekil: doc.footer.vekil },
    title: doc.title,
  };
}
