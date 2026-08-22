const CASUAL_RE =
  /^(naber|nab[ıi]r|ne haber|selam|merhaba|hey|hi|hello|sa+|günaydın|iyi akşamlar|iyi günler|nasılsın(ız)?|nasıl gidiyor|iyi misin|teşekkürler|teşekkür|thanks|ok|tamam|evet|hayır|hoş\s*geldin)[\s!.?]*$/iu;

// hmk m.345 = istinaf başvuru süresinin doğru maddesi; m.361 de niyet algılama için tanınır
// (kullanıcılar sıklıkla karıştırıyor) ama içerik üretiminde yalnızca 345 doğru kabul edilir.
const ISTINAF_RE =
  /istinaf|dilekçe|dilekce|hükmün bozul|hükmün kaldır|bozulmasına|istinaf yol|hmk\s*m\.?\s*(345|361)/i;

const LEGAL_RE =
  /istinaf|dilekçe|dava|mahkeme|madde|kanun|hmk|tbk|cmk|tck|ttk|tmk|itiraz|temyiz|vekalet|esas|karar|delil|hukuk|mevzuat|süre|faiz|alacak|tazminat|boşanma|icra|iflas|sözleşme|tazmin/i;

export function classifyQuery(message) {
  const clean = String(message || "").trim();
  if (!clean) return { casual: true, legal: false, istinaf: false };

  if (CASUAL_RE.test(clean)) {
    return { casual: true, legal: false, istinaf: false };
  }

  const istinaf = ISTINAF_RE.test(clean);
  const legal = istinaf || LEGAL_RE.test(clean) || clean.length >= 12;

  return { casual: false, legal, istinaf };
}

export function casualReply(rawMessage, caseInfo = {}) {
  const hasCase = Object.values(caseInfo || {}).some((v) => String(v || "").trim());
  const greeting = CASUAL_RE.test(String(rawMessage || "").trim()) ? "Merhaba!" : "Merhaba.";

  if (hasCase) {
    const mahkeme = caseInfo.mahkeme || "—";
    const esas = caseInfo.esasNo ? ` · Esas ${caseInfo.esasNo}` : "";
    return `${greeting} LawAI hazır — dosyanız kayıtlı (**${mahkeme}**${esas}).

İstinaf dilekçesi için üstten **İstinaf dilekçesi** modunu seçip somut talebinizi yazın; örneğin: *"istinaf dilekçesi hazırla, faiz hesabı hatalı"*.

Genel mevzuat sorusu için **Mevzuat** modunu kullanabilirsiniz.`;
  }

  return `${greeting} LawAI'ye hoş geldiniz. Hukuki soru sorabilir veya dosya bilgilerini doldurup istinaf dilekçesi talep edebilirsiniz.`;
}

export function isTemplateChunk(chunk) {
  const cat = String(chunk?.category || "").toLowerCase();
  const id = String(chunk?.doc_id || chunk?.docId || "");
  if (/^EVRAK-/i.test(id) || cat.includes("evrak")) return false;
  return (cat.includes("şablon") || cat.includes("sablon") || /^SABLON-/i.test(id)) && !cat.includes("evrak");
}
