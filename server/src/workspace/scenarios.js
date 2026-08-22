/** Avukat iş akışı — elle yazmaya karşı LawAI kolaylaştırması */
export const SCENARIOS = [
  {
    id: "istinaf-dilekce",
    category: "İstinaf",
    title: "İstinaf dilekçesi (Word → UYAP)",
    agent: "istinaf",
    difficulty: "Başlangıç",
    manualMinutes: 90,
    lawaiMinutes: 8,
    manualWork:
      "Mevzuat kitabı/LEX araması, Word'te başlık-taraflar-konu yazımı, madde atıfları, UYAP Editör'e aktarma.",
    lawaiWork:
      "Dosya bilgisi doldur → İstinaf modu → taslağı al → UDF indir → UYAP'ta kontrol et.",
    steps: [
      "Senaryoyu yükle (dosya otomatik dolar)",
      "Gönder — taslak gelir",
      "UDF indir, UYAP Editör'de aç",
      "Yalnızca olgu ve imza kısmını tamamla",
    ],
    caseInfo: {
      mahkeme: "Ankara 12. Asliye Hukuk Mahkemesi",
      esasNo: "2023/890",
      kararNo: "2025/112",
      muvekkil: "ABC Ltd. Şti.",
      konu: "Alacak davası — istinaf",
      olayOzeti:
        "Mahkeme davanın reddine karar verdi. Borç senedi ve faiz hesabında hata olduğunu düşünüyoruz.",
    },
    prompt:
      "HMK 345 kapsamında istinaf dilekçesi taslağı hazırla. Hukuki nedenlerde TBK alacak hükümlerine atıf yap.",
    expected: "Tam dilekçe iskeleti + kaynaklar + UDF export. Elle ~90 dk → LawAI ~8 dk.",
  },
  {
    id: "uzaklastirma-dilekce",
    category: "Ceza/Koruma",
    title: "Uzaklaştırma dilekçesi",
    agent: "dilekce",
    difficulty: "Orta",
    manualMinutes: 45,
    lawaiMinutes: 6,
    manualWork: "6284/TCK araştırması, Word şablonu, delil listesi.",
    lawaiWork: "Dilekçe (otomatik) modu → uzaklaştırma taslağı → Word/PDF.",
    steps: ["Dosya bilgisini doldur", "Gönder", "Word indir"],
    caseInfo: {
      mahkeme: "Ankara Sulh Ceza Mahkemesi",
      esasNo: "2025/120",
      muvekkil: "A.Y.",
      vekil: "Av. Test",
      karsiTaraf: "B.K.",
      konu: "6284 kapsamında uzaklaştırma",
      olayOzeti: "Müvekkil fiziksel şiddete maruz kaldı; koruma tedbiri talep ediyoruz.",
    },
    prompt: "6284 sayılı Kanun kapsamında uzaklaştırma kararı dilekçesi hazırla.",
    expected: "Resmi format + TCK/6284 madde atıfları.",
  },
  {
    id: "istinaf-sure",
    category: "İstinaf",
    title: "Süre hesabı — acil müvekkil araması",
    agent: "mevzuat",
    difficulty: "Başlangıç",
    manualMinutes: 25,
    lawaiMinutes: 2,
    manualWork: "HMK cilt/madde araması, süre hesabı notu, müvekkile e-posta taslağı.",
    lawaiWork: "Tek soru sor → kaynaklı cevap → müvekkile kopyala.",
    steps: ["Senaryoyu yükle", "Gönder", "Cevabı müvekkile ilet"],
    caseInfo: {
      mahkeme: "İstanbul 5. Asliye Hukuk Mahkemesi",
      esasNo: "2024/1234",
      muvekkil: "Ahmet Yılmaz",
      konu: "İstinaf süresi",
      olayOzeti: "Karar 15.08.2025 tarihinde tebliğ edildi.",
    },
    prompt:
      "HMK m.345'e göre istinaf yoluna başvuru süresi nedir? Tebliğ tarihinden itibaren hesaplama nasıl yapılır?",
    expected: "2 hafta + HMK-345 kaynağı. Elle arama ~25 dk → LawAI ~2 dk.",
  },
  {
    id: "cmk-itiraz",
    category: "Ceza",
    title: "Tutuklama itirazı — gece acil",
    agent: "mevzuat",
    difficulty: "Orta",
    manualMinutes: 40,
    lawaiMinutes: 5,
    manualWork: "CMK cilt, itiraz mercii ve süre notları, elle dilekçe iskeleti.",
    lawaiWork: "Dosya bilgisi + CMK sorusu → kaynaklı özet → itiraz taslağına yapıştır.",
    steps: ["Dosya bilgisini kontrol et", "Gönder", "CMK kaynaklarını doğrula"],
    caseInfo: {
      mahkeme: "İzmir 2. Ağır Ceza Mahkemesi",
      esasNo: "2025/456",
      muvekkil: "M.K.",
      konu: "Tutuklamaya itiraz",
      olayOzeti: "Tutuklama kararı 20.08.2025'te verildi.",
    },
    prompt:
      "CMK'da tutuklama kararına itiraz süresi ve itiraz mercii nedir? Kısa itiraz dilekçesi iskeleti öner.",
    expected: "CMK m.101 (tutuklama/itiraz hakkı) + m.267-268 (itiraz süresi/mercii) + itiraz iskeleti.",
  },
  {
    id: "ttk-ticari",
    category: "Ticaret",
    title: "Ticari alacak — strateji notu",
    agent: "mevzuat",
    difficulty: "Orta",
    manualMinutes: 60,
    lawaiMinutes: 10,
    manualWork: "TTK araştırması, iç not, müvekkil sunumu taslağı.",
    lawaiWork: "TTK sorusu → kaynaklı özet → dosyaya kaydet.",
    steps: ["Senaryoyu yükle", "Gönder", "Profili kaydet"],
    caseInfo: {
      mahkeme: "İstanbul Anadolu Asliye Ticaret Mahkemesi",
      esasNo: "2024/7788",
      muvekkil: "XYZ A.Ş.",
      konu: "Ticari alacak",
      olayOzeti: "Ticari senet ile temsil edilen alacağın tahsili talep ediliyor.",
    },
    prompt:
      "TTK'da ticari senet ve ticari işletme kavramını özetle. Ticari alacak davasında dikkat edilecek hususlar nelerdir?",
    expected: "TTK parçaları + strateji notu.",
  },
  {
    id: "uyap-tam-akış",
    category: "UYAP",
    title: "Sıfırdan UYAP yükleme (tam akış)",
    agent: "istinaf",
    difficulty: "İleri",
    manualMinutes: 120,
    lawaiMinutes: 15,
    manualWork:
      "Araştırma + Word taslağı + madde kontrolü + UYAP Editör biçimlendirme + yükleme.",
    lawaiWork:
      "JSON/UDF dosya yükle → taslağı üret → UDF indir → UYAP'ta yalnızca düzelt-onayla.",
    steps: [
      "JSON dosya bilgisi yükle",
      "İstinaf taslağı al",
      "UDF indir → UYAP Editör",
      "Kontrol et → UYAP'a yükle",
    ],
    caseInfo: {
      mahkeme: "Bursa 3. Asliye Hukuk Mahkemesi",
      esasNo: "2022/555",
      kararNo: "2025/88",
      muvekkil: "Mehmet Demir",
      konu: "Tapu iptal — istinaf",
      olayOzeti:
        "Satış vaadi sözleşmesine dayalı tapu iptal talebi reddedildi. Satıcı edimini yerine getirmemiş.",
    },
    prompt:
      "Dosya bilgilerine göre istinaf dilekçesi taslağı oluştur. Hukuki nedenlerde TMK ve TBK hükümlerine atıf yap.",
    expected: "UDF dosyası hazır. Elle ~2 saat → LawAI ~15 dk.",
  },
];

export function getScenario(id) {
  return SCENARIOS.find((s) => s.id === id) || null;
}

export function listScenarios() {
  return SCENARIOS;
}
