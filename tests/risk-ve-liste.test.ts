// Hep gerçekleşen riskin etkisi, yinelenen başlık ve listenin altındaki TOPLAM satırı (1 Ocak 2027).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basliklariAyir, csvOku, satirlardanProje } from '../src/cekirdek/ice-aktar.ts';
import { enOynatan, simuleEt } from '../src/cekirdek/simulasyon.ts';
import type { Is, Proje, Risk } from '../src/cekirdek/tipler.ts';

const is = (kod: string, a: number, m: number, b: number, onculler: string[] = []): Is => ({ kod, ad: kod, iyimser: a, olasi: m, kotumser: b, onculler });
const risk = (kod: string, olasilik: number, gun: number, isler: string[]): Risk => ({ kod, ad: kod, olasilik, iyimser: gun, olasi: gun, kotumser: gun, isler });
const proje = (isler: Is[], riskler?: Risk[], ek: Partial<Proje> = {}): Proje => ({ id: 'x', ad: 'x', baslangic: '2026-12-01', isler, ...(riskler ? { riskler } : {}), ...ek });

test('olasılığı %100 olan risk tek işte eklediği gün kadar kaydırır', () => {
  const r = simuleEt(proje([is('A', 2, 5, 14)], [risk('R', 1, 4, ['A'])])).riskler![0];
  assert.equal(r.gerceklesme, 1);
  assert.ok(Math.abs(r.etki - 4) < 1e-9, String(r.etki));
});

test('paralel yolda etki, riskli ve risksiz iki ayrı hesabın farkıdır (program dışı denetim)', () => {
  // A (riskli) ve B aynı anda başlar, C ikisini bekler: 6 günün bir kısmını B'nin boşluğu yutar
  const isler = () => [is('A', 2, 5, 14), is('B', 4, 9, 16), is('C', 1, 2, 3, ['A', 'B'])];
  for (const ek of [{}, { kaynakKisiti: true }]) {
    const p = proje(isler(), [risk('R', 1, 6, ['A'])], ek);
    if (ek.kaynakKisiti) p.isler.forEach((x) => { if (x.kod !== 'C') x.sorumlu = 'Ayşe'; });
    const risksiz = { ...p, riskler: undefined };
    const fark = simuleEt(p, { tur: 60000 }).ortalama - simuleEt(risksiz as Proje, { tur: 60000, tohum: 99 }).ortalama;
    const etki = simuleEt(p).riskler![0].etki;
    assert.ok(Math.abs(etki - fark) < 0.15, `etki ${etki}, iki hesabın farkı ${fark}`);
    assert.ok(ek.kaynakKisiti ? Math.abs(etki - 6) < 1e-9 : etki > 1 && etki < 5.5);
  }
});

test('birden çok kesin risk: etkiler ayrı ayrı doğru, en etkilisi önce, öteki sonuçlar değişmez', () => {
  const s = simuleEt(proje([is('A', 5, 5, 5), is('B', 5, 5, 5, ['A'])], [risk('R1', 1, 2, ['A']), risk('R2', 1, 7, ['B']), risk('R3', 0.5, 3, ['B'])]));
  const [r1, r2, r3] = s.riskler!;
  assert.ok(Math.abs(r1.etki - 2) < 1e-9 && Math.abs(r2.etki - 7) < 1e-9 && Math.abs(r3.etki - 3) < 1e-9, JSON.stringify(s.riskler));
  assert.equal(s.enKisa, 19); assert.equal(s.enUzun, 22);
  assert.equal(enOynatan(s)?.kod, 'R2');
});

test('%99,9 risk: birkaç risksiz turun şansı yerine aynı turun farkı', () => {
  assert.ok(Math.abs(simuleEt(proje([is('A', 2, 5, 14)], [risk('R', 0.999, 4, ['A'])])).riskler![0].etki - 4) < 1e-9);
});

const ust = { id: 'x', ad: 'x', baslangic: '2026-12-01' };
test('aynı başlık iki kez: ilki alınır, değerler farklıysa söylenir; CSV ve .xlsx aynı adları üretir', () => {
  const bas = ['kod', 'ad', 'iyimser_gun', 'olasi_gun', 'olasi_gun', 'kotumser_gun'];
  const csv = csvOku(bas.join(';') + '\nA;x;1;2;9;10\n');
  assert.deepEqual(Object.keys(csv[0]), basliklariAyir(bas));
  const r = satirlardanProje(csv, ust);
  assert.equal(r.proje.isler[0].olasi, 2); assert.deepEqual(r.cifteSutun, ['olasi_gun']);
  assert.equal(satirlardanProje(csvOku(bas.join(';') + '\nA;x;1;2;2;10\n'), ust).cifteSutun, undefined, 'aynı değerler: söylenecek bir şey yok');
  assert.equal(satirlardanProje(csvOku('kod;ad;iyimser;olasi;kotumser\nA;x;1;2;3\n'), ust).cifteSutun, undefined);
  assert.deepEqual(basliklariAyir(['a', 'a', 'a (2)', 'a']), ['a', 'a (3)', 'a (2)', 'a (4)']);
});

test('listenin sonundaki TOPLAM iş sayılmaz; kodlu, ortadaki ya da başka adlı satır iş kalır', () => {
  const aktar = (govde: string, bas = 'ad;iyimser;olasi;kotumser') => satirlardanProje(csvOku(`${bas}\n${govde}\n`), ust);
  for (const ad of ['TOPLAM', 'Genel Toplam:', 'Toplam', 'Total', 'Grand Total']) {
    const r = aktar(`Kazı;1;2;3\nBeton;1;2;3\n${ad};2;4;6`);
    assert.deepEqual(r.proje.isler.map((x) => x.ad), ['Kazı', 'Beton'], ad); assert.equal(r.toplamSatiri, ad);
  }
  for (const [govde, n] of [['Toplam;1;2;3\nBeton;1;2;3', 2], ['Kazı;1;2;3\nToplama alanı kurulumu;1;2;3', 2], ['Kazı;1;2;3\nToplam kalite eğitimi;1;2;3', 2], ['Toplam;1;2;3', 1]] as const) {
    const r = aktar(govde); assert.equal(r.proje.isler.length, n, govde); assert.equal(r.toplamSatiri, undefined, govde);
  }
  const bas = 'kod;ad;iyimser;olasi;kotumser;onculler';
  assert.equal(aktar('A;Kazı;1;2;3;\nT;Toplam;1;2;3;A', bas).proje.isler.length, 2, 'kodu olan satır iştir');
  assert.equal(aktar('A;Kazı;1;2;3;\n;TOPLAM;1;2;3;', bas).proje.isler.length, 1);
  assert.equal(aktar('A;Kazı;1;2;3;\nTOPLAM;;1;2;3;', bas).proje.isler.length, 1);
});
