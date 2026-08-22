const FIELD_MAP = {
  mahkeme: ["mahkeme", "mahkemeAdi", "court"],
  esasNo: ["esasNo", "esas", "dosyaNo", "caseNo"],
  kararNo: ["kararNo", "karar"],
  muvekkil: ["muvekkil", "müvekkil", "müvekkilAdi", "client", "davaci", "davalı"],
  vekil: ["vekil", "avukat", "lawyer"],
  konu: ["konu", "subject"],
  olayOzeti: ["olayOzeti", "olay", "facts", "aciklama"],
  karsiTaraf: ["karsiTaraf", "karşıTaraf", "davalı", "davaciKarsi"],
  karsiVekil: ["karsiVekil", "karşıVekil"],
  tebligTarihi: ["tebligTarihi", "tebliğTarihi"],
  kararTarihi: ["kararTarihi", "kararTarih"],
};

export function emptyCaseInfo() {
  return {
    mahkeme: "",
    esasNo: "",
    kararNo: "",
    muvekkil: "",
    vekil: "",
    konu: "",
    olayOzeti: "",
    karsiTaraf: "",
    karsiVekil: "",
    tebligTarihi: "",
    kararTarihi: "",
    ekler: [],
  };
}

export function normalizeCaseInfo(raw = {}) {
  const out = emptyCaseInfo();
  for (const [target, keys] of Object.entries(FIELD_MAP)) {
    for (const key of keys) {
      if (raw[key]) {
        out[target] = String(raw[key]).trim();
        break;
      }
    }
  }

  const eklerRaw = raw?.ekler ?? raw?.attachments ?? raw?.ek;
  if (Array.isArray(eklerRaw)) {
    out.ekler = eklerRaw.map((e) => String(e ?? "").trim()).filter(Boolean);
  } else if (typeof eklerRaw === "string" && eklerRaw.trim()) {
    out.ekler = eklerRaw
      .split(/\n|;/)
      .map((e) => e.trim())
      .filter(Boolean);
  }

  return out;
}

export function formatEkler(ekler) {
  if (!ekler?.length) return "Dilekçe eki yoktur.";
  return ekler.map((e, i) => `${i + 1}. ${e}`).join(" ");
}

export function caseInfoToPromptBlock(info) {
  const c = normalizeCaseInfo(info);
  const lines = [];
  if (c.mahkeme) lines.push(`Mahkeme: ${c.mahkeme}`);
  if (c.esasNo) lines.push(`Esas No: ${c.esasNo}`);
  if (c.kararNo) lines.push(`Karar No: ${c.kararNo}`);
  if (c.muvekkil) lines.push(`Müvekkil: ${c.muvekkil}`);
  if (c.vekil) lines.push(`Vekil: ${c.vekil}`);
  if (c.konu) lines.push(`Konu: ${c.konu}`);
  if (c.olayOzeti) lines.push(`Olay özeti: ${c.olayOzeti}`);
  if (lines.length === 0) return "";
  return `Dosya bilgisi (UYAP):\n${lines.join("\n")}`;
}

export function extractCaseFromText(text) {
  const info = emptyCaseInfo();
  const patterns = [
    ["mahkeme", /(?:Mahkeme|MAHKEME)\s*[:：]?\s*(.+)/i],
    ["esasNo", /(?:Esas\s*No|ESAS\s*NO|Dosya\s*No)\s*[:：]?\s*([\d/\-]+)/i],
    ["kararNo", /(?:Karar\s*No|KARAR\s*NO)\s*[:：]?\s*([\d/\-]+)/i],
    ["muvekkil", /(?:Müvekkil|MÜVEKKİL|İstinaf\s*eden|Davacı)\s*[:：]?\s*(.+)/i],
    ["vekil", /(?:Vekil|VEKİL|Avukat)\s*[:：]?\s*(.+)/i],
    ["konu", /(?:Konu|KONU)\s*[:：]?\s*(.+)/i],
  ];
  for (const [field, re] of patterns) {
    const m = text.match(re);
    if (m) info[field] = m[1].trim().replace(/\*\*/g, "");
  }
  return info;
}

export function applyCasePlaceholders(text, info) {
  const c = normalizeCaseInfo(info);
  const map = {
    "[MAHKEME ADI]": c.mahkeme,
    "[ESAS NO]": c.esasNo,
    "[KARAR NO]": c.kararNo,
    "[MÜVEKKİL]": c.muvekkil,
    "[AVUKAT]": c.vekil,
    "[KONU]": c.konu,
  };
  let out = text;
  for (const [ph, val] of Object.entries(map)) {
    if (val) out = out.replaceAll(ph, val);
  }
  return out;
}
