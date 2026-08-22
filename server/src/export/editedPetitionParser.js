import { sanitizeLegalText } from "./dilekceBuilder.js";

/**
 * Avukatın chat balonunda düzenlediği markdown/düz metni **BAŞLIK :** kalıbına göre
 * bölümlere ayırır. Hem standart dilekçe başlıklarını (KONU, AÇIKLAMALAR, HUKUKİ SEBEP,
 * SONUÇ VE TALEP, DELİLLER, EK) hem de istinaf'ın numaralı alt başlıklarını
 * (1) DAVANIN ÖZETİ, 2) USUL..., 3) ESAS...) tanır.
 */
export function parsePetitionSections(text) {
  const body = String(text || "").replace(/\r\n/g, "\n");
  const headingRe = /^\s*\*{0,2}(\d*[).]?\s*[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9 /'’()-]{2,60}?)\s*\*{0,2}\s*:\s*\*{0,2}\s*(.*)$/;

  const lines = body.split("\n");
  const sections = [];
  let current = null;

  for (const raw of lines) {
    const m = raw.match(headingRe);
    if (m) {
      if (current) sections.push(current);
      current = { heading: m[1].trim(), lines: m[2].trim() ? [m[2].trim()] : [] };
    } else if (current) {
      const t = raw.trim();
      if (t) current.lines.push(t);
    }
  }
  if (current) sections.push(current);

  return sections.map((s) => ({
    heading: s.heading,
    key: classifySectionHeading(s.heading),
    lines: s.lines.map((l) => sanitizeLegalText(l)).filter(Boolean),
  }));
}

/** Başlık metnini kanonik bölüm anahtarına eşler (numara/varyasyon toleranslı) */
export function classifySectionHeading(heading) {
  const h = String(heading || "")
    .toUpperCase()
    .replace(/^\d+[).]?\s*/, "")
    .trim();

  if (/^KONU/.test(h)) return "konu";
  if (/^A[ÇC]IKLAMALAR/.test(h)) return "aciklamalar";
  if (/^HUKUK[İI] SEBEP/.test(h)) return "hukukiSebep";
  if (/DAVANIN [ÖO]ZET/.test(h)) return "davaninOzeti";
  if (/USUL Y[ÖO]N[ÜU]NDEN/.test(h)) return "usul";
  if (/ESAS Y[ÖO]N[ÜU]NDEN/.test(h)) return "esas";
  if (/^SONU[ÇC] VE (TALEP|[İI]STEM)/.test(h)) return "sonuc";
  if (/^DEL[İI]LLER/.test(h)) return "deliller";
  if (/^EK\b/.test(h)) return "ek";
  return "diger";
}

function findSection(sections, key) {
  return sections.find((s) => s.key === key) || null;
}

/**
 * caseInfo'dan başlık/taraf/tarih alanlarını (buildStandartDocument/buildIstinafDocument ile
 * aynı mantıkla) kurar; içerik bölümlerini ise chunk yerine kullanıcının düzenlediği metinden alır.
 */
export function applyEditedSections(baseDoc, editedText) {
  const sections = parsePetitionSections(editedText);
  const doc = structuredClone(baseDoc);

  const konu = findSection(sections, "konu");
  if (konu?.lines.length) doc.konu = konu.lines.join(" ");

  if (doc.sebepler) {
    // istinaf şekli
    const ozet = findSection(sections, "davaninOzeti");
    if (ozet?.lines.length) doc.sebepler.davaninOzeti.lines = ozet.lines;
    const usul = findSection(sections, "usul");
    if (usul?.lines.length) doc.sebepler.usul.lines = usul.lines;
    const esas = findSection(sections, "esas");
    if (esas?.lines.length) doc.sebepler.esas.lines = esas.lines;
  } else {
    const aciklamalar = findSection(sections, "aciklamalar");
    if (aciklamalar?.lines.length) doc.aciklamalar.lines = aciklamalar.lines;
    const hukukiSebep = findSection(sections, "hukukiSebep");
    if (hukukiSebep?.lines.length) {
      doc.hukukiSebep = { baslik: doc.hukukiSebep?.baslik || "HUKUKİ SEBEP", lines: hukukiSebep.lines };
    }
  }

  const sonuc = findSection(sections, "sonuc");
  if (sonuc?.lines.length) {
    doc.sonuc = {
      baslik: doc.sonuc.baslik,
      giris: sonuc.lines[0],
      maddeler: sonuc.lines.slice(1).length ? sonuc.lines.slice(1) : doc.sonuc.maddeler,
    };
  }

  const deliller = findSection(sections, "deliller");
  if (deliller?.lines.length) doc.deliller.metin = deliller.lines.join(" ");

  const ek = findSection(sections, "ek");
  if (ek?.lines.length) doc.ek.metin = ek.lines.join(" ");

  return doc;
}
