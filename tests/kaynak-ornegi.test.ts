// Ders kitaplarındaki PERT örneği: Milwaukee Paper (Heizer ve Render, Operations Management; veri ve sonuç açık ders
// notlarından okundu). Veri de sonuç da başkasının: kritik yol A-C-E-G-H, 15 hafta, varyans 3,11, sapma 1,76.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { klasikPert, simuleEt } from '../src/cekirdek/index.ts';
import type { Proje } from '../src/cekirdek/index.ts';

const ISLER: [string, number, number, number, string][] = [
  ['A', 1, 2, 3, ''], ['B', 2, 3, 4, ''], ['C', 1, 2, 3, 'A'], ['D', 2, 4, 6, 'AB'],
  ['E', 1, 4, 7, 'C'], ['F', 1, 2, 9, 'C'], ['G', 3, 4, 11, 'DE'], ['H', 1, 2, 3, 'FG'],
];
const PROJE: Proje = {
  id: 'milwaukee', ad: 'Milwaukee Paper', baslangic: '2026-01-05',
  isler: ISLER.map(([kod, iyimser, olasi, kotumser, o]) => ({ kod, ad: kod, iyimser, olasi, kotumser, onculler: [...o] })),
};
const yakin = (x: number, y: number, tol: number, ad: string) => assert.ok(Math.abs(x - y) <= tol, `${ad}: ${x} beklenen ${y} ± ${tol}`);

test('Ders kitabı örneği: klasik PERT kritik yolu, süresi ve varyansı yayımlananla aynı', () => {
  const k = klasikPert(PROJE);
  assert.deepEqual(k.yol, ['A', 'C', 'E', 'G', 'H']);
  yakin(k.ortalama, 15, 1e-9, 'süre');
  yakin(k.stdSapma ** 2, 3.11, 0.005, 'varyans');
  yakin(k.stdSapma, 1.76, 0.005, 'sapma');
});

test('Ders kitabı örneği: Monte Carlo ayrı yazılmış hesapla aynı (4 milyon tur, numpy)', () => {
  const s = simuleEt(PROJE, { tur: 200000, hedefGun: 16 });
  yakin(s.ortalama, 15.236, 0.02, 'ortalama');
  yakin(s.p85, 17.05, 0.04, '%85');
  yakin(s.hedef!.olasilik, 0.690, 0.005, '16 haftada biter');
  assert.ok(s.p85 > 16.83, 'paralel kollar klasik PERT %85 değerini (16,83) geçer');
});
