// stdio girişi: Glama ve yerel Claude Desktop için. HTTP ile aynı 6 aracı vermeli ve bir aracı çalıştırabilmeli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const kok = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function konus(iletiler: object[], bekle: number): Promise<any[]> {
  return new Promise((coz, reddet) => {
    const p = spawn(process.execPath, ['server/stdio.ts'], { cwd: kok, stdio: ['pipe', 'pipe', 'pipe'] });
    const gelen: any[] = [];
    let tampon = '';
    const sure = setTimeout(() => { p.kill(); reddet(new Error('stdio cevap vermedi: ' + JSON.stringify(gelen))); }, 15000);
    p.stdout.on('data', (d) => {
      tampon += d;
      let i;
      while ((i = tampon.indexOf('\n')) >= 0) {
        const satir = tampon.slice(0, i).trim();
        tampon = tampon.slice(i + 1);
        if (!satir) continue;
        gelen.push(JSON.parse(satir)); // stdout'ta MCP dışı satır olursa burada patlar
        if (gelen.length >= bekle) { clearTimeout(sure); p.kill(); coz(gelen); }
      }
    });
    for (const m of iletiler) p.stdin.write(JSON.stringify(m) + '\n');
  });
}

test('stdio: başlatma, 6 araç ve örnek proje listesi', async () => {
  const c = await konus([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'ornek_projeler', arguments: { dil: 'en' } } },
  ], 3);
  assert.equal(c[0].result.serverInfo.name, 'termin-olasiligi');
  const araclar = c[1].result.tools.map((t: any) => t.name).sort();
  assert.deepEqual(araclar, ['bitis_olasiligi', 'en_riskli_isler', 'is_tahmini_guncelle', 'ornek_projeler', 'proje_yukle', 'senaryo_dene']);
  assert.ok(!c[2].result.isError);
  assert.match(c[2].result.content[0].text, /"ornek": "ornek-/);
});

// MCP turu 4c: en büyük izinli proje (500 iş) yüklenince yanıt bağlamı doldurmamalı (girintili 111.000 karakterdi).
test('stdio: 500 işlik proje_yukle yanıtı 100.000 karakterin altında, küçük yanıt girintili kalır', async () => {
  const isler = Array.from({ length: 500 }, (_, k) => ({ kod: 'I' + (k + 1), ad: `İş ${k + 1} kurulum ve test`, iyimser: 1, olasi: 2, kotumser: 4, onculler: k ? ['I' + k] : [] }));
  const c = await konus([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'proje_yukle', arguments: { ad: 'Büyük', isler } } },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'ornek_projeler', arguments: {} } },
  ], 3);
  const buyuk = c.find((m) => m.id === 2).result.content[0].text;
  assert.ok(buyuk.length < 100_000, 'proje_yukle 500 iş: ' + buyuk.length + ' karakter');
  assert.equal(JSON.parse(buyuk).proje.isler.length, 500);
  assert.match(c.find((m) => m.id === 3).result.content[0].text, /\n {2}/);
});
