# 2 Dakikalık Tanıtım Videosu — Taslak Akış

Bu dosya sadece senin için bir rehber, repoda kalması gerekmiyorsa silebilirsin.

## 0:00–0:20 — Problem
"Avukatlar mevzuat aramak, dilekçe hazırlamak için saatlerini harcıyor. Ben de kendi sunucumda çalışan, müvekkil verisi hiç dışarı çıkmayan bir hukuk asistanı yaptım: LawAI."

## 0:20–0:50 — Canlı demo: soru-cevap
- Mevzuat modunda gerçek bir soru sor (örn. "İstinaf başvuru süresi nedir?")
- Kaynak panelini göster — gerçek kanun maddesi, uydurma değil.

## 0:50–1:30 — Canlı demo: dilekçe üretimi
- Dosya bilgisi doldur, "Dilekçe (otomatik)" modunda bir dilekçe iste.
- Taslağı düzenle, **Kaydet**'e bas, **Sürüm Geçmişi**'ni göster.
- Word veya UYAP (.udf) olarak indir.

## 1:30–1:50 — Mimari / gizlilik vurgusu
"Bütün bu işlem kendi sunucumda çalışıyor — LLM de dahil. Veriler hiçbir bulut servisine gitmiyor."
(İstersen admin paneldeki izleme panosunu 2-3 saniye göster.)

## 1:50–2:00 — Kapanış
"Kod açık kaynak, GitHub'da [link]. Geri bildirimlerinizi bekliyorum."

---

**İpucu:** Demo öncesi `npm start` ile sunucuyu açık tut, mock modda (`LAWAI_MOCK_LLM=1`) yanıtlar anında gelir — video için ideal, bekleme olmaz.
