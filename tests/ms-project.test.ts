// MS Project listesini alma (TOL-02, 24 Aralık 2026): tek süre, bekleme süreli bağ, özet satırı.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dogrula } from '../src/cekirdek/ag.ts';
import { csvOku, satirlardanProje, zorunluEksik } from '../src/cekirdek/ice-aktar.ts';
import { baglariOku, sureOku } from '../src/cekirdek/ms-project.ts';
import { deterministikPlan, simuleEt } from '../src/cekirdek/simulasyon.ts';

const ust = { id: 'x', ad: 'Taşınma', baslangic: '2027-01-04' };
// MS Project > Farklı Kaydet > CSV: ID, özet satırı, "days" süreleri, "3FS+2 days" bağları, % Complete
const MSP = `ID,Task Name,Duration,Start,Finish,Predecessors,Outline Level,% Complete
1,Depo taşınması,18 days,Mon 1/4/27,Wed 1/27/27,,1,0%
2,Raf sökümü,5 days,Mon 1/4/27,Fri 1/8/27,,2,0%
3,Zemin betonu,1 wk,Mon 1/11/27,Fri 1/15/27,2,2,0%
4,Raf montajı,4 days,Wed 1/20/27,Mon 1/25/27,3FS+2 days,2,0%
5,Elektrik,4 hrs,Mon 1/11/27,Mon 1/11/27,2SS+1 day,2,0%
6,Açılış,0 days,Wed 1/27/27,Wed 1/27/27,"4,5",2,0%
7,Eğitim,2 days,Wed 1/27/27,Thu 1/28/27,1,1,0%
`;

test('MS Project CSV: süre "olası" sayılır, iyimser ve kötümser seçilen aralıkla önerilir', () => {
  const r = satirlardanProje(csvOku(MSP), ust);
  assert.deepEqual(r.eksik, []);
  assert.deepEqual(r.aralik, { alt: 20, ust: 50 });
  const is = (k: string) => r.proje.isler.find((x) => x.kod === k)!;
  assert.deepEqual([is('2').iyimser, is('2').olasi, is('2').kotumser], [4, 5, 7.5]);
  assert.equal(is('3').olasi, 5, '1 hafta = 5 iş günü');
  assert.equal(is('5').olasi, 0.5, '4 saat = yarım gün');
  assert.equal(r.dosyaBaslangici, '2027-01-04', 'ABD sıralı tarih gün adıyla da okunur');
  const s = satirlardanProje(csvOku(MSP), ust, { alt: 10, ust: 100 });
  assert.deepEqual([s.proje.isler[0].iyimser, s.proje.isler[0].kotumser], [4.5, 10]);
  assert.deepEqual(satirlardanProje(csvOku(MSP), ust, { alt: NaN, ust: -5 }).aralik, { alt: 0, ust: 0 }, 'bozuk aralık projeyi bozmaz');
});

test('bekleme süresi araya giren sabit iştir; plan MS Project ile aynı günde biter', () => {
  const r = satirlardanProje(csvOku(MSP), ust);
  const bekleme = r.proje.isler.find((x) => x.ad === 'Bekleme: 3 → 4')!;
  assert.deepEqual([bekleme.iyimser, bekleme.kotumser, bekleme.onculler], [2, 2, ['3']]);
  assert.deepEqual(r.proje.isler.find((x) => x.kod === '4')!.onculler, [bekleme.kod]);
  assert.equal(r.beklemeler, 1);
  // 27 Aralık 2026 (risk-hesap-02): SS artık türüyle hesaba girer; "bitince başlar sayıldı" listesinde değildir
  assert.deepEqual([r.farkliBaglar, r.tipliBaglar], [[], 1]);
  assert.deepEqual(r.proje.isler.find((x) => x.kod === '5')!.baglar, [{ oncul: '2', tur: 'SS', bekleme: 1 }]);
  const b = dogrula(r.proje);
  assert.deepEqual(b.filter((x) => x.seviye === 'hata'), []);
  assert.ok(!b.some((x) => x.kod === 'tek_nokta'), 'bekleme ve kilometre taşı için "üç tahmin aynı" uyarısı yok');
  // 5 + 5 + 2 bekleme + 4 + 0 + 2 eğitim = 18
  assert.equal(deterministikPlan(r.proje).toplam, 18);
  assert.ok(simuleEt(r.proje, { tur: 500 }).p85 > 18);
});

test('özet satırı iş sayılmaz; ona verilen bağ altındaki son işlere geçer', () => {
  const r = satirlardanProje(csvOku(MSP), ust);
  assert.equal(r.ozetSatir, 1);
  assert.ok(!r.proje.isler.some((x) => x.kod === '1'));
  assert.deepEqual(r.proje.isler.find((x) => x.kod === '7')!.onculler, ['6'], 'grubun sonu: başka iç işin öncülü olmayan');
  const duzeysiz = MSP.split('\n').map((l) => l.replace(/,(\d),(0%)$/, ',$2').replace('Outline Level,', '')).join('\n');
  assert.equal(satirlardanProje(csvOku(duzeysiz), ust).ozetBilinmiyor, true, 'ayıracak bilgi yoksa söylenir');
});

test('Türkçe başlık ve birim, yüzde ile biten iş, Excel sayısı', () => {
  const r = satirlardanProje(csvOku('Kod;Görev Adı;Süre;Öncüller;Tamamlanma Yüzdesi\nA;Kazı;3 gün;;100%\nB;Kalıp;1,5 gün?;A FS+1 gün;40%\nC;Beton;2 hafta;B;0%\n'), ust);
  assert.deepEqual(r.proje.isler.filter((x) => !x.ad.startsWith('Bekleme')).map((x) => [x.kod, x.olasi, x.durum, x.gerceklesen]), [['A', 3, 'bitti', 3], ['B', 1.5, 'devam', undefined], ['C', 10, 'bekliyor', undefined]]);
  assert.equal(r.beklemeler, 1);
  assert.equal(satirlardanProje([{ 'Task Name': 'X', Duration: 4, '% Complete': 0.5 }], ust).proje.isler[0].durum, 'devam');
});

test('üç tahminli dosya değişmedi: tahminlerden biri eksikse uydurulmaz; bağ yazımı var olan kodu bozmaz', () => {
  assert.deepEqual(zorunluEksik(['İş', 'Süre', 'İyimser']), ['olasi', 'kotumser']);
  const r = satirlardanProje(csvOku('İş kodu;İş adı;İyimser;Olası;Kötümser;Öncüller\nT-1;A;1;2;3;\n3FS;B;1;2;3;T-1\nC;C;1;2;3;T-1 3FS\n'), ust);
  assert.deepEqual(r.proje.isler.map((x) => x.onculler), [[], ['T-1'], ['T-1', '3FS']]);
  assert.equal(r.aralik, undefined);
  assert.deepEqual([r.beklemeler, r.farkliBaglar, r.tipliBaglar, r.ozetBagi], [0, [], 0, 0]);
});

test('süre ve bağ okuma: birimler, geçen gün, yüzde, okunamayan', () => {
  assert.deepEqual(['5 days', '1 day?', '2 wks', '1 mon', '30 mins', '7 edays', '2,5', '', 'yakında'].map(sureOku), [5, 1, 10, 20, 0.06, 5, 2.5, undefined, NaN]);
  const k = new Set(['1', '2', '3']);
  assert.deepEqual(baglariOku('1FS+50%;2FF;3FS-1 day;2XX', k).map((b) => [b.kod, b.bekleme, b.yuzde, b.tur, b.farkli]), [['1', 0, 50, 'FS', undefined], ['2', 0, undefined, 'FF', undefined], ['3', -1, undefined, 'FS', undefined], ['2', 0, undefined, 'FS', true]]);
  assert.deepEqual(baglariOku('9FS+2 days', k).map((b) => b.kod)[0], '9FS+2', 'olmayan öncül sessizce atılmaz, doğrulamada adıyla görünür');
});
