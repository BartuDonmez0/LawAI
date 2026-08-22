/** HTML → düz metin (mevzuat.gov.tr / bedesten çıktısı) */
export function htmlToText(html) {
  if (!html) return "";
  let text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  text = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");

  return text.replace(/\n{3,}/g, "\n\n").trim();
}

/** Uzun metni madde başlıklarından böl (opsiyonel) */
export function splitByMadde(text) {
  const parts = text.split(/(?=MADDE\s+\d+)/i);
  return parts.filter((p) => p.trim().length > 20);
}
