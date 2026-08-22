/**
 * bedesten.adalet.gov.tr REST istemcisi
 * Kaynak: resmi Adalet Bakanlığı Mevzuat Bilgi Sistemi + Emsal Karar arka ucu
 * /mevzuat/*      — kanun metni (mevzuat.gov.tr arka ucu)
 * /emsal-karar/*  — Yargıtay/Danıştay/yerel mahkeme içtihadı
 */

const BASE_URL = "https://bedesten.adalet.gov.tr";
const APP_NAME = "UyapMevzuat";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  AdaletApplicationName: APP_NAME,
  Origin: "https://mevzuat.adalet.gov.tr",
  Referer: "https://mevzuat.adalet.gov.tr/",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

function wrap(data, paging = false) {
  const body = { data, applicationName: APP_NAME };
  if (paging) body.paging = true;
  return body;
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseRetryAfterMs(res) {
  const header = res.headers.get("retry-after");
  if (!header) return null;
  const seconds = Number(header);
  if (!Number.isNaN(seconds)) return seconds * 1000;
  const date = Date.parse(header);
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
  return null;
}

async function post(path, data, paging = false, attempt = 1) {
  const maxAttempts = 6;
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify(wrap(data, paging)),
  });

  if (res.status === 429 || res.status === 503) {
    if (attempt >= maxAttempts) {
      throw new Error(
        `Bedesten HTTP ${res.status}: ${path} (rate limit — birkaç dakika bekleyip tekrar deneyin)`
      );
    }
    const retryAfter = parseRetryAfterMs(res) ?? Math.min(30000, 3000 * 2 ** (attempt - 1));
    await sleep(retryAfter);
    return post(path, data, paging, attempt + 1);
  }

  if (!res.ok) {
    throw new Error(`Bedesten HTTP ${res.status}: ${path}`);
  }

  const body = await res.json();
  if (body.metadata?.FMTY !== "SUCCESS") {
    throw new Error(body.metadata?.FMTE || `Bedesten hata: ${path}`);
  }
  return body.data;
}

export async function searchByMevzuatNo(mevzuatNo) {
  const data = await post(
    "/mevzuat/searchDocuments",
    {
      pageSize: 5,
      pageNumber: 1,
      mevzuatNo: String(mevzuatNo),
      mevzuatTurList: ["KANUN"],
      sortFields: ["MEVZUAT_NO"],
      sortDirection: "asc",
    },
    true
  );

  const list = data?.mevzuatList || [];
  if (list.length === 0) return null;

  const exact = list.find((d) => String(d.mevzuatNo) === String(mevzuatNo));
  return exact || list[0];
}

export async function getDocumentContent(mevzuatId) {
  const data = await post("/mevzuat/getDocumentContent", {
    documentType: "MEVZUAT",
    id: String(mevzuatId),
  });

  const raw = data?.content || "";
  if (!raw) return { html: "", mimeType: data?.mimeType || "text/html" };

  const decoded = Buffer.from(raw, "base64").toString("utf-8");
  return { html: decoded, mimeType: data?.mimeType || "text/html" };
}

export async function getArticleTree(mevzuatId) {
  const data = await post("/mevzuat/mevzuatMaddeTree", { mevzuatId: String(mevzuatId) });
  return data?.children || [];
}

/** Emsal karar (içtihat) arama — Yargıtay/Danıştay/yerel mahkeme */
export async function searchEmsalKarar({
  phrase,
  birimAdi = "ALL",
  kararTarihiStart,
  kararTarihiEnd,
  pageSize = 5,
  pageNumber = 1,
} = {}) {
  const data = await post(
    "/emsal-karar/searchDocuments",
    {
      phrase: String(phrase || ""),
      birimAdi,
      ...(kararTarihiStart && { kararTarihiStart }),
      ...(kararTarihiEnd && { kararTarihiEnd }),
      pageSize,
      pageNumber,
      sortFields: ["KARAR_TARIHI"],
      sortDirection: "desc",
    },
    true
  );

  return data?.emsalKararList || [];
}

export async function getEmsalKararContent(documentId) {
  const data = await post("/emsal-karar/getDocumentContent", {
    documentId: String(documentId),
  });

  const raw = data?.content || "";
  if (!raw) return { text: "", mimeType: data?.mimeType || "text/html" };

  return { raw, mimeType: data?.mimeType || "text/html" };
}

/** Bilinen mevzuatId ile arama atlanır (429 riskini azaltır) */
export async function resolveDocument(law) {
  if (law.mevzuatId) {
    return {
      mevzuatId: String(law.mevzuatId),
      mevzuatNo: law.no,
      mevzuatAdi: law.title,
      url: `https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=${law.no}&MevzuatTur=1&MevzuatTertip=5`,
    };
  }
  return searchByMevzuatNo(law.no);
}
