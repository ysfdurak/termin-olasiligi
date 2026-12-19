// Kullanıcı kararı, 19 Aralık 2026 (tur 2, Termin soru 1, B): aynı anda en çok 1 ağır hesap; ikinci istek 429 "meşgul" alır.
// Tur × iş bütçesi 1.000.000 kalır (değişmedi). Hafif araçlar (örnek listesi, proje yükleme) ve el sıkışma sınırlanmaz.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { spawn, type ChildProcess } from 'node:child_process';
import { MCP_HESAP_BUTCESI } from '../server/mcp.ts';
import { senaryoDene, senaryoDeneAdim, simuleEt, simuleEtAdim, sonunaKadar } from '../src/cekirdek/index.ts';

// Sunucu ayrı süreçte: istemci ile aynı süreçteyse hesap sürerken ikinci istek gönderilemez bile (gerçek kullanımda
// istemciler başka makinelerdedir).
let taban = '';
let surec: ChildProcess;
before(async () => {
  const bos = createServer();
  await new Promise<void>((r) => bos.listen(0, '127.0.0.1', () => r()));
  const port = (bos.address() as AddressInfo).port;
  await new Promise<void>((r) => bos.close(() => r()));
  surec = spawn(process.execPath, ['server/index.ts'], { env: { ...process.env, PORT: String(port), MCP_ACIK: '1', MCP_DAKIKADA: '600', IZINLI_KAYNAKLAR: '' }, stdio: 'ignore' });
  taban = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(taban + '/healthz')).ok) break; } catch { /* açılıyor */ }
    await new Promise((r) => setTimeout(r, 100));
  }
});
after(() => surec.kill());

const buyuk = (n: number) => ({ id: 'test', ad: 'Büyük', baslangic: '2027-01-04', isler: Array.from({ length: n }, (_, i) => ({ kod: 'I' + i, ad: 'İş ' + i, iyimser: 1, olasi: 2, kotumser: 5, onculler: Array.from({ length: Math.min(30, i) }, (_, k) => 'I' + (i - k - 1)) })) });
const cagir = (id: number, name: string, args: unknown) =>
  fetch(taban + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }) });

test('K19 aynı anda iki ağır hesap: biri yapılır, öbürü 429 "meşgul"; bitince yeni hesap kabul edilir', async () => {
  const durumlar = (await Promise.all([1, 2, 3].map((i) => cagir(i, 'bitis_olasiligi', { proje: buyuk(500) })))).map((r) => r.status).sort();
  assert.deepEqual(durumlar, [200, 429, 429], 'eskiden üçü de 200: sırayla hesaplanıp sunucuyu ~1 sn kilitliyordu');
  await new Promise((r) => setTimeout(r, 100));
  const mesgul = await cagir(9, 'senaryo_dene', { proje: buyuk(500), degisiklikler: [] });
  assert.equal(mesgul.status, 200, 'hesap bitince yeni istek kabul edilir');
  await new Promise((r) => setTimeout(r, 100));
  // 429 yanıtı JSON-RPC hatası taşır ve ne zaman tekrar deneneceğini söyler
  const [a, b] = await Promise.all([cagir(10, 'en_riskli_isler', { proje: buyuk(500) }), cagir(11, 'is_tahmini_guncelle', { proje: buyuk(500), kod: 'I1', iyimser: 1, olasi: 2, kotumser: 4 })]);
  const red = a.status === 429 ? a : b;
  assert.equal(red.status, 429);
  assert.equal(red.headers.get('retry-after'), '2');
  const g: any = await red.json();
  assert.equal(g.jsonrpc, '2.0');
  assert.match(g.error.message, /busy/);
  await (a.status === 429 ? b : a).text();
});

test('K19 hafif araçlar ağır hesap sürerken de çalışır; bütçe 1.000.000 kalır', async () => {
  assert.equal(MCP_HESAP_BUTCESI, 1_000_000);
  await new Promise((r) => setTimeout(r, 100));
  const [agir, hafif] = await Promise.all([cagir(1, 'bitis_olasiligi', { proje: buyuk(500) }), cagir(2, 'ornek_projeler', {})]);
  assert.equal(agir.status, 200);
  assert.equal(hafif.status, 200, 'örnek listesi sınırlanmaz');
});

test('K19 adımlı hesap tek seferlik hesapla birebir aynı sonucu verir (web, Worker ve MCP aynı sayı)', () => {
  const p = buyuk(60);
  const tek = simuleEt(p, { tur: 3000 }), adimli = sonunaKadar(simuleEtAdim(p, { tur: 3000 }, 7));
  assert.deepEqual({ ...adimli, sureMs: 0 }, { ...tek, sureMs: 0 });
  const d = [{ kod: 'I3', iyimser: 2, olasi: 3, kotumser: 6 }];
  const s1 = senaryoDene(p, d, { tur: 2000 }), s2 = sonunaKadar(senaryoDeneAdim(p, d, { tur: 2000 }, 13));
  assert.deepEqual([s2.fark, s2.once.p85, s2.sonra.p85], [s1.fark, s1.once.p85, s1.sonra.p85]);
});

test('K19 ağır hesap sürerken sayfa ve sağlık istekleri beklemez', async () => {
  await new Promise((r) => setTimeout(r, 100));
  const t0 = performance.now();
  const agir = cagir(1, 'bitis_olasiligi', { proje: buyuk(500) });
  await new Promise((r) => setTimeout(r, 30));
  const t1 = performance.now();
  assert.equal((await fetch(taban + '/healthz')).status, 200);
  const saglik = performance.now() - t1;
  assert.equal((await agir).status, 200);
  const toplam = performance.now() - t0;
  assert.ok(saglik < toplam / 2, `sağlık ${saglik.toFixed(0)} ms, hesap ${toplam.toFixed(0)} ms: eskiden hesap bitene kadar bekliyordu`);
});
