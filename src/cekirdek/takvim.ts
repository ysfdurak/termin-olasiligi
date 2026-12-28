// İş günü takvimi: hafta sonu (cumartesi, pazar) ve projenin tatil günleri sayılmaz.
// Tarihler YYYY-MM-DD metnidir ve UTC gece yarısı olarak işlenir; saat dilimi kayması olmaz.
// Tatil listesi isteğe bağlıdır: verilmezse yalnız hafta sonu atlanır (V1 davranışı).

import { kurulumGunu } from './saat-dilimi.mjs';

const GUN = 86400000;

/** Tatil günleri: dizi ya da küme. Biçimi `dogrula` denetler; burada geçersiz öğe yalnızca eşleşmez. */
export type Tatil = readonly string[] | ReadonlySet<string> | undefined;

function kume(t: Tatil): ReadonlySet<string> | null {
  if (!t) return null;
  if (t instanceof Set) return t.size ? t : null;
  const d = t as readonly string[];
  return d.length ? new Set(d) : null;
}

function tarih(t: string): Date {
  return new Date(t + 'T00:00:00Z');
}
function metin(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function haftaIci(d: Date): boolean {
  const g = d.getUTCDay();
  return g !== 0 && g !== 6;
}
function isGunuMu(d: Date, tatil: ReadonlySet<string> | null): boolean {
  return haftaIci(d) && !(tatil && tatil.has(metin(d)));
}

/** Hafta sonuna ya da tatile denk gelen başlangıcı sonraki iş gününe taşır. */
export function ilkIsGunu(t: string, tatiller?: Tatil): string {
  const k = kume(tatiller);
  let d = tarih(t);
  while (!isGunuMu(d, k)) d = new Date(d.getTime() + GUN);
  return metin(d);
}

/**
 * `sure` iş günü süren işin bittiği gün. Başlangıç günü 1. iş günüdür:
 * 1 günlük iş aynı gün, 23,8 günlük iş 24. iş gününde biter.
 */
export function bitisTarihi(baslangic: string, sure: number, tatiller?: Tatil): string {
  const k = kume(tatiller);
  let d = tarih(ilkIsGunu(baslangic, k ?? undefined));
  let kalan = Math.max(1, Math.ceil(sure - 1e-9)) - 1;
  while (kalan > 0) {
    d = new Date(d.getTime() + GUN);
    if (isGunuMu(d, k)) kalan--;
  }
  return metin(d);
}

/** Başlangıçtan hedef tarihe kadar (ikisi dahil) kaç iş günü var. Hedef önceyse 0. */
export function isGunuSay(baslangic: string, hedef: string, tatiller?: Tatil): number {
  const k = kume(tatiller);
  const ilk = ilkIsGunu(baslangic, k ?? undefined);
  let d = tarih(ilk);
  const son = tarih(hedef).getTime();
  let n = 0;
  // Uzun aralıklarda hafta hafta ilerle (yalnız hafta sonu); tatiller sonra düşülür
  while (d.getTime() + 7 * GUN <= son + GUN && haftaIci(d) && d.getUTCDay() === 1) {
    d = new Date(d.getTime() + 7 * GUN);
    n += 5;
  }
  while (d.getTime() <= son) {
    if (haftaIci(d)) n++;
    d = new Date(d.getTime() + GUN);
  }
  if (k) for (const t of k) if (t >= ilk && t <= hedef && haftaIci(tarih(t))) n--;
  return Math.max(0, n);
}

/** Başlangıç ile bitiş arasında (ikisi dahil) gerçekten atlanan tatil: hafta sonuna ve proje dışına düşenler sayılmaz. */
export function atlananTatil(baslangic: string, bitis: string, tatiller?: Tatil): number {
  let n = 0;
  for (const t of kume(tatiller) ?? []) if (t >= baslangic && t <= bitis && haftaIci(tarih(t))) n++;
  return n;
}

/** Tarihten önceki (tarih hariç) iş günü sayısı: veri tarihi 25. iş günüyse 24 gün geçmiştir. */
export function gecenIsGunu(baslangic: string, tarih: string, tatiller?: Tatil): number {
  const onceki = new Date(new Date(tarih + 'T00:00:00Z').getTime() - GUN).toISOString().slice(0, 10);
  return isGunuSay(baslangic, onceki, tatiller);
}

/**
 * Bayramların 1. günü: Diyanet "Dinî günler listesi" (vakithesaplama.diyanet.gov.tr, 24 Aralık 2026'da okundu).
 * Aynı liste Sentetik Veri Atölyesi'nde de var (web/js/takvim.js). Listede olmayan yılda yalnız sabit tatiller bilinir.
 */
const BAYRAM: Record<number, [ramazan: string, kurban: string]> = {
  2026: ['2026-03-20', '2026-05-27'],
  2027: ['2027-03-09', '2027-05-16'],
  2028: ['2028-02-26', '2028-05-05'],
  2029: ['2029-02-14', '2029-04-24'],
  2030: ['2030-02-04', '2030-04-13'],
};
/** 400 tatil sınırına (SINIR.tatil) sığacak en uzun aralık */
const EN_COK_YIL = 40;

const ardisik = (ilk: string, n: number) => Array.from({ length: n }, (_, i) => metin(new Date(tarih(ilk).getTime() + i * GUN)));

/** Türkiye'nin o yılki resmî tatilleri: 7 sabit gün, Ramazan (3 gün) ve Kurban (4 gün) Bayramı. Yarım gün arifeler hariç. */
export function resmiTatiller(yil: number): string[] {
  const sabit = ['01-01', '04-23', '05-01', '05-19', '07-15', '08-30', '10-29'].map((g) => `${yil}-${g}`);
  const b = BAYRAM[yil];
  return [...new Set([...sabit, ...(b ? [...ardisik(b[0], 3), ...ardisik(b[1], 4)] : [])])].sort();
}

function yillar(ilk: string, son: string, ek = 0): number[] {
  const a = Number(ilk.slice(0, 4)), n = Number(son.slice(0, 4)) + ek - a + 1;
  return Array.from({ length: Math.min(EN_COK_YIL, Math.max(1, n || 1)) }, (_, i) => a + i);
}

/** Aralıkta olup projede tatil olarak girilmemiş resmî tatiller: hesap bu günleri iş günü saydı (TOL-01). */
export function sayilanResmiTatiller(baslangic: string, bitis: string, tatiller?: Tatil): string[] {
  const k = kume(tatiller);
  return yillar(baslangic, bitis).flatMap(resmiTatiller).filter((g) => g >= baslangic && g <= bitis && haftaIci(tarih(g)) && !k?.has(g));
}

/** Girilen tatilleri koruyup başlangıçtan bitişin ertesi yılına kadarki resmî tatilleri ekler (bitiş kayınca da yetsin). */
export function resmiTatilEkle(baslangic: string, bitis: string, tatiller?: Tatil): string[] {
  const resmi = yillar(baslangic, bitis, 1).flatMap(resmiTatiller).filter((g) => g >= baslangic);
  return [...new Set([...(kume(tatiller) ?? []), ...resmi])].sort();
}

/** Bugünün tarihi, YYYY-MM-DD: sunucuda kurumun saat dilimi (TERMIN_SAAT_DILIMI, boşsa Türkiye), sayfada kişinin cihazı. */
export function bugun(): string {
  return kurulumGunu();
}
