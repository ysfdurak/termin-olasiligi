# Termin Olasılığı · Deadline Odds

**Not one date, but odds.** Give each task an optimistic, most likely and pessimistic estimate; a Monte Carlo simulation runs the project thousands of times and tells you the chance of meeting the committed date, the 50/85/95% finish dates and which tasks move the deadline most. Runs in your browser and as an MCP server.

[![Live demo](https://img.shields.io/badge/live%20demo-try%20it-0f766e)](https://termin.ysfdurak.com/?lang=en)
[![MCP server](https://img.shields.io/badge/MCP-remote%20%2B%20stdio-6b46c1)](#claudedan-kullanma-mcp)
[![CI](https://github.com/ysfdurak/termin-olasiligi/actions/workflows/ci.yml/badge.svg)](https://github.com/ysfdurak/termin-olasiligi/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

![Deadline Odds: result, tasks, what-if and how it is calculated](docs/media/demo.webp)

| Chance of meeting the date and the finish curve | Tasks with three estimates |
|---|---|
| ![Result](docs/media/result.webp) | ![Tasks](docs/media/tasks.webp) |

PERT + Monte Carlo · merge bias that classic PERT misses · sensitivity and criticality · what-if with the same random numbers · Excel/CSV import · remote MCP `https://termin.ysfdurak.com/mcp`

**→ [English summary](#english)** · [Known limits](#known-limits) · [Test on real projects](#test-on-real-projects-dslib) · Türkçe açıklama aşağıda.

---


**Tek tarih değil, olasılık.** Termin Olasılığı bir projenin bitiş tarihini olasılıkla verir:
"%50 ihtimalle 28 Ocak, %85 ihtimalle 2 Şubat". Söz verilen tarihin tutma olasılığını ve termini en
çok hangi işin oynattığını da gösterir. Her işin iyimser, olası ve kötümser tahminini alır, projeyi
Monte Carlo yöntemiyle binlerce kez simüle eder.

Canlı demo: https://termin.ysfdurak.com · English: *Deadline Odds* (arayüz TR/EN)

## Neden

Planlar çoğu zaman en olası süreler toplanarak yapılır. Bu yöntem iki hata yapar: belirsizliği yok
sayar ve paralel işlerin birleştiği noktalarda gecikmeyi sistematik olarak düşük gösterir (birleşme
yanlılığı). Uygulamadaki 5 işlik yöntem örneğinde en olası sürelerle yapılan plan 22 gün çıkar ve
**yalnızca %18 ihtimalle tutar**. %85 güvenli bitiş 26,0 gündür. Klasik PERT ise 25,4 der, çünkü tek
kritik yola bakar.

## Ne yapar

| Ekran | Ne gösterir |
| --- | --- |
| Projeler | Üç hazır örnek (Yıldız Ev & Yaşam, kurgusal), kendi projelerin, Excel/CSV yükleme, şablon, yedek |
| Sonuç | Plan tarihinin tutma olasılığı, %50/%85/%95 tarihleri, olasılık eğrisi, termini en çok oynatan işler (duyarlılık ve kritiklik), klasik hesaplarla kıyas, biten işlerde tahmin sapması, Excel/CSV/PDF |
| İşler | Biten işe gerçek süre, sürmekte olan projede veri tarihi (bitmemiş iş geçmişte başlayamaz); tabloda düzenleme, anlık doğrulama (sıra, döngü, bilinmeyen öncül, kopuk iş, aynı sorumluya çakışan işler), iş ağı çizimi |
| Senaryo | Bir ya da birkaç işin tahminini değiştir; iki hesap aynı rastgele sayılarla yapılır, fark yalnız değişiklikten gelir |
| Nasıl hesaplandı? | PERT formülü bu projenin sayılarıyla, simülasyonun ilk turu (çekilen süreler, başlama/bitiş, kritik yol), sınırlar |

**MS Project:** Listeyi CSV ya da Excel olarak ver (ID, Task Name, Duration, Predecessors; varsa Outline Level). Tek süre "olası"
sayılır, iyimser ve kötümser senin seçtiğin aralıkla önerilir; `3FS+2 days` beklemesi okunur, özet satırları iş sayılmaz.

**Excel/CSV:** Zorunlu sütunlar iş adı ve üç tahmin. Türkçe ve İngilizce başlıklar tanınır. Pusula'nın
Excel dışa aktarması da okunur (İş, Durum, Sorumlular, Başlangıç, Tamamlanma); üç tahmin sütununu
eklemek yeter, biten işlerin gerçek süresi tarihlerden hesaplanır. Dosya tarayıcıda okunur, sunucuya
gitmez; projeler yalnızca o tarayıcıda (localStorage) saklanır.

## Claude'dan kullanma (MCP)

Aynı çekirdek bir MCP sunucusu olarak da çalışır: `https://termin.ysfdurak.com/mcp` (oturum açma yok).

[![Termin Olasılığı MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/ysfdurak/termin-olasiligi/badges/card.svg)](https://glama.ai/mcp/servers/ysfdurak/termin-olasiligi)


| Araç | Örnek soru |
| --- | --- |
| `ornek_projeler` | "Hangi örnek projeler var?" |
| `proje_yukle` | "Şu iş listesinden proje oluştur" (CSV metni ya da iş listesi) |
| `bitis_olasiligi` | "Bu proje 30 Mart'a yetişir mi?" (destekleyen istemcide etkileşimli eğri açılır) |
| `en_riskli_isler` | "Termini en çok ne oynatıyor?" |
| `senaryo_dene` | "Geliştirmeye bir kişi eklesek ne olur?" |
| `is_tahmini_guncelle` | "Tasarım 7 günde bitti, güncelle" |

**Yerelde (stdio):** sunucu kurmadan da çalışır: `npm ci && npm run build && npm run mcp:stdio`. Claude Desktop ayarı: `{"command": "node", "args": ["<depo>/server/stdio.ts"]}` (Node 22.18+). Glama'nın derleme testi de bu girişi kullanır.

**MCP dizinleri:** Claude bağlayıcı dizini başvuru metinleri [docs/BAGLAYICI_DIZINI.md](docs/BAGLAYICI_DIZINI.md); resmî MCP Registry kaydı `server.json` (`io.github.ysfdurak/termin-olasiligi`), yayın `.github/workflows/mcp-kayit.yml` ile kendiliğinden (ana dalda `server.json` sürümü değişince; elle de: Actions → MCP Registry kaydı → Run workflow). Glama ve PulseMCP kaydı bu listeden kendiliğinden alır.

Sunucu durumsuzdur: araçlar ya hazır örnek kimliği ya da proje nesnesi alır; yazan araçlar projeyi
kaydetmez, güncel nesneyi döner. Bütün araçlar salt okunurdur.

## Mimari

```
src/cekirdek/   TypeScript, bağımlılıksız: PERT, tohumlu rastgele sayı, ağ, Monte Carlo, senaryo, içe aktarma
src/web/        React + Vite arayüzü; hesap Web Worker'da (sim.worker.js), aynı çekirdekle
src/mcp-app/    Claude içinde açılan olasılık eğrisi (tek HTML dosyası)
server/         Node HTTP: dist/ dosyaları, /mcp (resmî MCP SDK), /healthz. TypeScript'i derlemeden çalıştırır
```

Web ve MCP aynı çekirdeği aynı tohumla çağırır, bu yüzden aynı projede aynı sonucu verir.

## Çalıştırma

```bash
npm ci
npm run build          # dist/ ve dist-mcp-app/
npm start              # http://127.0.0.1:8080  (Node 22.18+)
npm run dev            # yalnız arayüz, Vite geliştirme sunucusu
npm test               # çekirdek doğruluk testleri + sunucu/MCP testleri (önce build)
npm run test:e2e       # tarayıcı duman testi (Python Playwright)
npm run typecheck
```

Docker: `cp .env.example .env && docker compose up -d --build`. ysfdurak.com sunucusunda:
[deploy/KURULUM.md](deploy/KURULUM.md).

## Doğruluk

`tests/cekirdek.test.ts`, kapsam dokümanındaki elle çözülmüş örneği bağımsız bir 200.000 turluk
Python simülasyonuyla karşılaştırır (±0,2 gün): %50 23,8 · %85 26,0 · %95 27,3; plan %18; kritiklik
B %36, C %64; duyarlılık D 0,71. Senaryo (D 6/8/12) %85'i 23,4'e çeker. Hepsi tutuyor.

## Sınırlar

Sonuç girilen tahminler kadar iyidir. İş süreleri bağımsız çekilir; birden çok işi birlikte geciktiren
olaylar **ortak risk** olarak girilir. **Kaynak kısıtı** isteğe bağlıdır: açıkken aynı sorumlunun işleri
kritikliğe göre sıraya girer (boşluk doldurma yok, sonuç biraz kötümser olabilir); kapalıyken çakışan
işler uyarı verir. Takvim hafta sonlarını ve projeye girilen **tatil** günlerini atlar; resmî tatil
girilmemişse sonuç ekranı "1 resmî tatil iş günü sayıldı" der ve tek düğmeyle çıkarır (bayramlar 2026–2030, Diyanet takvimi). Biten işlerdeki tahmin sapması
gösterilir; tahminler kendiliğinden düzeltilmez. **Kötümser tamponu** (Aralık 2026): biten işlerde gerçekleşen / kötümser oranının %90'lık değeri önerilir (kötümseri aşan iş en fazla %10 olsun diye); kategori tamponu sert 10 iş eşiği yerine n/(n+10) ağırlıkla genel tampona büzülür. "Kalibre edilmiş tahminle dene" bunu bitmemiş işlere senaryo olarak uygular, kayıtlı tahminler değişmez. Domino görünümü V3'te. **Kalibrasyon göstergesi** (Aralık 2026, denetim GH-034): biten işlerin gerçek süresinin iyimser–kötümser aralığına düşme oranı gösterilir; 10'dan az biten işte "belirsizlik gösterilenden büyük olabilir", oran düşükse "aralıklar dar, olasılıklar iyimser" uyarısı çıkar. 

### Gerçek projelerle sınama (DSLIB)

Aralık 2026'da kötümser tamponu, Ghent Üniversitesi'nin açık proje verisinde (DSLIB v4.1) denendi. Her projenin biten işlerinin
ilk yarısıyla kalibrasyon yapıldı, kalanı simüle edildi; yeterli verisi olan 105 projede "%85" tarihinin ne sıklıkla tuttuğuna bakıldı:

| Yöntem | %85 tarihi tuttu |
| --- | --- |
| Kalibrasyon yok (planın ±%20'si) | %49 |
| Bu programın kuralı | %69 |
| Yayımlanmış kalibrasyon yöntemleri (S1–S4 ve istatistiksel bölme, 2019) | %89–90 |
| İşleri proje evresine göre de gruplayan 2026 sürümü | %87 |

Yani program, az veriyle öğrenirken **hâlâ fazla iyimser**; yayımlanmış yöntemler belirgin biçimde daha iyi ve programda henüz yok.
Veride üç noktalı tahmin olmadığı için her iş planın ±%20'siyle başladı.
Projelerin çoğu inşaat; 105 projede oran 6–9 puan oynayabilir. Kaynaklar İngilizce bölümde.

## Güvenlik

Portföyün ortak güvenlik temeline göre kuruldu (ysfdurak.com → `docs/GUVENLIK_TEMELI.md`).

- **Tarayıcı:** Satır içi betik yok; CSP `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`;
  nosniff, HSTS, Referrer-Policy, Permissions-Policy, X-Frame-Options, COOP. Dış CDN ve yazı tipi yok.
  Ekrana giden her değer React tarafından kaçışlanır (`innerHTML` yok).
- **İçe aktarma:** Dosya boyutu okunmadan önce sınırlı (5 MB); .xlsx açılırken açılmış boyut (40 MB) ve
  parça sayısı sayılarak sınırlanır. Değerler tür, uzunluk ve aralık denetiminden geçer; en çok 500 iş.
  Yedekte kimlik, iş kodu, tarih, durum ve bağ türü yalnız izinli biçimde alınır; kullanıcının metni süzülmez, metin olarak basılır. CSV dışa aktarımında formül enjeksiyonu önlenir.
- **Sunucu:** Dizin gezme yok, gövde sınırı (413), IP başına hız sınırı (429; IP yalnız özel ağdaki
  vekilden), tarayıcıdan gelen MCP isteğinde Origin denetimi, beklenmeyen hatada genel ileti.
  MCP'de tur sayısı en çok 20.000; büyük projede tur × iş sayısı 1.000.000'u geçmez (500 işte 2.000 tur), kısaltılırsa sonuçta `turKisaltildi` yazar. Aynı anda en çok bir hesap yapılır; o sırada gelen ikinci hesap isteği 429 "sunucu meşgul" (`Retry-After: 2`) alır.
- **Konteyner:** root olmayan kullanıcı, `read_only`, `cap_drop: ALL`, `no-new-privileges`,
  bellek/süreç/kayıt sınırı, port açmadan ortak `web` ağı.
- **Ölçüm:** Yalnız resmî demo adresinde anonim ekran ve işlem adları (ortak ölçüm servisi);
  proje ve iş adları, tahminler, dosyalar gönderilmez. Kurum kurulumunda ölçüm yoktur.

## English

Plans are usually built by adding up the most likely durations. That ignores uncertainty and, where parallel tasks merge, systematically understates delay (merge bias). In the app's 5-task method example the most-likely plan says 22 days and holds **only 18% of the time**; the 85% safe finish is 26.0 days, while classic PERT says 25.4 because it looks at a single critical path.

**Live:** https://termin.ysfdurak.com/?lang=en (interface in Turkish and English)

- **Result:** chance of meeting the committed date, 50/85/95% dates, probability curve, tasks that move the deadline most (sensitivity and criticality), comparison with classic estimates, estimate error on finished tasks, Excel/CSV/PDF export.
- **Tasks:** actual duration for finished work, a data date for projects in progress, instant validation (order, cycles, unknown predecessors, disconnected tasks, overlapping work for the same owner), network diagram.
- **What-if:** change one or more estimates; both runs use the same random numbers, so the difference comes only from your change.
- **How is it calculated?** The PERT formula with this project's numbers and the first simulation run, step by step.
- **Import:** task name and three estimates are required; Turkish and English headers are recognised. Files are read in the browser; projects stay in that browser.
- **MCP:** the same core as a stateless MCP server, remote at `https://termin.ysfdurak.com/mcp` (no sign-in) or local over stdio (`npm ci && npm run build && npm run mcp:stdio`). Tools: `ornek_projeler`, `proje_yukle`, `bitis_olasiligi`, `en_riskli_isler`, `senaryo_dene`, `is_tahmini_guncelle`.

### Known limits

- Results are only as good as the three estimates.
- Task durations are drawn independently. Events that delay several tasks together must be entered as shared risks; there is no correlation coefficient.
- Calibration uses only the finished tasks of the same project. It widens the pessimistic estimate by one factor (the 90th percentile of actual / pessimistic, with small categories pulled towards the overall value) and ignores how the ratios are distributed. It is offered as a scenario; saved estimates never change by themselves.
- Resource limits are optional: tasks of the same owner are put in order of criticality without filling gaps, so the result can be slightly pessimistic.
- A task in progress uses its total duration; there is no "remaining days" field.
- Built-in public holidays cover Türkiye only; other holidays are entered by hand.

### Test on real projects (DSLIB)

In December 2026 the calibration rule was tested on DSLIB v4.1, the open project library of Ghent University. For each project, the first half of the finished tasks was used for calibration and the rest was simulated. 105 projects had enough data. How often did the project finish by its "85%" date?

| Method | 85% date held |
| --- | --- |
| No calibration (±20% around the plan) | 49% |
| Rule in Deadline Odds | 69% |
| Published calibration procedures (S1 to S4, and statistical partitioning, 2019) | 89–90% |
| The 2026 version, which also groups tasks by project stage | 87% |

So with little history the program is **still too optimistic**, and the published procedures do clearly better. They are not in the program yet. Most of the projects are construction projects, and with 105 projects a rate can move by about 6 to 9 points.

DSLIB has no three-point estimates, so every task started with ±20% around its planned duration. The procedures were written from their descriptions in the papers; any mistake in them is mine. Other readings of the 2026 rules gave 78% to 87%.

Sources of the procedures: Vanhoucke and Batselier (2019), *Entropy* 21(10), 952, [doi:10.3390/e21100952](https://doi.org/10.3390/e21100952); Song, Song, Browning and Vanhoucke (2026), *European Journal of Operational Research* 328(2), 646–667, [doi:10.1016/j.ejor.2025.06.007](https://doi.org/10.1016/j.ejor.2025.06.007). Data: Batselier and Vanhoucke (2015), [doi:10.1016/j.ijproman.2014.09.004](https://doi.org/10.1016/j.ijproman.2014.09.004).

## Lisans

Bu proje [Apache License 2.0](LICENSE) ile yayınlanır: açık kaynaktır.

- **Serbest:** Kişiler, okullar ve şirketler ücretsiz kullanabilir, değiştirebilir, dağıtabilir ve kendi ürünlerinde kullanabilir. İzin almak gerekmez.
- **Şartlar:** Dağıtılan kopyalarda lisans metni ve [NOTICE](NOTICE) dosyası korunur; değiştirilen dosyalarda değişiklik belirtilir. Lisans "Termin Olasılığı" adını ve logosunu kullanma hakkı vermez.
- **Garanti yok:** Yazılım olduğu gibi sunulur. Bağlayıcı olan İngilizce lisans metnidir.
- 14 Aralık 2026'dan önce yayımlanan kod ve paketler PolyForm Shield 1.0.0 ile yayınlanmıştı ve o lisansla kalır; bu tarihten itibaren yayımlanan her şey Apache-2.0'dır.
- Üçüncü taraf bileşenler kendi lisanslarına tabidir.
- Örnek projeler (Yıldız Ev & Yaşam) kurgudur ve aynı lisansla kullanılır.

Kurumunuzda kullanıyorsanız haber verirseniz sevinirim: kurulumda yardımcı olabilir, kurumunuza özel ihtiyaçları birlikte değerlendirebiliriz. Kurum içi kurulum: `docker compose up -d --build` (yukarıda, "Çalıştırma"); projeler kullanıcıların tarayıcısında kalır, sunucu veri saklamaz ve dışarıya istek atmaz. İletişim: iletisim@ysfdurak.com

Kullanıyorsanız iki dakikalık [kullanım notu](https://github.com/ysfdurak/termin-olasiligi/issues/new?template=1-kullanim.yml) bırakmanız neyin geliştirileceğini belirliyor.

### License (English)

Released under the [Apache License 2.0](LICENSE): open source.

- **Free:** individuals, schools and companies may use it, change it, redistribute it and build it into their own products. No permission needed.
- **Conditions:** keep the licence text and the [NOTICE](NOTICE) file in copies you distribute and mark files you change. The licence does not grant use of the "Termin Olasılığı" name or logo.
- **No warranty:** provided as is.
- Code and packages published before 14 December 2026 were released under PolyForm Shield 1.0.0 and stay under that licence; everything published from that date on is Apache-2.0.
- Third-party components keep their own licences.
- The sample projects (Yıldız Ev & Yaşam) are fictional and covered by the same licence.

Using it in your organisation? I'd be glad to hear from you: I can help with setup and look at your organisation's needs together. In-house setup: `docker compose up -d --build`; projects stay in users' browsers, the server stores nothing and makes no outbound requests. Contact: contact@ysfdurak.com

Using it? A two-minute [usage note](https://github.com/ysfdurak/termin-olasiligi/issues/new?template=1-kullanim.yml) decides what gets improved next.
