// Ön test (18 Aralık 2026): herkese açık MCP'de 500 işlik proje 20.000 turla istenince hesap sunucuyu ~3,5 sn
// kilitliyordu (simülasyon istek iş parçacığında); IP başına dakikada 60 istekle tek kişi sunucuyu sürekli meşgul edebilirdi.
// Kural: bir istekteki tur × iş sayısı bütçeyle sınırlanır; kısaltılan tur sonuçta yazılır.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { uygulama } from '../server/uygulama.ts';
import { MCP_HESAP_BUTCESI } from '../server/mcp.ts';

let taban = '';
const isle = uygulama({ dist: 'dist', mcpAcik: true, izinliKaynaklar: [], mcpDakikada: 60, sayfaDakikada: 1000, govdeSiniri: 512 * 1024, kayit: () => {} });
const sunucu = createServer((req, res) => void isle(req, res));
before(async () => { await new Promise<void>((r) => sunucu.listen(0, '127.0.0.1', () => r())); taban = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`; });
after(() => sunucu.close());

const buyuk = (n: number) => ({ ad: 'Büyük', baslangic: '2027-01-04', isler: Array.from({ length: n }, (_, i) => ({ kod: 'I' + i, ad: 'İş ' + i, iyimser: 1, olasi: 2, kotumser: 5, onculler: Array.from({ length: Math.min(30, i) }, (_, k) => 'I' + (i - k - 1)) })) });

test('MCP: büyük projede tur × iş bütçeyi aşmaz; küçük projede istenen tur korunur; kısaltma sonuçta yazılır', async () => {
  const c = new Client({ name: 'test', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL(taban + '/mcp')));
  const r: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { proje: buyuk(500), tur: 20000 } });
  const s = r.structuredContent;
  assert.ok(s.tur * 500 <= MCP_HESAP_BUTCESI, `tur ${s.tur}`);
  assert.ok(s.turKisaltildi && s.turKisaltildi.istenen === 20000, JSON.stringify(s.turKisaltildi));
  const k: any = await c.callTool({ name: 'bitis_olasiligi', arguments: { proje: buyuk(20), tur: 20000 } });
  assert.equal(k.structuredContent.tur, 20000); assert.equal(k.structuredContent.turKisaltildi, undefined);
  const sen: any = await c.callTool({ name: 'senaryo_dene', arguments: { proje: buyuk(500), degisiklikler: [{ kod: 'I3', iyimser: 2, olasi: 3, kotumser: 6 }] } });
  assert.ok(!sen.isError, sen.content?.[0]?.text);
  // Tur 2 (19 Aralık 2026): senaryo_dene bütçeyi atlıyordu (iki hesap, 20.000 tur: sunucu ~14 sn kilitli).
  const sen2: any = await c.callTool({ name: 'senaryo_dene', arguments: { proje: buyuk(500), tur: 20000, degisiklikler: [{ kod: 'I3', iyimser: 2, olasi: 3, kotumser: 6 }] } });
  const ss = JSON.parse(sen2.content[0].text);
  for (const x of [ss.once, ss.sonra]) {
    assert.ok(x.tur * 500 <= MCP_HESAP_BUTCESI, `senaryo turu ${x.tur}`);
    assert.equal(x.turKisaltildi?.istenen, 20000, JSON.stringify(x.turKisaltildi));
  }
  await c.close();
});
