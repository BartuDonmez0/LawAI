/** Mahkeme evrakı / dilekçe türleri — genişletilebilir katalog */
export const EVRAK_TYPES = [
  {
    id: "istinaf",
    title: "İstinaf dilekçesi",
    category: "İstinaf",
    keywords: ["istinaf", "bölge adliye", "hmk 345", "hükmün bozulması"],
    mevzuatHint: ["6100", "HMK", "345"],
    templateFile: "istinaf-sablonu.md",
    templateDir: "sablonlar",
  },
  {
    id: "uzaklastirma",
    title: "Uzaklaştırma kararı dilekçesi",
    category: "Ceza/Koruma",
    keywords: ["uzaklaştırma", "6284", "koruma kararı", "aile içi şiddet", "şiddet"],
    mevzuatHint: ["6284", "5237", "TCK", "CMK"],
    templateFile: "uzaklastirma-karari.md",
  },
  {
    id: "icra-itiraz",
    title: "İcra itiraz dilekçesi",
    category: "İcra",
    keywords: ["icra", "i̇cra", "iik", "haciz", "itiraz", "2004"],
    mevzuatHint: ["2004", "İİK", "icra"],
    templateFile: "icra-itiraz.md",
  },
  {
    id: "tutuklama-itiraz",
    title: "Tutuklamaya itiraz dilekçesi",
    category: "Ceza",
    keywords: ["tutuklama", "tahliye", "cmk 101", "cmk 231", "gözaltı"],
    mevzuatHint: ["5271", "CMK", "101", "267", "268"],
    templateFile: "tutuklama-itiraz.md",
  },
  {
    id: "genel-hukuk",
    title: "Genel hukuk dilekçesi",
    category: "Hukuk",
    keywords: ["dilekçe", "dava", "talep", "asliye hukuk", "sulh hukuk"],
    mevzuatHint: ["6100", "HMK"],
    templateFile: "genel-hukuk-dilekcesi.md",
  },
  {
    id: "bosanma",
    title: "Boşanma davası dilekçesi",
    category: "Aile Hukuku",
    keywords: ["boşanma", "bosanma", "aile mahkemesi", "evlilik birliği", "anlaşmalı boşanma", "çekişmeli boşanma", "nafaka", "velayet"],
    mevzuatHint: ["4721", "TMK"],
    templateFile: "bosanma-dilekcesi.md",
  },
  {
    id: "kira-tahliye",
    title: "Kira tahliye davası dilekçesi",
    category: "Kira Hukuku",
    keywords: ["kira", "tahliye", "kiracı", "kiraya veren", "ihtiyaç nedeniyle tahliye", "tahliye taahhütnamesi"],
    mevzuatHint: ["6098", "TBK"],
    templateFile: "kira-tahliye-dilekcesi.md",
  },
  {
    id: "is-davasi",
    title: "İş davası dilekçesi",
    category: "İş Hukuku",
    keywords: ["iş davası", "kıdem tazminatı", "ihbar tazminatı", "işçi alacağı", "haksız fesih", "iş mahkemesi", "fazla mesai"],
    mevzuatHint: ["4857", "İş Kanunu"],
    templateFile: "is-davasi-dilekcesi.md",
  },
  {
    id: "tuketici",
    title: "Tüketici hakem heyeti / tüketici mahkemesi başvurusu",
    category: "Tüketici Hukuku",
    keywords: ["tüketici", "ayıplı mal", "ayıplı hizmet", "tüketici hakem heyeti", "cayma hakkı", "garanti"],
    mevzuatHint: ["6502", "TKHK"],
    templateFile: "tuketici-dilekcesi.md",
  },
  {
    id: "miras",
    title: "Miras / veraset dilekçesi",
    category: "Miras Hukuku",
    keywords: ["miras", "veraset", "mirasçılık", "tenkis", "izale-i şüyu", "terekenin paylaştırılması", "saklı pay"],
    mevzuatHint: ["4721", "TMK"],
    templateFile: "miras-dilekcesi.md",
  },
  {
    id: "idari-iptal",
    title: "İdari işlemin iptali davası dilekçesi",
    category: "İdare Hukuku",
    keywords: ["idari dava", "iptal davası", "idare mahkemesi", "idari işlem", "yürütmenin durdurulması"],
    mevzuatHint: ["2577", "İYUK"],
    templateFile: "idari-iptal-dilekcesi.md",
  },
];

/** İnternetten çekilebilecek resmi/kamuya açık kaynaklar (allowlist) */
export const EVRAK_WEB_SOURCES = [
  {
    id: "adalet-uzaklastirma-rehber",
    typeId: "uzaklastirma",
    title: "6284 sayılı Kanun — Adalet Bakanlığı",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=6284&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
  {
    id: "adalet-hmk-rehber",
    typeId: "istinaf",
    title: "6100 sayılı HMK — mevzuat.gov.tr",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=6100&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
  {
    id: "adalet-iik-rehber",
    typeId: "icra-itiraz",
    title: "2004 sayılı İİK — mevzuat.gov.tr",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=2004&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
  {
    id: "adalet-cmk-rehber",
    typeId: "tutuklama-itiraz",
    title: "5271 sayılı CMK — mevzuat.gov.tr",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=5271&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
  {
    id: "adalet-tmk-rehber",
    typeId: "bosanma",
    title: "4721 sayılı TMK — mevzuat.gov.tr",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=4721&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
  {
    id: "adalet-tbk-kira-rehber",
    typeId: "kira-tahliye",
    title: "6098 sayılı TBK — mevzuat.gov.tr",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=6098&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
  {
    id: "adalet-is-kanunu-rehber",
    typeId: "is-davasi",
    title: "4857 sayılı İş Kanunu — mevzuat.gov.tr",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=4857&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
  {
    id: "adalet-tkhk-rehber",
    typeId: "tuketici",
    title: "6502 sayılı Tüketicinin Korunması Hakkında Kanun — mevzuat.gov.tr",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=6502&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
  {
    id: "adalet-tmk-miras-rehber",
    typeId: "miras",
    title: "4721 sayılı TMK (Miras Hükümleri) — mevzuat.gov.tr",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=4721&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
  {
    id: "adalet-iyuk-rehber",
    typeId: "idari-iptal",
    title: "2577 sayılı İYUK — mevzuat.gov.tr",
    url: "https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=2577&MevzuatTur=1&MevzuatTertip=5",
    source: "mevzuat.gov.tr",
  },
];

export function getEvrakType(id) {
  return EVRAK_TYPES.find((t) => t.id === id) || null;
}

export function listEvrakTypes() {
  return EVRAK_TYPES.map(({ id, title, category, keywords }) => ({ id, title, category, keywords }));
}
