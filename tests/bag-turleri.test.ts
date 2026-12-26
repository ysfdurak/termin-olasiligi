// Zor veri turu (27 Aralık 2026, risk-hesap-01 ve risk-hesap-02): özet satırının kendi öncülü ve SS/FF/SF bağları.
// Her ağın termini elle hesaplandı (iş günü); araç bundan ERKEN bir gün veremez.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dogrula } from '../src/cekirdek/ag.ts';
import { kodDegistir } from '../src/cekirdek/duzenle.ts';
import { csvOku, csvYaz, projedenSatirlar, sablonBasliklari, satirlardanProje } from '../src/cekirdek/ice-aktar.ts';
import { onculleriOku, onculMetni } from '../src/cekirdek/ms-project.ts';
import { deterministikPlan, simuleEt } from '../src/cekirdek/simulasyon.ts';
import type { Proje } from '../src/cekirdek/tipler.ts';

const ust = { id: 'x', ad: 'Bağ', baslangic: '2027-01-04' };
const SABIT = { alt: 0, ust: 0 };
/** "ad süre öncül" satırlarından MS Project listesi; kod satır numarasıdır. */
const liste = (...satir: [string, number, string?, number?][]) =>
  'ID,Task Name,Duration,Predecessors,Outline Level\n' + satir.map(([ad, sure, oncul, duzey], i) => `${i + 1},${ad},${sure ? sure + ' days' : ''},"${oncul ?? ''}",${duzey ?? 1}`).join('\n') + '\n';
const aktar = (csv: string, aralik = SABIT) => satirlardanProje(csvOku(csv), ust, aralik);
const termin = (csv: string) => deterministikPlan(aktar(csv).proje).toplam;

test('elle hesaplanan küçük ağlar: seri, paralel, bekleme, SS, FF, SF, öne çekme', () => {
  assert.equal(termin(liste(['A', 2], ['B', 3, '1'])), 5, 'seri: 2 + 3');
  assert.equal(termin(liste(['A', 2], ['B', 3])), 3, 'paralel: en uzunu');
  assert.equal(termin(liste(['A', 2], ['B', 3, '1FS+10 days'])), 15, 'FS+10: 2 + 10 + 3');
  assert.equal(termin(liste(['A', 2], ['B', 3, '1SS+10 days'])), 13, 'SS+10: B, A başladıktan 10 gün sonra başlar: 0 + 10 + 3');
  assert.equal(termin(liste(['A', 2], ['B', 3, '1SS'])), 3, 'SS: birlikte başlar, uzunu 3');
  assert.equal(termin(liste(['A', 2], ['B', 3, '1SS+1 day'])), 4, 'SS+1: 1 + 3');
  assert.equal(termin(liste(['A', 10], ['B', 1, '1FF+5 days'])), 15, 'FF+5: B, A bittikten 5 gün sonra biter: 10 + 5');
  assert.equal(termin(liste(['A', 10], ['B', 1, '1FF'])), 10, 'FF: birlikte biter');
  assert.equal(termin(liste(['A', 2], ['B', 3, '1SF+20 days'])), 20, 'SF+20: B, A başladıktan 20 gün sonra biter');
  assert.equal(termin(liste(['A', 5], ['B', 3, '1FS-1 day'])), 7, 'öne çekme: B, A bitmeden 1 gün önce başlar: 5 - 1 + 3');
  // Zincir: A(2) → B SS+10 (3) → C FS (4): 10 + 3 + 4
  assert.equal(termin(liste(['A', 2], ['B', 3, '1SS+10 days'], ['C', 4, '2'])), 17);
  // FF ardılın başlangıcını da iter: B(1) 14. günde başlar, C onun başlangıcına SS+2 bağlı: 14 + 2 + 1
  assert.equal(termin(liste(['A', 10], ['B', 1, '1FF+5 days'], ['C', 1, '2SS+2 days'])), 17);
});

test('bağ türleri "bitince başlar" sayılmaz: modellenen bağ uyarı listesinde değil, sayısı raporda', () => {
  const r = aktar(liste(['A', 2], ['B', 3, '1SS+10 days'], ['C', 1, '1FF+5 days'], ['D', 1, '1SF+20 days'], ['E', 2, '1FS-1 day']));
  assert.deepEqual(r.farkliBaglar, [], 'doğru hesaplanan bağ "yaklaşık" diye yazılmaz');
  assert.equal(r.tipliBaglar, 4);
  assert.deepEqual(r.proje.isler[1].baglar, [{ oncul: '1', tur: 'SS', bekleme: 10 }]);
  assert.deepEqual(dogrula(r.proje).filter((x) => x.seviye === 'hata'), []);
});

test('yaklaşık alınan bağ adıyla söylenir: yüzde bekleme, geçen gün (edays), tanınmayan tür, okunamayan süre', () => {
  const r = aktar(liste(['A', 4], ['B', 3, '1FS+50%'], ['C', 1, '1SS+5 edays'], ['D', 1, '1XX+2 days'], ['E', 1, '1FS+2 fortnights']));
  assert.deepEqual(r.farkliBaglar, ['2: 1FS+50%', '3: 1SS+5 edays', '4: 1XX+2 days', '5: 1FS+2 fortnights']);
});

test('özet satırının öncülü alt işlerine miras kalır (MS Project kuralı)', () => {
  // Hazırlık 4 gün; "Faz 2" özetinin öncülü Hazırlık; altında Alt A 3 gün, Alt B 2 gün (öncülü Alt A): 4 + 3 + 2
  const seri = liste(['Hazırlık', 4], ['Faz 2', 0, '1'], ['Alt A', 3, '', 2], ['Alt B', 2, '3', 2]);
  assert.equal(termin(seri), 9);
  const r = aktar(seri);
  assert.deepEqual([r.ozetBagi, r.ozetBagiIs], [1, 1], 'kaç özet bağının kaç işe dağıtıldığı raporda');
  assert.deepEqual(r.proje.isler.map((x) => [x.kod, x.onculler]), [['1', []], ['3', ['1']], ['4', ['3']]], 'zincirin devamı zaten bekler, bağ yinelenmez');
  assert.ok(!dogrula(r.proje).some((x) => x.kod === 'kopuk'));
  // Alt işler paralelken ikisi de bekler: 4 + max(3, 2)
  assert.equal(termin(liste(['Hazırlık', 4], ['Faz 2', 0, '1'], ['Alt A', 3, '', 2], ['Alt B', 2, '', 2])), 7);
  // İç içe özet ve beklemeli özet bağı: Faz (öncül 1, +2 gün) > Alt faz > İş: 4 + 2 + 3
  assert.equal(termin(liste(['Hazırlık', 4], ['Faz', 0, '1FS+2 days'], ['Alt faz', 0, '', 2], ['İş', 3, '', 3])), 9);
  // Özetten özete: Faz 2'nin öncülü Faz 1 özeti: 5 + 3
  assert.equal(termin(liste(['Faz 1', 0], ['Kazı', 5, '', 2], ['Faz 2', 0, '1'], ['Kalıp', 3, '', 2])), 8);
  // Özetin SS bağı: alt iş, öncül başladıktan 6 gün sonra başlar: 6 + 3
  assert.equal(termin(liste(['Hazırlık', 4], ['Faz 2', 0, '1SS+6 days'], ['Alt A', 3, '', 2])), 9);
});

test('Monte Carlo aynı kısıtları kullanır: her turda SS/FF sınırı tutar, kritik yol bağı izler', () => {
  const p: Proje = {
    ...ust,
    isler: [
      { kod: 'A', ad: 'A', iyimser: 1, olasi: 2, kotumser: 6, onculler: [] },
      { kod: 'B', ad: 'B', iyimser: 2, olasi: 3, kotumser: 5, onculler: ['A'], baglar: [{ oncul: 'A', tur: 'SS', bekleme: 10 }] },
      { kod: 'C', ad: 'C', iyimser: 1, olasi: 1, kotumser: 2, onculler: ['A'], baglar: [{ oncul: 'A', tur: 'FF', bekleme: 5 }] },
    ],
  };
  const s = simuleEt(p, { tur: 2000 });
  assert.ok(s.enKisa >= 12 - 1e-9, `en kısa tur 10 + 2 = 12 günden kısa olamaz (${s.enKisa})`);
  assert.equal(s.deterministik, 13);
  const t = s.ornekTur;
  assert.ok(t.baslangic.B >= t.baslangic.A + 10 - 1e-9);
  assert.ok(t.bitis.C >= t.bitis.A + 5 - 1e-9);
  assert.deepEqual(s.deterministikYol, ['A', 'B'], 'B, A\'nın başlangıcına bağlı: yol A → B');
  // Sabit süreli ağda olasılık eğrisi tek noktadır: P50 = P85 = elle hesap
  const sabit = simuleEt(aktar(liste(['A', 2], ['B', 3, '1SS+10 days'])).proje, { tur: 200 });
  assert.deepEqual([sabit.p50, sabit.p85], [13, 13]);
  // Kaynak kısıtı açıkken de sınır tutar (aynı sorumlu: B, A bitmeden başlayamaz; SS+10 daha geç)
  const k = simuleEt({ ...p, kaynakKisiti: true, isler: p.isler.map((x) => ({ ...x, sorumlu: 'Ali' })) }, { tur: 500 });
  assert.ok(k.enKisa >= 12 - 1e-9);
  assert.ok(k.ornekTur.baslangic.B >= k.ornekTur.baslangic.A + 10 - 1e-9);
});

test('bağ türü dışa aktarmada, yeniden içe aktarmada, kod değişiminde ve elle yazımda kaybolmaz', () => {
  const r = aktar(liste(['A', 2], ['B', 3, '1SS+10 days'], ['C', 1, '1FF+5 days,2']));
  assert.deepEqual(r.proje.isler.map(onculMetni), [[], ['1SS+10'], ['1FF+5', '2']]);
  const csv = csvYaz(sablonBasliklari('tr'), projedenSatirlar(r.proje, 'tr'), 'tr');
  const geri = satirlardanProje(csvOku(csv), ust);
  assert.equal(deterministikPlan(geri.proje).toplam, deterministikPlan(r.proje).toplam);
  assert.deepEqual(geri.proje.isler.map((x) => x.baglar), r.proje.isler.map((x) => x.baglar));
  const yeni = r.proje.isler.map((x, i) => (i === 0 ? { ...x, kod: 'KAZI' } : x));
  const degisti = kodDegistir(yeni, 0, '1')!;
  assert.deepEqual(degisti[1].baglar, [{ oncul: 'KAZI', tur: 'SS', bekleme: 10 }]);
  // B 13. günde biter (0 + 10 + 3), C ondan sonra 1 gün: 14
  assert.equal(deterministikPlan({ ...r.proje, isler: degisti }).toplam, 14);
  // İşler tablosuna elle yazım: "A SS+2, B" iki bağ; aynı öncüle düz ve türlü bağ birlikte durur
  const isler = [{ kod: 'A', olasi: 4 }, { kod: 'B', olasi: 1 }];
  assert.deepEqual(onculleriOku('A SS+2, B', isler), { onculler: ['A', 'B'], baglar: [{ oncul: 'A', tur: 'SS', bekleme: 2 }] });
  assert.deepEqual(onculleriOku('A, AFF+1', isler), { onculler: ['A'], baglar: [{ oncul: 'A', tur: 'FS', bekleme: 0 }, { oncul: 'A', tur: 'FF', bekleme: 1 }] });
  assert.deepEqual(onculleriOku('A B', isler), { onculler: ['A', 'B'], baglar: [] });
});

test('bağ bilgisi bozuk gelirse hesap çökmez, bağ "bitince başlar" sayılır', () => {
  const p = { ...ust, isler: [{ kod: 'A', ad: 'A', iyimser: 2, olasi: 2, kotumser: 2, onculler: [] }, { kod: 'B', ad: 'B', iyimser: 3, olasi: 3, kotumser: 3, onculler: ['A'], baglar: [{ oncul: 'A', tur: 'ZZ', bekleme: NaN }, null, { oncul: 'yok', tur: 'SS', bekleme: 1 }] }] } as unknown as Proje;
  assert.equal(deterministikPlan(p).toplam, 5);
});
