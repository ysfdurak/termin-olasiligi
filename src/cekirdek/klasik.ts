// "Klasik PERT %85" ile Monte Carlo %85 arasındaki farkın bu projedeki nedeni. Metin değil kod döner.
// Klasik PERT tek bir yola bakar; riski ve kaynak kısıtını hiç görmez, sonucu normal dağılıma oturtur.
import { riskBos } from './ag.ts';
import type { Proje, Sonuc } from './tipler.ts';

export interface KlasikFark {
  /** yakin: fark 0,5 günden ya da %2'den az; iyimser: klasik hesap daha erken; kotumser: daha geç. */
  durum: 'yakin' | 'iyimser' | 'kotumser';
  fark: number;
  /** Klasik hesabın görmediği, bu projede var olan etkenler. Hiçbiri yoksa fark dağılım varsayımındandır. */
  nedenler: ('risk' | 'kisit' | 'paralel' | 'dagilim')[];
}

export function klasikFark(p: Proje, s: Sonuc): KlasikFark {
  const fark = s.p85 - s.pert.p85;
  const nedenler: KlasikFark['nedenler'] = [];
  if (p.riskler?.some((r) => !riskBos(r) && r.olasilik > 0)) nedenler.push('risk');
  if (s.kaynakKisiti) nedenler.push('kisit');
  // Paralel kol ancak bazı turlarda belirleyici olduysa etkilidir: hep ya da hiç kritik olan iş farka katkı yapmaz.
  if (s.isler.some((x) => !x.sabit && x.kritiklik > 0.02 && x.kritiklik < 0.98)) nedenler.push('paralel');
  const kucuk = Math.abs(fark) < Math.max(0.5, 0.02 * s.p85);
  if (kucuk) return { durum: 'yakin', fark, nedenler };
  if (fark < 0 || !nedenler.length) return { durum: fark < 0 ? 'kotumser' : 'iyimser', fark, nedenler: ['dagilim'] };
  return { durum: 'iyimser', fark, nedenler };
}
