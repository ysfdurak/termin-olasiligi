// Sunucu ve MCP testleri: başlıklar, CSP, dizin gezme, sınırlar, MCP araçları.
// Önce `npm run build` gerekir (dist/ ve dist-mcp-app/).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { uygulama } from '../server/uygulama.ts';

let taban = '';
const kayitlar: string[] = [];
const isle = uygulama({ dist: 'dist', mcpAcik: true, izinliKaynaklar: ['https://termin.ysfdurak.com'], mcpDakikada: 60, sayfaDakikada: 1000, govdeSiniri: 512 * 1024, kayit: (m) => kayitlar.push(m) });
const sunucu = createServer((req, res) => void isle(req, res));

before(async () => {
  await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', () => r()));
  taban = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`;
});
after(() => sunucu.close());

async function istemci() {
  const c = new Client({ name: 'test', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL(taban + '/mcp')));
  return c;
}
const json = (r: any) => JSON.parse(r.content[0].text);

test('Ana sayfa: CSP ve güvenlik başlıkları', async () => {
  const r = await fetch(taban + '/');
  assert.equal(r.status, 200);
  const csp = r.headers.get('content-security-policy') || '';
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  assert.match(csp, /script-src 'self' https:\/\/olcum\.ysfdurak\.com/);
  for (const b of ['x-content-type-options', 'strict-transport-security', 'referrer-policy', 'permissions-policy', 'x-frame-options', 'cross-origin-opener-policy']) assert.ok(r.headers.get(b), b);
  assert.equal(r.headers.get('cache-control'), 'no-cache');
  const html = await r.text();
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'satır içi betik olmamalı');
});

test('Dizin gezme ve bilinmeyen yol', async () => {
  for (const y of ['/../package.json', '/%2e%2e/package.json', '/..%2fserver%2findex.ts', '/assets/../../package.json']) {
    const r = await fetch(taban + y);
    assert.ok([400, 404].includes(r.status), `${y} → ${r.status}`);
    assert.doesNotMatch(await r.text(), /"name": "termin/);
  }
  assert.equal((await fetch(taban + '/yok.js')).status, 404);
  assert.equal((await fetch(taban + '/%E0%A4%A')).status, 400);
  assert.equal((await fetch(taban + '/', { method: 'POST' })).status, 405);
});

test('Sağlık ve robots', async () => {
  assert.deepEqual(await (await fetch(taban + '/healthz')).json(), { ok: true });
  assert.match(await (await fetch(taban + '/robots.txt')).text(), /Disallow: \/mcp/);
});

test('MCP: kaynak denetimi, yöntem, tür, gövde sınırı', async () => {
  const baslik = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  const govde = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.equal((await fetch(taban + '/mcp', { method: 'POST', headers: { ...baslik, origin: 'https://kotu.example' }, body: govde })).status, 403);
  assert.equal((await fetch(taban + '/mcp')).status, 405);
  assert.equal((await fetch(taban + '/mcp', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: govde })).status, 415);
  assert.equal((await fetch(taban + '/mcp', { method: 'POST', headers: baslik, body: 'x'.repeat(600 * 1024) })).status, 413);
  assert.equal((await fetch(taban + '/mcp', { method: 'POST', headers: baslik, body: '{bozuk' })).status, 400);
  const r = await fetch(taban + '/mcp', { method: 'POST', headers: { ...baslik, origin: 'https://termin.ysfdurak.com' }, body: govde });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('MCP araçları: liste, örnek, bitiş olasılığı (kapsam sayıları), MCP App kaynağı', async () => {
  const c = await istemci();
  const araclar = (await c.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(araclar, ['bitis_olasiligi', 'en_riskli_isler', 'is_tahmini_guncelle', 'ornek_projeler', 'proje_yukle', 'senaryo_dene']);
  for (const t of (await c.listTools()).tools) assert.equal(t.annotations?.readOnlyHint, true, t.name);
  // Claude bağlayıcı dizini şartı: her aracın İngilizce başlığı ve destructiveHint'i olmalı.
  for (const t of (await c.listTools()).tools) {
    assert.ok(t.title && /^[\x20-\x7E]+$/.test(t.title), `${t.name}: İngilizce başlık yok`);
    assert.equal(t.annotations?.destructiveHint, false, t.name);
  }
  // Tanınmayan alan her araçta reddedilir ve söylenir (MCP turu, 24 Aralık 2026)
  for (const { name } of (await c.listTools()).tools) { const y: any = await c.callTool({ name, arguments: { boyle_bir_alan_yok: 1 } }); assert.ok(y.isError && /boyle_bir_alan_yok/.test(y.content[0].text), name); }
  const ornekler = json(await c.callTool({ name: 'ornek_projeler', arguments: {} }));
  assert.equal(ornekler.length, 3);
  const r: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { ornek: 'ornek-yontem', tur: 20000 } });
  const s = r.structuredContent;
  assert.ok(Math.abs(s.p85.gun - 26.0) <= 0.25, String(s.p85.gun));
  assert.ok(Math.abs(s.planTutmaOlasiligi - 0.18) <= 0.02);
  assert.equal(s.planGun, 22);
  assert.equal(s.egri.length, 101);
  assert.equal(s.riskli[0].kod, 'D');
  const k = await c.readResource({ uri: 'ui://termin/egri.html' });
  assert.match((k.contents[0] as any).text, /<html/);
  await c.close();
});

test('MCP App giriş noktası (ext-apps 2.2): eğri sohbetsiz açılabilir; {} ile hesap değil örnek proje seçimi', async () => {
  const c = await istemci();
  const t: any = (await c.listTools()).tools.find((x) => x.name === 'bitis_olasiligi');
  // Host bu aracı kendi arayüzünden {} ile çağırır: zorunlu parametre olmamalı, araç yalnız okumalı
  assert.deepEqual(t._meta.ui.entrypoints, [{ type: 'global' }, { type: 'thread' }]);
  assert.equal(t._meta.ui.resourceUri, 'ui://termin/egri.html');
  assert.deepEqual(t.inputSchema.required ?? [], []);
  assert.equal(t.annotations.readOnlyHint, true);
  // Kullanımdan kalkan appCapabilities.availableDisplayModes görünümün kaynağında yok (derlenmiş sayfada kütüphanenin şeması geçer)
  assert.doesNotMatch(readFileSync('src/mcp-app/egri.js', 'utf8'), /availableDisplayModes/);

  const r: any = await c.callTool({ name: 'bitis_olasiligi', arguments: {} });
  assert.notEqual(r.isError, true);
  assert.deepEqual(r.structuredContent.secim.map((p: any) => p.id), ['ornek-yontem', 'ornek-iade', 'ornek-panel']);
  assert.equal(r.structuredContent.p85, undefined, 'kaynak verilmeden olasılık dönmez');
  assert.match(r.content[0].text, /^Proje verilmedi\. .*ornek-yontem/);
  const en: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { dil: 'en' } });
  assert.match(en.content[0].text, /^No project given\. /);
  assert.ok(en.structuredContent.secim.every((p: any) => !/[çğışöüÇĞİŞÖÜ]/.test(p.ad)), 'İngilizce örnek adları');
  // Görünüm seçilen örnekle aracı yeniden çağırır
  const s: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { ornek: r.structuredContent.secim[0].id } });
  assert.ok(s.structuredContent.p85);
  await c.close();
});

test('MCP: eskimiş veri tarihi uyarılır (bitis_olasiligi ve en_riskli_isler)', async () => {
  const c = await istemci();
  const is = (kod: string) => ({ kod, ad: kod, iyimser: 2, olasi: 3, kotumser: 5 });
  const proje = { ad: 'x', baslangic: '2026-01-05', durumTarihi: '2026-01-20', isler: [is('A')] };
  for (const name of ['bitis_olasiligi', 'en_riskli_isler']) {
    const r = json(await c.callTool({ name, arguments: { proje, tur: 1000 } }));
    assert.ok(r.uyarilar?.some((u: string) => u.startsWith('Veri tarihi eski')), name);
  }
  await c.close();
});

test('MCP: proje_yukle (CSV) → senaryo → güncelle; hatalar kullanıcıya açık ileti', async () => {
  const c = await istemci();
  const csv = 'is_kodu;is_adi;iyimser_gun;olasi_gun;kotumser_gun;onculler\nA;Analiz;2;3;6;\nB;Tasarım;3;5;10;A\nC;Veri;4;6;8;A\nD;Geliştirme;8;10;16;B,C\nE;Test;2;3;7;D';
  const y = json(await c.callTool({ name: 'proje_yukle', arguments: { ad: 'CSV projesi', baslangic: '2027-01-04', planTarihi: '2027-02-02', csv } }));
  assert.equal(y.gecerli, true);
  assert.equal(y.proje.isler.length, 5);
  // MS Project listesi (TOL-02): tek süre + bekleme; önerilen aralık notta söylenir
  const m = json(await c.callTool({ name: 'proje_yukle', arguments: { ad: 'MSP', csv: 'ID,Task Name,Duration,Predecessors\n1,A,5 days,\n2,B,3 days,1FS+2 days\n', aralik: { alt: 0, ust: 100 }, dil: 'en' } }));
  assert.equal(m.gecerli, true);
  assert.deepEqual(m.proje.isler.map((x: any) => [x.ad, x.kotumser]), [['A', 10], ['Wait: 1 → 2', 2], ['B', 6]]);
  assert.match(m.notlar.join(' '), /tek süre var.*%100 uzun/);
  const h: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { proje: y.proje, tarih: '2027-02-12' } });
  assert.equal(h.structuredContent.hedef.gun, 30);
  assert.ok(h.structuredContent.hedef.olasilik > 0.99);
  const sen = json(await c.callTool({ name: 'senaryo_dene', arguments: { proje: y.proje, degisiklikler: [{ kod: 'D', iyimser: 6, olasi: 8, kotumser: 12 }] } }));
  assert.ok(sen.farkIsGunu.p85 < -2);
  const g = json(await c.callTool({ name: 'is_tahmini_guncelle', arguments: { proje: y.proje, kod: 'A', gerceklesen: 5 } }));
  assert.equal(g.proje.isler[0].durum, 'bitti');
  assert.ok(g.sonuc.p85.gun > g.onceP85.gun);
  const riskli = json(await c.callTool({ name: 'en_riskli_isler', arguments: { proje: g.proje, adet: 2 } }));
  assert.equal(riskli.isler.length, 2);

  const dongu = { ...y.proje, isler: y.proje.isler.map((is: any) => (is.kod === 'A' ? { ...is, onculler: ['E'] } : is)) };
  const e1: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { proje: dongu } });
  assert.equal(e1.isError, true);
  assert.match(e1.content[0].text, /döngü/);
  // Kaynaksız çağrı hesap yapmaz: bitis_olasiligi seçim listesi döndürür (giriş noktası testi aşağıda), öbür araçlar hata
  const e2: any = await c.callTool({ name: 'en_riskli_isler', arguments: {} });
  assert.equal(e2.isError, true);
  assert.match(e2.content[0].text, /"ornek" ya da "proje" gerekli/);
  const e3: any = await c.callTool({ name: 'senaryo_dene', arguments: { ornek: 'ornek-panel', degisiklikler: [{ kod: 'A', iyimser: 1, olasi: 2, kotumser: 3 }] } });
  assert.match(e3.content[0].text, /bitmiş/);
  const e4: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { ornek: 'ornek-yontem', tur: 10_000_000 } });
  assert.equal(e4.isError, true);
  await c.close();
  assert.equal(kayitlar.filter((k) => k.includes('MCP hatası')).length, 0, kayitlar.join('\n'));
});

test('MCP: tatil, kaynak kısıtı ve ortak risk proje nesnesiyle geçer', async () => {
  const c = await istemci();
  const is = (kod: string, gun: number, onculler: string[] = [], sorumlu?: string) => ({ kod, ad: kod, iyimser: gun, olasi: gun, kotumser: gun, onculler, sorumlu });
  const proje = {
    ad: 'V2',
    baslangic: '2026-12-28',
    isler: [is('A', 5, [], 'Ece'), is('B', 3, [], 'Ece'), is('C', 1, ['A', 'B'])],
    tatiller: ['2027-01-01'],
    kaynakKisiti: true,
    riskler: [{ kod: 'R1', ad: 'Tedarikçi', olasilik: 1, iyimser: 2, olasi: 2, kotumser: 2, isler: ['C'] }],
  };
  const r: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { proje, tur: 1000 } });
  const s = r.structuredContent;
  assert.equal(s.p50.gun, 11); // A ve B sırayla 8 gün + C 1 gün + risk 2 gün
  assert.equal(s.p50.tarih, '2027-01-12'); // 1 Ocak tatil, 11. iş günü
  assert.equal(s.kaynakKisiti, true);
  assert.equal(s.ortakRiskler[0].gerceklesme, 1);
  assert.match(s.birim, /tatil/);
  assert.equal(s.isGunuSayilanResmiTatiller, undefined);
  // TOL-04: "termini en çok ne oynatıyor?" sorusunda ortak risk de söylenir
  const enRiskli = json(await c.callTool({ name: 'en_riskli_isler', arguments: { proje, tur: 1000 } }));
  assert.deepEqual(enRiskli.ortakRiskler, s.ortakRiskler);
  assert.equal(enRiskli.ortakRiskler[0].ortalamaGecikmeGun, 2);
  // TOL-01: girilmemiş resmî tatil iş günü sayıldıysa yanıt söyler
  const { tatiller: _t, ...tatilsiz } = proje;
  const r2: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { proje: tatilsiz, tur: 1000 } });
  assert.deepEqual(r2.structuredContent.isGunuSayilanResmiTatiller.gunler, ['2027-01-01']);
  await c.close();
});

test('MCP hız sınırı (429)', async () => {
  const baslik = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  const govde = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  // Sayaç dakikalık pencerede tutulur; 65 istek pencere sınırına denk gelirse ikiye bölünüp 429 görülmüyordu
  // (CI'da bir kez kırmızı, Aralık 2026). Sınır en geç iki pencere içinde aşılır: 429 görülene dek en çok 130 istek.
  let son = 0;
  for (let i = 0; i < 130 && son !== 429; i++) son = (await fetch(taban + '/mcp', { method: 'POST', headers: baslik, body: govde })).status;
  assert.equal(son, 429);
});

test('MCP varsayılan kapalı: MCP_ACIK=1 yazılmadıkça /mcp 404', async () => {
  const { mcpAcikMi } = await import('../server/ayar.ts');
  assert.equal(mcpAcikMi({}), false);
  assert.equal(mcpAcikMi({ MCP_ACIK: '0' }), false);
  assert.equal(mcpAcikMi({ MCP_ACIK: '1' }), true);
  const kapali = uygulama({ dist: 'dist', mcpAcik: mcpAcikMi({}), izinliKaynaklar: [], mcpDakikada: 60, sayfaDakikada: 1000, govdeSiniri: 512 * 1024, kayit: () => {} });
  const s = createServer((req, res) => void kapali(req, res));
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', () => r()));
  try {
    const r = await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r.status, 404);
  } finally {
    s.close();
  }
});

test('Kurum geri bildirimi: meta etiketi, /geri-bildirim.js 200, /olcum.js 404; adres süzülür, kapatılabilir', async () => {
  const sayfa = async (geriBildirim?: { adres?: string; kapali?: boolean }) => {
    const u = uygulama({ dist: 'dist', mcpAcik: false, izinliKaynaklar: [], mcpDakikada: 60, sayfaDakikada: 1000, govdeSiniri: 512 * 1024, kayit: () => {}, geriBildirim });
    const s = createServer((req, res) => void u(req, res));
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', () => r()));
    const k = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    try {
      const ana = await (await fetch(k + '/')).text();
      return { meta: ana.match(/<meta name="geri-bildirim"[^>]*>/)?.[0] || '', gb: (await fetch(k + '/geri-bildirim.js')).status, olcum: (await fetch(k + '/olcum.js')).status };
    } finally {
      s.close();
    }
  };
  let r = await sayfa();
  assert.match(r.meta, /data-proje="Termin Olasılığı" data-depo="ysfdurak\/termin-olasiligi"/);
  assert.doesNotMatch(r.meta, /data-adres|data-kapali/);
  assert.equal(r.gb, 200);
  assert.equal(r.olcum, 404);
  r = await sayfa({ adres: ' pmo@kurum.example"><script> ' });
  assert.match(r.meta, / data-adres="pmo@kurum.examplescript" \/>$/);
  r = await sayfa({ kapali: true, adres: 'pmo@kurum.example' });
  assert.match(r.meta, / data-kapali \/>$/);
});
