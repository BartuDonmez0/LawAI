import { EVRAK_TYPES } from "../ingest/evrakCatalog.js";

const RULES = [
  { id: "istinaf", re: /istinaf|bölge adliye|hmk\s*m?\.?\s*(345|361)|hükmün bozul|hükmün kaldır/i },
  { id: "uzaklastirma", re: /uzaklaştırma|uzaklastirma|6284|koruma kararı|aile içi şiddet|şiddet/i },
  { id: "icra-itiraz", re: /icra|i̇cra|iik|2004|haciz|ödeme emri|takip/i },
  { id: "tutuklama-itiraz", re: /tutuklama|tahliye kararı|cmk\s*m?\.?\s*101|gözaltı|müdafii/i },
  { id: "bosanma", re: /boşanma|bosanma|evlilik birliği|anlaşmalı boşanma|çekişmeli boşanma|nafaka|velayet/i },
  { id: "kira-tahliye", re: /kira\b.*tahliye|tahliye.*kira|kiracı|kiraya veren|tahliye taahhütnamesi/i },
  { id: "is-davasi", re: /kıdem tazminatı|ihbar tazminatı|işçi alacağı|haksız fesih|iş mahkemesi|fazla mesai/i },
  { id: "tuketici", re: /tüketici|ayıplı mal|ayıplı hizmet|hakem heyeti|cayma hakkı/i },
  { id: "miras", re: /miras|veraset|mirasçı|tenkis|izale-?i şüyu|saklı pay|tereke/i },
  { id: "idari-iptal", re: /idari dava|iptal davası|idare mahkemesi|idari işlem|yürütmenin durdurulması/i },
];

export function detectPetitionType(query, agent = "") {
  if (agent === "istinaf") return "istinaf";
  if (agent === "dilekce") {
    const q = String(query || "");
    for (const r of RULES) {
      if (r.re.test(q)) return r.id;
    }
    return "genel-hukuk";
  }

  const q = String(query || "");
  for (const r of RULES) {
    if (r.re.test(q)) return r.id;
  }
  if (/dilekçe|dilekce|mahkemeye|sunulmak üzere|vekil/i.test(q)) return "genel-hukuk";
  return "genel-hukuk";
}

export function isPetitionAgent(agent) {
  return agent === "istinaf" || agent === "dilekce";
}

export function getPetitionTypeMeta(typeId) {
  return EVRAK_TYPES.find((t) => t.id === typeId) || EVRAK_TYPES.find((t) => t.id === "genel-hukuk");
}
