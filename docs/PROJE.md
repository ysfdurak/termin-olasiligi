# Termin Olasılığı: proje dokümanı (hâkimiyet rehberi)

> Yaşayan doküman: kod değiştikçe aynı commit'te güncellenir. Ortak altyapı (GitHub, Cloudflare, VPS,
> Docker, Caddy, güvenlik temeli, lisans) burada tekrar anlatılmaz: `ysfdurak.com` deposunda
> `docs/NASIL-CALISIR.md` ve `docs/GUVENLIK_TEMELI.md`.

---

## 1. Bir bakışta

| | |
| --- | --- |
| **Ne** | Projenin bitiş tarihini tek bir tarih yerine olasılıkla veren araç: %50 / %85 / %95 tarihleri, plan tarihinin tutma olasılığı, termini en çok oynatan işler, senaryo |
| **Kimin için** | Proje yöneticisi ve ekip lideri (tahmin girer), yönetici (tarihe ne kadar güvenebileceğini okur), portföy ziyaretçisi (2 dakikada yöntemi görür) |
| **Canlı adres** | https://termin.ysfdurak.com (TR/EN) · MCP: `https://termin.ysfdurak.com/mcp` |
| **Depo** | github.com/ysfdurak/termin-olasiligi |
| **Durum** | Sürüm 0.5.0, canlıda (DURUM.md). Çekirdek, web, MCP + MCP App; V2 kaynak kısıtı, tatil ve ortak risk; 88 birim ve sunucu testi (24 Aralık 2026) |
| **Kapsam dokümanı** | Claude Docs: "Termin Olasılığı — Kapsam Dokümanı" (16 Kasım 2026) |

![Projeler ekranı](gorseller/projeler.png)

---

## 2. Sorun ve kararların

**Sorun.** Planlar en olası süreler toplanarak yapılır. Bu iki hata yapar:

1. Belirsizliği yok sayar: "3 gün" aslında "2 ile 6 gün arası, büyük ihtimalle 3".
2. **Birleşme yanlılığı:** iki paralel kol bir işte birleşiyorsa, o iş *uzun süren kolu* bekler.
   Ortalamaların maksimumu, maksimumun ortalamasından küçüktür. Kâğıt üstündeki plan bu yüzden
   sistematik olarak iyimserdir.

**Senin verdiğin kararlar** (mülakatın asıl konusu):

| Karar | Gerekçe |
| --- | --- |
| Talep Kuyruğu ve Portföy Masası yerine Termin Olasılığı | Diğerleri şirkette olmayan efor/kazanç verisi istiyordu. Bu araç yalnız süre tahmini ve bağımlılık ister |
| Kalibrasyon ve Domino ayrı proje değil, V2/V3 modülü | Aynı çekirdeği kullanırlar; ayrı projeler zayıf kalırdı |
| Pusula'ya bağlı değil, Excel/CSV ile çalışır | Pusula kullanmayan şirket için de gerçekçi olsun |
| V1'de kaynak kısıtı, tatil, maliyet yok | Kapsam: tek soruya cevap. "Aynı sorumlu, çakışan işler" uyarısıyla dürüstçe söyleniyor |
| İş günü birimi, hafta sonu atlanır | Proje planları iş günüyle konuşulur; tatil V2'de geldi (4.7) |

**Claude'un varsayılan olarak seçtikleri** (kapsamdaki açık sorular; değiştirmek istersen söyle):
ad *Termin Olasılığı / Deadline Odds*, iş günü, Pusula bağlantısı Excel dışa aktarmasıyla, ziyaretçi
dosyası tarayıcıda (kayıt yok), TR/EN arayüz.

---

## 3. Mimari ve veri akışı

```mermaid
flowchart LR
  subgraph Tarayici[Ziyaretçinin tarayıcısı]
    UI[React arayüzü<br/>src/web] -->|proje + tur sayısı| W[Web Worker<br/>sim.worker.js]
    W -->|Sonuç| UI
    UI <--> LS[(localStorage<br/>termin.v1)]
    X[Excel / CSV dosyası] -->|tarayıcıda okunur| UI
  end
  subgraph VPS[VPS · Docker · web ağı]
    C[Caddy<br/>HTTPS] --> S[Node sunucusu<br/>server/]
    S -->|dist/ dosyaları| C
    S --> M[MCP araçları<br/>server/mcp.ts]
  end
  Claude[Claude] -->|POST /mcp| C
  M -->|structuredContent| Claude
  Claude --> App[MCP App: olasılık eğrisi<br/>src/mcp-app]
  W -.aynı dosyalar.- K[[Çekirdek<br/>src/cekirdek/*.ts]]
  M -.aynı dosyalar.- K
```

**Tek çekirdek, iki kapı.** Hesap kodu (`src/cekirdek/`) bir kez yazıldı. Tarayıcıda Vite onu paketler,
sunucuda Node onu **derlemeden** çalıştırır (Node 22.18+ TypeScript tiplerini silip çalıştırır).
Aynı proje + aynı tohum = web'de ve Claude'da aynı sayı.

**Sunucu neden veri saklamıyor?** Ziyaretçinin dosyası ve projeleri tarayıcıda kalır; bu KVKK açısından
en temiz yoldur ve sunucuya veritabanı, yedek, oturum gerekmez. MCP de durumsuzdur: araçlar proje
nesnesini girdi olarak alır, güncel nesneyi çıktı olarak döner. Kayıtlı projeler (giriş gerektirir) V2.

**Peki neden VPS?** Web kısmı statik olsa Cloudflare'de dururdu. MCP kapısı sürekli açık bir sunucu
istediği için VPS'te, diğer projelerle aynı Caddy arkasında çalışıyor.

---

## 4. Yöntem: içeride gerçekte ne oluyor

### 4.1 Üç noktalı tahmin → PERT dağılımı

Her iş için iyimser (a), olası (m), kötümser (b). Bunlardan **Beta-PERT** dağılımı kurulur:

```
α = 1 + 4(m − a)/(b − a)      β = 1 + 4(b − m)/(b − a)
süre = a + Beta(α, β) × (b − a)
ortalama μ = (a + 4m + b) / 6      yaklaşık sapma σ = (b − a) / 6
```

Beta sayısı iki Gamma sayısından üretilir: `X/(X+Y)`, X ~ Gamma(α), Y ~ Gamma(β). Gamma için
Marsaglia–Tsang yöntemi (α ≥ 1 her zaman sağlanır), o da normal dağılım ister (Box–Muller).
Kodda: `src/cekirdek/rastgele.ts`.

### 4.2 Bir tur

```mermaid
flowchart LR
  A["A · 3,1"] --> B["B · 6,8"]
  A --> C["C · 5,4"]
  B --> D["D · 11,2"]
  C --> D
  D --> E["E · 3,0"]
```

D, B ile C'den **uzun olanı** bekler: 3,1 + max(6,8; 5,4) + 11,2 + 3,0 = 24,1 gün. Bu turda kritik yol
A→B→D→E. Kodda bu "ileri geçiş"tir (`ag.ts → gecis`): her iş için en erken başlangıç = öncüllerin en
geç bitişi. Ardından "geri geçiş" her işin en geç bitişini bulur; bolluğu sıfır olan iş kritiktir.

### 4.3 Binlerce tur

10.000 tur → 10.000 proje süresi. Sıralanır; %85'inci değer %85 tarihidir. Plan tarihinin tutma
olasılığı = o güne kadar biten turların oranı (ikili arama: `simulasyon.ts → olasilik`).

![Sonuç ekranı](gorseller/sonuc.png)

### 4.4 Kritiklik ve duyarlılık (karıştırılan iki kavram)

| | Soru | Hesap |
| --- | --- | --- |
| **Kritiklik** | Bu iş turların yüzde kaçında kritik yoldaydı? | kritik turlar / tüm turlar |
| **Duyarlılık** | Bu işin belirsizliği termine ne kadar yansıyor? | iş süresi ile proje süresi arasındaki Pearson korelasyonu |

Yöntem örneğinde A, D, E'nin kritikliği %100. Ama duyarlılıkta D (0,71) A'nın (0,36) iki katı, çünkü
D'nin aralığı (8–16) çok daha geniş. **"Nereye odaklanalım?" sorusunun cevabı duyarlılıktır.**
Korelasyon tek geçişte toplanan Σx, Σx², Σxy ile hesaplanır, turları saklamaya gerek kalmaz.

### 4.5 Neden aynı sayı her seferinde? (tohumlu rastgele sayı)

`rastgele.ts → uretec` Mulberry32 üretecidir. Tohum bütün projelerde aynıdır
(`simulasyon.ts → ORTAK_TOHUM`). 0.2.x'te proje kimliğinden geliyordu; aynı projenin kopyası, yedekten dönen hâli ve
Claude'daki hâli ayrı kimlik aldığı için %85 tarihi bir gün oynayabiliyordu. Sabit tohumun üç faydası var:

1. Sayfayı yenileyen yönetici farklı tarih görmez ("dün 26'ydı bugün 26,1" güveni bozar).
2. **Senaryo karşılaştırması gürültüsüz olur** (ortak rastgele sayılar): önce ve sonra hesapları aynı
   sayı dizisini kullanır, fark yalnız değişiklikten gelir. Farklı tohumla 0,1 günlük bir iyileşme
   simülasyon gürültüsünde kaybolurdu.
3. Kopya, yedek, web ve MCP aynı projede aynı sayıyı verir.

### 4.6 Doğruluk nasıl kanıtlandı

Kapsam dokümanındaki sayılar bağımsız bir 200.000 turluk Python simülasyonundan geldi. Motor
TypeScript'te ayrı yazıldı ve aynı sonuçları vermek zorunda (`tests/cekirdek.test.ts`, ±0,2 gün):

| Ölçü | Kapsam (Python) | Motor (TS, 200.000 tur) |
| --- | --- | --- |
| %50 / %85 / %95 | 23,8 / 26,0 / 27,3 | 23,79 / 25,99 / 27,34 |
| Plan (22 gün) tutar mı | %18 | %17,6 |
| Kritiklik B / C | %36 / %64 | %35,7 / %64,3 |
| Duyarlılık D / E / A | 0,71 / 0,43 / 0,36 | 0,71 / 0,43 / 0,36 |
| Senaryo D=6/8/12 → %85 | 23,4 | 23,42 |
| %30 iyimser ekip → %85 | 33,8 | testte ±0,25 içinde |

İki bağımsız uygulama aynı sayıyı veriyorsa ikisinde aynı hatanın olma ihtimali düşüktür.

**Ders kitabı örneği (28 Aralık 2026).** Milwaukee Paper projesinde (8 iş) yayımlanan sonuç kritik yol A-C-E-G-H, 15 hafta,
varyans 3,11. Klasik hesabımız aynı. Monte Carlo 16 haftayı %69 veriyor, klasik yöntem %71: fark, klasik yöntemin görmediği
paralel koldan geliyor. Kanıt: `tests/kaynak-ornegi.test.ts`.

**İşler birlikte kayarsa.** GAO Schedule Assessment Guide (GAO-16-89G, s. 115–119) iş süreleri arasındaki bağın hesaba
katılmasını ister; kendi örneğinde %80 tarihi bir iş haftası (4 Mart → 9 Mart) kayar, %50 neredeyse aynı kalır. Bizde süreler
bağımsız çekilir. Aynı örnekte 0,3–0,6 düzeyinde bir bağ olsaydı "%85" dediğimiz süre gerçekte %79–75 tutardı. Bugünkü yolu
ortak risk girmektir (§4.7).

---

### 4.7 V2: kaynak kısıtı, tatil takvimi ve ortak risk (30 Kasım 2026)

Üçü de projeye **isteğe bağlı alan** olarak eklendi (`kaynakKisiti`, `tatiller`, `riskler`). Boşken
motor V1'le birebir aynı sayıyı verir: rastgele sayı akışı değişmesin diye risk yoksa hiç sayı
çekilmez. Bunu `tests/cekirdek.test.ts` › "Ortak risk ve tatil yoksa sonuç birebir aynı" denetler.

**Kaynak kısıtı: iki geçişli, kritikliğe duyarlı seri zamanlama** (`ag.ts` › `gecisKaynakli`)

```mermaid
flowchart LR
  S[Bu turun süreleri] --> G1[1. geçiş: kaynak yokmuş gibi ağ<br/>her işin en geç bitişi LF]
  G1 --> SR[İşleri sırala:<br/>LF küçük önce, sonra erken başlangıç, sonra topolojik sıra]
  SR --> G2[2. geçiş: sırayla yerleştir<br/>başlangıç = max öncüllerin bitişi, sorumlunun boşalması]
  G2 --> GG[Geri geçiş: aynı sorumludaki sonraki iş de ardıl sayılır<br/>kritik zincir kaynak beklemesini gösterir]
```

| Karar | Neye yol açtı |
| --- | --- |
| Öncelik = kaynaksız ağdaki en geç bitiş (LF) | Yolun sonuna uzun zincir bağlayan iş önce yapılır. Test: A (5 gün → D 5 gün) ve B (2 gün, ardılı yok) aynı kişide; araç A'yı önce alır, proje 10 gün. B önce alınsaydı 12 olurdu |
| Bu sıralama aynı zamanda topolojik | Öncülün LF'si ardılınkinden büyük olamaz; eşitlikte erken başlangıç, sonra topolojik sıra bozar. Ayrı bir "hazır işler kümesi" tutmaya gerek kalmadı; her tur O(n log n) |
| Boşluk doldurma yok | Sorumlu bir işi bitirip boşta beklerken sonraki iş o boşluğa sıkıştırılmaz. Kod basit ve hızlı, sonuç **biraz kötümser**. Arayüz ve README bunu söylüyor |
| Klasik PERT karşılaştırması kısıtsız kaldı | "Klasik PERT %85" kâğıt üstündeki yöntemi temsil eder; kısıt eklemek karşılaştırmanın anlamını bozardı. "En olası sürelerle plan" ise kısıtlı hesaplanır |
| Sorumlu adı büyük/küçük harfe duyarsız (`tr` yerel) | "Ece" ve "ece" aynı kişi sayılır |
| Biten iş kaynak tutmaz | Geçmişteki iş bugünkü sırayı etkilemez |

**Tatil takvimi** (`takvim.ts`): her fonksiyon isteğe bağlı tatil listesi alır. `isGunuSay` hafta hafta
hızlı sayar, sonra aralığa düşen hafta içi tatilleri düşer (hafta sonuna düşen tatil iki kez düşülmez,
testi var). `resmiTatiller(yil)` yedi sabit günü ve 2026–2030 için Ramazan (3 gün) ile Kurban
Bayramı'nı (4 gün) verir. Bayram tarihleri Diyanet'in "Dinî günler listesi"ndendir
(vakithesaplama.diyanet.gov.tr, 24 Aralık 2026'da yıl yıl okundu); Sentetik Veri Atölyesi aynı listeyi kullanır.
Yarım gün arifeler eklenmez.

**Girilmemiş tatil sessiz kalmaz (24 Aralık 2026, TOL-01).** 28 Aralık'ta başlayan 40 iş günlük proje 19 Şubat
çıkıyordu; bu ancak 1 Ocak çalışılırsa doğrudur ve ekran bunu söylemiyordu. Artık sonuç başlığı girilmemiş
hafta içi tatilleri sayar ve düğme hepsini projeye ekler:

```ts
export function sayilanResmiTatiller(baslangic: string, bitis: string, tatiller?: Tatil): string[] {
  const k = kume(tatiller);
  return yillar(baslangic, bitis).flatMap(resmiTatiller).filter((g) => g >= baslangic && g <= bitis && haftaIci(tarih(g)) && !k?.has(g));
}
```

`bitis` %95 tarihidir: üç tarihin de içine düşen tatil yakalansın. Düğme bir sonraki yılı da ekler, çünkü tatil
çıkınca bitiş kayar ve yeni bir tatile değebilir. Tatil kendiliğinden çıkarılmaz: 1 Ocak'ta çalışan depo da var.
MCP `bitis_olasiligi` aynı günleri `isGunuSayilanResmiTatiller` alanında döner. Hazır örnekler Gebze'deki depoyu
anlattığı için tatil girilmiş gelir. Test: `tests/resmi-tatil.test.ts`, tarayıcıda `tests/e2e/gezinti.py`.

**Ortak risk** (`simulasyon.ts` › `riskleriDerle`): her turda risk `olasilik` ile gerçekleşir. Gerçekleşirse
üç noktalı gecikmeden **bir kez** çekilir ve listelenen her işe aynı değer eklenir. Bağımsız gecikmeler
birbirini kısmen dengeler; ortak gecikme dengelemez. Sonuç ekranı her risk için "termin kayması"nı
gösterir: risk gerçekleşen turlardaki ortalama süre eksi gerçekleşmeyenlerinki. Bu değer işe eklenen
gecikmeden büyük olabilir (risk art arda iki işi vuruyorsa) ya da küçük olabilir (işler kritik yolda
değilse bolluk emer).

**Şöyle daha iyi olur (öneriler, karar senin):**
- Boşluk doldurma (insertion): her sorumlu için boş aralık listesi tutmak. Kötümserliği giderir, kod
  karmaşıklaşır; önce gerçek bir projede farkın ne kadar olduğuna bak.
- Kısmi kapasite: "Ece haftanın yarısında bu projede" gibi. Şu an bir kişi = bir iş.
- Bayram tablosu 2030'da biter; sonraki yıllar `takvim.ts` › `BAYRAM`'a Diyanet listesinden eklenir.
- **Burada bir test daha yapalım:** İade örneğinde sorumlular dolu. Kaynak kısıtını açıp %85'in ne kadar
  kaydığını gerçek bir projenle karşılaştır; tarayıcı denemesinde kısıt + 7 tatil + 1 risk %85'i
  46,9'dan 52,2 iş gününe taşıdı.

## 5. Teknoloji seçimleri

| Seçim | Neden | Elenen alternatif |
| --- | --- | --- |
| TypeScript çekirdek, bağımlılıksız | Web ve MCP aynı kodu çalıştırır; tipler veri modelini belgeler | Python çekirdek: tarayıcıda çalışmazdı (Pyodide ağır ve dış CDN ister) |
| Node'un tip ayıklaması (derleme adımı yok) | Sunucuda `tsc` çıktısı ya da paketleyici gerekmez; yalnız "silinebilir" sözdizimi (`erasableSyntaxOnly`) | ts-node/tsx: ek bağımlılık |
| React + Vite | Pusula ile aynı; tablo düzenleme ve sekmeler için uygun | Düz JS: tablo düzenlemesi hızla karışırdı |
| Web Worker | 10.000 tur 17 işte ~30 ms ama 500 işte 50.000 tur saniyeler sürebilir; sayfa donmasın | Ana iş parçacığı (Worker yoksa yedek yol olarak duruyor) |
| fflate + kendi .xlsx okuyucu/yazıcısı | SheetJS'in npm sürümü eski ve açıklı; güncel sürümü dış CDN'den. fflate küçük ve akışla açar (zip bombası sınırı) | SheetJS, ExcelJS (büyük) |
| SVG grafikleri elle | Bağımlılık yok, CSP sıkı kalır, yazdırmada net | Chart.js/Recharts: büyük paket |
| Resmî MCP SDK 2 + ext-apps | Pusula ile aynı yapı; MCP App ile grafik Claude içinde | Elle JSON-RPC |
| Mulberry32 | Hızlı, tohumlanabilir, simülasyon için yeterli | `Math.random`: tohumlanamaz |

---

## 6. Kod turu

```
src/cekirdek/
  tipler.ts      Is, Proje, Sonuc, Bulgu tipleri
  rastgele.ts    üreteç, normal, gamma, PERT çekilişi
  ag.ts          doğrulama (36 bulgu türü), topolojik sıra, ileri/geri geçiş, kaynak kısıtlı geçiş, kritik yol
  simulasyon.ts  Monte Carlo döngüsü, yüzdelik, eğri, histogram, klasik PERT, en olası plan
  senaryo.ts     aynı tohumla önce/sonra
  duzenle.ts     iş silme (ardıllar silinenin öncüllerine bağlanır), geri alma (yalnız silinen öğe ve bağları) ve kod değiştirme
  klasik.ts      klasik PERT ile Monte Carlo farkının bu projedeki nedeni
  sapma.ts       biten işlerde gerçekleşen/olası, kalibrasyon göstergesi ve kötümser tamponu önerisi (τ = %10, büzülme κ = 10)
  takvim.ts      iş günü ↔ tarih, tatil listesi, resmî tatiller (bayramlar 2026–2030), girilmemiş tatili bulma
  ice-aktar.ts   CSV okuyucu, başlık eşleme (TR/EN/Pusula), CSV yazıcı (formül enjeksiyonu önlemi)
  ornekler.ts    üç örnek proje (tarihler bugüne göre; panel örneğinde veri tarihi = bugün)
  metin.ts       bulgu metinleri TR/EN (web ve MCP aynı cümle)
src/web/
  App.jsx        yönlendirme (#/p/<id>/<sekme>), kayıt, dil
  useSim.js      Worker'a iş gönderme, 250 ms bekleyip yeniden hesap
  ekranlar/      Projeler, ProjeEkrani, Sonuc, Isler, Ayarlar (takvim, kaynak, risk), Senaryo, Nasil
  bilesenler/    Egri.jsx (eğri + histogram), Ag.jsx (iş ağı)
  xlsx.js        .xlsx okuma/yazma
  depo.js        localStorage ve yedek dosyası (güven sınırı)
  olcum.js       ortak ölçüm (yalnız termin.ysfdurak.com'da)
src/mcp-app/     egri.html/js: Claude içindeki grafik (tek dosya)
server/
  index.ts       sunucuyu başlatır, ayarlar ortam değişkeninden
  uygulama.ts    dosya sunma, /mcp, /healthz, hata yönetimi
  guvenlik.ts    başlıklar, CSP, IP, hız ve gövde sınırı
  mcp.ts         6 araç + MCP App kaynağı
```

**Okunması gereken üç akış:**

1. **Simülasyon döngüsü** (`simulasyon.ts → simuleEt`): proje önce `dogrula`'dan geçer; `agKur` nesneleri
   dizilere çevirir (hız için: döngüde nesne oluşturulmaz); her turda süre çekilir, `gecis` çağrılır,
   kritiklik ve korelasyon toplamları güncellenir; ilk tur "Nasıl hesaplandı?" için saklanır.
2. **Biten iş** (`ag.ts → ucNokta`): `durum = bitti` ve gerçekleşen süre varsa üç nokta da o süredir;
   simülasyonda sabit kalır. Panel örneğinde plan tarihinin %0 çıkmasının sebebi budur: biten 6 iş
   tahminden %47 uzun sürmüş, plan artık tutamaz.
3. **İçe aktarma** (`ice-aktar.ts → satirlardanProje`): başlıklar sadeleştirilir ("İyimser (gün)" →
   `iyimser_gun`) ve eş adlarla eşlenir. Kod sütunu yoksa satır numarası kod olur. Pusula dosyasında
   biten işin süresi Başlangıç–Tamamlanma arasındaki iş günüdür.

![İşler ekranı](gorseller/isler.png)

**"Bu yapı uygun değil, şöyle uygulanır" örnekleri (yazarken düzeltilenler):**

- İlk hâlinde örnek projenin plan tarihi **biten işlerin gerçek süreleriyle** hesaplanıyordu; plan hep
  tutuyormuş gibi görünüyordu. Plan, proje başında bilinmeyen gerçek süreleri içeremez: plan artık
  özgün tahminlerle kuruluyor (`ornekler.ts → planla`).
- Senaryo ekranı açılınca değerler mevcut tahminlerle dolu geliyordu; "dene"ye basan "değişmedi"
  görüyordu. Düğme artık bir tahmin değişmeden açılmıyor ve ne yapılacağını söylüyor.
- Excel dosyası uzantıdan tanınıyordu; uzantısız indirilen dosya CSV sanılıp bozuk okundu. Tür artık
  içerikten ("PK" zip imzası) anlaşılıyor.
- Telefonda grafik masaüstü genişliğinde çizildiği için yazılar okunmuyordu; dar ekranda çizim alanı
  daralıyor.

---

## 7. Sunucu ve yayın

Ortak kısım (Caddy, `web` ağı, Cloudflare kaynak kısıtı) el kitabında. Bu projeye özgü:

| Dosya | Ne yapar |
| --- | --- |
| `Dockerfile` | İki aşama: derleme (Vite) + çalışma (`npm ci --omit=dev`, `USER node`, HEALTHCHECK) |
| `deploy/docker-compose.ortak.yml` | `name: termin`, `read_only`, `cap_drop: ALL`, 384 MB, port açmadan `web` ağı, **birim yok** |
| `ysfdurak.com/sunucu/kurulum-termin.sh` | Kodu çeker, `.env` oluşturur, derler, Caddy'yi yeniden başlatır |
| `ysfdurak.com/sunucu/altyapi/Caddyfile` | `termin.ysfdurak.com { import uygulama termin:8080 }` |

**Yedek yok**, çünkü sunucuda veri yok. MCP açık ve anahtarsız: tüm araçlar salt okunur ve hiçbir şey
saklanmıyor; kötüye kullanıma karşı IP başına dakikada 60 istek ve en çok 20.000 tur; ayrıca bir hesapta tur × iş sayısı en çok 1.000.000 (simülasyon istek iş parçacığında koştuğu için: 500 işte 20.000 tur sunucuyu ~3,5 sn kilitliyordu, ön test 18 Aralık 2026). Aynı anda en çok 1 ağır hesap yapılır; ikincisi 429 "meşgul" alır. Hesap adım adım koşar (~50.000 iş-turunda bir olay döngüsüne döner), bu yüzden hesap sürerken sayfa açılır (karar 19 Aralık 2026). Daha iyisi hesabı `worker_threads`'e taşımak (ayrı iş: kurum kitinde süreç sayısını ve bellek ölçümünü değiştirir).

**[doğrulanacak]** Docker imajı bu ortamda derlenemedi (Docker yok). CI'daki `docker` işi derleyip
sağlık ve CSP başlığını denetliyor; ilk gönderimde yeşil olduğunu gör.

---

## 8. Testler

| Katman | Dosya | Ne denetler |
| --- | --- | --- |
| Excel biçimi | `tests/xlsx-bicim.test.ts` (1 test) | Tam sayı `#,##0`, ondalık `#,##0.0`, yüzde; değer saf sayı |
| Çekirdek | `tests/cekirdek.test.ts` (16 test) | Kapsam sayıları, tek tur elle hesap, tohum, senaryo, 19 bulgu türü, takvim, CSV/Pusula içe aktarma, formül enjeksiyonu, performans |
| Tarama bulguları | `tests/tarama19.test.ts` (23 test) | Biten iş, eksik ve eskimiş veri tarihi, geri alma, boş risk, iş silme, kod değiştirme, Windows-1254 CSV, iki sekme birleştirme, Excel varsayımları |
| Ekran testleri | `tests/ekran/` (ortak araç, kopya değiştirilmez) | `ekran.json`: her ciddi bulgu için bir kural, TR/EN sayı eşitliği, geçersiz giriş, taslak, taşma, dosya, rastgele kullanım; `hoyrat.py` haftalık |
| Sunucu + MCP | `tests/sunucu.test.ts` (7 test) | CSP ve 6 başlık, satır içi betik yok, dizin gezme (4 deneme), 405/413/415/400/403/429, 6 aracın tamamı, MCP App kaynağı |
| Yedek metni | `tests/e2e/yedek_metni.py`, `tests/html-yolu.test.ts` | "JavaScript: giriş ekranı" taşıyan kendi yedeğin birebir döner; işaretli metin iki dilde, her ekranda ve yazdırmada yazı olarak kalır; `src/` altında HTML basan yol yok |
| Tarayıcı | `tests/e2e/gezinti.py` (16 kontrol) | Konsol/CSP hatası yok, sayılar ekranda, senaryo, hata iletisi, CSV ve .xlsx şablon gidiş-dönüş, bozuk yedek reddi, kayıttaki betik çalışmıyor, İngilizce, telefonda taşma yok |
| Güvenlik | `tara.py --audit` + `zehir_gezgin.py` (iki kip) | Temiz; 74 kayıtlı metin betikle değiştirildi, tetiklenen yok |

**Örneklem test sonucu (27 Kasım 2026, yerel):**

| Adım | Beklenen | Gözlenen | Durum |
| --- | --- | --- | --- |
| Yöntem örneği açılır | %18, 26,0 iş günü | %18, 26,0 | ✓ |
| Olası > kötümser yazılır | Kırmızı hata, sekmede (1!) | Öyle | ✓ |
| Senaryo E=8/9/16 (iade) | %85 öne gelir | 3,9 gün erken, plan %14 → %42 | ✓ |
| Canlıda başlıklar | CSP var | **[yayından sonra]** | — |

**Windows örneklem testi (28 Kasım 2026, Excel):**

| Adım | Beklenen | Gözlenen | Durum |
| --- | --- | --- | --- |
| Şablonu indir, Excel'de satır ekle (F Kullanıcı eğitimi 1,5 / 2 / 4), geri yükle | Yeni iş tanınır | Tanındı | ✓ |
| "Excel (.xlsx)" sonucunu aç | Onar uyarısı yok | Yok | ✓ |
| Tur sayısı hücresi | 10.000 | 10000,0 (her sayı `0.0` biçimindeydi) → 0.1.1'de düzeltildi, Excel'de yeniden açıldı: 10.000; iş günleri 40,0 / 43,4 | ✓ |

> **Ders:** Excel'de görünüm (biçim) ile değer ayrıdır. Hücreye `10000` yazıp biçimi `0.0` verirsen Excel
> `10000,0` gösterir; değer yine 10000'dir. Düzeltme yazıcıda: tam sayı → `#,##0` (yerleşik biçim 3),
> ondalık → `#,##0.0`. Virgül "binlik ayraç" demektir; Türkçe Excel onu noktaya çevirir.
> İş günü sütununda ise 40 ile 43,4 yan yana durunca tutarsız görünür; bu yüzden süre hücreleri
> `{ v: 40, ondalik: true }` olarak yazılır ve hep `40,0` görünür. Tur sayısı gibi sayaçlar tam sayı kalır.

![Senaryo](gorseller/senaryo.png)

**Burada bir test daha yapalım:**
- Pusula'dan gerçek bir dışa aktarma + üç tahmin sütunu: başlıklar tanınıyor mu?
- Gerçek Android telefonda sonuç sayfası ve grafik (dar ekran çizimi).
- Claude'da bağlayıcıyı ekleyip "yöntem örneği 30 gün içinde biter mi?": eğri Claude içinde açılmalı.

![Telefon](gorseller/telefon.png)

---

## 9. Bilinen sınırlar ve sonraki adımlar

- **Gerçek projelerle sınama (30 Aralık 2026):** DSLIB'in 105 projesinde, projenin ilk yarısından öğrenince "%85" tarihi programın kuralıyla %69, yayımlanmış kalibrasyon yöntemleriyle (S1–S4, istatistiksel bölme) %89–90, 2026 sürümüyle (evreye göre gruplama) %87 tuttu; kalibrasyonsuz %49. Program tek katsayıyla kötümseri genişletir, oranların dağılımına bakmaz. Fikir: S1–S4'ü kalibrasyon seçeneği olarak eklemek.
- İş süreleri bağımsız çekilir; birlikte kayan işler ortak risk olarak girilmeli (V2). Korelasyon katsayısı yok.
- Kaynak kısıtı isteğe bağlı ve boşluk doldurmaz (biraz kötümser); kısmi kapasite yok.
- Resmî tatiller düğmeyle ya da sonuç ekranındaki uyarıdan girilir; bayram tarihleri 2026–2030, yarım gün arife ve vardiya yok. Yalnız Türkiye takvimi bilinir. "Devam eden" iş toplam süresiyle hesaplanır; veri tarihi onun bugünden önce bitmesini
  engeller ama "kalan gün" alanı yok (Pusula bağlantısında eklenmeli). Kötümser tahminini aşmış devam işi veri tarihinde bitmiş sayılır; Sonuç ekranı bunu uyarıyla söyler.
- **V1.1:** Pusula MCP'sinden doğrudan proje çekme. **V2:** kalibrasyon (Aralık 2026: kötümser tamponu önerisi, büzülmeli kategori; otomatik düzeltme yok),
  girişli kayıt. **V3:** Domino (gecikmenin ağda yayılımı).

**Şöyle daha iyi olur (öneriler, karar senin):**
- İade örneğinde saha kolu (G, H, I, J) neredeyse hiç kritik değil; geliştirme işi (E) her şeyi
  belirliyor. Gerçekçi ama tek boyutlu: istersen saha koluna da tedarikçi riski eklenir (raf teslimi
  4/6/18 gibi), böylece iki kol yarışır ve birleşme yanlılığı daha görünür olur.
- "Devam" durumundaki işe "kalan gün" alanı eklemek, sürmekte olan projelerde tahmini çok iyileştirir.

---

## 9b. Kullanıcı gözüyle inceleme (27 Kasım 2026)

**Teşhis:** Ekranlar teknik olarak doğruydu; asıl açık, sürmekte olan projede "bugün"ün hesapta
olmamasıydı. Bunu teknik testler değil, proje yöneticisi gözü buldu.

| Rol | Görev | Bulgu | Karar |
| --- | --- | --- | --- |
| Alan uzmanı (proje yöneticisi) | Sürmekte olan projede tarih al | Gecikmiş projede başlamamış işler geçmişte başlıyormuş gibi hesaplanıyordu; tarih iyimser kalıyordu | **Veri tarihi** eklendi: bitmemiş iş bu tarihten önce başlayamaz, devam eden bu tarihten önce bitemez (`ag.ts → basAlt/bitAlt`, test eklendi) |
| Yönetici | Sonucu bir cümleyle iletmek | Sayılar vardı, iletilecek cümle yoktu | Manşete "Yöneticiye tek cümle" ve Kopyala |
| Günlük kullanıcı | Senaryo dene | Değer değiştirmeden "dene" → "değişmedi" | Düğme değişiklik olmadan kapalı, ne yapılacağı yazıyor |
| Günlük kullanıcı | Excel yükle | Uzantısız dosya yanlış okunuyordu | Tür içerikten anlaşılıyor; eski .xls için açık ileti |
| Tasarımcı | Telefonda sonuç | Grafik yazıları okunmuyordu, tablo çubukları satırı kırıyordu | Dar ekranda çizim alanı daralıyor, çubuklar gizleniyor |
| Tasarımcı | İşler tablosu | Durum seçimi "Bel…" diye kesiliyordu | Sütun genişlikleri düzeltildi |
| İlk kez gelen | 10 saniyede ne bu? | Başlık soru, 3 adım, hazır örnekler: anlaşılıyor | Değişiklik yok |
| Mülakatçı | 5 dakikada değer | Yöntem örneği %18 ile başlıyor, "Nasıl hesaplandı?" kara kutuyu açıyor | Değişiklik yok |
| Erişilebilirlik | Klavye, etiketler | Tablo girişlerinde etiket var; olasılık rozeti renk + sayı | Değişiklik yok |

**Ders:** "Hata yok, testler yeşil" bir şey; "bu tarih gerçekte tutar mı?" başka bir şey. Sürmekte
olan projede bugünü bilmeyen bir tahmin aracı, gecikmeyi geçmişe gömer.

**Sıradaki:** devam eden iş için "kalan gün"; iade örneğinde saha koluna tedarikçi riski (öneri).

---

## 10. Mülakat soruları ve cevapları

**1. "%85 tarihini nasıl hesaplıyorsun?"**
Her iş için üç tahminden PERT dağılımı kuruyorum. Her turda her işe bu dağılımdan bir süre çekip ağı
hesaplıyorum: bir iş, öncüllerinin en geç biteni bitince başlar. 10.000 turun proje süresini sıralayıp
%85'inci değeri alıyorum ve iş günü takvimiyle tarihe çeviriyorum.

**1a. "Kaynak kısıtını nasıl modelledin, neden bu yöntem?"**
Her turda önce kaynak yokmuş gibi ağı hesaplıyorum ve her işin en geç bitişini (LF) çıkarıyorum. İşleri
LF'ye göre sıralayıp tek tek yerleştiriyorum: iş, öncülleri bitince ve sorumlusu boşalınca başlar.
LF küçük olan iş daha kritiktir; bu sıralama bağımlılıklara da uyduğu için ayrı bir kuyruk gerekmez.
Bilinen sınırı: boşluk doldurmuyor, sonuç biraz kötümser. Tam optimum NP-zor; Monte Carlo'nun her
turunda çözmek gerçekçi değil, bu yüzden öncelik kuralı kullandım.

**1b. "Ortak risk neden ayrı bir kavram? İşlere zaten kötümser tahmin girilmiyor mu?"**
Kötümser tahminler bağımsız çekilir; bir işin kötü günü diğerinin iyi günüyle dengelenir. Ama
"tedarikçi gecikti" gibi bir olay iki işi aynı anda geciktirir; dengeleme olmaz. Bunu bağımsız
tahminlerle temsil edersen kuyruk riski (%95) olduğundan düşük çıkar. Risk tek bir rastgele çekilişle
bütün etkilenen işlere aynı gecikmeyi ekliyor.

**2. "Klasik PERT ile Monte Carlo neden farklı?"**
Klasik PERT ortalamalarla tek bir kritik yol seçer ve diğer kolları yok sayar. Paralel kollardan biri
bir turda uzun sürerse bitiş gecikir; Monte Carlo bunu her turda görür. Bu birleşme yanlılığıdır.
Örnekte PERT %85'i 25,4, Monte Carlo 26,0.

**3. "Kritiklik ile duyarlılık farkı?"**
Kritiklik "kaç turda kritik yoldaydı", duyarlılık "süresi uzadıkça proje ne kadar uzuyor". Belirsizliği
küçük bir iş her turda kritik olup termini az oynatabilir. Odaklanılacak yer duyarlılığı yüksek iştir.

**4. "Tahminler zaten yanlışsa bu araç neye yarar?"**
İki şey: belirsizliği görünür kılar ("22 gün" yerine "%18 ihtimalle 22 gün") ve biten işlerde
gerçekleşen/olası oranını gösterir. Aralık 2026'dan beri kötümser tamponu da önerir (aşağıda 4.8); uygulamak kullanıcının kararıdır. Sonuç girilen
tahminler kadar iyidir; bunu ekranda açıkça söylüyorum.

**5. "Kaç tur yeterli?"**
Yüzdelik değerlerin turlar arttıkça sabitlenmesine bakılır. Örnekte 10.000 turla %85 25,99, 200.000
turla 25,99. Arayüzde 1.000 / 10.000 / 50.000 seçilebiliyor; MCP'de üst sınır 20.000 (sunucu maliyeti).

**6. "Kaynak kısıtını neden V1'e almadın?"**
Kapsam kararı: V1 tek soruya cevap veriyor. Kaynak düzleme ayrı bir optimizasyon problemi. Yerine,
aynı sorumluya aynı anda yürüyebilen iş verilmişse uyarı gösteriyorum; kullanıcı öncül ekleyerek
sıralayabiliyor.

**7. "Aynı projeyi iki kez hesaplayınca neden aynı sonuç çıkıyor, bu rastgelelik değil mi?"**
Tohumlu üreteç kullanıyorum. Hem yöneticinin gördüğü sayı sabit kalıyor hem de senaryo karşılaştırmasında
iki hesap aynı rastgele sayıları kullandığı için fark yalnız değişiklikten geliyor (ortak rastgele sayılar).

**8. "Web ve Claude neden aynı sonucu veriyor?"**
Tek çekirdek: tarayıcıda Vite paketliyor, sunucuda Node TypeScript'i derlemeden çalıştırıyor. Aynı
dosya, aynı tohum.

**9. "Kullanıcının dosyası nerede saklanıyor?"**
Hiçbir yerde, tarayıcıda okunuyor. Projeler o tarayıcının localStorage'ında. Sunucu veri saklamıyor;
MCP de durumsuz. KVKK açısından en temiz yol, ayrıca yedek ve veritabanı derdi yok.

**10. "Excel dosyasından saldırı gelebilir mi?"**
Zip bombası: açılmış boyut açılırken sayılıyor, 40 MB'ta duruyor. Değerler tür/uzunluk denetiminden
geçiyor. Ekrana yazarken React kaçışlıyor; HTML basan yol yok ve bunu bir test tutuyor. Metni süzmüyorum: süzgeç "JavaScript: giriş ekranı" adlı işi taşıyan yedeği geri yükletmiyordu. Dışarı verdiğim CSV'de
`=`, `+`, `-`, `@` ile başlayan metnin başına `'` ekliyorum (formül enjeksiyonu).

---

## 11. Kendini test et (cevaplar altta)

1. A=2/3/6 işinin PERT ortalaması kaç?
2. Bir turda B=4, C=7 çekildi; D ne zaman başlar (A=3)?
3. Plan tarihi 22. iş günü; 10.000 turun 1.786'sı 22 gün ya da daha kısa. Tutma olasılığı?
4. Duyarlılığı 0,05, kritikliği %100 olan bir iş için ne söylersin?
5. Senaryo karşılaştırmasında neden aynı tohum kullanılıyor?
6. Pusula dosyasında "Tamamlandı" durumundaki işin gerçek süresi nereden gelir?

<details><summary>Cevaplar</summary>

1. (2 + 12 + 6) / 6 = 3,33
2. 3 + max(4; 7) = 10. gün sonunda
3. %17,9 (≈ %18)
4. Her turda kritik ama belirsizliği küçük (ör. sabit süreli ya da dar aralıklı); termini az oynatır, odak başka yerde
5. Fark simülasyon gürültüsünden değil, değişiklikten gelsin diye (ortak rastgele sayılar)
6. Başlangıç ve Tamamlanma tarihleri arasındaki iş günü sayısından

</details>

---

## 12. Elle yapılacak alıştırma ve 5 dakikalık demo

**Alıştırma (15 dakika):** Hızlı seçim olarak 100.000 turu ekle.
1. `src/web/ekranlar/ProjeEkrani.jsx` dosyasında `const TURLAR = [1000, 10000, 50000];` satırını bul.
2. `100000` ekle. `npm run dev` ile aç, seç ve "Sonuç"un altındaki süreye (ms) bak.
3. Soru: neden 100.000 turda sonuç 10.000 tura göre çok az değişiyor? (Cevap: 5. mülakat sorusu.)

**İkinci alıştırma:** `src/cekirdek/ornekler.ts`'de iade örneğinde H (raf kurulumu) kötümserini 12'den
18'e çıkar; `npm test` çalıştır (hangi test kırılıyor, neden kırılmıyor?), sonra arayüzde saha kolunun
kritikliğine bak.

**5 dakikalık demo akışı:**
1. (30 sn) Sorun: "Planlar neden tutmaz?" Yöntem örneğini aç: plan 22 gün, tutma olasılığı **%18**.
2. (1 dk) Eğri: %50 / %85 / %95. "Yönetime %85 tarihini söylüyorum."
3. (1 dk) Klasik kıyas kartı: en olası 22, PERT 25,4, Monte Carlo 26,0 → birleşme yanlılığı.
4. (1 dk) Riskli işler: D'nin duyarlılığı en yüksek. Senaryo: D'yi 6/8/12 yap → %85 2,6 gün öne.
5. (1 dk) Panel örneği: biten işler %47 uzun sürmüş, plan artık tutmuyor; sapma tablosu, V2 kalibrasyonu.
6. (30 sn) Claude'da: "İade projesi 1 Şubat'a yetişir mi?" → eğri Claude'un içinde açılıyor.

---

## 13. Değişiklik günlüğü

| Tarih | Sürüm | Değişiklik |
| --- | --- | --- |
| 2027-01-01 | Yayınlanmadı | 50 projeden ya da 2 MB'tan büyük kendi yedeğin geri yüklenir (yeni sınır 5.000 proje, 50 MB). Geri aldığın işin öncülü öbür sekmede silinmiş ya da kodu değişmişse söylenir. İş kodu "constructor" olunca Nasıl ekranı boş kalmaz |
| 2027-01-01 | Yayınlanmadı | Olasılığı %100 olan riskin "Termin kayması" 0,0 değil gerçek etkisini gösterir; yöneticiye yazılan cümle ve sıralama da düzelir, tarihler değişmez. Dosyada aynı başlık iki kez varsa Excel de CSV gibi ilkini alır ve değerler farklıysa söylenir. Listenin sonundaki TOPLAM satırı iş sayılmaz |
| 2027-01-01 | Yayınlanmadı | İş adında, sorumluda ya da açıklamada "JavaScript:" veya "<form" geçen kendi yedeğin artık geri yüklenir; önceden indirdiğin yedekler de. Metin süzülmez, ekrana metin olarak basılır |
| 2026-12-28 | 0.5.0 | Özet satırı öncülken içindeki SS/FF/SF bağlı işler bitişi erkene çekmiyor; bitmiş işten sonraki bekleme veri tarihinden yeniden sayılmıyor. Aynı plan başka tarih verebilir: örnek dosyalardan biri 5 gün uzadı, biri 104 gün kısaldı; ikisi de elle izlenen yolla aynı. |
| 2026-12-24 (3) | – | Arayüz dosyaları (HTML, betik, stil) sunucudan sıkıştırılmış gider (ana betik 356 → 111 KB) ve değişmediyse yeniden inmez (ETag, 304); kurumun ters vekilinde sıkıştırma kapalı olsa da telefonda ilk açılış uzamaz. API yanıtları bilerek sıkıştırılmaz (`server/statik.ts`, `tests/statik.test.ts`). |
| 2026-12-24 (2) | – | MS Project listesi alınır: tek süre "olası" sayılır, aralık kullanıcıya sorulur, bekleme süresi ve özet satırı tanınır (TOL-02, bölüm 4.10). MCP `proje_yukle` aynı dosyayı okur (`aralik`). |
| 2026-12-24 | – | Girilmemiş resmî tatil sonuç başlığında söylenir ve tek düğmeyle çıkarılır, bayramlar Diyanet takviminden, örneklerde tatil dolu gelir (TOL-01). MCP `en_riskli_isler` ortak riskleri de döner (TOL-04). İstek sınırı IPv6'da /64 bloğuyla sayılır (`server/guvenlik.ts` › `sinirAnahtari`, `tests/sinir-anahtari.test.ts`). `tests/resmi-tatil.test.ts` |
| 2026-12-22 | – | Bugünün tarihi ortak çatıdan gelir (Türkiye günü). |
| 2026-12-22 | – | CSV okuma ve yazma ortak pakette (`src/cekirdek/ice-aktarma.mjs`; kaynağı `ysfdurak.com/sablonlar/ice-aktarma`; kopya elle değişmez). Düzelen: başlığın üstünde virgüllü rapor adı olan dosyada sütunlar bulunamıyordu; "=" ile başlayan iş adı dışa aktarılıp geri alınınca başına ' ekleniyordu. "1.500" eskisi gibi uyarıyla 1,5 okunur. |
| 2026-12-19 | 0.3.1 | Kullanıcı kararı: MCP'de aynı anda en çok 1 ağır hesap (bitiş olasılığı, en riskli işler, senaryo, tahmin güncelleme); hesap sürerken gelen ikinci ağır istek 429 "meşgul" ve `Retry-After: 2` alır. Bunun için simülasyon adımlı oldu (`simuleEtAdim`, `senaryoDeneAdim`: ~50.000 iş-turunda bir olay döngüsüne döner; rastgele sayı sırası aynı, sonuç birebir aynı); hesap sürerken sayfa ve `/healthz` beklemez. Tur × iş bütçesi 1.000.000 kaldı. `tests/kararlar-19.test.ts` |
| 2026-12-17 | 0.3.0 | 19. tarama: geçmişte başlayan projede veri tarihi istenir; süresi yazılmamış biten iş hatadır; biten iş veri tarihinden sonraya taşınmaz; iş silinince zincir korunur ve geri alınır; yinelenen kod öncülleri bozmaz; iki sekme birbirini ezmez; kendi Excel çıktısı ve Windows-1254 CSV okunur; Excel'e "Varsayımlar" sayfası; boş risk hesaba girmez; sabit tohum; telefonda iş kartları; ekran testleri ve haftalık hoyrat testi |
| 2026-11-30 | 0.2.0 | Güncellik Radarı: kaynak kısıtı (iki geçişli seri zamanlama), tatil takvimi, ortak risk; web ayar kartı ve risk etkisi tablosu; MCP proje şemasına `tatiller`, `kaynakKisiti`, `riskler`; 10 yeni test |
| 2026-11-16 | — | Kapsam dokümanı (Claude Docs) |
| 2026-11-28 | 0.1.1 | Excel çıktısında sayı biçimi: tam sayılar binlik ayraçlı (Tur sayısı 10.000), ondalıklar `#,##0.0`; Windows Excel testi |
| 2026-11-27 | 0.1.0 | Kullanıcı gözüyle inceleme: veri tarihi, yöneticiye tek cümle, senaryo düğmesi, Excel türü içerikten, telefon düzeni |
| 2026-11-27 | 0.1.0 | V1: çekirdek (kapsam sayılarıyla doğrulandı), TR/EN web arayüzü, Excel/CSV/Pusula içe aktarma, 6 MCP aracı + MCP App, güvenlik temeli, ortak ölçüm, Docker ve kurulum betiği |

### 4.8 Kötümser tamponu: risk ayarlı kalibrasyon (14 Aralık 2026, Ö-024)

**Kaynak:** Xu ve ark. 2026, *SafeWall* (HPC işlerinde süre önerisi). Fikir: ortalama sapmayla tahmini büyütmek
yerine, **aşılma payını** hedef bir sınırda tutan çarpanı bulmak.

- Her biten işte q = gerçekleşen / kötümser. Hedef aşım payı τ = %10 için önerilen tampon, q'nun %90'lık
  değeridir (en yakın sıra yöntemi). Tampon 1'in altına inmez: yalnız genişletir.
- Kategori tamponu **büzülmeyle**: w = n / (n + κ), κ = 10; tampon = w × kategori + (1 − w) × genel. Eskiden plan
  "kategori başına en az 10 iş" sert eşiğiydi: 9. işte kategori verisi tamamen yok sayılır, 10. işte tamamen
  güvenilirdi. Büzülme bu sıçramayı kaldırır; az verili kategori genel tampona yaslanır.
- **Uygulama kullanıcının kararıdır.** Sonuç ekranında "Kalibre edilmiş tahminle dene" düğmesi bitmemiş işlerin
  kötümser tahminini tamponla çarpıp senaryo olarak çalıştırır (aynı tohum, fark yalnız tampondan); kayıtlı tahmin
  değişmez. MCP `bitis_olasiligi` çıktısında `kotumserTamponu` alanı.
- Neden kötümser, neden olası değil: Monte Carlo'da gecikme riskini kuyruk belirler; olası tahmini büyütmek
  ortalamayı kaydırır ama "kötümseri aşan iş" sorununu çözmez.
- Kod: `src/cekirdek/sapma.ts` (`tamponOnerisi`, `kalibrasyonDegisiklikleri`); test: `tests/cekirdek.test.ts`
  "Ö-024", `tests/e2e/gezinti.py` (Panel örneğinde kutu görünür).


### 4.9 Olasılıklar gerçek işlerde tutuyor mu? (22 Aralık 2026)

Matematik testleri "bu tahminlerle doğru hesaplıyor mu" sorusunu cevaplar; "söylediği %85 gerçekten %85 mi" sorusunu cevaplamaz. Bunu bizim üretmediğimiz veriyle sınadık: **SiP** (bir yazılım şirketinin 10 yıllık iş kaydı; Jones ve Cullum, 2019, github.com/Derek-Jones/SiP_dataset). 3.867 bitmiş işin tahmini ve gerçekleşeni var. Art arda gelen 15'er işten 221 "proje" kuruldu, öncesindeki 40 iş kalibrasyon için verildi.

Gerçekleşen / tahmin: ortanca 1,00; on işten birinde 2,25 katın üstünde.

| Kötümser tahmin nasıl girildi | "%50" dediğimiz tuttu | "%85" tuttu | "%95" tuttu |
|---|---|---|---|
| ±%20 (alışkanlıkla girilen) | %51 | **%57** | %59 |
| ±%20 + kalibrasyon önerisi | %69 | %77 | %79 |
| 0,6–1,8 kat | %60 | %68 | %73 |
| 0,4–2,5 kat (gerçek oynamaya yakın) | %66 | %80 | %84 |
| 0,4–2,5 + kalibrasyon önerisi | %70 | %83 | %86 |

- **Sonuç:** Hesap doğru, girdi dar. Dar aralıkta "%85" neredeyse yazı tura. Kalibrasyon önerisi hatanın büyük bölümünü kapatıyor (57 → 77). Kalan fark işlerin birlikte kaymasından gelir (bağımsız çekiyoruz); ortak risk girmek bunun yoludur.
- **Yapılan:** Kötümser tahminlerin ortancası olasının 1,5 katından azsa ve biten işler bunu haklı çıkarmıyorsa `dar_aralik` uyarısı çıkar (web ve MCP).
- **Mülakat sorusu:** "Aracın %85 diyorsa gerçekten %85 mi?" Girdiye bağlı. Dar aralıkla %57'ye kadar düştüğünü gerçek veride ölçtüm; bu yüzden araç dar aralığı söylüyor ve biten işlerden öğreniyor.

### 4.10 Planı MS Project'te duran kişi (24 Aralık 2026, TOL-02)

- **Sorun:** MS Project'te her işin tek süresi vardır. Dosya "Eksik zorunlu sütun: İyimser, Olası, Kötümser" diye reddediliyordu; `3FS+2 days` bağı da "böyle iş yok" oluyordu.
- **Şimdi:** Süre "olası" sayılır, iyimser %20 kısa, kötümser %50 uzun önerilir; oranı kullanıcı önizlemede değiştirir. Aralık her zaman ekranda söylenir, çünkü uydurulmuş bir varsayımdır. İyimser ya da kötümserden biri dosyada varsa tahmin uydurulmaz, eksik sütun söylenir.
- **Bekleme süresi (lag):** "3 bitince 2 gün bekle" bağı araya sabit 2 günlük bir "Bekleme" işi olarak girer. Hesap motoru değişmedi, kullanıcı beklemeyi listede görüp değiştirebilir.
  - *Alternatif:* bağın üzerine gün yazmak. Daha derli toplu olurdu ama ağ çizimi, Excel şablonu, MCP ve yedek biçiminin hepsi değişirdi.
- **Bağ türleri (27 Aralık 2026'da düzeltildi):** Birlikte başla (SS), birlikte bit (FF), başlayınca bit (SF) ve öne çekme (−1 gün) türüyle hesaba girer; işin `baglar` alanında durur, İşler tablosunda öncül hücresinde `2SS+1` diye görünür ve elle de yazılır. Kısıtlar: FS iş.başlangıç ≥ öncül.bitiş + bekleme; SS iş.başlangıç ≥ öncül.başlangıç + bekleme; FF iş.bitiş ≥ öncül.bitiş + bekleme; SF iş.bitiş ≥ öncül.başlangıç + bekleme. Her turda aynı kısıt uygulanır (`ag.ts` › `onculSiniri`).
  - *Eski hâli ve neden yanlıştı:* Bu bağlar "bitince başlar" sayılıyor, bekleme süresi atılıyordu ve burada "bitiş geç yönde şaşar, erken değil" yazıyordu. Bekleme öncülün süresinden uzunsa termin ERKEN çıkıyordu: `1SS+10 days` 13 yerine 5, `1FF+5 days` 15 yerine 11, `1SF+20 days` 20 yerine 5 gün. Erken çıkan termin en tehlikeli yanlıştır, çünkü söz verilen tarihtir.
  - *Yaklaşık kalanlar (ekranda adıyla yazılır, "erken de çıkabilir" denir):* türü tanınmayan bağ (İngilizce FS/SS/FF/SF dışındaki kısaltma) ve beklemesi okunamayan bağ "bitince başlar" sayılır; yüzde bekleme (`+50%`) öncülün OLASI süresinden bir kez hesaplanır; geçen gün (`+5 edays`) 5/7 oranıyla iş gününe çevrilir.
  - *Motorun bedeli:* 4.10'un ilk hâlinde kaçınılan şey yapıldı: Excel şablonu, MCP şeması (`baglar`), yedek ve kod değiştirme bağ türünü taşıyor. Bağ türü olmayan projede eski, yalın geçiş koşar; sonuçları birebir aynıdır.
- **Özet satırı tuzağı:** "Depo taşınması, 18 gün" altındaki işlerin toplam penceresidir. İş sayılırsa aynı süre iki kez hesaba girer ve %50 uzaması bütün projeyi oynatır. `Summary`, `Outline Level`, WBS numarası ya da ad girintisiyle ayrılır; hiçbiri yoksa ekranda söylenir. Özet satırı ÖNCÜL olarak anılırsa bağ altındaki son işlere geçer: özetin içinde kendisinden önce bitemeyecek bir iş (FS ya da FF bağı, eksi olmayan bekleme) varsa alt iş listeden düşer, yoksa kalır. 28 Aralık 2026'ya kadar her iç bağ yeterli sayılıyordu; "a 10 gün, b 1 gün, b a ile birlikte başlar" fazından sonra gelen 2 günlük iş 12 yerine 10. günde bitiyordu. Bir işin öncülleri böyle 30'u aşarsa araya sıfır süreli "Faz (bitiş)" (başa bağda "Faz (başlangıç)") satırı girer. Dosyada olmayan bu ara satırların (ve "Bekleme" satırlarının) durumunu kullanıcı bilmez; hesap komşularından çıkarır (`ag.ts` › `etkinIsler`): özet ucu, öncüllerinin hepsi bitmişse biter; bekleme, öncülü bitmiş ve sonraki iş başlamışsa biter. Uyarılar ara satırın değil, ardındaki gerçek işin kodunu yazar. 28 Aralık 2026'dan önce iki ucu bitmiş bekleme hesaptan düşüyordu (2 + 7 + 5 = 14 yerine 7 gün). Özet satırının KENDİ öncülü altındaki işlere miras kalır (MS Project kuralı: alt iş, özetin öncülü bitmeden başlayamaz); önizleme kaç bağın kaç işe dağıtıldığını yazar. 27 Aralık 2026'ya kadar bu öncül sessizce düşüyor, alt işler projenin başına kayıyordu: gerçek bir MS Project dosyasında plan 33,89 yerine 28,83 gün çıkıyordu.
- **Süre birimleri:** 1 hafta 5, 1 ay 20 iş günü, 8 saat 1 gün (MS Project'in varsayılan takvimi). `edays` geçen gündür: 7 takvim günü 5 iş günü sayılır.
- **Kod:** `src/cekirdek/ms-project.ts`, `ice-aktar.ts` › `baglariYaz`. Test: `tests/ms-project.test.ts`. `tests/bag-turleri.test.ts` (elle hesaplanmış küçük ağlar), `tests/ara-satir.test.ts` (ara satırların durumu). İlk örnek dosya elle yazılmıştı; 27 Aralık 2026 zor veri turunda gerçek MS Project dosyalarıyla denendi ve yukarıdaki iki hata öyle bulundu.
- **Dikkat:** 4.9'daki ölçüme göre gerçek işler tahminin 2,5 katına kadar uzuyor; +%50 gerçek oynamadan dardır. Geçmiş projen varsa kendi oranını yaz.
