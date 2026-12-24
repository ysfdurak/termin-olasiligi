// TOL-01: resmî tatil hesaba girmediyse sonuç bunu söyler; hazır örneklerde tatil dolu gelir. TOL-04: ortak risk MCP'de.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bitisTarihi, dogrula, hataVar, isGunuSay, ornekProjeler, resmiTatiller, resmiTatilEkle, sayilanResmiTatiller } from '../src/cekirdek/index.ts';

test('Resmî tatiller: Diyanet takvimindeki bayramlar dahil, arifeler hariç, tekrarsız ve sıralı', () => {
  const y27 = resmiTatiller(2027);
  for (const g of ['2027-01-01', '2027-03-09', '2027-03-11', '2027-05-16', '2027-05-19', '2027-10-29']) assert.ok(y27.includes(g), g);
  for (const g of ['2027-03-08', '2027-03-12', '2027-05-15', '2027-05-20']) assert.ok(!y27.includes(g), g);
  assert.equal(y27.length, 13, '7 sabit + 3 Ramazan + 4 Kurban, 19 Mayıs ortak'); 
  assert.deepEqual(y27, [...new Set(y27)].sort());
  // Bayramın ilk günleri (vakithesaplama.diyanet.gov.tr dinî günler listeleri, 24 Aralık 2026'da okundu)
  const ilk = { 2026: ['2026-03-20', '2026-05-27'], 2028: ['2028-02-26', '2028-05-05'], 2029: ['2029-02-14', '2029-04-24'], 2030: ['2030-02-04', '2030-04-13'] };
  for (const [y, gunler] of Object.entries(ilk)) for (const g of gunler) assert.ok(resmiTatiller(+y).includes(g), g);
  assert.equal(resmiTatiller(2031).length, 7, 'takvimi girilmemiş yılda yalnız sabit günler');
});

test('Sayılan resmî tatil: hafta içi, aralıkta ve listede olmayan günler (28 Aralık → 19 Şubat örneği)', () => {
  assert.deepEqual(sayilanResmiTatiller('2026-12-28', '2027-02-19', undefined), ['2027-01-01']);
  assert.deepEqual(sayilanResmiTatiller('2026-12-28', '2027-02-19', ['2027-01-01']), []);
  assert.deepEqual(sayilanResmiTatiller('2027-05-10', '2027-05-28', []), ['2027-05-17', '2027-05-18', '2027-05-19'], 'hafta sonuna düşen 16 Mayıs sayılmaz');
  // Eklenince aynı iş günü bir gün geç biter ve uyarı kalmaz; kullanıcının kendi günleri korunur
  const t = resmiTatilEkle('2026-12-28', '2027-02-19', ['2027-02-01']);
  assert.ok(t.includes('2027-02-01'));
  assert.equal(isGunuSay('2026-12-28', '2027-02-19'), 40);
  assert.equal(bitisTarihi('2026-12-28', 40, t), '2027-02-23');
  assert.deepEqual(sayilanResmiTatiller('2026-12-28', '2027-02-23', t), []);
  assert.ok(t.every((g) => g >= '2026-12-28'));
});

test('Hazır örneklerde tatil dolu gelir; plan tarihi de tatile göre', () => {
  for (const bugun of ['2026-12-24', '2027-02-22', '2027-05-03', '2028-04-24']) for (const dil of ['tr', 'en'] as const) for (const p of ornekProjeler(bugun, dil)) {
    assert.equal(hataVar(dogrula(p, bugun)), false);
    assert.deepEqual(sayilanResmiTatiller(p.baslangic, p.planTarihi!, p.tatiller), [], `${bugun} ${p.id}`);
    assert.ok(!p.tatiller!.includes(p.planTarihi!));
  }
});
