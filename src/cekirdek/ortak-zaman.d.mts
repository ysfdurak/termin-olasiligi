// zaman.mjs türleri. Kaynak: ysfdurak.com/sablonlar/ortak-cati/zaman.d.mts
export const SURUM: string;
export const GUN_MS: number;
export function trGunu(zaman?: number | Date): string;
export function yerelGun(d?: Date): string;
export function trSaati(zaman?: number | Date): number;
export function trAni(gun: string, saat?: number, dakika?: number): number;
export function trIso(ms: number | null | undefined): string | null;
export function gunGecerli(g: unknown): g is string;
export function gunOku(v: unknown): string | null;
export function gunYaz(gun: string | null | undefined, dil?: 'tr' | 'en'): string;
export function gunEkle(gun: string, n: number): string;
export function gunFarki(a: string, b: string): number;
export function haftaGunu(gun: string): number;
export function ayEkle(gun: string, n: number, hedefGun?: number): string;
export function vardiyaGunu(zaman: number | Date, gunBasi?: string): string;
export function pencerede(t: number, bas: number, bit: number): boolean;
