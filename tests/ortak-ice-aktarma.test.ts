// Ortak içe aktarma paketine geçiş (ysfdurak.com/sablonlar/ice-aktarma, paket 1). Her örnek eski okuyucuda yanlış okunuyordu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvOku, csvOkuAyrintili, csvYaz, metinCoz, satirlardanProje } from '../src/cekirdek/index.ts';

const UST = { id: 'x', ad: 'x', baslangic: '2026-12-01' };
const proje = (csv: string) => satirlardanProje(csvOku(csv), UST);

test('başlığın üstündeki rapor adı ve çok virgüllü satır sütunları bozmaz', () => {
  const r = proje('Rapor, Aralık, 2026, Depo taşıma\n\nkod;is adi;iyimser;olasi;kotumser\nA;Söküm;1;2,5;4\n');
  assert.deepEqual(r.eksik, []);
  assert.equal(r.proje.isler[0].ad, 'Söküm');
  assert.equal(r.proje.isler[0].olasi, 2.5);
});
test('dışa aktarılan formül koruması geri okunurken kalkar', () => {
  const csv = csvYaz(['kod', 'is_adi', 'iyimser_gun', 'olasi_gun', 'kotumser_gun'], [['A', '=Kurulum', 1, 2, 3]]);
  assert.equal(proje(csv).proje.isler[0].ad, '=Kurulum');
});
test('"Örnek" ile başlayan iş gerçek bir iştir, atlanmaz', () => {
  assert.equal(proje('kod;ad;iyimser;olasi;kotumser\nA;Örnek üretimi;1;2,5;3\n').proje.isler.length, 1);
});
test('boş dosya hata atmaz, ikili dosya kodlu hata verir', () => {
  assert.deepEqual(csvOku(metinCoz(new Uint8Array())), []);
  assert.throws(() => metinCoz(new Uint8Array([65, 0, 66])), /metin dosyası değil/);
});
test('1.500 hâlâ uyarıyla ondalık okunur (19 Aralık davranışı değişmedi)', () => {
  const r = proje('kod;ad;iyimser;olasi;kotumser\nA;x;1;1.500;3\n');
  assert.equal(r.proje.isler[0].olasi, 1.5);
  assert.equal(r.belirsizSayi, '1.500');
});

test('alınmayan satır söylenir, kapanmayan tırnak dosyayı durdurur: düşen iş bitişi erken gösterirdi (29 Aralık 2026)', () => {
  const bas = 'kod;ad;iyimser;olasi;kotumser\n';
  const r = csvOkuAyrintili(bas + 'A;Kazı;1;2;3\nB;Ka;lıp;1;2;3\nC;Beton;1;2;3\n');
  assert.equal(r.satirlar.length, 2);
  assert.match(r.uyarilar.join(' '), /satır 3/);
  assert.match(csvOkuAyrintili(bas + 'A;Kazı;1;2;3\nB;Ka;lıp;1;2;3\nC;Beton;1;2;3\n', 'en').uyarilar.join(' '), /row 3/);
  assert.throws(() => csvOku(bas + 'A;"Kazı;1;2;3\nB;Kalıp;1;2;3\n'), (e: { kod?: string }) => e.kod === 'tirnak');
  assert.deepEqual(csvOkuAyrintili(bas + 'A;Kazı;1;2;3\n').uyarilar, []);
});
