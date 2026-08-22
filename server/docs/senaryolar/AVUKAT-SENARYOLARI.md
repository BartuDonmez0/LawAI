---
title: Avukat Pratik Senaryoları (Rehber)
noindex: true
---

# LawAI — Avukat Pratik Senaryoları

Bu rehber, LawAI'yi gerçek iş akışınıza yakın şekilde denemeniz içindir. Her senaryo **5–10 dakika** sürer.

**Giriş:** http://127.0.0.1:3000 — `avukat` / `avukat123`

---

## Genel çalışma prensibi

1. Sağ panelden **dosya bilgisini** doldurun veya senaryo kartına tıklayın (otomatik dolar).
2. Üst menüden **modu** seçin (Mevzuat / İstinaf dilekçesi).
3. Soruyu gönderin; **kaynakları** sağ alttan kontrol edin.
4. Cevabı **👍/👎** ile değerlendirin (yerel öğrenme kaydı).
5. Dilekçe ise **UYAP (.udf)** ile dışa aktarın → UYAP Editör'de açın.

---

## Senaryo 1 — İstinaf süresi acil kontrol (Kolay)

**Durum:** Müvekkil aradı: "Karar tebliğ edildi, ne kadar süremiz var?"

| Alan | Değer |
|------|-------|
| Mahkeme | İstanbul 5. Asliye Hukuk |
| Esas No | 2024/1234 |
| Olay | Karar 15.08.2025 tebliğ |

**Mod:** Mevzuat  
**Soru:** `HMK m.345'e göre istinaf yoluna başvuru süresi nedir? Tebliğ tarihinden itibaren hesaplama nasıl yapılır?`

**Beklenen:** 2 hafta; HMK-345 kaynağı.  
**Sizin kontrolünüz:** Tebliğ tarihine 14 gün ekleyin; resmi tatil/hafta sonu hesabı avukata aittir.

---

## Senaryo 2 — İstinaf dilekçesi taslağı (Orta)

**Durum:** Alacak davası reddedildi; istinaf dilekçesi hazırlanacak.

| Alan | Değer |
|------|-------|
| Mahkeme | Ankara 12. Asliye Hukuk |
| Esas / Karar | 2023/890 — 2025/112 |
| Müvekkil | ABC Ltd. Şti. |
| Olay | Borç senedi ve faiz hesabında hata iddiası |

**Mod:** İstinaf dilekçesi  
**Soru:** `HMK 345 kapsamında istinaf dilekçesi taslağı hazırla. Hukuki nedenlerde TBK alacak hükümlerine atıf yap.`

**Sonra:** UYAP (.udf) indir → UYAP Editör → `[AVUKAT TAMAMLAYACAK]` alanlarını doldur → imzala/yükle.

---

## Senaryo 3 — TBK borç analizi (Kolay)

**Mod:** Mevzuat  
**Soru:** `TBK'da borcun tanımı nedir? Borçlu ve alacaklının yükümlülükleri nelerdir?`

**Kullanım:** Müvekkile gönderilecek 1 paragraflık özet taslağı olarak kullanın.

---

## Senaryo 4 — CMK tutuklama itirazı (Orta)

| Olay | Tutuklama kararı 20.08.2025 |

**Mod:** Mevzuat  
**Soru:** `CMK'da itiraz süresi ve itiraz mercii hakkında bilgi ver. Tutuklama kararına itiraz süresi nedir?`

**Beklenen:** CMK m.101 (tutuklama/itiraz hakkı) ve m.267-268 (itiraz süresi/mercii).

---

## Senaryo 5 — TCK kasten yaralama (Orta)

**Olay:** Basit tıbbi müdahale ile giderilebilir yaralanma.

**Soru:** `TCK'da kasten yaralama suçunun unsurları ve cezası nedir?`

---

## Senaryo 6 — Anayasa + usul birlikte (İleri)

**Olay:** Savunma süresi yetersizliği iddiası.

**Soru:** `Anayasa'da adil yargılanma hakkı nasıl düzenlenmiştir? HMK ile bağlantısını özetle.`

---

## Senaryo 7 — Vekaletname kontrolü (Kolay)

**Soru:** `Avukatlık Kanunu'na göre vekaletname olmadan avukatın yapamayacağı işlemler nelerdir?`

---

## Senaryo 8 — Ticari alacak dosyası (Orta)

| Mahkeme | İstanbul Anadolu Asliye Ticaret |
| Müvekkil | XYZ A.Ş. |

**Soru:** `TTK'da ticari senet ve ticari işletme kavramını özetle. Ticari alacak davasında dikkat edilecek hususlar nelerdir?`

---

## Senaryo 9 — TMK boşanma (Orta)

**Olay:** 3 yıldır ayrı yaşam, barışma yok.

**Soru:** `TMK'da boşanma sebeplerini sınıflandır. Evlilik birliğinin sarsılması şartlarını açıkla.`

---

## Senaryo 11 — Boşanma dilekçesi taslağı (Orta)

**Durum:** Müvekkil 3 yıldır ayrı yaşıyor, anlaşmalı boşanmak istiyor.

| Alan | Değer |
|------|-------|
| Mahkeme | İzmir 4. Aile Mahkemesi |
| Müvekkil | Ayşe Y. |
| Olay | 3 yıllık fiilî ayrılık, anlaşmalı boşanma |

**Mod:** Dilekçe (otomatik)
**Soru:** `Anlaşmalı boşanma dilekçesi hazırla, TMK'ya göre evlilik birliğinin sarsılması gerekçesini işle.`

**Sonra:** Taslağı düzenleyin (velayet/nafaka detaylarını girin) → Kaydet → Word indir.

---

## Senaryo 12 — Kira tahliye davası (Orta)

**Durum:** Kiracı 4 aydır kira ödemiyor, tahliye istiyorsunuz.

**Mod:** Dilekçe (otomatik)
**Soru:** `Kira bedelinin ödenmemesi nedeniyle tahliye dilekçesi hazırla, TBK m.315 temerrüt hükümlerine atıf yap.`

**Beklenen:** TBK kira hükümleri kaynak gösterilir.

---

## Senaryo 13 — İşçilik alacağı davası (Orta)

**Mod:** Dilekçe (otomatik)
**Soru:** `Haksız fesih nedeniyle kıdem ve ihbar tazminatı talepli dilekçe hazırla, 4857 sayılı İş Kanunu'na atıf yap.`

**Sonra:** Taslağı düzenleyip SONUÇ VE TALEP bölümüne net alacak miktarını ekleyin → dışa aktarın.

---

## Senaryo 14 — İçtihat (emsal karar) sorgusu (Kolay)

**Mod:** İçtihat (emsal karar)
**Soru:** `Kira bedelinin ödenmemesi nedeniyle tahliye konusunda Yargıtay kararı var mı?`

**Beklenen:** Daire adı, Esas/Karar No ve tarih belirtilerek gerçek bir emsal karar özeti (içtihat çekilmişse).

---

## Senaryo 10 — Tam UYAP akışı (İleri)

1. Sağ panel → **JSON yükle** veya senaryo kartı **Dosya özeti + mevzuat**
2. Mod: **İstinaf dilekçesi**
3. Taslak al → **UYAP (.udf)** indir
4. UYAP Editör'de aç → düzelt → UYAP'a yükle

---

## Özelleştirme ipuçları

| Özellik | Nerede |
|---------|--------|
| Dosya profili kaydet | Sağ panel → Dosya → "Profili kaydet" |
| Kendi soru kalıbın | Snippet sekmesi → "Mevcut soruyu kaydet" |
| Sık kullanılan senaryo | Senaryolar sekmesi → karta tıkla |
| Geri bildirim | Cevap altı 👍 / 👎 |
| Varsayılan mod | Ayarlar → varsayılan agent |

---

## Mock mod vs gerçek LLM

Şu an `LAWAI_MOCK_LLM=1` ise cevaplar kısa şablondur; **kaynak arama gerçektir**. Gerçek dil modeli için mock'u kapatıp Foundry Local başlatın.

---

*Tüm çıktılar taslaktır. Nihai hukuki değerlendirme ve UYAP yüklemesi avukat sorumluluğundadır.*
