// saat-dilimi.mjs türleri. Kaynak: ysfdurak.com/sablonlar/ortak-cati/saat-dilimi.d.mts
export const SURUM: string;
export const VARSAYILAN: string;
export function saatDilimiKur(ad?: string | null): boolean;
export function saatDilimi(): string;
export function saatFarki(zaman?: number | Date): number;
export function kurulumGunu(zaman?: number | Date): string;
export function kurulumSaati(zaman?: number | Date): number;
export function kurulumYerel(zaman?: number | Date): string;
export function kurulumAni(yerel: string | null | undefined): number;
export function gunAraligi(gun: string): readonly [number, number];
export function gunSonu(gun: string): number;
