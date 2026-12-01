// Biten işlerde tahmin sapması: gerçekleşen süre en olası tahminin kaç katı?
// V1 yalnızca GÖSTERİR, yeni tahminleri düzeltmez. Düzeltme (kalibrasyon) V2'nin işi ve
// kategori başına en az veri eşiği ister (kapsam dokümanı: "Riskler ve sınırlar").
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
  return { durum: 'dar', metin: `Biten ${s.adet} işin yalnız ${yuzde(s.aralikIcinde)}'i tahmin aralığında kaldı, ${yuzde(s.ustuneTasan)}'i kötümser tahmini aştı. Aralıklar dar girilmiş: gösterilen olasılıklar iyimser. Kötümser tahminleri genişlet ya da "%30 iyimser ekip" senaryosunu dene.` };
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
