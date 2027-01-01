// İş tablosunda ağı bozmadan düzenleme: iş silme ve kod değiştirme. Yeni dizi döner, girdiye dokunmaz.
import { SINIR } from './ag.ts';
import type { Is, Proje, Risk } from './tipler.ts';

const KOD = /^[\p{L}\p{N}._-]{1,20}$/u;

/** Silmenin geri alınması için gereken en az bilgi: silinen iş ve o silmenin değiştirdiği bağlar (projenin eski hâli değil). */
export interface IsKaydi {
  is: Is;
  sira: number;
  /** Öncülleri değişen ardıllar: silmenin eklediği öncüller geri almada çıkarılır. */
  baglar: { kod: string; eklenen: string[] }[];
  /** Silinen işi etkilenenler listesinden çıkaran riskler. */
  riskler: string[];
}

/**
 * İşi siler. Ardılları silinen işin öncüllerine bağlanır: A → B → C'de B silinince C, A'yı bekler.
 * (Bağ yalnızca kaldırılsaydı C ilk günden başlar, termin sessizce kısalırdı.)
 * Aynı kod başka satırda da varsa bağlar o satırındır; yalnız satır silinir.
 */
export function isSil(p: Proje, i: number): { proje: Proje; kayit: IsKaydi } {
  const is = p.isler[i];
  const kayit: IsKaydi = { is, sira: i, baglar: [], riskler: [] };
  const kalan = p.isler.filter((_, j) => j !== i);
  if (!is.kod || kalan.some((x) => x.kod === is.kod)) return { proje: { ...p, isler: kalan }, kayit };
  const isler = kalan.map((x) => {
    if (!x.onculler.includes(is.kod)) return x;
    const diger = x.onculler.filter((o) => o !== is.kod);
    const eklenen = [...new Set(is.onculler)].filter((o) => o !== x.kod && o !== is.kod && !diger.includes(o));
    kayit.baglar.push({ kod: x.kod, eklenen });
    return { ...x, onculler: [...eklenen, ...diger].slice(0, SINIR.oncul) };
  });
  const riskler = p.riskler?.map((r) => {
    if (!r.isler.includes(is.kod)) return r;
    kayit.riskler.push(r.kod);
    return { ...r, isler: r.isler.filter((o) => o !== is.kod) };
  });
  return { proje: { ...p, isler, ...(riskler ? { riskler } : {}) }, kayit };
}

/** Silmeyi projenin ŞİMDİKİ hâline geri alır: aradaki ve öbür sekmedeki değişiklikler durur. */
export function isGeriAl(p: Proje, k: IsKaydi): Proje {
  const { kod } = k.is;
  const var_ = new Set(p.isler.map((x) => x.kod));
  const bag = new Map(k.baglar.map((b) => [b.kod, b.eklenen]));
  const isler = p.isler.map((x) => {
    const eklenen = bag.get(x.kod);
    return eklenen && !x.onculler.includes(kod) ? { ...x, onculler: [kod, ...x.onculler.filter((o) => !eklenen.includes(o))] } : x;
  });
  // Arada silinmiş öncül geri gelmez; işin kendisi gelir
  isler.splice(Math.min(k.sira, isler.length), 0, { ...k.is, onculler: k.is.onculler.filter((o) => var_.has(o)) });
  const riskler = p.riskler?.map((r) => (k.riskler.includes(r.kod) && !r.isler.includes(kod) ? { ...r, isler: [...r.isler, kod] } : r));
  return { ...p, isler, ...(riskler ? { riskler } : {}) };
}

/**
 * Geri almada kurulamayacak bağlar: silinen işin artık listede olmayan öncülleri ve ardılları (öbür sekmede silinmiş ya da kodu
 * değişmiş). Kullanıcıya söylenir; iş öncülsüz dönerse ilk günden başlar ve termin kısalır.
 */
export function geriAlEksik(p: Proje, k: IsKaydi): { oncul: string[]; ardil: string[] } {
  const kodlar = new Set(p.isler.map((x) => x.kod));
  return { oncul: k.is.onculler.filter((o) => !kodlar.has(o)), ardil: k.baglar.map((b) => b.kod).filter((o) => !kodlar.has(o)) };
}

/** Silinen riski projenin şimdiki hâline geri koyar. */
export function riskGeriAl(p: Proje, risk: Risk, sira: number): Proje {
  const riskler = [...(p.riskler ?? [])];
  const var_ = new Set(p.isler.map((x) => x.kod));
  riskler.splice(Math.min(sira, riskler.length), 0, { ...risk, isler: risk.isler.filter((o) => var_.has(o)) });
  return { ...p, riskler };
}

/** Bağ türü kayıtlarındaki öncül kodunu yeniler (kayıt yoksa alan eklenmez). */
const baglarKodu = (is: Is, eski: string, yeni: string): Partial<Is> =>
  is.baglar?.some((b) => b.oncul === eski) ? { baglar: is.baglar.map((b) => (b.oncul === eski ? { ...b, oncul: yeni } : b)) } : {};

/** Silmeden sonra bir işin kodu değiştiyse kayıttaki bağ da yeni kodu göstersin. */
export function kayitKodu(k: IsKaydi, eski: string, yeni: string): IsKaydi {
  const c = (x: string) => (x === eski ? yeni : x);
  return { ...k, is: { ...k.is, onculler: k.is.onculler.map(c), ...baglarKodu(k.is, eski, yeni) }, baglar: k.baglar.map((b) => ({ kod: c(b.kod), eklenen: b.eklenen.map(c) })) };
}

/**
 * Kod değişince öncüllerdeki eski kodu yeniler. Yeni kod boş, geçersiz ya da başka işte varsa null döner: öncüller
 * eski kodu göstermeyi sürdürür ki kod düzeltilince ağ ilk hâline dönsün. Eski kod başka işte duruyorsa öncüller onundur.
 */
export function kodDegistir(isler: Is[], i: number, eski: string): Is[] | null {
  const yeni = isler[i].kod;
  const baska = (k: string) => isler.some((is, j) => j !== i && is.kod === k);
  if (!KOD.test(yeni ?? '') || baska(yeni)) return null;
  if (yeni === eski || baska(eski)) return isler;
  return isler.map((is, j) => (j === i ? is : { ...is, onculler: is.onculler.map((o) => (o === eski ? yeni : o)), ...baglarKodu(is, eski, yeni) }));
}
