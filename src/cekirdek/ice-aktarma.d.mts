// ice-aktarma.mjs türleri. Kaynak: ysfdurak.com/sablonlar/ice-aktarma/ice-aktarma.d.mts (esitle.sh TypeScript projesine birlikte kopyalar)
export type Dil = 'tr' | 'en' | null;
export type HataKodu = 'bos' | 'xlsx' | 'xls' | 'metin-degil' | 'kodlama' | 'bayt-siniri' | 'satir-siniri' | 'baslik-yok' | 'kapanmayan-tirnak' | 'baslik-uyusmuyor';
export interface SayiSonucu { deger: number | null; durum: 'sayi' | 'bos' | 'gecersiz' | 'belirsiz'; adaylar?: [number, number]; yuzde?: boolean; sutundan?: boolean }
export interface Satir { satir: number; hucreler: string[]; kayit?: Record<string, string> }
export interface Atlanan { satir: number; neden: 'bos-satir' | 'ornek' | 'uzun-hucre' | 'alan-fazla' | 'alan-eksik'; sutun?: string; alan?: number; beklenen?: number; hucreler?: string[]; yutulan?: number }
export interface YazmaEngeli { onayGerekir: boolean; satirlar: { satir: number; neden: Atlanan['neden'] | 'dolduruldu' | 'satir-yutmus' | 'kayma-supheli' }[] }
export interface Kapanacaklar { kapanacak: string[]; sayi: number; mevcut: number; oran: number; bosAnahtarlar: number[]; onayGerekir: boolean; kapat: string[] }
export interface AyracAdayi { ayrac: string; genislik: number; uyan: number; govde: number; ust: number; alt: number }
export interface AyracSecimi { ayrac: string; kesin: boolean; diger?: string; ust: number; alt: number; adaylar: AyracAdayi[]; tekSutun?: boolean }
export type Uyari =
  | { kod: 'ayrac-belirsiz'; ayrac: string; diger: string; adaylar: AyracAdayi[] }
  | { kod: 'alan-sayisi'; sayi: number; fazla: number; eksik: number; ilk: number; beklenen: number; veri: number; yutulan?: number }
  | { kod: 'alan-dolduruldu'; sayi: number; ilk: number; beklenen: number; veri: number }
  | { kod: 'onay-gerekir'; sayi: number; beklenen: number; veri: number }
  | { kod: 'baslik-yok-gibi'; satir: number }
  | { kod: 'baslik-iki-katli'; satir: number; ust?: number; alt?: number }
  | { kod: 'kodlama-supheli'; neden: 'tanimsiz-bayt' | 'baska-kod-sayfasi' }
  | { kod: 'ters-bolu-kacis'; sayi: number }
  | { kod: 'kayma-supheli'; sayi: number; ilk: number; beklenen: number; veri: number; satirlar: number[] }
  | { kod: 'cok-satirli-hucre'; sayi: number; ilk: number; satirlar: number[]; yutulan: number; yutulanlar: number[] };
export interface AlanDenetimi { genislik: number; atlananlar: Atlanan[]; doldurulanlar: number[]; onayGerekir: boolean; uyarilar: Uyari[] }
export interface Tablo {
  basliklar: string[]; anahtarlar: string[]; satirlar: Satir[]; atlananlar: Atlanan[]; doldurulanlar: number[]; onayGerekir: boolean; uyarilar: Uyari[];
  ozet: { veri: number; okunan: number; atlanan: number; doldurulan: number; yutulan?: number }; kodlama: string; ayrac: string; baslikSatiri: number; baslikHucreleri: string[];
  eslesme?: Record<string, number>; eksik?: string[]; eslenmeyenler?: string[];
}
export interface Secenekler {
  ayrac?: string; alanlar?: Record<string, string[]> | null; baslikSatiri?: number; enCokSatir?: number; enCokBayt?: number;
  enUzunHucre?: number; ornekDenetimi?: boolean; bosBaslik?: string; baslikVar?: boolean;
}
export const SURUM: string;
export const SINIRLAR: { bayt: number; satir: number; hucre: number };
export const HATA_METINLERI: Record<string, string>;
export const HATA_METINLERI_EN: Record<string, string>;
export function kodMetni(kod: string, dil?: 'tr' | 'en'): string;
export class IceAktarmaHatasi extends Error {
  constructor(kod: HataKodu, ayrinti?: Record<string, number | string>);
  kod: HataKodu; ayrinti: { sinir?: number; bulunan?: number; satir?: number; dosyaSatiri?: number; beklenen?: number; sayi?: number; veri?: number; yon?: 'fazla'; neden?: string };
}
export function metinCoz(baytlar: Uint8Array | ArrayBuffer): { metin: string; kodlama: string };
export function csvAyristir(metin: string, ayrac: string, enCok?: number): string[][];
export function kodlamaSuphesi(baytlar: Uint8Array | ArrayBuffer): 'tanimsiz-bayt' | 'baska-kod-sayfasi' | null;
export function ayracSec(metin: string): AyracSecimi;
export function ayracBul(metin: string): string;
export function satirlariOku(metin: string, secenekler?: { ayrac?: string | null }): { satirlar: string[][]; ayrac: string; uyarilar: Uyari[] };
export function alanSayisiDenetle(satirlar: string[][], baslikIndeksi?: number, ayrac?: string | null, ham?: string[][]): AlanDenetimi;
export function yazmaEngeli(t: { atlananlar?: Atlanan[]; doldurulanlar?: number[]; onayGerekir?: boolean; uyarilar?: Uyari[] }): YazmaEngeli | null;
export function kapanacaklar(mevcutAnahtarlar: Iterable<unknown>, gelenAnahtarlar: Iterable<unknown>, secenekler?: { satirlar?: number[] | null; onaylanan?: Iterable<unknown> | null }): Kapanacaklar;
export function kapanacakMetni(k: Kapanacaklar, dil?: 'tr' | 'en'): string;
export function veriSatiriMi(hucreler: unknown[]): boolean;
export function uyariMetni(uyari: Uyari, dil?: 'tr' | 'en'): string;
export function satirlaraAyir(metin: string, ayrac?: string | null): { satirlar: string[][]; ayrac: string };
export function baslikAnahtari(b: unknown): string;
export function basliklariEsle(basliklar: string[], alanlar: Record<string, string[]>): { eslesme: Record<string, number>; eksik: string[]; eslenmeyenler: string[] };
export function baslikBul(satirlar: string[][], alanlar?: Record<string, string[]> | null): { indeks: number; uyarilar: Uyari[] };
export function baslikSatiriBul(satirlar: string[][], alanlar?: Record<string, string[]> | null): number;
export function sayiCoz(v: unknown, dil?: Dil): SayiSonucu;
export function sayiOku(v: unknown, dil?: Dil): number | null;
export function sutunuCoz(degerler: unknown[], dil?: Dil): SayiSonucu[];
export function ornekSatirMi(hucreler: string[]): boolean;
export function csvHucre(v: unknown, secenek?: { ayrac?: string; dil?: 'tr' | 'en' }): string;
export function csvYaz(satirlar: unknown[][], secenek?: { ayrac?: string; dil?: 'tr' | 'en'; bom?: boolean }): string;
export function tabloOku(girdi: string | Uint8Array | ArrayBuffer, secenekler?: Secenekler): Tablo;
