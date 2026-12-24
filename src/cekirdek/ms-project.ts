// MS Project dışa aktarmasını okuma (TOL-02): "5 days" süreleri, "3FS+2 days" bağlantıları, özet satırları.
// MS Project'te her işin tek süresi vardır; üç tahmin ondan önerilir ve kullanıcıya aralığı söylenir (ice-aktar.ts).
import { baslikAnahtari } from './ice-aktarma.mjs';

/** Tek süreden üç tahmin: yüzde kaç kısa, yüzde kaç uzun. Kullanıcı değiştirir; varsayılan başlangıç önerisidir. */
export interface TahminAraligi {
  alt: number;
  ust: number;
}
export const VARSAYILAN_ARALIK: TahminAraligi = { alt: 20, ust: 50 };
export const ARALIK_SINIRI = { alt: 90, ust: 400 } as const;

/** MS Project'in varsayılan takvimi: günde 8 saat, haftada 5 gün, ayda 20 gün. */
const BIRIM: [RegExp, number][] = [
  [/^(m|mins?|minutes?|dk|dakika)$/, 1 / 480],
  [/^(h|hrs?|hours?|sa|saat)$/, 1 / 8],
  [/^(d|dys?|days?|g|gun)$/, 1],
  [/^(w|wks?|weeks?|hf|hft|hafta)$/, 5],
  [/^(mos?|mons?|months?|ay)$/, 20],
];
const yuvarla = (x: number) => Math.round(x * 100) / 100;

/** "5 days", "1 wk", "4 hrs", "3 gün?", "2,5" → iş günü. "e" ön eki geçen (takvim) süredir: 7 takvim günü = 5 iş günü. Okunamazsa NaN. */
export function sureOku(v: unknown): number | undefined {
  if (v === null || v === undefined) return undefined;
  if (typeof v === 'number') return v;
  const s = String(v).trim();
  if (!s) return undefined;
  const m = s.match(/^(\d+(?:[.,]\d+)?)\s*(\p{L}*)\.?\s*\??$/u);
  if (!m) return NaN;
  const sayi = Number(m[1].replace(',', '.'));
  const birim = baslikAnahtari(m[2]);
  if (!birim) return sayi;
  const kat = BIRIM.find(([re]) => re.test(birim));
  if (kat) return yuvarla(sayi * kat[1]);
  const gecen = birim.startsWith('e') && BIRIM.find(([re]) => re.test(birim.slice(1)));
  // Geçen sürede gün 24 saat, hafta 7 gündür: önce takvim gününe, sonra iş gününe çevrilir.
  if (gecen) return yuvarla(sayi * ({ [1 / 480]: 1 / 1440, [1 / 8]: 1 / 24, 5: 7, 20: 30 }[gecen[1]] ?? 1) * (5 / 7));
  return NaN;
}

export interface Bag {
  kod: string;
  /** İş günü; öncülün süresinin yüzdesiyse `yuzde`. */
  bekleme: number;
  yuzde?: number;
  /** Bağ türü okunamadı ya da "bitince başlar" değil: olduğu gibi kullanıcıya gösterilir. */
  farkli?: boolean;
  ham: string;
}

/**
 * Öncül hücresi → bağlar. "A,B" ve "A B" eskisi gibi okunur; "3FS+2 days", "5SS", "7FS-1 day", "4FF+50%" MS Project
 * yazımıdır. Dosyada aynen o kodda bir iş varsa ("3FS" ya da "T-1") kod sayılır, bağ yazımı aranmaz.
 */
export function baglariOku(hucre: string, kodlar: Set<string>): Bag[] {
  const parcalar = hucre.split(hucre.includes(';') ? ';' : ',').map((x) => x.trim()).filter(Boolean);
  return parcalar.flatMap((ham): Bag[] => {
    if (kodlar.has(ham)) return [{ kod: ham, bekleme: 0, ham }];
    const m = ham.match(/^([\p{L}\p{N}._-]+?)\s*(\p{Lu}{2})?\s*(?:([+-])\s*(\d+(?:[.,]\d+)?)\s*(%|\p{L}*)\.?\??)?$/u);
    if (m && kodlar.has(m[1]) && (m[2] || m[3])) {
      const isaret = m[3] === '-' ? -1 : 1;
      const yuzde = m[5] === '%' ? isaret * Number(m[4].replace(',', '.')) : undefined;
      const sure = m[3] && yuzde === undefined ? sureOku(`${m[4]} ${m[5]}`) : 0;
      const bag: Bag = { kod: m[1], bekleme: Number.isFinite(sure) ? isaret * (sure as number) : 0, ham };
      if (yuzde !== undefined) bag.yuzde = yuzde;
      if ((m[2] && m[2] !== 'FS') || !Number.isFinite(sure)) bag.farkli = true;
      return [bag];
    }
    return ham.split(/[,;\s]+/).filter(Boolean).map((kod) => ({ kod, bekleme: 0, ham: kod }));
  });
}

/**
 * Özet satırları: alt işleri olan başlık. Süresi alt işlerinin toplam penceresidir; iş sayılırsa aynı süre iki kez hesaba girer.
 * Sırayla bakılır: "Summary" sütunu, düzey ("Outline Level"), WBS / anahat numarası, iş adının başındaki girinti.
 * Dönen `ust[i]`: satırın bağlı olduğu özet satırının sırası (yoksa -1). Hiçbir ipucu yoksa null.
 */
export function ozetBul(satirlar: { ozet?: unknown; duzey?: unknown; wbs?: unknown; ad: string }[]): { ozet: boolean[]; ust: number[] } | null {
  const evet = (v: unknown) => /^(yes|evet|true|1|x|dogru)$/.test(baslikAnahtari(String(v ?? '')));
  const girinti = (s: string) => /^[\s\u00a0]*/.exec(s)![0].length;
  let duzey: number[] | null = null;
  if (satirlar.some((s) => Number(s.duzey) > 0)) duzey = satirlar.map((s) => Number(s.duzey) || 1);
  else if (satirlar.some((s) => /^\d+(\.\d+)+$/.test(String(s.wbs ?? '').trim()))) duzey = satirlar.map((s) => String(s.wbs ?? '').trim().split('.').length);
  else if (satirlar.some((s) => girinti(s.ad) > 0)) duzey = satirlar.map((s) => girinti(s.ad));
  const bayrak = satirlar.some((s) => evet(s.ozet)) ? satirlar.map((s) => evet(s.ozet)) : null;
  if (!duzey && !bayrak) return null;
  const ust = satirlar.map(() => -1);
  if (duzey) {
    const yigin: number[] = [];
    duzey.forEach((d, i) => {
      while (yigin.length && duzey![yigin[yigin.length - 1]] >= d) yigin.pop();
      ust[i] = yigin.length ? yigin[yigin.length - 1] : -1;
      yigin.push(i);
    });
  }
  const ozet = bayrak ?? satirlar.map((_s, i) => ust.includes(i));
  return { ozet, ust };
}

/** "Mon 1/4/27", "Pzt 04.01.27" → gün adı atılır, iki haneli yıl dört haneye çıkar; gerisini tarihOku okur. */
export function gunAdiAt(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  return v.trim().replace(/^\p{L}+\.?,?\s+(?=\d)/u, '').replace(/^(\d{1,2}[./]\d{1,2}[./])(\d{2})(?=\D|$)/, '$120$2');
}
