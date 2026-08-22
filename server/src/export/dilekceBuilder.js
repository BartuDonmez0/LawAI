import { normalizeCaseInfo, formatEkler } from "../uyap/caseInfo.js";

/** PDF/Word □ hatasını önler */
export function sanitizeLegalText(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\uFFFD/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\t/g, " ")
    .replace(/ +/g, " ")
    .trim();
}

function kanunRef(chunk) {
  const id = chunk.doc_id || chunk.docId || "";
  const title = chunk.title || "";
  if (/HMK|6100/i.test(id + title)) return "6100 s. HMK";
  if (/TBK|6098/i.test(id + title)) return "6098 s. TBK";
  if (/CMK|5271/i.test(id + title)) return "5271 s. CMK";
  if (/TCK|5237/i.test(id + title)) return "5237 s. TCK";
  if (/TTK|6102/i.test(id + title)) return "6102 s. TTK";
  if (/TMK|4721/i.test(id + title)) return "4721 s. TMK";
  return title.slice(0, 40) || id;
}

function cleanMaddeNo(raw) {
  const m = String(raw || "").match(/(\d+)/);
  return m ? m[1] : "";
}

function extractSehir(mahkeme) {
  const m = String(mahkeme || "").match(/^([A-Za-zÇçĞğİıÖöŞşÜü]+)/);
  return m ? m[1].toLocaleUpperCase("tr-TR") : "........";
}

// HMK'nın "İstinaf Yoluna Başvurma" bölümü (341-351, 354-355 — mevzuat.gov.tr'den doğrulandı).
// CMK burada YOK: CMK ceza usulü kanunudur, HMK'ya dayalı (hukuk) bir istinaf dilekçesinde
// "usul sebebi" olarak otomatik kabul edilmemeli — önceki sürümde bu ayrım yapılmıyordu ve
// alakasız CMK maddeleri usul gerekçesi gibi gösteriliyordu.
function isUsulMadde(m) {
  const s = `${m.label} ${m.docId}`.toUpperCase();
  if (/\b(34[0-9]|35[0145])\b/.test(s)) return true;
  if (/TBK|6098|TTK|6102|TMK|4721|TCK|5237|CMK|5271/.test(s)) return false;
  return /HMK|6100/.test(s);
}

/** Evrak şablonu / karar metni gibi mevzuat-dışı içerikler "madde" atfı olarak uydurulmasın */
function looksLikeLegislation(chunk) {
  const cat = String(chunk?.category || "").toLowerCase();
  if (cat.includes("evrak") || cat.includes("karar") || cat.includes("şablon") || cat.includes("sablon")) {
    return false;
  }
  return true;
}

/**
 * maxLen'e kadar keser ama mümkünse son cümle/tümce sınırında (. ; ! ? veya satır sonu)
 * durur — aksi halde "...hâkimin izniyle onu açık" gibi kelime ortasında kesilmiş,
 * dilekçe kalitesini düşüren atıflar üretiliyordu.
 */
export function truncateAtSentence(text, maxLen) {
  const t = String(text || "");
  if (t.length <= maxLen) return t;
  const window = t.slice(0, maxLen);
  const lastBoundary = Math.max(
    window.lastIndexOf(". "),
    window.lastIndexOf("; "),
    window.lastIndexOf("! "),
    window.lastIndexOf("? "),
    window.lastIndexOf(".\n")
  );
  // Sınır çok erken bulunduysa (metnin neredeyse tamamını atarız) tercih etme
  if (lastBoundary > maxLen * 0.4) return window.slice(0, lastBoundary + 1);
  const lastSpace = window.lastIndexOf(" ");
  return (lastSpace > maxLen * 0.6 ? window.slice(0, lastSpace) : window).trim() + "…";
}

/** RAG parçalarından otomatik madde atıfları */
export function extractMaddeSnippets(chunks = [], limit = 6) {
  const sorted = [...chunks].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const seen = new Set();
  const out = [];

  for (const c of sorted) {
    const raw = sanitizeLegalText(c.content || "");
    if (raw.length < 30) continue;

    // Satır sonu her zaman cümle sonu değil (PDF kaynaklı metinlerde kısa satır sarma) —
    // bu yüzden bir sonraki MADDE'ye kadar (veya en fazla ~600 karakter) yakalanır,
    // ardından cümle sınırında kırpılır.
    const maddeStarts = [...raw.matchAll(/MADDE\s*\n?\s*[\d\-–]+/gi)];
    const maddeBlocks = maddeStarts.map((m, i) => {
      const start = m.index;
      const end = i + 1 < maddeStarts.length ? maddeStarts[i + 1].index : Math.min(raw.length, start + 700);
      return raw.slice(start, end).replace(/\s+/g, " ").trim();
    });
    if (maddeBlocks.length === 0 && !looksLikeLegislation(c)) continue;
    const candidates =
      maddeBlocks.length > 0
        ? maddeBlocks.map((m) => truncateAtSentence(sanitizeLegalText(m), 420))
        : [truncateAtSentence(raw, 320)];

    for (const snippet of candidates) {
      const ref = kanunRef(c);
      const maddeNo = cleanMaddeNo(snippet.match(/MADDE\s+([\d\-–]+)/i)?.[1]);
      const label = maddeNo ? `${ref} m.${maddeNo}` : ref;
      const key = label;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        label,
        text: snippet,
        docId: c.doc_id || c.docId,
        score: c.score ?? 0,
      });
      if (out.length >= limit) break;
    }
    if (out.length >= limit) break;
  }
  return out;
}

function maddeMetni(snippet) {
  return sanitizeLegalText(snippet)
    .replace(/^MADDE\s+[\d\-–]+\s*[-–.]?\s*/i, "")
    .replace(/^\(\d+\)\s*/, "")
    .trim();
}

function maddeSebep(m, harf) {
  const govde = maddeMetni(m.text);
  return `${harf}) ${m.label} uyarınca ${govde || "hükümler dikkate alınmalıdır."}`;
}

function buildUsulSebepleri(maddeler) {
  const usul = maddeler.filter(isUsulMadde);
  const lines = [
    "a) 6100 sayılı Hukuk Muhakemeleri Kanunu m.345 uyarınca istinaf yoluna başvuru süresi 2 haftadır; süre hükmün tebliğinden itibaren işler.",
    "b) İstinaf başvurumuz usulüne uygun olarak süresinde yapılmıştır.",
  ];
  const harfler = "cdefghijklmnopqrstuvwxyz";
  usul.slice(0, 4).forEach((m, i) => {
    if (/m\.345\b/i.test(m.label)) return;
    lines.push(maddeSebep(m, harfler[i] || `${i + 3}`));
  });
  return lines;
}

function buildEsasSebepleri(maddeler, olay) {
  const esas = maddeler.filter((m) => !isUsulMadde(m));
  const lines = [];
  let idx = 0;
  const harf = () => String.fromCharCode(97 + idx++);

  if (olay) lines.push(`${harf()}) ${olay}`);
  for (const m of esas.slice(0, 5)) {
    lines.push(maddeSebep(m, harf()));
  }
  lines.push(
    `${harf()}) İlk derece mahkemesi kararı, dosya kapsamındaki deliller ve uygulanması gereken mevzuat birlikte değerlendirildiğinde usul ve esas yönünden hukuka aykırıdır; kararın bozulması gerekir.`
  );
  return lines;
}

function buildKonuSatir(c) {
  const mahkeme = sanitizeLegalText(c.mahkeme || "........ Hukuk Mahkemesi");
  const esas = sanitizeLegalText(c.esasNo || ".../...");
  const karar = sanitizeLegalText(c.kararNo || ".../...");
  const tarih = sanitizeLegalText(c.kararTarihi || ".../.../....");
  if (c.konu) return sanitizeLegalText(c.konu);
  return `${mahkeme}'nin ${tarih} tarih ve ${esas} E. ${karar} K. sayılı kararının istinaf incelemesi isteminden ibarettir.`;
}

/** Resmi istinaf dilekçesi — gerçek mahkeme formatı */
export function buildIstinafDocument(caseInfo, chunks = []) {
  const c = normalizeCaseInfo(caseInfo || {});
  const mahkeme = sanitizeLegalText(c.mahkeme || "........ Asliye Hukuk Mahkemesi");
  const esas = sanitizeLegalText(c.esasNo || ".../...");
  const kararNo = c.kararNo ? sanitizeLegalText(c.kararNo) : ".../...";
  const muvekkil = sanitizeLegalText(c.muvekkil || "........");
  const vekil = sanitizeLegalText(c.vekil || "........");
  const olay =
    sanitizeLegalText(c.olayOzeti) ||
    "Yerel mahkeme kararı dosya kapsamı ve delillerle bağdaşmamaktadır.";
  const sehir = extractSehir(mahkeme);
  const maddeler = extractMaddeSnippets(chunks, 8);

  const today = new Date().toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const usulSebepleri = buildUsulSebepleri(maddeler);
  const esasSebepleri = buildEsasSebepleri(maddeler, olay);

  return {
    header: {
      bolgeMahkeme: `${sehir} BÖLGE ADLİYE MAHKEMESİ İLGİLİ HUKUK DAİRESİ'NE`,
      sunulmakUzere: "Sunulmak Üzere",
      ilkDereceMahkeme: `${mahkeme.toLocaleUpperCase("tr-TR")} SAYIN HAKİMLİĞİ'NE`,
      sehir,
    },
    parties: {
      baslik: "İSTİNAF KANUN YOLUNA BAŞVURAN",
      tarafEtiket: "DAVACI (veya DAVALI)",
      taraf: muvekkil,
      vekilEtiket: "VEKİLİ",
      vekil,
      karsiTarafEtiket: "DAVALI (veya DAVACI)",
      karsiTaraf: sanitizeLegalText(c.karsiTaraf || "........"),
      karsiVekilEtiket: "VEKİLİ",
      karsiVekil: sanitizeLegalText(c.karsiVekil || ""),
    },
    konu: buildKonuSatir({ ...c, mahkeme, esasNo: esas, kararNo }),
    tebligTarihi: sanitizeLegalText(c.tebligTarihi || ".../.../...."),
    sebepler: {
      baslik: "BAŞVURU SEBEPLERİ VE GEREKÇESİ",
      davaninOzeti: { baslik: "1) DAVANIN ÖZETİ", lines: [olay] },
      usul: { baslik: "2) USUL YÖNÜNDEN BAŞVURU SEBEPLERİMİZ", lines: usulSebepleri },
      esas: { baslik: "3) ESAS YÖNÜNDEN BAŞVURU SEBEPLERİMİZ", lines: esasSebepleri },
    },
    sonuc: {
      baslik: "SONUÇ VE İSTEM",
      giris:
        "Yukarıda ve Yerel Mahkeme dosyasında arz ve izah ettiğimiz ve re'sen dikkate alınacak gerekçelerle;",
      maddeler: [
        `1) ${mahkeme}'nin ${esas} Esas, ${kararNo} Karar sayılı kararının BOZULMASINA,`,
        "2) İstinaf incelemesi neticesinde davanın müvekkil lehine sonuçlandırılmasına,",
        "karar verilmesini vekaleten arz ve talep ederiz.",
      ],
    },
    deliller: {
      baslik: "DELİLLER",
      metin:
        "Dosya kapsamındaki tüm deliller, bilirkişi raporları, tanık anlatımları, keşif tutanakları ve her türlü yasal delil.",
    },
    ek: { baslik: "EK", metin: formatEkler(c.ekler) },
    footer: { date: today, vekil },
    maddeler,
  };
}

function renderSebepBlock(block) {
  return `${block.baslik} :\n${block.lines.join("\n")}`;
}

export function renderIstinafPlainText(d) {
  const p = d.parties;

  return sanitizeLegalText(
    [
      d.header.bolgeMahkeme,
      d.header.sunulmakUzere,
      d.header.ilkDereceMahkeme,
      "",
      `${" ".repeat(48)}${d.header.sehir}`,
      "",
      d.parties.baslik,
      "",
      `${p.tarafEtiket} : ${p.taraf}`,
      `${p.vekilEtiket} : ${p.vekil}`,
      "",
      `${p.karsiTarafEtiket} : ${p.karsiTaraf}`,
      p.karsiVekil ? `${p.karsiVekilEtiket} : ${p.karsiVekil}` : `${p.karsiVekilEtiket} :`,
      "",
      `KONUSU : ${d.konu}`,
      `TEBLİĞ TARİHİ : ${d.tebligTarihi}`,
      "",
      `${d.sebepler.baslik} :`,
      "",
      renderSebepBlock(d.sebepler.davaninOzeti),
      "",
      renderSebepBlock(d.sebepler.usul),
      "",
      renderSebepBlock(d.sebepler.esas),
      "",
      `${d.sonuc.baslik} :`,
      d.sonuc.giris,
      d.sonuc.maddeler.join("\n"),
      "",
      `${d.deliller.baslik} :`,
      d.deliller.metin,
      "",
      `${d.ek.baslik} : ${d.ek.metin}`,
      "",
      `${" ".repeat(48)}${d.footer.date}`,
      "",
      `${" ".repeat(48)}Vekil`,
      `${" ".repeat(48)}${d.footer.vekil}`,
    ].join("\n")
  );
}

export function buildIstinafPlainText(caseInfo, chunks = []) {
  return renderIstinafPlainText(buildIstinafDocument(caseInfo, chunks));
}

export function renderIstinafMarkdown(d) {
  const p = d.parties;

  return `${d.header.bolgeMahkeme}
${d.header.sunulmakUzere}
**${d.header.ilkDereceMahkeme}**

**${d.header.sehir}**

**${p.baslik}**

**${p.tarafEtiket} :** ${p.taraf}  
**${p.vekilEtiket} :** ${p.vekil}

**${p.karsiTarafEtiket} :** ${p.karsiTaraf}  
**${p.karsiVekilEtiket} :** ${p.karsiVekil || "........"}

**KONUSU :** ${d.konu}  
**TEBLİĞ TARİHİ :** ${d.tebligTarihi}

**${d.sebepler.baslik} :**

**${d.sebepler.davaninOzeti.baslik} :**  
${d.sebepler.davaninOzeti.lines.join("\n")}

**${d.sebepler.usul.baslik} :**  
${d.sebepler.usul.lines.join("\n")}

**${d.sebepler.esas.baslik} :**  
${d.sebepler.esas.lines.join("\n")}

**${d.sonuc.baslik} :**  
${d.sonuc.giris}  
${d.sonuc.maddeler.join("\n")}

**${d.deliller.baslik} :**  
${d.deliller.metin}

**${d.ek.baslik} :** ${d.ek.metin}

---
${d.footer.date}

**Vekil**
${d.footer.vekil}`;
}

export function buildIstinafMarkdown(caseInfo, chunks = []) {
  return renderIstinafMarkdown(buildIstinafDocument(caseInfo, chunks));
}

export function stripExportMarkdown(text) {
  return sanitizeLegalText(
    String(text || "")
      .replace(/^#{1,3}\s+/gm, "")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/\*(.+?)\*/g, "$1")
      .replace(/<div align="right">/gi, "")
      .replace(/<\/div>/gi, "")
      .replace(/^---\n\*\*Otomatik madde atıfları[\s\S]*$/m, "")
      .replace(/\*\*Otomatik madde atıfları[\s\S]*$/m, "")
      .replace(/\*Resmi taslak[\s\S]*$/m, "")
      .replace(/\*Mock[\s\S]*$/m, "")
      .replace(/^---\s*$/gm, "")
  );
}
