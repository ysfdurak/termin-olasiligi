// Kendi yedeği hep geri yüklenir; geri almada kurulamayan bağ söylenir; iş kodu "constructor" olabilir (1 Ocak 2027).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { geriAlEksik, isGeriAl, isSil, kodDegistir } from '../src/cekirdek/duzenle.ts';
import { simuleEt } from '../src/cekirdek/simulasyon.ts';
import type { Is, Proje } from '../src/cekirdek/tipler.ts';
// @ts-expect-error web dosyası düz JS
import { yedekMetni, yedektenOku, YEDEK_SINIRI } from '../src/web/depo.js';

const is = (kod: string, onculler: string[] = []): Is => ({ kod, ad: 'iş ' + kod, iyimser: 2, olasi: 5, kotumser: 14, onculler });
const proje = (isler: Is[], ek: Partial<Proje> = {}): Proje => ({ id: 'p-x', ad: 'D', baslangic: '2026-12-01', isler, ...ek });
let n = 0; const kimlik = () => 'p-' + n++;

test('200 projelik ve 2 MB\'ı aşan kendi yedeği geri yüklenir, içerik aynıdır', () => {
  const projeler = Array.from({ length: 200 }, (_, i) => ({ ...proje(Array.from({ length: 60 }, (_, k) => is('T' + k, k ? ['T' + (k - 1)] : []))), id: 'p-y' + i, ad: 'Proje ' + i }));
  const metin = yedekMetni(projeler);
  assert.ok(metin.length > 2 * 1024 * 1024, String(metin.length));
  assert.deepEqual(yedektenOku(metin, kimlik), projeler);
});
test('tarayıcı kaydına sığan en büyük veri (5,2 milyon karakter) yedek sınırının altında kalır', () => {
  // En çok şişen biçim: kısa işler (girintide her alan ayrı satır)
  const p = { ...proje(Array.from({ length: 500 }, () => is('A'))), id: 'p-z' };
  const oran = yedekMetni([p]).length / JSON.stringify({ surum: 1, projeler: [p] }).length;
  assert.ok(oran * 5_200_000 < YEDEK_SINIRI, String(oran));
});

test('öbür sekmede kodu değişen öncül: geri almada eksik bağ söylenir; değişmediyse söylenmez', () => {
  const p = proje([is('A'), is('B', ['A']), is('C', ['B']), is('D', ['C'])]);
  const { proje: silinmis, kayit } = isSil(p, 2);
  assert.deepEqual(geriAlEksik(silinmis, kayit), { oncul: [], ardil: [] });
  const isler = silinmis.isler.map((x) => (x.kod === 'B' ? { ...x, kod: 'B2' } : x));
  const ote = { ...silinmis, isler: kodDegistir(isler, 1, 'B')! };
  assert.deepEqual(geriAlEksik(ote, kayit), { oncul: ['B'], ardil: [] });
  assert.deepEqual(isGeriAl(ote, kayit).isler.find((x) => x.kod === 'C')!.onculler, []);
  const ote2 = { ...silinmis, isler: silinmis.isler.filter((x) => x.kod !== 'D') };
  assert.deepEqual(geriAlEksik(ote2, kayit), { oncul: [], ardil: ['D'] });
});

test('iş kodu "constructor" ya da "toString": riskle ve kaynak kısıtıyla hesap çalışır', () => {
  const isler = [{ ...is('constructor'), sorumlu: 'Ayşe' }, { ...is('toString'), sorumlu: 'Ayşe' }, { ...is('C', ['constructor', 'toString']), sorumlu: 'Ayşe' }];
  const risk = { kod: 'R', ad: 'r', olasilik: 1, iyimser: 3, olasi: 3, kotumser: 3, isler: ['constructor'] };
  const adli = simuleEt(proje(isler, { riskler: [risk], kaynakKisiti: true }), { tur: 500 });
  const duz = (k: string) => ({ constructor: 'A', toString: 'B' } as Record<string, string>)[k] ?? k;
  const ayni = simuleEt(proje(isler.map((x) => ({ ...x, kod: Object.hasOwn({ constructor: 1, toString: 1 }, x.kod) ? duz(x.kod) : x.kod, onculler: x.onculler.length ? ['A', 'B'] : [] })), { riskler: [{ ...risk, isler: ['A'] }], kaynakKisiti: true }), { tur: 500 });
  assert.equal(adli.p85, ayni.p85); assert.deepEqual(adli.ornekTur.eklenen!.constructor, ayni.ornekTur.eklenen!.A);
  assert.equal(adli.ornekTur.sureler.toString, ayni.ornekTur.sureler.B);
});
