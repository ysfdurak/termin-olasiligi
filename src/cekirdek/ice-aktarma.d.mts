// ice-aktarma.mjs türleri. Kaynak: ysfdurak.com/sablonlar/ice-aktarma/ice-aktarma.d.mts (esitle.sh TypeScript projesine birlikte kopyalar)
export type Dil = 'tr' | 'en' | null;
export type HataKodu = 'bos' | 'xlsx' | 'xls' | 'metin-degil' | 'kodlama' | 'bayt-siniri' | 'satir-siniri' | 'baslik-yok';
export interface SayiSonucu { deger: number | null; durum: 'sayi' | 'bos' | 'gecersiz' | 'belirsiz'; adaylar?: [number, number]; yuzde?: boolean; sutundan?: boolean }
export interface Satir { satir: number; hucreler: string[]; kayit?: Record<string, string> }
export interface Atlanan { satir: number; neden: 'bos-satir' | 'ornek' | 'uzun-hucre'; sutun?: string }
export interface Tablo {
  basliklar: string[]; anahtarlar: string[]; satirlar: Satir[]; atlananlar: Atlanan[]; kodlama: string; ayrac: string; baslikSatiri: number;
  eslesme?: Record<string, number>; eksik?: string[]; eslenmeyenler?: string[];
}
export interface Secenekler {
  ayrac?: string; alanlar?: Record<string, string[]> | null; baslikSatiri?: number; enCokSatir?: number; enCokBayt?: number;
  enUzunHucre?: number; ornekDenetimi?: boolean; bosBaslik?: string;
}
export const SURUM: string;
export const SINIRLAR: { bayt: number; satir: number; hucre: number };
export const HATA_METINLERI: Record<string, string>;
export class IceAktarmaHatasi extends Error {
  constructor(kod: HataKodu, ayrinti?: { sinir?: number; bulunan?: number });
  kod: HataKodu; ayrinti: { sinir?: number; bulunan?: number };
}
export function metinCoz(baytlar: Uint8Array | ArrayBuffer): { metin: string; kodlama: string };
export function csvAyristir(metin: string, ayrac: string, enCok?: number): string[][];
export function ayracBul(metin: string): string;
export function satirlaraAyir(metin: string, ayrac?: string | null): { satirlar: string[][]; ayrac: string };
export function baslikAnahtari(b: unknown): string;
export function basliklariEsle(basliklar: string[], alanlar: Record<string, string[]>): { eslesme: Record<string, number>; eksik: string[]; eslenmeyenler: string[] };
export function baslikSatiriBul(satirlar: string[][], alanlar?: Record<string, string[]> | null): number;
export function sayiCoz(v: unknown, dil?: Dil): SayiSonucu;
export function sayiOku(v: unknown, dil?: Dil): number | null;
export function sutunuCoz(degerler: unknown[], dil?: Dil): SayiSonucu[];
export function ornekSatirMi(hucreler: string[]): boolean;
export function csvHucre(v: unknown, secenek?: { ayrac?: string; dil?: 'tr' | 'en' }): string;
export function csvYaz(satirlar: unknown[][], secenek?: { ayrac?: string; dil?: 'tr' | 'en'; bom?: boolean }): string;
export function tabloOku(girdi: string | Uint8Array | ArrayBuffer, secenekler?: Secenekler): Tablo;
