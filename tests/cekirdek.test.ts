// Çekirdeğin doğruluk testleri. Beklenen sayılar kapsam dokümanındaki elle çözülmüş örnekten
// (200.000 turluk bağımsız Python simülasyonu): %50 23,8 · %85 26,0 · %95 27,3; plan (22 gün) %18.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bitisTarihi, csvOku, csvYaz, dogrula, hataVar, isGunuSay, klasikPert, ornekProjeler, satirlardanProje, senaryoDene, simuleEt, tahminSapmasi,
} from '../src/cekirdek/index.ts';
import { pertCek, uretec, normalUretec, pertOrtalama } from '../src/cekirdek/rastgele.ts';
import type { Proje } from '../src/cekirdek/index.ts';

const BUGUN = '2026-11-27'; // cuma
const [YONTEM, IADE, PANEL] = ornekProjeler(BUGUN);
const yakin = (x: number, y: number, tol: number, ad: string) => assert.ok(Math.abs(x - y) <= tol, `${ad}: ${x.toFixed(3)} beklenen ${y} ± ${tol}`);

test('PERT ortalaması ve klasik PERT (elle hesap)', () => {
  assert.equal(pertOrtalama(2, 3, 6), 20 / 6);
  const k = klasikPert(YONTEM);
  assert.deepEqual(k.yol, ['A', 'C', 'D', 'E']);
  yakin(k.ortalama, 23.5, 1e-9, 'PERT ortalama');
  yakin(k.stdSapma, 1.83, 0.01, 'PERT sigma');
  yakin(k.p85, 25.4, 0.05, 'PERT %85');
});

test('PERT çekilişi aralıkta kalır ve ortalaması (a+4m+b)/6', () => {
  const r = uretec(42);
  const z = normalUretec(r);
  let t = 0;
  const N = 200000;
  for (let i = 0; i < N; i++) {
    const x = pertCek(3, 5, 10, r, z);
    assert.ok(x >= 3 && x <= 10);
    t += x;
  }
  yakin(t / N, 5.5, 0.02, 'örnek ortalama');
});

test('Yöntem örneği: kapsam dokümanının sayıları (±0,2 gün)', () => {
  const s = simuleEt(YONTEM, { tur: 200000, tohum: 1 });
  assert.equal(s.deterministik, 22);
  yakin(s.p50, 23.8, 0.2, '%50');
  yakin(s.p85, 26.0, 0.2, '%85');
  yakin(s.p95, 27.3, 0.2, '%95');
  assert.equal(s.plan?.gun, 22);
  yakin(s.plan!.olasilik, 0.18, 0.01, 'plan olasılığı');
  const k = Object.fromEntries(s.isler.map((i) => [i.kod, i]));
  for (const x of ['A', 'D', 'E']) assert.equal(k[x].kritiklik, 1);
  yakin(k.B.kritiklik, 0.36, 0.01, 'B kritiklik');
  yakin(k.C.kritiklik, 0.64, 0.01, 'C kritiklik');
  yakin(k.D.duyarlilik, 0.71, 0.02, 'D duyarlılık');
  yakin(k.E.duyarlilik, 0.43, 0.02, 'E duyarlılık');
  // en çok oynatan D
  assert.equal([...s.isler].sort((a, b) => b.duyarlilik - a.duyarlilik)[0].kod, 'D');
});

test('Aynı tohum = aynı sonuç; kimlik değişince (kopya, yedek) sonuç değişmez', () => {
  const a = simuleEt(YONTEM, { tur: 5000 });
  const b = simuleEt(structuredClone(YONTEM), { tur: 5000 });
  assert.equal(a.p85, b.p85);
  assert.equal(a.tohum, b.tohum);
  for (const id of ['baska', 'p-1', 'mcp-x']) assert.equal(simuleEt({ ...YONTEM, id }, { tur: 5000 }).p85, a.p85, id);
});

test('Tek tur elle kontrol: D, B ile C\'den uzun olanı bekler', () => {
  const s = simuleEt(YONTEM, { tur: 100 });
  const o = s.ornekTur;
  const beklenen = o.sureler.A + Math.max(o.sureler.B, o.sureler.C) + o.sureler.D + o.sureler.E;
  yakin(o.toplam, beklenen, 1e-9, 'tur toplamı');
  assert.equal(o.kritikYol[0], 'A');
  assert.equal(o.kritikYol.at(-1), 'E');
  assert.ok(o.kritikYol.includes(o.sureler.B >= o.sureler.C ? 'B' : 'C'));
});

test('Senaryo: D 6/8/12 olursa %85 yaklaşık 2,5 gün öne gelir', () => {
  const r = senaryoDene(YONTEM, [{ kod: 'D', iyimser: 6, olasi: 8, kotumser: 12 }], { tur: 100000 });
  yakin(r.sonra.p85, 23.4, 0.2, 'senaryo %85');
  yakin(r.fark.p85, -2.6, 0.25, 'fark');
  assert.equal(r.once.tohum, r.sonra.tohum);
  assert.throws(() => senaryoDene(YONTEM, [{ kod: 'Z', iyimser: 1, olasi: 2, kotumser: 3 }]), /yok/);
  assert.throws(() => senaryoDene(PANEL, [{ kod: 'A', iyimser: 1, olasi: 2, kotumser: 3 }]), /bitmiş/);
});

test('%30 iyimser ekip: tüm tahminler 1,3 ile çarpılınca %85 ≈ 33,8', () => {
  const p: Proje = { ...YONTEM, isler: YONTEM.isler.map((i) => ({ ...i, iyimser: i.iyimser * 1.3, olasi: i.olasi * 1.3, kotumser: i.kotumser * 1.3 })) };
  yakin(simuleEt(p, { tur: 100000 }).p85, 33.8, 0.25, 'kalibre %85');
});

test('Doğrulama kuralları', () => {
  const temel = (isler: Proje['isler']): Proje => ({ id: 't', ad: 't', baslangic: '2026-12-01', isler });
  const is = (kod: string, onc: string[] = [], a = 1, m = 2, b = 3) => ({ kod, ad: 'İş ' + kod, iyimser: a, olasi: m, kotumser: b, onculler: onc });
  const kodlar = (p: Proje) => dogrula(p).map((b) => b.kod);
  assert.deepEqual(kodlar(temel([])), ['bos_proje']);
  assert.ok(kodlar(temel([is('A', [], 3, 2, 1)])).includes('sira'));
  assert.ok(kodlar(temel([is('A', ['X'])])).includes('bilinmeyen_oncul'));
  assert.ok(kodlar(temel([is('A', ['A'])])).includes('kendine_oncul'));
  assert.ok(kodlar(temel([is('A'), is('A')])).includes('kod_tekrar'));
  assert.ok(kodlar(temel([is('A', ['C']), is('B', ['A']), is('C', ['B'])])).includes('dongu'));
  // Ek tur (19 Aralık 2026): döngü iletisi döngüdeki işleri sırasıyla söyler; döngüye bağlı ardıllar "döngüde" sayılmaz.
  const dongu = dogrula(temel([is('A', ['B']), is('B', ['A']), is('C', ['B']), is('D', ['C'])])).find((b) => b.kod === 'dongu');
  assert.ok(dongu?.isler && ['A → B → A', 'B → A → B'].includes(dongu.isler.join(' → ')), String(dongu?.isler));
  assert.ok(kodlar(temel([is('<img>')])).includes('kod_bicim'));
  assert.ok(kodlar(temel([is('A', [], 2, 2, 2)])).includes('tek_nokta'));
  assert.ok(kodlar(temel([is('A'), is('B', ['A']), is('C')])).includes('kopuk'));
  assert.ok(kodlar({ ...temel([is('A')]), planTarihi: '2026-11-01' }).includes('plan_once'));
  assert.ok(kodlar({ ...temel([is('A')]), baslangic: '2026-02-30' }).includes('tarih_bicim'));
  assert.ok(kodlar(temel([{ ...is('A'), iyimser: NaN }])).includes('sayi_degil'));
  assert.equal(hataVar(dogrula(YONTEM)), false);
  assert.equal(dogrula(IADE).length, 0);
  assert.deepEqual(dogrula(PANEL).map((b) => b.kod), ['cakisan_sorumlu']);
  assert.throws(() => simuleEt(temel([])));
});

test('İş günü takvimi', () => {
  assert.equal(bitisTarihi('2026-11-30', 1), '2026-11-30'); // pazartesi, 1 gün
  assert.equal(bitisTarihi('2026-11-30', 5), '2026-12-04');
  assert.equal(bitisTarihi('2026-11-30', 5.2), '2026-12-07'); // 6. iş günü
  assert.equal(bitisTarihi('2026-11-28', 1), '2026-11-30'); // cumartesi başlangıç → pazartesi
  assert.equal(isGunuSay('2026-11-30', '2026-12-04'), 5);
  assert.equal(isGunuSay('2026-11-30', '2026-12-31'), 24);
  assert.equal(isGunuSay('2026-11-30', '2026-11-29'), 0);
  for (const g of [1, 7, 22, 23.8, 60]) assert.equal(isGunuSay('2026-11-30', bitisTarihi('2026-11-30', g)), Math.ceil(g));
});

test('Örnek projeler: plan tarihi en olası planla aynı gün, biten işler plana girmez', () => {
  assert.equal(isGunuSay(YONTEM.baslangic, YONTEM.planTarihi!), 22);
  const s = simuleEt(PANEL);
  assert.ok(s.plan!.gun < s.deterministik, 'gerçekleşen süreler planı kaydırmış olmalı');
  const sap = tahminSapmasi(PANEL);
  assert.equal(sap.toplam!.adet, 6);
  assert.ok(sap.toplam!.oran > 1.3);
  assert.ok(sap.kategoriler.every((k) => !k.yeterli));
});

test('Veri tarihi: bitmemiş iş geçmişte başlayamaz, devam eden iş geçmişte bitemez', () => {
  const p: Proje = {
    id: 'v', ad: 'v', baslangic: '2026-11-02', durumTarihi: '2026-11-16', // 10 iş günü geçti
    isler: [
      { kod: 'A', ad: 'Bitti', iyimser: 2, olasi: 2, kotumser: 2, onculler: [], durum: 'bitti', gerceklesen: 3 },
      { kod: 'B', ad: 'Bekliyor', iyimser: 2, olasi: 2, kotumser: 2, onculler: ['A'] },
      { kod: 'C', ad: 'Devam', iyimser: 1, olasi: 1, kotumser: 1, onculler: ['A'], durum: 'devam' },
    ],
  };
  const s = simuleEt(p, { tur: 200 });
  assert.equal(s.gecenGun, 10);
  assert.equal(s.ornekTur.baslangic.B, 10); // A 3. günde bitti ama B bugünden önce başlayamaz
  assert.equal(s.ornekTur.bitis.C, 10); // C 4. günde bitebilirdi; hâlâ devam ediyor
  assert.equal(s.p50, 12);
  assert.deepEqual(s.ornekTur.kritikYol, ['B']); // gecikmenin sebebi A değil, veri tarihi
  const { durumTarihi: _d, ...eski } = p;
  assert.equal(simuleEt(eski, { tur: 200 }).p50, 5);
  assert.ok(dogrula({ ...p, durumTarihi: '2026-10-01' }).some((b) => b.kod === 'tarih_bicim'));
});

test('CSV içe aktarma: Türkçe başlıklar, ; ayırıcı, virgüllü ondalık, tırnak', () => {
  const csv = '﻿İş kodu;İş adı;İyimser (gün);Olası (gün);Kötümser (gün);Öncüller;Sorumlu\r\nA;"Analiz; ilk";2;3;6;;Ali\r\nB;Tasarım;3;5,5;10;A;\r\n\r\n';
  const satirlar = csvOku(csv);
  assert.equal(satirlar.length, 2);
  const r = satirlardanProje(satirlar, { id: 'x', ad: 'X', baslangic: '2026-12-01' });
  assert.deepEqual(r.eksik, []);
  assert.equal(r.proje.isler[0].ad, 'Analiz; ilk');
  assert.equal(r.proje.isler[1].olasi, 5.5);
  assert.deepEqual(r.proje.isler[1].onculler, ['A']);
  assert.equal(r.proje.isler[0].sorumlu, 'Ali');
  assert.equal(hataVar(dogrula(r.proje)), false);
});

test('Pusula dışa aktarması + tahmin sütunları: kod yoksa satır no, biten işte süre tarihlerden', () => {
  const satirlar = [
    { 'İş': 'Kapsam', Durum: 'Tamamlandı', Sorumlular: 'Ayşe', 'Başlangıç': '2026-11-02', Tamamlanma: '06.11.2026', Iyimser: '', 'Olası': '', 'Kötümser': '' },
    { 'İş': 'Geliştirme', Durum: 'Devam ediyor', Sorumlular: 'Can', 'Başlangıç': '', Tamamlanma: '', Iyimser: 3, 'Olası': 5, 'Kötümser': 9, 'Öncüller': '1' },
    { 'İş': 'Eski iş', Durum: 'İptal', Sorumlular: '', 'Başlangıç': '', Tamamlanma: '', Iyimser: 1, 'Olası': 1, 'Kötümser': 1 },
  ];
  const r = satirlardanProje(satirlar, { id: 'p', ad: 'P', baslangic: '2026-11-02' });
  assert.equal(r.otomatikKod, true);
  assert.equal(r.atlanan.iptal, 1);
  assert.equal(r.tarihtenHesaplanan, 1);
  assert.equal(r.proje.isler[0].gerceklesen, 5);
  assert.equal(r.proje.isler[0].durum, 'bitti');
  assert.equal(r.proje.isler[1].durum, 'devam');
  assert.deepEqual(r.proje.isler[1].onculler, ['1']);
  assert.equal(hataVar(dogrula(r.proje)), false);
});

test('İçe aktarma güven sınırı: kontrol karakteri, uzunluk, satır sınırı', () => {
  const r = satirlardanProje([{ kod: 'A', ad: 'x\u0000y'.padEnd(500, 'z'), iyimser: '1', olasi: '2', kotumser: 'üç' }], { id: 'a', ad: 'a', baslangic: '2026-12-01' });
  assert.ok(!r.proje.isler[0].ad.includes('\u0000'));
  assert.ok(r.proje.isler[0].ad.length <= 120);
  assert.ok(dogrula(r.proje).some((b) => b.kod === 'sayi_degil'));
  assert.throws(() => satirlardanProje(Array.from({ length: 501 }, () => ({})), { id: 'a', ad: 'a', baslangic: '2026-12-01' }), /En çok/);
  assert.throws(() => csvOku('a'.repeat(2_000_001)), /büyük/);
});

test('CSV dışa aktarma: formül enjeksiyonu önlenir, sayılar korunur', () => {
  const t = csvYaz(['a', 'b'], [['=HYPERLINK("x")', -5], ['+A1', 2.5], ['@x', '-3']]);
  assert.ok(t.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(t.includes(';-5'));
  assert.ok(t.includes("'+A1;2,5"));
  assert.ok(t.includes("'@x;-3"));
});

test('Performans: 10.000 tur 17 işte 1 saniyenin altında', () => {
  const s = simuleEt(PANEL, { tur: 10000 });
  assert.ok(s.sureMs < 1000, `${s.sureMs} ms`);
  assert.equal(s.egri.length, 101);
  assert.equal(s.histogram.reduce((t, h) => t + h[2], 0), 10000);
});

// ---- V2 (Güncellik Radarı 30.11.2026): tatil takvimi, kaynak kısıtı, ortak risk ----

const sabitIs = (kod: string, gun: number, onculler: string[] = [], sorumlu?: string) => ({ kod, ad: kod, iyimser: gun, olasi: gun, kotumser: gun, onculler, sorumlu });
const projeYap = (isler: ReturnType<typeof sabitIs>[], ek: Partial<Proje> = {}): Proje => ({ id: 'v2', ad: 'v2', baslangic: '2026-11-30', isler, ...ek });

test('Takvim: tatil günü iş günü sayılmaz; tatilsiz davranış aynı', () => {
  const t = ['2027-01-01']; // cuma
  assert.equal(bitisTarihi('2026-12-28', 5), '2027-01-01');
  assert.equal(bitisTarihi('2026-12-28', 5, t), '2027-01-04');
  assert.equal(isGunuSay('2026-12-28', '2027-01-04', t), 5);
  assert.equal(isGunuSay('2026-12-28', '2027-01-04'), 6);
  assert.equal(bitisTarihi('2027-01-01', 1, t), '2027-01-04'); // tatilde başlayan iş sonraki iş gününe kayar
  assert.equal(isGunuSay('2026-12-28', '2027-01-03', ['2027-01-02']), 5); // hafta sonuna düşen tatil iki kez düşülmez
  for (const g of [1, 4, 5, 6, 23.5, 80]) assert.equal(isGunuSay('2026-12-28', bitisTarihi('2026-12-28', g, t), t), Math.ceil(g));
});

test('Takvim: plan tarihi tatillerle daha az iş günü verir', () => {
  const p = projeYap([sabitIs('A', 5)], { baslangic: '2026-12-28', planTarihi: '2027-01-04' });
  assert.equal(simuleEt(p, { tur: 1000 }).plan!.gun, 6);
  assert.equal(simuleEt({ ...p, tatiller: ['2027-01-01'] }, { tur: 1000 }).plan!.gun, 5);
});

test('Kaynak kısıtı: aynı sorumlunun paralel işleri sıraya girer', () => {
  const isler = [sabitIs('A', 5, [], 'Ece'), sabitIs('B', 3, [], 'Ece'), sabitIs('C', 1, ['A', 'B'])];
  const kisitsiz = simuleEt(projeYap(isler), { tur: 1000 });
  assert.equal(kisitsiz.p50, 6);
  assert.ok(dogrula(projeYap(isler)).some((b) => b.kod === 'cakisan_sorumlu'));
  const p = projeYap(isler, { kaynakKisiti: true });
  assert.ok(!dogrula(p).some((b) => b.kod === 'cakisan_sorumlu'), 'kısıt açıkken uyarı gereksiz');
  const s = simuleEt(p, { tur: 1000 });
  assert.equal(s.p50, 9);
  assert.equal(s.deterministik, 9);
  assert.equal(s.kaynakKisiti, true);
  assert.equal(s.pert.ortalama, 6, 'klasik PERT karşılaştırması bilerek kısıtsız');
  assert.equal(s.isler.find((x) => x.kod === 'B')!.kritiklik, 1, 'kaynak beklemesi kritik zincire girer');
});

test('Kaynak kısıtı: önce kritik iş yapılır (en geç bitişe göre öncelik)', () => {
  // A uzun bir zincirin başı (A → D), B'nin ardılı yok. Doğru sıra A, B: 10 gün. B önce yapılsaydı 12 gün.
  const p = projeYap([sabitIs('B', 2, [], 'Can'), sabitIs('A', 5, [], 'Can'), sabitIs('D', 5, ['A'])], { kaynakKisiti: true });
  const s = simuleEt(p, { tur: 500 });
  assert.equal(s.p50, 10);
  assert.deepEqual(s.ornekTur.kritikYol, ['A', 'D']);
  assert.equal(s.ornekTur.baslangic.B, 5);
});

test('Kaynak kısıtı: sorumlusu olmayan ve biten işler kaynak tutmaz', () => {
  const p = projeYap([sabitIs('A', 4, [], 'Ece'), sabitIs('B', 4), sabitIs('C', 4, [], 'Ece')], { kaynakKisiti: true });
  assert.equal(simuleEt(p, { tur: 500 }).p50, 8);
  const bitti = { ...p, isler: [{ ...p.isler[0], durum: 'bitti' as const, gerceklesen: 4 }, p.isler[1], p.isler[2]] };
  assert.equal(simuleEt(bitti, { tur: 500 }).p50, 4);
});

test('Ortak risk: gerçekleşince etkilenen işler birlikte kayar', () => {
  const kesin = projeYap([sabitIs('A', 10)], { riskler: [{ kod: 'R1', ad: 'Tedarikçi', olasilik: 1, iyimser: 3, olasi: 3, kotumser: 3, isler: ['A'] }] });
  const s1 = simuleEt(kesin, { tur: 1000 });
  assert.equal(s1.p50, 13);
  assert.equal(s1.riskler![0].gerceklesme, 1);
  assert.equal(s1.deterministik, 10, 'klasik plan riski görmez');

  // İki paralel iş, aynı risk ikisini de 4 gün geciktirir: proje ya 10 ya 14 gün (bağımsız olsaydı arada değerler de olurdu).
  const p = projeYap([sabitIs('A', 10), sabitIs('B', 10), sabitIs('C', 0, ['A', 'B'])], {
    riskler: [{ kod: 'R1', ad: 'Tedarikçi', olasilik: 0.5, iyimser: 4, olasi: 4, kotumser: 4, isler: ['A', 'B'] }],
  });
  const s = simuleEt(p, { tur: 20000, tohum: 7 });
  assert.ok(s.enKisa === 10 && s.enUzun === 14);
  yakin(s.ortalama, 12, 0.1, 'ortalama');
  yakin(s.riskler![0].gerceklesme, 0.5, 0.02, 'gerçekleşme');
  yakin(s.riskler![0].etki, 4, 1e-9, 'etki');
  yakin(s.riskler![0].ortalamaGecikme, 4, 1e-9, 'gecikme');
});

test('Ortak risk ve tatil yoksa sonuç birebir aynı (rastgele akış değişmez)', () => {
  const a = simuleEt(YONTEM, { tur: 5000, tohum: 3 });
  const b = simuleEt({ ...YONTEM, riskler: [], tatiller: [], kaynakKisiti: false }, { tur: 5000, tohum: 3 });
  assert.equal(a.p85, b.p85);
  assert.equal(a.ortalama, b.ortalama);
  assert.equal(b.riskler, undefined);
});

test('V2 doğrulama: tatil biçimi, risk olasılığı, sırası ve bilinmeyen iş', () => {
  const p = projeYap([sabitIs('A', 2)]);
  assert.ok(dogrula({ ...p, tatiller: ['2027-02-30'] }).some((b) => b.kod === 'tatil_bicim'));
  const r = { kod: 'R1', ad: 'r', olasilik: 0.3, iyimser: 1, olasi: 2, kotumser: 3, isler: ['A'] };
  assert.ok(!hataVar(dogrula({ ...p, riskler: [r] })));
  assert.ok(dogrula({ ...p, riskler: [{ ...r, olasilik: 1.5 }] }).some((b) => b.kod === 'risk_olasilik'));
  assert.ok(dogrula({ ...p, riskler: [{ ...r, iyimser: 5 }] }).some((b) => b.kod === 'risk_sure'));
  assert.ok(dogrula({ ...p, riskler: [{ ...r, isler: ['X'] }] }).some((b) => b.kod === 'risk_is' && b.deger === 'X'));
  assert.ok(dogrula({ ...p, riskler: [{ ...r, isler: [] }] }).some((b) => b.kod === 'risk_is'));
  assert.ok(dogrula({ ...p, riskler: [r, r] }).some((b) => b.kod === 'risk_kod'));
});

test('Performans: kaynak kısıtı ve riskle 10.000 tur 17 işte 1,5 saniyenin altında', () => {
  const kisiler = ['Ece', 'Can', 'Selin'];
  const p: Proje = {
    ...PANEL,
    kaynakKisiti: true,
    isler: PANEL.isler.map((x, i) => ({ ...x, sorumlu: kisiler[i % 3] })),
    riskler: [{ kod: 'R1', ad: 'r', olasilik: 0.3, iyimser: 1, olasi: 2, kotumser: 5, isler: PANEL.isler.slice(0, 5).map((x) => x.kod) }],
  };
  const s = simuleEt(p, { tur: 10000 });
  assert.ok(s.sureMs < 1500, `${s.sureMs} ms`);
  assert.ok(s.p50 >= simuleEt(PANEL, { tur: 10000 }).p50 - 1e-9, 'kısıt ve risk süreyi kısaltamaz');
});

test('GH-034 kalibrasyon göstergesi: aralık içi oran, üstüne taşan, az veri ve dar aralık yorumu', async () => {
  const { tahminSapmasi, kalibrasyonYorumu } = await import('../src/cekirdek/sapma.ts');
  const is = (kod: string, g: number) => ({ kod, ad: kod, iyimser: 2, olasi: 3, kotumser: 5, durum: 'bitti', gerceklesen: g, kategori: 'Yazılım', bagimli: [] }) as any;
  const az = tahminSapmasi({ isler: [is('A', 3), is('B', 4)] } as any);
  assert.equal(kalibrasyonYorumu(az.toplam).durum, 'az-veri');
  // 10 iş: 6'sı aralıkta, 4'ü kötümseri (5) aştı → dar
  const dar = tahminSapmasi({ isler: [3, 4, 2, 5, 3, 4, 7, 8, 6, 9].map((g, i) => is('D' + i, g)) } as any);
  assert.equal(dar.toplam!.aralikIcinde, 0.6);
  assert.equal(dar.toplam!.ustuneTasan, 0.4);
  assert.equal(kalibrasyonYorumu(dar.toplam).durum, 'dar');
  // 10 iş, hepsi aralıkta → iyi
  const iyi = tahminSapmasi({ isler: [3, 4, 2, 5, 3, 4, 3, 2.5, 4.5, 3].map((g, i) => is('I' + i, g)) } as any);
  assert.equal(iyi.toplam!.aralikIcinde, 1);
  assert.equal(kalibrasyonYorumu(iyi.toplam).durum, 'iyi');
});

test('Ö-024 kötümser tamponu: aşım payı hedefi, büzülme, yalnız genişletir, senaryo değişiklikleri', async () => {
  const { tamponOnerisi, kalibrasyonDegisiklikleri, BUZULME } = await import('../src/cekirdek/sapma.ts');
  const is = (kod: string, g: number, kategori = 'Yazılım', durum = 'bitti') => ({ kod, ad: kod, iyimser: 2, olasi: 3, kotumser: 5, durum, gerceklesen: durum === 'bitti' ? g : undefined, kategori, bagimli: [] }) as any;
  // 10 biten iş, q = g/5: 0,4 … 1,8. τ = 0,10 → %90'lık değer = 9. sıradaki = 1,6
  const gs = [2, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9];
  const p = { isler: [...gs.map((g, i) => is('Y' + i, g)), is('K1', 4, 'Kalite'), is('A', 0, 'Yazılım', 'bekliyor'), is('B', 0, 'Yeni', 'bekliyor')] } as any;
  const o = tamponOnerisi(p);
  assert.equal(o.genel!.adet, 11);
  const yaz = o.kategoriler.find((k) => k.kategori === 'Yazılım')!;
  assert.equal(yaz.ham, 1.6);
  assert.equal(yaz.agirlik, Math.round((10 / (10 + BUZULME)) * 100) / 100);
  assert.ok(Math.abs(yaz.tampon - (0.5 * 1.6 + 0.5 * o.genel!.ham)) < 0.011, 'yarı yarıya büzülme');
  assert.equal(yaz.asanPay, 0.4);
  // Tek işlik kategori genel tampona yaslanır (sert eşik yok)
  const kal = o.kategoriler.find((k) => k.kategori === 'Kalite')!;
  assert.equal(kal.ham, 1); assert.ok(kal.tampon > 1 && kal.tampon < o.genel!.tampon, 'genel tampona doğru çekilir');
  // Hepsi kötümserin altında bitti → tampon 1, değişiklik yok
  const iyi = { isler: [2, 3, 4].map((g, i) => is('I' + i, g)).concat([is('A', 0, 'Yazılım', 'bekliyor')]) } as any;
  assert.equal(tamponOnerisi(iyi).genel!.tampon, 1);
  assert.deepEqual(kalibrasyonDegisiklikleri(iyi), []);
  // Bitmemiş işler: kategorisi olan kategori tamponunu, olmayan genel tamponu alır; biten iş değişmez
  const d = kalibrasyonDegisiklikleri(p);
  assert.deepEqual(d.map((x) => x.kod).sort(), ['A', 'B']);
  assert.equal(d.find((x) => x.kod === 'A')!.kotumser, Math.round(5 * yaz.tampon * 10) / 10);
  assert.equal(d.find((x) => x.kod === 'B')!.kotumser, Math.round(5 * o.genel!.tampon * 10) / 10);
  assert.equal(tamponOnerisi({ isler: [is('A', 0, 'X', 'bekliyor')] } as any).genel, null);
});

test('dar aralık uyarısı: gerçek işlerde görülen oynamanın çok altındaki kötümser tahminler söylenir', () => {
  const isler = (kat: number, n = 6) => Array.from({ length: n }, (_, i) => ({ kod: `I${i}`, ad: `İş ${i}`, iyimser: 8, olasi: 10, kotumser: 10 * kat, onculler: i ? [`I${i - 1}`] : [] }));
  const kodlar = (l: ReturnType<typeof isler> | object[]) => dogrula({ id: 'p', ad: 'p', baslangic: '2027-01-04', isler: l as never }).map((x) => x.kod);
  assert.ok(kodlar(isler(1.2)).includes('dar_aralik'));
  assert.ok(!kodlar(isler(2)).includes('dar_aralik'));
  assert.ok(!kodlar(isler(1.2, 4)).includes('dar_aralik'), 'az işte susar');
  // Biten işler dar aralığın gerçekten tuttuğunu gösteriyorsa uyarmaz
  const biten = Array.from({ length: 10 }, (_, i) => ({ kod: `B${i}`, ad: 'b', iyimser: 8, olasi: 10, kotumser: 12, onculler: [], durum: 'bitti', gerceklesen: 11 }));
  assert.ok(!kodlar([...biten, ...isler(1.2)]).includes('dar_aralik'));
  assert.ok(kodlar([...biten.map((x) => ({ ...x, gerceklesen: 15 })), ...isler(1.2)]).includes('dar_aralik'));
});
