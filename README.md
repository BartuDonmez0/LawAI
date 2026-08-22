# LawAI

**Türk hukuku için yerel çalışan, RAG tabanlı bir hukuk büro asistanı.** Kendi sunucunuzda barındırılır — dosya verisi hiçbir zaman üçüncü bir servise gönderilmez.

![License: MIT](https://img.shields.io/badge/license-MIT-orange) ![Status: active development](https://img.shields.io/badge/status-active--development-yellow)

## 30 saniyede LawAI

Avukatlar mevzuat aramak, dilekçe taslağı hazırlamak ve UYAP'a uygun formatta belge çıkarmak için saatler harcıyor. LawAI, büronun kendi sunucusunda çalışan bir yapay zeka: sorduğunuz hukuki soruyu güncel mevzuat ve emsal kararlarla yanıtlar, dosya bilgilerinizden istinaf/boşanma/icra gibi 10 farklı dilekçe tipini otomatik taslak olarak üretir, taslağı doğrudan düzenleyip Word/PDF/UYAP (.udf) formatında dışa aktarmanızı sağlar. Tüm bu süreç **sizin donanımınızda** çalışır — müvekkil verisi dışarı çıkmaz.

## Özellikler

**RAG "Beyin" motoru**
Sorunuzu yerel olarak indekslenmiş mevzuat, dilekçe şablonları ve (varsa) emsal kararlar üzerinde arar; bulduğu kaynaklara dayanarak yanıt kurar. Kaynağı olmayan konularda uydurma yapmaz, açıkça "bu bilgi yerel bilgi tabanında yok" der.

**Dilekçe üretimi ve düzenlenebilir editör**
İstinaf, boşanma, kira tahliye, icra itirazı, iş davası, tüketici, miras, tutuklama itirazı, uzaklaştırma ve genel hukuk dilekçeleri — dosya bilgilerinizden otomatik doldurulur. Üretilen taslak chat içinde doğrudan düzenlenebilir; **Kaydet** ile sürüm oluşturur, **Sürüm Geçmişi** eski hallere dönmeyi sağlar (hiçbir şey silinmez). Word/PDF/UYAP dışa aktarımı her zaman **düzenlediğiniz son hali** kullanır.

**Gerçek mevzuat ve içtihat**
Kanun metinleri Adalet Bakanlığı'nın resmi Bedesten API'sinden (mevzuat.gov.tr arka ucu) çekilir — uydurulmuş özet değil, gerçek madde metni. Emsal karar (Yargıtay/Danıştay/yerel mahkeme) entegrasyonu da aynı resmi kaynağa bağlıdır.

**Ekler yönetimi**
Dosyaya eklenecek belgeleri (sözleşme örneği, dekont vb.) listeleyip dilekçenin EK bölümüne otomatik işletebilirsiniz.

**İzleme panosu**
Admin panelinde model durumu, ortalama/95. yüzdelik gecikme, önbellek isabet oranı ve hata oranı gerçek zamanlı görüntülenir.

**Güvenlik**
JWT tabanlı çok kiracılı (multi-tenant) kimlik doğrulama, IDOR koruması, hız sınırlama (brute-force koruması), rastgele üretilip kalıcı hale getirilen JWT secret, admin şifre değiştirme.

## Mimari

```
İstemci (web / JavaFX) ──▶ Express API ──▶ BrainEngine (RAG orkestrasyonu)
                                              │
                            ┌─────────────────┼─────────────────┐
                            ▼                 ▼                 ▼
                     Yerel vektör index   İnternet mevzuat    LLM çıkarımı
                     (SQLite, TF-IDF)     (Bedesten API)      (bkz. Yol Haritası)
```

## Hızlı başlangıç

```bash
cd server
npm install
npm run seed              # admin/avukat demo hesaplarını oluşturur
set LAWAI_MOCK_LLM=1      # gerçek modelsiz, şablon tabanlı hızlı deneme için
npm run ingest
npm run fetch:quick       # internetten 3 temel kanun (HMK, TBK, CMK)
npm start
```

Tarayıcı: http://127.0.0.1:3000 · Admin: http://127.0.0.1:3000/admin.html
Pratik senaryolar: [`server/docs/senaryolar/AVUKAT-SENARYOLARI.md`](server/docs/senaryolar/AVUKAT-SENARYOLARI.md)

**Varsayılan hesaplar** (⚠️ internete açmadan önce mutlaka değiştirin — admin panelinde "Şifremi değiştir")

| Kullanıcı | Şifre | Rol |
|-----------|-------|-----|
| admin | admin123 | super-admin |
| avukat | avukat123 | avukat |

### Kapsamı genişletmek

```bash
npm run fetch          # tam mevzuat seti (8 kanun)
npm run update:evrak   # dilekçe şablonları + mevzuat referansları
npm run update:karar   # Yargıtay/Danıştay/yerel mahkeme içtihadı
```

### Gerçek dil modeli

Varsayılan mock mod, kaynak arama gerçek ama sentez şablon tabanlıdır. Gerçek çıkarım için:

```bash
set LAWAI_MOCK_LLM=0
set LAWAI_MODEL=qwen2.5-7b-instruct
```

> **Not:** Şu an [Microsoft Foundry Local](https://learn.microsoft.com/azure/foundry-local/) kullanılıyor — tek makinede geliştirme/test için uygun. Docker/Kubernetes ile çok kullanıcılı üretim dağıtımı için **Ollama'ya geçiş yapılıyor** (bkz. Yol Haritası); Foundry Local resmi olarak konteynerize dağıtım için tasarlanmamış.

## Docker / Kubernetes

```bash
docker compose up --build
```

Kubernetes manifestleri [`k8s/`](k8s/) altında — namespace, config/secret, PVC, deployment, service, ingress örneği. Detaylar için dosyalardaki yorumlara bakın (GPU passthrough, TLS/ingress kendi kümenize göre uyarlama gerektirir).

## Java istemci (opsiyonel masaüstü arayüzü)

```bash
cd client-java
mvn javafx:run
```

## Yol haritası

- [ ] **Ollama'ya geçiş** — Docker/Kubernetes'te GPU'lu üretim dağıtımı için
- [ ] Embedding tabanlı semantik arama (şu an TF-IDF + kosinüs benzerliği)
- [ ] Gerçek dosya eki yükleme (şu an yalnızca metin açıklaması)

## Tasarım ilkesi

Turuncu `#E85D04` + beyaz, sade iş arayüzü — gradient/parlaklık efekti yok.

## Lisans

MIT — bkz. [LICENSE](LICENSE).
