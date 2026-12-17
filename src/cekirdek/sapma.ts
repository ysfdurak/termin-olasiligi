// Biten işlerde tahmin sapması: gerçekleşen süre en olası tahminin kaç katı?
// V1 yalnızca gösterir. V2 (14 Aralık 2026, Ö-024) kötümser tahmine bir TAMPON ÖNERİR; uygulamak kullanıcının
// kararıdır ("Kalibre edilmiş tahminle dene" senaryosu, kayıtlı tahminler değişmez).
import { bittiMi } from './ag.ts';
import type { Degisiklik } from './senaryo.ts';
import type { Proje } from './tipler.ts';

export const KALIBRASYON_ESIGI = 10;

export interface SapmaSatiri {
  kategori: string;
  adet: number;
  /** Gerçekleşen / olası oranlarının geometrik ortalaması. 1,30 = %30 uzun sürdü. */
  oran: number;
  /** Kalibrasyon için yeterli veri var mı (V2). */
  yeterli: boolean;
  /**
   * Kalibrasyon göstergesi (denetim GH-034): gerçekleşen sürenin [iyimser, kötümser] aralığına düşen işlerin payı.
   * Üç noktalı tahmin "neredeyse kesin aralık" demektir; iyi kalibre ekipte bu oran %90'ın üstündedir.
   * Altındaysa aralıklar dar girilmiştir ve Monte Carlo olasılıkları olduğundan iyimserdir.
   */
  aralikIcinde: number;
  /** Aralığın üstüne taşan (kötümserden uzun süren) işlerin payı: asıl tehlikeli yön. */
  ustuneTasan: number;
}

/** Kalibrasyon yorumu: az veri, iyi, dar aralık. Sonuç ekranı ve MCP aynı metni kullanır. */
export function kalibrasyonYorumu(s: SapmaSatiri | null): { durum: 'az-veri' | 'iyi' | 'dar'; metin: string } {
  if (!s || s.adet < KALIBRASYON_ESIGI) {
    return { durum: 'az-veri', metin: `Kalibrasyon için en az ${KALIBRASYON_ESIGI} biten iş gerekir${s ? ` (şu an ${s.adet})` : ''}. Olasılıklar tahminlerin doğru olduğu varsayımına dayanır; belirsizlik gösterilenden büyük olabilir.` };
  }
  const yuzde = (x: number) => `%${Math.round(x * 100)}`;
  if (s.aralikIcinde >= 0.8 && s.ustuneTasan <= 0.1) {
    return { durum: 'iyi', metin: `Biten ${s.adet} işin ${yuzde(s.aralikIcinde)}'i tahmin aralığında kaldı; olasılıklar güvenilir görünüyor.` };
  }
  return { durum: 'dar', metin: `Biten ${s.adet} işin yalnız ${yuzde(s.aralikIcinde)}'i tahmin aralığında kaldı, ${yuzde(s.ustuneTasan)}'i kötümser tahmini aştı. Aralıklar dar girilmiş: gösterilen olasılıklar iyimser. Kötümser tahminleri genişlet; ne kadar genişleteceğini kötümser tamponu önerisi söyler.` };
}

export function tahminSapmasi(p: Proje): { toplam: SapmaSatiri | null; kategoriler: SapmaSatiri[] } {
  type Olcum = { r: number; ic: boolean; ust: boolean };
  const gruplar = new Map<string, Olcum[]>();
  const hepsi: Olcum[] = [];
  for (const is of p.isler) {
    if (is.durum !== 'bitti' || typeof is.gerceklesen !== 'number' || !(is.olasi > 0) || !(is.gerceklesen > 0)) continue;
    const o: Olcum = {
      r: Math.log(is.gerceklesen / is.olasi),
      ic: is.gerceklesen >= is.iyimser && is.gerceklesen <= is.kotumser,
      ust: is.gerceklesen > is.kotumser,
    };
    hepsi.push(o);
    const k = (is.kategori || '').trim() || '—';
    gruplar.set(k, [...(gruplar.get(k) || []), o]);
  }
  const satir = (kategori: string, l: Olcum[]): SapmaSatiri => ({
    kategori,
    adet: l.length,
    oran: Math.exp(l.reduce((a, b) => a + b.r, 0) / l.length),
    yeterli: l.length >= KALIBRASYON_ESIGI,
    aralikIcinde: l.filter((x) => x.ic).length / l.length,
    ustuneTasan: l.filter((x) => x.ust).length / l.length,
  });
  return {
    toplam: hepsi.length ? satir('', hepsi) : null,
    kategoriler: [...gruplar].map(([k, l]) => satir(k, l)).sort((a, b) => b.adet - a.adet),
  };
}

// ---------------------------------------------------------------- V2: kötümser tamponu (Ö-024)
// Kaynak: Xu ve ark. 2026, SafeWall (HPC iş süresi önerisi). Fikir: "ortalama sapma" yerine, kötümser tahmini aşan
// işlerin payını hedef bir sınırda (τ) tutacak çarpanı bulmak. Biten işlerde q = gerçekleşen / kötümser; τ = 0,10
// için tampon, q'nun %90'lık değeridir. 1'in altına inmez: tampon yalnız genişletir, aralığı daraltmaz.
// Kategori tamponu sert eşik (10 iş) yerine büzülmeyle: w = n / (n + κ); tampon = w × kategori + (1 − w) × genel.
// Az veride kategori genel tampona yaslanır, veri biriktikçe kendi değerine kayar; 9. işte sıfır, 10. işte tam
// güven sıçraması olmaz.

/** Hedef aşım payı: kötümser tahmini aşan işlerin en fazla payı. */
export const HEDEF_ASMA = 0.1;
/** Büzülme sabiti κ: bu kadar iş birikince kategori ile genel tampon yarı yarıya ağırlık alır. */
export const BUZULME = KALIBRASYON_ESIGI;

export interface TamponSatiri {
  kategori: string;
  adet: number;
  /** Bu grubun kendi verisinden tampon (q'nun (1 − τ) yüzdeliği, en az 1). */
  ham: number;
  /** Önerilen çarpan: kategoride büzülmüş, genelde ham. */
  tampon: number;
  /** Kendi verisinin ağırlığı n / (n + κ); genel satırda 1. */
  agirlik: number;
  /** Bugünkü kötümser tahminleri aşan biten işlerin payı. */
  asanPay: number;
}

const yuzdelik = (l: number[], p: number) => {
  const s = [...l].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
};
const kur2 = (x: number) => Math.round(x * 100) / 100;

/** Biten işlerden kötümser tamponu önerisi. Biten iş yoksa genel null döner. */
export function tamponOnerisi(p: Proje, secenek: { tau?: number; kappa?: number } = {}) {
  const tau = Math.min(0.5, Math.max(0.01, secenek.tau ?? HEDEF_ASMA));
  const kappa = Math.max(0, secenek.kappa ?? BUZULME);
  const gruplar = new Map<string, number[]>();
  const hepsi: number[] = [];
  for (const is of p.isler) {
    if (is.durum !== 'bitti' || typeof is.gerceklesen !== 'number' || !(is.kotumser > 0) || !(is.gerceklesen > 0)) continue;
    const q = is.gerceklesen / is.kotumser;
    hepsi.push(q);
    const k = (is.kategori || '').trim() || '—';
    gruplar.set(k, [...(gruplar.get(k) || []), q]);
  }
  if (!hepsi.length) return { genel: null as TamponSatiri | null, kategoriler: [] as TamponSatiri[], tau, kappa };
  const ham = (l: number[]) => kur2(Math.max(1, yuzdelik(l, 1 - tau)));
  const asan = (l: number[]) => l.filter((q) => q > 1).length / l.length;
  const g = ham(hepsi);
  const genel: TamponSatiri = { kategori: '', adet: hepsi.length, ham: g, tampon: g, agirlik: 1, asanPay: asan(hepsi) };
  const kategoriler = [...gruplar].map(([kategori, l]) => {
    const w = l.length / (l.length + kappa), h = ham(l);
    return { kategori, adet: l.length, ham: h, tampon: kur2(w * h + (1 - w) * g), agirlik: kur2(w), asanPay: asan(l) };
  }).sort((a, b) => b.adet - a.adet);
  return { genel, kategoriler, tau, kappa };
}

/**
 * Önerilen tamponu bitmemiş işlerin kötümser tahminine uygular (senaryo değişiklikleri olarak; kayıt değişmez).
 * Kategorisinin biten işi olmayan iş genel tamponu alır. Tampon 1 ise değişiklik yazılmaz.
 */
export function kalibrasyonDegisiklikleri(p: Proje, oneri = tamponOnerisi(p)): Degisiklik[] {
  if (!oneri.genel) return [];
  const t = new Map(oneri.kategoriler.map((k) => [k.kategori, k.tampon]));
  const out: Degisiklik[] = [];
  for (const is of p.isler) {
    if (bittiMi(is)) continue;
    const c = t.get((is.kategori || '').trim() || '—') ?? oneri.genel.tampon;
    if (!(c > 1)) continue;
    const yeni = Math.max(is.olasi, Math.round(is.kotumser * c * 10) / 10);
    if (yeni !== is.kotumser) out.push({ kod: is.kod, iyimser: is.iyimser, olasi: is.olasi, kotumser: yeni });
  }
  return out;
}
