// MS Project dışa aktarmasını okuma (TOL-02): "5 days" süreleri, "3FS+2 days" bağlantıları, özet satırları.
// MS Project'te her işin tek süresi vardır; üç tahmin ondan önerilir ve kullanıcıya aralığı söylenir (ice-aktar.ts).
import { baslikAnahtari } from './ice-aktarma.mjs';
import { BAG_TURLERI, type BagTuru, type IsBagi } from './tipler.ts';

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
  /** FS (bitince başlar), SS, FF, SF. Tür yazılmamışsa ya da tanınmıyorsa FS. */
  tur: BagTuru;
  /** Bağ türü tanınmadı ya da bekleme süresi okunamadı: "bitince başlar" sayılır, kullanıcıya adıyla söylenir. */
  farkli?: boolean;
  /** Bekleme yaklaşık çevrildi: geçen gün (edays; 7 takvim günü 5 iş günü sayılır) ya da öncülün süresinin yüzdesi. */
  yaklasik?: boolean;
  ham: string;
}

/**
 * Öncül hücresi → bağlar. "A,B" ve "A B" eskisi gibi okunur; "3FS+2 days", "5SS", "7FS-1 day", "4FF+50%" MS Project
 * yazımıdır. Dosyada aynen o kodda bir iş varsa ("3FS" ya da "T-1") kod sayılır, bağ yazımı aranmaz.
 */
export function baglariOku(hucre: string, kodlar: Set<string>): Bag[] {
  const parcalar = hucre.split(hucre.includes(';') ? ';' : ',').map((x) => x.trim()).filter(Boolean);
  return parcalar.flatMap((ham): Bag[] => {
    if (kodlar.has(ham)) return [{ kod: ham, bekleme: 0, tur: 'FS', ham }];
    const m = ham.match(/^([\p{L}\p{N}._-]+?)\s*(\p{Lu}{2})?\s*(?:([+-])\s*(\d+(?:[.,]\d+)?)\s*(%|\p{L}*)\.?\??)?$/u);
    if (m && kodlar.has(m[1]) && (m[2] || m[3])) {
      const isaret = m[3] === '-' ? -1 : 1;
      const yuzde = m[5] === '%' ? isaret * Number(m[4].replace(',', '.')) : undefined;
      const sure = m[3] && yuzde === undefined ? sureOku(`${m[4]} ${m[5]}`) : 0;
      const tanindi = !m[2] || (BAG_TURLERI as readonly string[]).includes(m[2]);
      const bag: Bag = { kod: m[1], bekleme: Number.isFinite(sure) ? isaret * (sure as number) : 0, tur: m[2] && tanindi ? (m[2] as BagTuru) : 'FS', ham };
      if (yuzde !== undefined) bag.yuzde = yuzde;
      if (!tanindi || !Number.isFinite(sure)) bag.farkli = true;
      // "5 edays": geçen (takvim) gün iş gününe 5/7 oranıyla çevrilir; hafta sonuna denk gelişe göre gerçek değer oynar
      if (yuzde !== undefined || (m[3] && Number.isFinite(sure) && /^e/i.test(m[5]) && Number.isFinite(sureOku(`1 ${m[5].slice(1)}`)))) bag.yaklasik = true;
      return [bag];
    }
    return ham.split(/[,;\s]+/).filter(Boolean).map((kod): Bag => ({ kod, bekleme: 0, tur: 'FS', ham: kod }));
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

/**
 * İşe bir bağ ekler. Düz "bitince başlar" bağı yalnız `onculler`e yazılır; türü ya da beklemesi olan bağ `baglar`a da.
 * Aynı öncüle hem düz hem türlü bağ varsa düz olan da kayda geçer (yoksa hesapta kaybolurdu).
 */
export function bagEkle(is: { onculler: string[]; baglar?: IsBagi[] }, kod: string, tur: BagTuru = 'FS', bekleme = 0): void {
  const var_ = is.onculler.includes(kod);
  const kayitli = (is.baglar ?? []).filter((b) => b.oncul === kod);
  const ayni = (b: IsBagi) => b.tur === tur && b.bekleme === bekleme;
  if (tur === 'FS' && bekleme === 0) {
    if (!var_) is.onculler.push(kod);
    else if (kayitli.length && !kayitli.some(ayni)) is.baglar!.push({ oncul: kod, tur, bekleme });
    return;
  }
  if (kayitli.some(ayni)) return;
  if (var_ && !kayitli.length) (is.baglar ??= []).push({ oncul: kod, tur: 'FS', bekleme: 0 });
  if (!var_) is.onculler.push(kod);
  (is.baglar ??= []).push({ oncul: kod, tur, bekleme });
}

/** İşin öncülleri, bağ türüyle: ["A", "B SS+2" yerine "BSS+2", "CFS-1"]. Dışa aktarma ve İşler tablosu bunu yazar; `baglariOku` geri okur. */
export function onculMetni(is: { onculler: string[]; baglar?: IsBagi[] }): string[] {
  return is.onculler.flatMap((kod) => {
    const kayitli = (is.baglar ?? []).filter((b) => b && b.oncul === kod);
    if (!kayitli.length) return [kod];
    return kayitli.map((b) => (b.tur === 'FS' && !b.bekleme ? kod : `${kod}${b.tur}${b.bekleme > 0 ? '+' : ''}${b.bekleme || ''}`));
  });
}

/** İşler tablosuna yazılan öncül metni → öncüller ve bağ türleri ("A, B SS+2, C FS-1"). Yüzde bekleme öncülün olası süresinden hesaplanır. */
export function onculleriOku(metin: string, isler: { kod: string; olasi: number }[]): { onculler: string[]; baglar: IsBagi[] } {
  const is = { onculler: [] as string[], baglar: [] as IsBagi[] };
  for (const b of baglariOku(metin, new Set(isler.map((x) => x.kod)))) {
    const gun = b.yuzde !== undefined ? ((isler.find((x) => x.kod === b.kod)?.olasi || 0) * b.yuzde) / 100 : b.bekleme;
    bagEkle(is, b.kod, b.tur, yuvarla(gun) || 0);
  }
  return is;
}
