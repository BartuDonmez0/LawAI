/** Varsayılan internetten çekilecek kanun listesi (mevzuatId bilinenlerde arama atlanır) */
export const DEFAULT_LAWS = [
  { no: 6100, alias: "HMK", title: "Hukuk Muhakemeleri Kanunu", mevzuatId: "103103" },
  { no: 6098, alias: "TBK", title: "Türk Borçlar Kanunu", mevzuatId: "103273" },
  { no: 5271, alias: "CMK", title: "Ceza Muhakemesi Kanunu", mevzuatId: "102946" },
  { no: 5237, alias: "TCK", title: "Türk Ceza Kanunu", mevzuatId: "103228" },
  { no: 2709, alias: "ANAYASA", title: "Türkiye Cumhuriyeti Anayasası", mevzuatId: "103165" },
  { no: 1136, alias: "AVUKATLIK", title: "Avukatlık Kanunu", mevzuatId: "103689" },
  { no: 6102, alias: "TTK", title: "Türk Ticaret Kanunu", mevzuatId: "103039" },
  { no: 4721, alias: "TMK", title: "Türk Medeni Kanunu", mevzuatId: "103249" },
];

export const QUICK_LAWS = DEFAULT_LAWS.slice(0, 3);
