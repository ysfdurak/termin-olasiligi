// Monte Carlo simülasyonu: her turda her işe PERT dağılımından süre çekilir, ağ hesaplanır.
// Binlerce turun proje süreleri olasılık eğrisini verir.
import { agKur, bittiMi, dogrula, gecis, gecisKaynakli, hataVar, kaynakTamponu, kritikYol, onculSiniri, riskBos } from './ag.ts';
import type { Ag, KaynakTampon } from './ag.ts';
import { metindenTohum, normalUretec, pertCek, pertOrtalama, pertSapma, uretec } from './rastgele.ts';
import { gecenIsGunu, isGunuSay } from './takvim.ts';
import type { IsSonucu, Proje, RiskSonucu, SimSecenek, Sonuc, TekTur } from './tipler.ts';

export const VARSAYILAN_TUR = 10000;
export const EN_COK_TUR = 200000;

/** Normal dağılımın %85 değeri (z). Klasik PERT karşılaştırması için. */
const Z85 = 1.0364333894937898;

/** Sıralı dizide doğrusal aradeğerli yüzdelik (Excel YÜZDEBİRLİK.DAHİL ve numpy varsayılanı ile aynı). */
export function yuzdelik(sirali: Float64Array, p: number): number {
  if (!sirali.length) return NaN;
  const h = (sirali.length - 1) * p;
  const alt = Math.floor(h);
  const ust = Math.min(alt + 1, sirali.length - 1);
  return sirali[alt] + (h - alt) * (sirali[ust] - sirali[alt]);
}

/** Süre ≤ gün olan turların oranı (ikili arama). */
export function olasilik(sirali: Float64Array, gun: number): number {
  let lo = 0;
  let hi = sirali.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sirali[mid] <= gun + 1e-9) lo = mid + 1;
    else hi = mid;
  }
  return sirali.length ? lo / sirali.length : 0;
}

/**
 * Tohum bütün projelerde aynıdır: kimlikten gelseydi projenin kopyası, yedekten dönen hâli ve Claude'daki hâli
 * farklı sayı verir, %85 tarihi bir gün oynardı. (Değer, yöntem örneğinin ilk günden beri kullandığı tohum.)
 */
const ORTAK_TOHUM = metindenTohum('ornek-yontem');

export function tohumBul(s?: SimSecenek): number {
  return s?.tohum !== undefined ? s.tohum >>> 0 : ORTAK_TOHUM;
}

/**
 * Projeyi simüle eder. Hatalı projede Error fırlatır (önce `dogrula` çağrılması beklenir).
 * Aynı proje + aynı tohum = aynı sonuç (web, Worker ve MCP aynı sayıyı gösterir).
 */
export function simuleEt(p: Proje, secenek?: SimSecenek): Sonuc {
  return sonunaKadar(simuleEtAdim(p, secenek));
}

/** Adımlı hesabı tek seferde bitirir (tarayıcı, Worker, testler). */
export function sonunaKadar<T>(g: Generator<void, T>): T {
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}

/**
 * simuleEt'in adımlı hâli: her `adim` turda bir durur (yield). Sunucu adımlar arasında olay döngüsüne döner; hesap sürerken
 * gelen istekler okunur (aynı anda tek ağır hesap sınırı, 19 Aralık 2026). Rastgele sayı sırası aynıdır: sonuç simuleEt'le
 * birebir aynı (web, Worker ve MCP aynı sayıyı gösterir). adim verilmezse hiç durmaz.
 */
export function* simuleEtAdim(p: Proje, secenek?: SimSecenek, adim = Infinity): Generator<void, Sonuc> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const bulgular = dogrula(p);
  if (hataVar(bulgular)) throw new Error('Proje hatalı; önce doğrulama hatalarını düzeltin.');
  const tur = Math.max(100, Math.min(EN_COK_TUR, Math.round(secenek?.tur ?? VARSAYILAN_TUR)));
  const tohum = tohumBul(secenek);
  const gecen = gecenGunBul(p);
  const ag = agKur(p.isler, gecen, !!p.kaynakKisiti, bitenUstBul(p));
  const tampon = kaynakTamponu(ag);
  const hesapla = (s: Float64Array, es: Float64Array, ef: Float64Array, lf: Float64Array, kr: Uint8Array) =>
    tampon ? gecisKaynakli(ag, s, es, ef, lf, kr, tampon) : gecis(ag, s, es, ef, lf, kr);
  const riskler = riskleriDerle(p, ag);
  const rSay = new Float64Array(riskler.length);
  const rToplam = new Float64Array(riskler.length);
  const rGecikme = new Float64Array(riskler.length);
  const oldu = new Uint8Array(riskler.length);
  // Hep (ya da neredeyse hep) gerçekleşen riskte "gerçekleşmediği turlar" yoktur; etki aynı turun o risk çıkarılmış hâliyle bulunur.
  // Her turda sıradaki bir risk denenir: hesap en çok iki katına çıkar, rastgele sayı sırası ve öteki sonuçlar değişmez.
  const surekli = riskler.map((_, q) => q).filter((q) => (1 - riskler[q].olasilik) * tur < 30);
  const gecikme = new Float64Array(riskler.length);
  const farkToplam = new Float64Array(riskler.length);
  const farkSay = new Float64Array(riskler.length);
  const risksiz = new Float64Array(surekli.length ? ag.n : 0);
  const n = ag.n;
  const r = uretec(tohum);
  const z = normalUretec(r);

  const sure = new Float64Array(n);
  const es = new Float64Array(n);
  const ef = new Float64Array(n);
  const lf = new Float64Array(n);
  const kritik = new Uint8Array(n);
  const toplamlar = new Float64Array(tur);
  const kritikSay = new Float64Array(n);
  // Korelasyon için tek geçişte toplamlar (Pearson): Σx, Σx², Σxy; Σy ve Σy² ortak.
  const sx = new Float64Array(n);
  const sxx = new Float64Array(n);
  const sxy = new Float64Array(n);
  let sy = 0;
  let syy = 0;
  let ornekTur: TekTur | null = null;
  // Anahtar kullanıcının iş kodudur: "constructor" gibi bir kod Object'in kendi özelliğine denk gelmesin
  const eklenen: NonNullable<TekTur['eklenen']> = Object.create(null);

  for (let k = 0; k < tur; k++) {
    for (let i = 0; i < n; i++) sure[i] = ag.sabit[i] ? ag.a[i] : pertCek(ag.a[i], ag.m[i], ag.b[i], r, z);
    // Ortak riskler: risk yoksa rastgele sayı çekilmez, sonuçlar risksiz projede birebir aynı kalır.
    for (let q = 0; q < riskler.length; q++) {
      const rk = riskler[q];
      oldu[q] = 0;
      if (r() >= rk.olasilik) continue;
      const g = rk.b - rk.a <= 0 ? rk.a : pertCek(rk.a, rk.m, rk.b, r, z);
      for (const i of rk.isler) sure[i] += g;
      oldu[q] = 1;
      gecikme[q] = g;
      if (k === 0) for (const i of rk.isler) (eklenen[ag.kod[i]] ||= []).push({ risk: rk.kod, gun: g });
      rSay[q]++;
      rGecikme[q] += g;
    }
    const sq = surekli.length ? surekli[k % surekli.length] : -1;
    let t0q = 0;
    if (sq >= 0 && oldu[sq]) {
      risksiz.set(sure);
      for (const i of riskler[sq].isler) risksiz[i] -= gecikme[sq];
      t0q = hesapla(risksiz, es, ef, lf, kritik); // asıl hesap aşağıda aynı dizilerin üstüne yazar
    }
    const t = hesapla(sure, es, ef, lf, kritik);
    if (sq >= 0 && oldu[sq]) {
      farkToplam[sq] += t - t0q;
      farkSay[sq]++;
    }
    toplamlar[k] = t;
    for (let q = 0; q < riskler.length; q++) if (oldu[q]) rToplam[q] += t;
    sy += t;
    syy += t * t;
    for (let i = 0; i < n; i++) {
      kritikSay[i] += kritik[i];
      sx[i] += sure[i];
      sxx[i] += sure[i] * sure[i];
      sxy[i] += sure[i] * t;
    }
    if (k === 0) {
      const yol = kritikYol(ag, ef, kritik, es, tampon);
      const o: TekTur = { sureler: {}, baslangic: {}, bitis: {}, kritikYol: yol.map((i) => ag.kod[i]), toplam: t };
      for (let i = 0; i < n; i++) {
        o.sureler[ag.kod[i]] = ef[i] - es[i];
        o.baslangic[ag.kod[i]] = es[i];
        o.bitis[ag.kod[i]] = ef[i];
      }
      if (Object.keys(eklenen).length) o.eklenen = { ...eklenen };
      if (tampon) {
        o.bekledigi = {};
        for (let i = 0; i < n; i++) {
          const once = tampon.onceki[i];
          const oncekiler = ag.tipli ? onculSiniri(ag, i, ef[i] - es[i], es, ef) : Math.max(ag.basAlt[i], ...ag.oncul[i].map((x) => ef[x]));
          if (once >= 0 && ef[once] > oncekiler + 1e-9) o.bekledigi[ag.kod[i]] = ag.kod[once];
        }
      }
      ornekTur = o;
    }
    if ((k + 1) % adim === 0 && k + 1 < tur) yield;
  }

  const sirali = toplamlar.slice().sort();
  const ortalama = sy / tur;
  const varY = syy / tur - ortalama * ortalama;
  const isler = p.isler.map((is, i) => {
    const mx = sx[i] / tur;
    const varX = sxx[i] / tur - mx * mx;
    const kov = sxy[i] / tur - mx * ortalama;
    const duyarlilik = ag.sabit[i] || varX <= 1e-12 || varY <= 1e-12 ? 0 : kov / Math.sqrt(varX * varY);
    return { kod: is.kod, ad: is.ad, kritiklik: kritikSay[i] / tur, duyarlilik, ortalama: mx, sabit: !!ag.sabit[i] };
  });

  const det = deterministikPlan(p);
  const sonuc: Sonuc = {
    tur,
    tohum,
    ortalama,
    stdSapma: Math.sqrt(Math.max(0, varY)),
    enKisa: sirali[0],
    enUzun: sirali[tur - 1],
    p50: yuzdelik(sirali, 0.5),
    p85: yuzdelik(sirali, 0.85),
    p95: yuzdelik(sirali, 0.95),
    deterministik: det.toplam,
    deterministikYol: det.yol,
    pert: klasikPert(p),
    isler,
    egri: egriCikar(sirali),
    histogram: histogramCikar(sirali),
    ornekTur: ornekTur as TekTur,
    sureMs: 0,
  };
  if (p.planTarihi) {
    const gun = isGunuSay(p.baslangic, p.planTarihi, p.tatiller);
    sonuc.plan = { gun, olasilik: olasilik(sirali, gun) };
  }
  if (gecen > 0) sonuc.gecenGun = gecen;
  if (tampon) sonuc.kaynakKisiti = true;
  if (riskler.length) {
    sonuc.riskler = riskler.map((rk, q): RiskSonucu => {
      const c = rSay[q];
      const etki = farkSay[q] > 0 ? farkToplam[q] / farkSay[q] : c > 0 && c < tur ? rToplam[q] / c - (sy - rToplam[q]) / (tur - c) : 0;
      return { kod: rk.kod, ad: rk.ad, gerceklesme: c / tur, etki, ortalamaGecikme: c > 0 ? rGecikme[q] / c : 0 };
    });
  }
  if (secenek?.hedefGun !== undefined) sonuc.hedef = { gun: secenek.hedefGun, olasilik: olasilik(sirali, secenek.hedefGun) };
  sonuc.sureMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  return sonuc;
}

const puan = (x: IsSonucu) => Math.max(0, x.duyarlilik) * x.kritiklik;

/**
 * Yönetici cümlesindeki "termini en çok … oynatıyor". Hiçbir işin etkisi yoksa (oynaklık riskten geliyorsa) en etkili
 * risk, o da yoksa null: termini oynatmayan bir iş adıyla anılmaz.
 */
export function enOynatan(s: Sonuc): { kod: string; ad: string } | null {
  if (!(s.stdSapma > 1e-9)) return null;
  const is = riskSirasi(s.isler).find((x) => !x.sabit);
  if (is && puan(is) >= 0.05) return is;
  const etki = (r: RiskSonucu) => r.etki * r.gerceklesme;
  const r = [...(s.riskler ?? [])].sort((x, y) => etki(y) - etki(x))[0];
  return r && etki(r) > 0.05 ? r : null;
}

/**
 * Termini en çok oynatandan en aza: duyarlılık × kritiklik. Yalnız duyarlılıkla sıralanırsa hiç kritik olmayan bir iş,
 * başka bir işle paylaştığı ortak risk yüzünden (korelasyon ondan gelir) üste çıkar.
 */
export function riskSirasi(isler: IsSonucu[]): IsSonucu[] {
  return [...isler].sort((a, b) => puan(b) - puan(a) || b.kritiklik - a.kritiklik || b.duyarlilik - a.duyarlilik);
}

/** Veri tarihine kadar (hariç) geçen iş günü; veri tarihi yoksa 0. */
export function gecenGunBul(p: Proje): number {
  return p.durumTarihi ? gecenIsGunu(p.baslangic, p.durumTarihi, p.tatiller) : 0;
}

/** Veri tarihi dahil geçen iş günü: biten iş bundan sonra bitmiş olamaz. */
function bitenUstBul(p: Proje): number {
  return p.durumTarihi ? isGunuSay(p.baslangic, p.durumTarihi, p.tatiller) : Infinity;
}

interface DerliRisk {
  kod: string;
  ad: string;
  olasilik: number;
  a: number;
  m: number;
  b: number;
  /** Etkilenen, henüz bitmemiş işlerin indeksleri. */
  isler: number[];
}

/** Riskleri dizine çevirir. Biten işler etkilenmez (gecikme olduysa gerçekleşen süreye zaten girmiştir). */
function riskleriDerle(p: Proje, ag: Ag): DerliRisk[] {
  if (!Array.isArray(p.riskler) || !p.riskler.length) return [];
  const indeks = new Map(ag.kod.map((k, i) => [k, i]));
  return p.riskler.filter((rk) => !riskBos(rk)).map((rk) => ({
    kod: rk.kod,
    ad: rk.ad || rk.kod,
    olasilik: rk.olasilik,
    a: rk.iyimser,
    m: rk.olasi,
    b: rk.kotumser,
    isler: [...new Set(rk.isler)].map((k) => indeks.get(k)!).filter((i) => i !== undefined && !bittiMi(p.isler[i])),
  }));
}

/**
 * Sabit sürelerle ağ hesabı. `sec` her işin üç noktasından birini seçer.
 * `kaynakli` false ise kaynak kısıtı yok sayılır (klasik PERT karşılaştırması bilerek kısıtsızdır).
 * Ortak riskler burada yoktur: klasik plan riskleri hesaba katmaz.
 */
function sabitHesap(p: Proje, sec: (a: number, m: number, b: number) => number, kaynakli = true) {
  const ag = agKur(p.isler, gecenGunBul(p), kaynakli && !!p.kaynakKisiti, bitenUstBul(p));
  const tampon: KaynakTampon | null = kaynakTamponu(ag);
  const sure = new Float64Array(ag.n);
  for (let i = 0; i < ag.n; i++) sure[i] = sec(ag.a[i], ag.m[i], ag.b[i]);
  const es = new Float64Array(ag.n);
  const ef = new Float64Array(ag.n);
  const lf = new Float64Array(ag.n);
  const kr = new Uint8Array(ag.n);
  const toplam = tampon ? gecisKaynakli(ag, sure, es, ef, lf, kr, tampon) : gecis(ag, sure, es, ef, lf, kr);
  const yol = kritikYol(ag, ef, kr, es, tampon);
  return { ag, toplam, yol: yol.map((i) => ag.kod[i]), yolIndeks: yol };
}

/** En olası değerlerle yapılan klasik plan: "planda X gün yazıyor". */
export function deterministikPlan(p: Proje): { toplam: number; yol: string[] } {
  const h = sabitHesap(p, (_a, m) => m);
  return { toplam: h.toplam, yol: h.yol };
}

/**
 * Klasik PERT: ortalamalarla bulunan tek kritik yolun ortalamaları toplanır,
 * varyansları toplanır, normal dağılım varsayılır. Paralel kolları yok sayar (birleşme yanlılığı).
 */
export function klasikPert(p: Proje): { ortalama: number; stdSapma: number; p85: number; yol: string[] } {
  const h = sabitHesap(p, (a, m, b) => pertOrtalama(a, m, b), false);
  let v = 0;
  for (const i of h.yolIndeks) v += pertSapma(h.ag.a[i], h.ag.b[i]) ** 2;
  const s = Math.sqrt(v);
  return { ortalama: h.toplam, stdSapma: s, p85: h.toplam + Z85 * s, yol: h.yol };
}

/** Birikimli eğri: yüzde 0–100 arası 101 nokta (grafik için yeterince düzgün, aktarması küçük). */
function egriCikar(sirali: Float64Array): [number, number][] {
  const e: [number, number][] = [];
  for (let k = 0; k <= 100; k++) e.push([yuzdelik(sirali, k / 100), k / 100]);
  return e;
}

/** Yaklaşık 30 kutulu histogram; kutu genişliği 0,25 / 0,5 / 1 / 2 / 5 … gibi okunur bir sayıya yuvarlanır. */
function histogramCikar(sirali: Float64Array): [number, number, number][] {
  const lo = sirali[0];
  const hi = sirali[sirali.length - 1];
  if (hi - lo < 1e-9) return [[lo, lo + 1, sirali.length]];
  const ham = (hi - lo) / 30;
  const us = 10 ** Math.floor(Math.log10(ham));
  const genislik = [1, 2, 2.5, 5, 10].map((x) => x * us).find((x) => x >= ham) || ham;
  const bas = Math.floor(lo / genislik) * genislik;
  const kutu = Math.max(1, Math.ceil((hi - bas) / genislik + 1e-9));
  const say = new Array(kutu).fill(0);
  for (const x of sirali) say[Math.min(kutu - 1, Math.floor((x - bas) / genislik))]++;
  return say.map((c, i) => [bas + i * genislik, bas + (i + 1) * genislik, c]);
}
