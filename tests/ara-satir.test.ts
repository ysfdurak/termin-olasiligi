// Dosyada olmayan ara satırlar ("Faz (bitiş)", "Bekleme: A → B"): durumları komşularından çıkar, kodları uyarıda geçmez (28 Aralık 2026).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { araSatirMi, dogrula, hepsiBitti, veriTarihiGerekli } from '../src/cekirdek/ag.ts';
import { csvOku, csvYaz, projedenSatirlar, sablonBasliklari, satirlardanProje } from '../src/cekirdek/ice-aktar.ts';
import { bulguMetni } from '../src/cekirdek/metin.ts';
import { deterministikPlan, simuleEt } from '../src/cekirdek/simulasyon.ts';
import type { Is, Proje } from '../src/cekirdek/tipler.ts';

type Satir = [ad: string, sure: number, oncul?: string, duzey?: number, yuzde?: number];
const aktar = (satir: Satir[], ust: Partial<Proje> = {}, dil: 'tr' | 'en' = 'tr') => {
  const r = satirlardanProje(csvOku('ID,Task Name,Duration,Predecessors,Outline Level,% Complete\n'
  + satir.map(([ad, sure, oncul, duzey, y], i) => `${i + 1},${ad},${sure ? sure + ' days' : ''},"${oncul ?? ''}",${duzey ?? 1},${y ?? 0}%`).join('\n') + '\n'), { id: 'x', ad: 'Ara', baslangic: '2027-01-04', dil }, { alt: 0, ust: 0 });
  Object.assign(r.proje, ust);
  return r;
};
/** "Üç tahmin aynı" dışındaki uyarılar (testlerde süreler sabit). */
const uyari = (p: Proje) => dogrula(p).filter((b) => b.kod !== 'tek_nokta');
const plan = (p: Proje) => deterministikPlan(p).toplam;
/** Uyarı metinlerinde dosyada olmayan kod geçiyor mu? */
const yabanci = (p: Proje) => { const ara = p.isler.filter(araSatirMi).map((x) => x.kod); return dogrula(p).filter((b) => ara.some((k) => b.isler?.includes(k) || b.deger === k)); };

/** Faz (n alt iş, 3-6 gün) → Test 8 gün → Kurulum 4 gün. Faz bitti, Test'in yüzdesi verilir. */
const faz = (n: number, test: number, fazYuzde = 100) => aktar([['Faz', 0], ...Array.from({ length: n }, (_, i): Satir => [`iş ${i}`, 3 + (i % 4), '', 2, fazYuzde]), ['Test', 8, '1', 1, test], ['Kurulum', 4, String(n + 2)]]);

test('biten kalabalık faz: 31 alt işli plan 30 alt işliyle aynı, yersiz uyarı yok', () => {
  for (const durumTarihi of [undefined, '2027-01-14']) for (const yuzde of [0, 50, 100]) {
    const [az, cok] = [30, 31].map((n) => { const { proje } = faz(n, yuzde); if (durumTarihi) proje.durumTarihi = durumTarihi; return proje; });
    assert.equal(cok.isler.filter(araSatirMi).length, 3, 'iki parça ve bir toplayan'); assert.equal(az.isler.filter(araSatirMi).length, 0);
    assert.equal(plan(cok), plan(az), `${durumTarihi} %${yuzde}`);
    assert.deepEqual(dogrula(cok).map((b) => b.kod), dogrula(az).map((b) => b.kod));
    assert.deepEqual(yabanci(cok), []);
  }
  const { proje } = faz(31, 50); assert.equal(plan(proje), 18, '6 + 8 + 4');
});

test('faz bitmemişken uyarı dosyadaki işin kodunu söyler', () => {
  const satirlar: Satir[] = [['Faz', 0], ...Array.from({ length: 31 }, (_, i): Satir => [`iş ${i}`, 3, '', 2, i === 4 ? 0 : 100]), ['Test', 8, '1', 1, 50]];
  const b = dogrula(aktar(satirlar).proje).filter((x) => x.kod === 'devam_ters');
  assert.deepEqual(b.map((x) => [x.isler, x.deger]), [[['33'], '6']]);
  assert.match(bulguMetni(b[0]), /^33 devam ediyor ama öncülü 6 bitmedi/);
  satirlar[32] = ['Test', 8, '1', 1, 100];
  assert.deepEqual(dogrula(aktar(satirlar).proje).filter((x) => x.kod === 'sirasi_ters').map((x) => x.deger), ['6']);
});

test('iki ucu bitmiş beklemeli bağ düşmez: 2 + 7 + 5 = 14; bekleyen iş başladıysa bekleme bitmiştir', () => {
  for (const dil of ['tr', 'en'] as const) {
    const { proje } = aktar([['A', 2, '', 1, 100], ['B', 5, '1FS+7 days', 1, 100]], {}, dil);
    assert.equal(plan(proje), 14, dil); assert.equal(simuleEt(proje, { tur: 100 }).p50, 14); assert.deepEqual(uyari(proje), []);
    assert.equal(hepsiBitti(proje), true);
  }
  const suren = aktar([['A', 2, '', 1, 100], ['B', 5, '1FS+7 days', 1, 50]]).proje;
  assert.equal(plan(suren), 14); assert.deepEqual(uyari(suren), []);
  // Öncülü bitmemişse uyarı A'yı söyler; başlamamış işin beklemesi sürüyor sayılır
  const ters = aktar([['A', 2], ['B', 5, '1FS+7 days', 1, 50]]).proje;
  assert.deepEqual(uyari(ters).map((x) => [x.kod, x.deger]), [['devam_ters', '1']]);
  assert.equal(hepsiBitti(aktar([['A', 2, '', 1, 100], ['B', 5, '1FS+7 days']]).proje), false);
});

test('bekleme öncülün bitişinden sayılır, veri tarihinden değil: 5 gün beton (bitti) + 7 gün kuruma + 3 gün sökme = 15', () => {
  const p = (durumTarihi?: string) => aktar([['Beton', 5, '', 1, 100], ['Sökme', 3, '1FS+7 days']], durumTarihi ? { durumTarihi } : {}).proje;
  assert.equal(plan(p()), 15);
  for (const g of ['2027-01-11', '2027-01-14', '2027-01-20']) assert.equal(plan(p(g)), 15, g);
  assert.equal(plan(p('2027-01-26')), 19, 'bekleme çoktan doldu: sökme veri tarihinden (16 iş günü) sonra başlar');
});

test('veri tarihi bekleme payına sığmıyorsa "süre sığmıyor" denmez; işlerin kendisi sığmıyorsa denir', () => {
  const p = aktar([['A', 2, '', 1, 100], ['B', 5, '1FS+7 days', 1, 100]], { durumTarihi: '2027-01-15' }).proje; // 10 iş günü: 2 + 5 sığar
  assert.deepEqual(uyari(p), []); assert.equal(plan(p), 10, 'biten iş veri tarihinden sonra bitmiş olamaz');
  p.durumTarihi = '2027-01-08'; assert.deepEqual(uyari(p).map((x) => [x.kod, x.isler]), [['gercek_uzun', ['2']]]);
  assert.equal(veriTarihiGerekli({ ...p, durumTarihi: undefined }, '2027-02-15'), false, 'her iş bitmiş ve geçmişte: tarih istenmez');
});

test('döngü iletisinde ara satır kodu geçmez', () => {
  const p = aktar([['A', 2, '2FS+3 days'], ['B', 5, '1FS+7 days']]).proje, b = dogrula(p).find((x) => x.kod === 'dongu')!;
  assert.ok(b.isler!.every((k) => ['1', '2'].includes(k)), b.isler!.join()); assert.equal(b.isler![0], b.isler![b.isler!.length - 1]);
});

test('dışa aktarıp geri alınca, kod değişmeden, plan ve durum aynı kalır; dosyadaki "Bekleme" kategorili gerçek iş ara satır değildir', () => {
  const p = faz(31, 50).proje, geri = satirlardanProje(csvOku(csvYaz(sablonBasliklari('tr'), projedenSatirlar(p))), { id: 'y', ad: 'G', baslangic: p.baslangic }).proje;
  assert.equal(plan(geri), 18); assert.deepEqual(yabanci(geri), []);
  assert.equal(araSatirMi({ kod: 'K', ad: 'Beton kuruması', iyimser: 5, olasi: 5, kotumser: 5, onculler: [], kategori: 'Bekleme' }), false);
});

/** Ara satırları kaldırıp öncülleri doğrudan bağlar: dogrula 30 sınırı koyar, hesap koymaz. Karşılaştırmanın hakemi budur. */
function duzlestir(p: Proje): Proje {
  const bul = new Map(p.isler.map((x) => [x.kod, x]));
  const ucu = (k: string): string[] => { const x = bul.get(k)!; return x.kategori === 'Özet ucu' ? x.onculler.flatMap(ucu) : [k]; };
  return { ...p, isler: p.isler.filter((x) => x.kategori !== 'Özet ucu').map((x): Is => ({ ...x, onculler: [...new Set(x.onculler.flatMap(ucu))],
    ...(x.baglar ? { baglar: x.baglar.flatMap((b) => ucu(b.oncul).map((oncul) => ({ ...b, oncul }))) } : {}) })) };
}
test('rastgele durumlu 300 büyük faz: ara satırlı hesap, bağları doğrudan yazılmış hesapla aynı', () => {
  let s = 20261228; const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648), sec = <T,>(l: T[]) => l[Math.floor(r() * l.length)];
  let ucluluk = 0;
  for (let t = 0; t < 300; t++) {
    const n = 31 + Math.floor(r() * 40), oran = sec([0, 0.5, 0.9, 1]), y = (o: number) => (r() < o ? 100 : sec([0, 50]));
    const satir: Satir[] = [['X', 1 + Math.floor(r() * 5), '', 1, y(oran)], ['Faz', 0, r() < 0.3 ? '1' : '']];
    for (let i = 0; i < n; i++) satir.push([`iş ${i}`, 1 + Math.floor(r() * 9), r() < 0.2 ? '1' : '', 2, y(oran)]);
    const son = satir.length; satir.push(['C', 4, '2' + sec(['', 'FS+3 days', 'SS+2 days', 'FF', 'FS-1 day', 'SF+6 days']), 1, y(oran / 2)], ['D', 3, String(son + 1) + sec(['', 'FS+2 days']), 1, y(oran / 4)]);
    const p = aktar(satir, r() < 0.5 ? { durumTarihi: sec(['2027-01-06', '2027-01-13', '2027-01-27']) } : {}).proje;
    if (p.isler.some((x) => x.kategori === 'Özet ucu')) ucluluk++;
    assert.equal(plan(p), plan(duzlestir(p)), `${t}: ${JSON.stringify(satir.slice(-2))} ${p.durumTarihi} oran ${oran}`);
    assert.deepEqual(yabanci(p), []);
  }
  assert.ok(ucluluk > 250, String(ucluluk));
});
