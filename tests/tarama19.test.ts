// 19. tarama (17 Aralık 2026) bulgularının testleri: biten iş, veri tarihi, risk, dosya okuma, iki sekme.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  atlananTatil, csvOku, csvYaz, dogrula, enOynatan, hataVar, isGeriAl, isSil, kayitKodu, klasikFark, kodDegistir, metinCoz, ornekProjeler, projedenSatirlar, riskGeriAl, riskSirasi, sablonBasliklari, satirlardanProje, simuleEt, veriTarihiGerekli,
} from '../src/cekirdek/index.ts';
import type { Is, Proje } from '../src/cekirdek/index.ts';
// @ts-expect-error web modülü düz JavaScript; tür bildirimi yok
import { ayniyiKoru, birlestir, projeTemizle, yedekMetni, yedektenOku } from '../src/web/depo.js';
// @ts-expect-error web modülü düz JavaScript; tür bildirimi yok
import { sonucSayfalari } from '../src/web/disaAktar.js';

const is = (kod: string, u: [number, number, number], onculler: string[] = [], ek: Partial<Is> = {}): Is => ({ kod, ad: 'İş ' + kod, iyimser: u[0], olasi: u[1], kotumser: u[2], onculler, ...ek });
const proje = (isler: Is[], ek: Partial<Proje> = {}): Proje => ({ id: 't', ad: 't', baslangic: '2026-11-16', isler, ...ek });
const bitti = (gerceklesen?: number): Partial<Is> => ({ durum: 'bitti', ...(gerceklesen === undefined ? {} : { gerceklesen }) });
const kodlar = (p: Proje, b?: string) => dogrula(p, b).map((x) => x.kod);

test('P1: geçmişte başlamış, veri tarihi boş projede tarih istenir', () => {
  const p = proje([is('A', [2, 3, 5], [], { durum: 'devam' }), is('B', [4, 5, 8], ['A'])]);
  assert.equal(veriTarihiGerekli(p, '2026-12-17'), true);
  assert.ok(kodlar(p, '2026-12-17').includes('veri_tarihi_yok'));
  assert.equal(veriTarihiGerekli({ ...p, durumTarihi: '2026-12-17' }, '2026-12-17'), false);
  assert.equal(veriTarihiGerekli({ ...p, baslangic: '2026-12-17' }, '2026-12-17'), false, 'bugün başlayan proje');
  assert.equal(veriTarihiGerekli(proje([is('A', [2, 3, 5], [], bitti(4))]), '2026-12-17'), false, 'bitmiş proje');
});

test('P2: süresi yazılmamış biten iş hesaba başlamamış gibi girmez, süre istenir', () => {
  const p = proje([is('A', [2, 3, 5], [], bitti()), is('B', [4, 5, 8], ['A'])], { durumTarihi: '2026-12-17' });
  assert.deepEqual(dogrula(p).filter((b) => b.seviye === 'hata').map((b) => b.kod), ['bitti_sure_yok']);
});

test('P8: öncülü bitmemiş biten iş geleceğe taşınmaz, uyarı verir', () => {
  const p = proje([is('A', [2, 3, 5]), is('B', [4, 5, 8], ['A'], bitti(6)), is('C', [2, 3, 5], ['B'])], { durumTarihi: '2026-12-17' });
  assert.ok(kodlar(p).includes('sirasi_ters'));
  const s = simuleEt(p, { tur: 2000 });
  assert.ok(s.ornekTur.bitis.B <= 24, `B bitişi ${s.ornekTur.bitis.B}`);
  assert.equal(s.ornekTur.baslangic.C, 23, 'C, A\'yı beklemez: yalnız B\'ye bağlı');
  assert.ok(s.p85 < 23 + 5, 'termin bitmiş B kadar uzamaz');
});

test('P9: geçen süreden uzun gerçekleşen uyarılır, termini ileri taşımaz', () => {
  const p = proje([is('A', [2, 3, 5], [], bitti(40)), is('B', [4, 5, 8], ['A'])], { durumTarihi: '2026-12-17' });
  const b = dogrula(p).find((x) => x.kod === 'gercek_uzun');
  assert.equal(b?.deger, '24');
  const s = simuleEt(p, { tur: 2000 });
  assert.equal(s.ornekTur.bitis.A, 24);
  assert.ok(s.p85 < 24 + 8);
  // Veri tarihi günü biten iş sığar: pazartesi–cuma 5 gün, veri tarihi cuma
  assert.deepEqual(kodlar(proje([is('A', [2, 3, 5], [], bitti(5)), is('B', [4, 5, 8], ['A'])], { durumTarihi: '2026-11-20' })), []);
  // Art arda biten işlerin toplamı da denetlenir
  assert.ok(kodlar(proje([is('A', [2, 3, 5], [], bitti(15)), is('B', [4, 5, 8], ['A'], bitti(15))], { durumTarihi: '2026-12-17' })).includes('gercek_uzun'));
});

test('P7: doldurulmamış risk hesaba girmez; yarım dolu risk hatadır', () => {
  const p = proje([is('A', [2, 3, 5])]);
  const bos = { kod: 'R1', ad: '', olasilik: NaN, iyimser: NaN, olasi: NaN, kotumser: NaN, isler: [] };
  const r = { ...p, riskler: [bos] };
  assert.equal(hataVar(dogrula(r)), false);
  assert.ok(kodlar(r).includes('risk_eksik'));
  assert.equal(simuleEt(r, { tur: 1000 }).p85, simuleEt(p, { tur: 1000 }).p85);
  assert.equal(simuleEt(r, { tur: 1000 }).riskler, undefined);
  assert.equal(hataVar(dogrula({ ...p, riskler: [{ ...bos, olasilik: 0.3 }] })), true);
});

test('P10: klasik hesapla farkın nedeni projeye göre', () => {
  const f = (p: Proje) => klasikFark(p, simuleEt(p));
  const bes = ornekProjeler('2026-11-27')[0];
  assert.deepEqual([f(bes).durum, f(bes).nedenler], ['iyimser', ['paralel']]);
  const risk = f({ ...bes, riskler: [{ kod: 'R1', ad: 'r', olasilik: 1, iyimser: 10, olasi: 10, kotumser: 10, isler: ['C'] }] });
  assert.ok(risk.nedenler.includes('risk'));
  const ali = f({ ...bes, kaynakKisiti: true, isler: bes.isler.map((x) => ({ ...x, sorumlu: 'Ali' })) });
  assert.ok(ali.nedenler.includes('kisit') && ali.durum === 'iyimser');
  const carpik = f(proje([is('A', [1, 1, 30]), is('B', [1, 30, 30], ['A'])]));
  assert.deepEqual([carpik.durum, carpik.nedenler], ['kotumser', ['dagilim']]);
  assert.ok(!f(proje([is('A', [200, 300, 500]), is('B', [100, 200, 400], ['A'])])).nedenler.includes('paralel'), 'tek zincirde paralel kol yok');
});

test('P11: yalnız proje süresine ve hafta içine düşen tatil sayılır', () => {
  const t = ['2027-01-01', '2027-04-23', '2027-01-02', '2027-01-03'];
  assert.equal(atlananTatil('2026-12-21', '2027-01-28', t), 1);
  assert.equal(atlananTatil('2026-12-21', '2027-01-28', ['2027-01-02', '2027-01-03']), 0);
});

test('P15: kaynak kısıtında "Ali, Veli" uyarı verir', () => {
  const p = proje([is('A', [5, 5, 6], [], { sorumlu: 'Ali' }), is('B', [5, 5, 6], [], { sorumlu: 'Ali, Veli' }), is('C', [1, 1, 2], ['A', 'B'])], { kaynakKisiti: true });
  assert.deepEqual(dogrula(p).find((b) => b.kod === 'cok_sorumlu')?.isler, ['B']);
});

test('P22: örnek turda risk gecikmesi ve kaynak beklemesi ayrı yazılır', () => {
  const bes = ornekProjeler('2026-11-27')[0];
  const s = simuleEt({ ...bes, riskler: [{ kod: 'R1', ad: 'r', olasilik: 1, iyimser: 10, olasi: 10, kotumser: 10, isler: ['C'] }] }, { tur: 200 });
  assert.deepEqual(s.ornekTur.eklenen, { C: [{ risk: 'R1', gun: 10 }] });
  const k = simuleEt({ ...bes, kaynakKisiti: true, isler: bes.isler.map((x) => ({ ...x, sorumlu: 'Ali' })) }, { tur: 200 });
  assert.deepEqual(Object.entries(k.ornekTur.bekledigi!).map((x) => x.sort().join()), ['B,C']);
});

test('M-CSV: Windows-1254 ve UTF-16 CSV okunur', () => {
  const csv = 'İş kodu;İş adı;İyimser;Olası;Kötümser\r\nA;Şablon ığ;2;3;6\r\n';
  const t1254 = Object.fromEntries([...'İıŞşĞğ'].map((c, i) => [c, [0xdd, 0xfd, 0xde, 0xfe, 0xd0, 0xf0][i]]));
  const b1254 = Uint8Array.from([...csv].map((c) => t1254[c] ?? c.charCodeAt(0)));
  const b16 = new Uint8Array([0xff, 0xfe, ...new Uint8Array(new Uint16Array([...csv].map((c) => c.charCodeAt(0))).buffer)]);
  for (const b of [b1254, b16, new TextEncoder().encode(csv)]) {
    const r = satirlardanProje(csvOku(metinCoz(b)), { id: 'x', ad: 'x', baslangic: '2026-12-01' });
    assert.deepEqual(r.eksik, []);
    assert.equal(r.proje.isler[0].ad, 'Şablon ığ');
  }
  assert.throws(() => metinCoz(new Uint8Array([65, 0, 66])), /metin dosyası değil/);
});

test('P24: İngilizce çıktı İngilizce başlık ve durum taşır, geri okununca aynı projeyi verir', () => {
  const p = ornekProjeler('2026-12-17', 'en')[2];
  const satirlar = projedenSatirlar(p, 'en');
  assert.deepEqual([...new Set(satirlar.map((r) => r[8]))].sort(), ['', 'Done', 'In progress']);
  assert.doesNotMatch(sablonBasliklari('en').join(), /gun|is_|oncul/);
  for (const dil of ['tr', 'en'] as const) {
    const r = satirlardanProje(csvOku(csvYaz(sablonBasliklari(dil), projedenSatirlar(p, dil), dil)), { id: p.id, ad: p.ad, baslangic: p.baslangic });
    assert.deepEqual(r.eksik, []);
    assert.deepEqual(r.proje.isler.map((x) => ({ ...x, durum: x.durum === 'bekliyor' ? undefined : x.durum })), p.isler.map((x) => ({ ...x, durum: x.durum })));
  }
});

test('P14, P23: Excel varsayımları yazar; gün yuvarlanmaz, tarih tarih hücresidir', () => {
  const p = { ...ornekProjeler('2026-12-17')[2], kaynakKisiti: true, tatiller: ['2027-01-01'], riskler: [{ kod: 'R1', ad: 'Tedarikçi', olasilik: 0.3, iyimser: 1, olasi: 2, kotumser: 3, isler: ['H', 'I'] }] };
  const s = simuleEt(p, { tur: 1000 });
  const sayfalar = sonucSayfalari(p, s, 'tr');
  const v = JSON.stringify(sayfalar.find((x: any) => x.ad === 'Varsayımlar').satirlar);
  for (const x of ['2026-12-17', 'Açık', '2027-01-01', 'Tedarikçi', 'H,I', '30']) assert.ok(v.includes(x), x);
  assert.deepEqual(sayfalar[0].satirlar.find((r: any) => r[0].startsWith('%85'))[1], { v: s.p85, gun: true });
  assert.match(sayfalar[2].satirlar[1][1].tarih, /^\d{4}-\d{2}-\d{2}$/);
});

test('P5: iki sekme farklı projeleri değiştirince ikisi de kalır; silme ve ekleme işlenir', () => {
  const d = (projeler: any[], ornekDegisiklik = {}) => ({ projeler, ornekDegisiklik });
  const x = { id: 'x', v: 1 }, y = { id: 'y', v: 1 }, z = { id: 'z', v: 1 };
  const bas = d([x, y]);
  const depo = birlestir(bas, d([{ ...x, v: 40 }, y]), d([x, y])); // sekme 1
  const son = birlestir(bas, d([x, { ...y, v: 9 }]), depo); // sekme 2 eski X'i biliyor
  assert.deepEqual(son.projeler, [{ id: 'x', v: 40 }, { id: 'y', v: 9 }]);
  assert.deepEqual(birlestir(bas, d([y, z]), depo).projeler.map((p: any) => p.id), ['y', 'z']);
  const o = { id: 'ornek-iade' };
  assert.deepEqual(birlestir(d([], { 'ornek-iade': o }), d([]), d([x], { 'ornek-iade': o, 'ornek-panel': o })).ornekDegisiklik, { 'ornek-panel': o });
});

test('F4, N1, N3: iş silme zinciri korur; geri alma yalnız o işi ve bağlarını döndürür', () => {
  const p = proje([is('S1', [2, 3, 5]), is('S2', [20, 30, 40], ['S1']), is('S3', [1, 2, 3], ['S2']), is('S4', [2, 3, 5], ['S1']), is('S7', [3, 4, 6], ['S3', 'S4'])], {
    riskler: [{ kod: 'R1', ad: 'r', olasilik: 0.3, iyimser: 1, olasi: 2, kotumser: 3, isler: ['S3', 'S7'] }],
  });
  const { proje: y, kayit } = isSil(p, 2);
  assert.deepEqual(y.isler.find((x) => x.kod === 'S7')!.onculler, ['S2', 'S4']);
  assert.deepEqual(y.riskler![0].isler, ['S7']);
  const yalin = { ...p, riskler: undefined };
  assert.ok(simuleEt(yalin, { tur: 5000 }).p85 - simuleEt({ ...y, riskler: undefined }, { tur: 5000 }).p85 < 4, 'termin yalnız silinen iş kadar kısalır');
  const geri = isGeriAl(y, kayit);
  assert.deepEqual(geri.isler.map((x) => [x.kod, x.onculler]), p.isler.map((x) => [x.kod, x.onculler]));
  assert.deepEqual([...geri.riskler![0].isler].sort(), ['S3', 'S7']);
  // Arada yapılanlar durur: ad, süre, yeni iş, silinen iş, değişen kod
  const ara = { ...y, ad: 'yeni', isler: [...y.isler.map((x) => (x.kod === 'S1' ? { ...x, kotumser: 25 } : x)), is('S8', [1, 1, 1], ['S7'])] };
  const g2 = isGeriAl(ara, kayit);
  assert.deepEqual([g2.ad, g2.isler[0].kotumser, g2.isler.map((x) => x.kod).join()], ['yeni', 25, 'S1,S2,S3,S4,S7,S8']);
  const g3 = isGeriAl(isSil(y, 1).proje, kayit); // S2 de silindi
  assert.equal(hataVar(dogrula(g3)), false);
  const kodlu = { ...y, isler: y.isler.map((x) => (x.kod === 'S7' ? { ...x, kod: 'S70' } : x)) };
  assert.ok(isGeriAl(kodlu, kayitKodu(kayit, 'S7', 'S70')).isler.at(-1)!.onculler.includes('S3'));
  // N3: kod başka satırda da varsa bağlara dokunulmaz
  const yinelenen = { ...p, isler: [...p.isler, is('S2', [1, 2, 3], ['S7'])] };
  assert.deepEqual(isSil(yinelenen, 5).proje.isler, p.isler);
});

test('F5: kod yinelenip ya da boşaltılıp düzeltilince başka işin öncülü bozulmaz', () => {
  const isler = [is('S1', [2, 3, 5]), is('S2', [2, 3, 5], ['S1']), is('S3', [2, 3, 5], ['S1']), is('S6', [2, 3, 5], ['S2']), is('S7', [2, 3, 5], ['S3'])];
  const kodla = (l: Is[], k: string) => l.map((x, j) => (j === 2 ? { ...x, kod: k } : x));
  for (const ara of ['S2', '', undefined as unknown as string, 'S 3']) assert.equal(kodDegistir(kodla(isler, ara), 2, 'S3'), null);
  assert.deepEqual(kodDegistir(isler, 2, 'S3')!.map((x) => x.onculler), isler.map((x) => x.onculler));
  assert.deepEqual(kodDegistir(kodla(isler, 'S9'), 2, 'S3')!.map((x) => x.onculler), [[], ['S1'], ['S1'], ['S2'], ['S9']]);
  // Sekme değişince "eski kod" yinelenen S2 olarak hatırlansa bile S6, asıl S2'ye bağlı kalır
  assert.deepEqual(kodDegistir(kodla(isler, 'S9'), 2, 'S2')![3].onculler, ['S2']);
});

test('F2/P6: kötümser tahminini aşmış devam işi uyarı verir, hesap kuralı değişmez', () => {
  const p = proje([is('A', [2, 3, 5], [], { durum: 'devam' }), is('B', [3, 4, 6], ['A'])], { durumTarihi: '2026-12-17' });
  assert.equal(dogrula(p).find((b) => b.kod === 'devam_asti')?.deger, '23');
  assert.equal(simuleEt(p, { tur: 500 }).ornekTur.bitis.A, 23);
  assert.ok(!kodlar({ ...p, isler: [{ ...p.isler[0], kotumser: 30 }, p.isler[1]] }).includes('devam_asti'));
  assert.ok(!kodlar(ornekProjeler('2026-12-17')[2]).includes('devam_asti'));
});

test('F8: kritik olmayan iş ortak risk yüzünden üst sıraya çıkmaz', () => {
  const p = proje([is('A', [20, 30, 45]), is('K', [1, 1, 2]), is('Z', [2, 3, 4], ['A', 'K'])], { riskler: [{ kod: 'R1', ad: 'r', olasilik: 0.3, iyimser: 2, olasi: 4, kotumser: 8, isler: ['K', 'Z'] }] });
  const s = simuleEt(p);
  const k = s.isler.find((x) => x.kod === 'K')!;
  assert.ok(k.duyarlilik > 0.1 && k.kritiklik === 0, 'korelasyon riskten gelir');
  assert.equal(riskSirasi(s.isler).at(-1)!.kod, 'K');
});

test('F15: "1.000" belirsiz sayı olarak bildirilir', () => {
  const r = satirlardanProje(csvOku('kod;ad;iyimser;olasi;kotumser\nA;x;1.000;1.200;1.500\n'), { id: 'x', ad: 'x', baslangic: '2026-12-01' });
  assert.equal(r.belirsizSayi, '1.000');
  assert.equal(satirlardanProje(csvOku('kod;ad;iyimser;olasi;kotumser\nA;x;1.5;2,25;3\n'), { id: 'x', ad: 'x', baslangic: '2026-12-01' }).belirsizSayi, undefined);
});

test('N1: risk geri alınınca şimdiki projeye eklenir', () => {
  const r = (kod: string, isler: string[]) => ({ kod, ad: kod, olasilik: 0.3, iyimser: 1, olasi: 2, kotumser: 3, isler });
  const p = proje([is('A', [2, 3, 25])], { riskler: [r('R2', ['A'])] });
  const g = riskGeriAl(p, r('R1', ['A', 'SILINEN']), 0);
  assert.deepEqual(g.riskler!.map((x) => [x.kod, x.isler]), [['R1', ['A']], ['R2', ['A']]]);
  assert.equal(g.isler, p.isler);
});

test('N2, N6: eskimiş veri tarihi, gelecekte başlangıç ve bugüne sığmayan bitmiş proje', () => {
  const b = '2026-12-17';
  const p = proje([is('A', [2, 3, 5], [], bitti(3)), is('B', [4, 5, 8], ['A'])], { baslangic: '2026-11-02', durumTarihi: '2026-11-20' });
  assert.equal(dogrula(p, b).find((x) => x.kod === 'veri_tarihi_eski')?.deger, '2026-11-20');
  assert.ok(!kodlar({ ...p, durumTarihi: b }, b).includes('veri_tarihi_eski'));
  assert.ok(!kodlar({ ...p, isler: [p.isler[0]] }, b).includes('veri_tarihi_eski'), 'bitmiş projenin veri tarihi eskimez');
  const biten = (g: number, baslangic = '2026-11-16') => proje([is('A', [2, 3, 5], [], bitti(4)), is('B', [4, 5, 8], ['A'], bitti(g))], { baslangic });
  assert.equal(veriTarihiGerekli(biten(40), b), true);
  assert.equal(veriTarihiGerekli(biten(6), b), false);
  assert.deepEqual(dogrula(biten(6, '2026-12-21'), b).find((x) => x.kod === 'baslangic_gelecek')?.isler, ['A', 'B']);
});

test('N7: termini oynatmayan iş adıyla anılmaz', () => {
  const p = proje([is('A', [10, 10, 10]), is('B', [1, 2, 3]), is('C', [1, 1, 1], ['A', 'B'])]);
  assert.equal(enOynatan(simuleEt(p)), null);
  const r = { kod: 'R1', ad: 'Tedarikçi', olasilik: 0.5, iyimser: 2, olasi: 5, kotumser: 10, isler: ['A'] };
  assert.equal(enOynatan(simuleEt({ ...p, riskler: [r] }))?.kod, 'R1');
  assert.equal(enOynatan(simuleEt(ornekProjeler('2026-12-17')[0]))?.kod, 'D');
});

test('N8: boş süre Excel ve CSV satırına NaN yazılmaz', () => {
  assert.deepEqual(projedenSatirlar(proje([is('A', [NaN, NaN, NaN], [], bitti(4))]))[0].slice(2, 5), ['', '', '']);
});

test('N9: yedekteki metin süzülmez, yapısal alan izinli biçime uyar; değişmeyen proje nesnesi korunur; ters "devam" uyarılır', () => {
  const yedek = (ad: string) => JSON.stringify({ projeler: [{ id: 'p-1', ad, baslangic: '2026-12-01', isler: [] }] });
  for (const ad of ['Onay = 3 gün', 'JavaScript: giriş ekranı', 'Kurulum <form onay = 3>', '<script> etiketi', 'a <b class="x" onclick = "y">', "<iframe> & 'tırnak'"]) assert.equal(yedektenOku(yedek(ad), () => 'x')[0].ad, ad);
  // Uygulamanın kendi yedeği birebir döner: bütün metin alanları
  const m = 'JavaScript: <form onay = 3> & "ad"';
  const dolu = projeTemizle({ ...proje([{ ...is('A', [1, 2, 3]), ad: m, sorumlu: m, kategori: m }]), id: 'p-dolu', ad: m, aciklama: m, riskler: [{ kod: 'R1', ad: m, olasilik: 0.5, iyimser: 1, olasi: 2, kotumser: 3, isler: ['A'] }] }, () => 'x');
  assert.deepEqual(yedektenOku(yedekMetni([dolu]), () => 'x'), [dolu]);
  const y = yedektenOku(JSON.stringify({ projeler: [{ id: '"><b>', ad: 'a', baslangic: '<b>', isler: [{ kod: '<b>"x', ad: 'i', durum: '<b>', baglar: [{ oncul: 'B', tur: '<b>', bekleme: 1 }] }] }] }), () => 'yeni-1')[0];
  assert.equal(y.id, 'yeni-1');
  assert.match(y.baslangic, /^\d{4}-\d\d-\d\d$/);
  assert.equal(y.isler[0].kod, 'bx');
  assert.ok(!('durum' in y.isler[0]) && !('baglar' in y.isler[0]));
  const a = proje([is('A', [2, 3, NaN])]), c = { ...a, id: 'c' };
  const gelen = JSON.parse(JSON.stringify({ projeler: [a, { ...c, ad: 'yeni' }] })).projeler.map((p: any) => projeTemizle(p, () => 'x'));
  const s = ayniyiKoru({ projeler: [a, c], ornekDegisiklik: {} }, { projeler: gelen, ornekDegisiklik: {} });
  assert.equal(s.projeler[0], a);
  assert.equal(s.projeler[1].ad, 'yeni');
  assert.ok(kodlar(proje([is('A', [2, 3, 5]), is('B', [2, 3, 5], ['A'], { durum: 'devam' })], { durumTarihi: '2026-12-17' })).includes('devam_ters'));
});

test('ABD dosyası: ay/gün/yıl sırası dosya için bir kez belirlenir; İngilizce CSV virgül ayraçlı', () => {
  const s = (b: string, t: string) => ({ task_id: 'A', task_name: 'Install', optimistic: '1', most_likely: '2', pessimistic: '3', status: 'Done', started: b, finished: t });
  const r = satirlardanProje([s('1/22/2024', '1/26/2024'), { ...s('2/5/24', '2/6/24'), task_id: 'B' }], { id: 'x', ad: 'x', baslangic: '2024-01-01' });
  assert.deepEqual(r.proje.isler.map((i) => i.gerceklesen), [5, 2]);
  const en = csvYaz(['task', 'days'], [['a;b', 2.5], ['c,d', 1]], 'en');
  assert.equal(en, '\ufefftask,days\r\na;b,2.5\r\n"c,d",1\r\n');
});
