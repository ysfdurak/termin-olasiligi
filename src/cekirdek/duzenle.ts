// İş tablosunda ağı bozmadan düzenleme: iş silme ve kod değiştirme. Yeni dizi döner, girdiye dokunmaz.
import { SINIR } from './ag.ts';
import type { Is } from './tipler.ts';

const KOD = /^[\p{L}\p{N}._-]{1,20}$/u;

/**
 * İşi siler. Ardılları silinen işin öncüllerine bağlanır: A → B → C'de B silinince C, A'yı bekler.
 * (Bağ yalnızca kaldırılsaydı C ilk günden başlar, termin sessizce kısalırdı.)
 */
export function isSil(isler: Is[], i: number): { isler: Is[]; ardillar: string[] } {
  const { kod, onculler } = isler[i];
  const ardillar: string[] = [];
  const yeni = isler
    .filter((_, j) => j !== i)
    .map((is) => {
      if (!is.onculler.includes(kod)) return is;
      ardillar.push(is.kod);
      const liste = is.onculler.flatMap((o) => (o === kod ? onculler : [o])).filter((o) => o !== is.kod && o !== kod);
      return { ...is, onculler: [...new Set(liste)].slice(0, SINIR.oncul) };
    });
  return { isler: yeni, ardillar };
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
  return isler.map((is, j) => (j === i ? is : { ...is, onculler: is.onculler.map((o) => (o === eski ? yeni : o)) }));
}
