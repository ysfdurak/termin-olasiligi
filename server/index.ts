// Termin Olasılığı sunucusu: node server/index.ts
// Ayarlar ortam değişkeninden (.env.example). Node 22.18+ TypeScript dosyalarını derlemeden çalıştırır.
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { uygulama } from './uygulama.ts';
import { saatDilimiKur } from '../src/cekirdek/saat-dilimi.mjs';
import { mcpAcikMi } from './ayar.ts';

const ortam = process.env;
if (!saatDilimiKur(ortam.TERMIN_SAAT_DILIMI)) {
  console.error(`TERMIN_SAAT_DILIMI tanınmadı: ${ortam.TERMIN_SAAT_DILIMI}. Kıta/Şehir biçiminde yazın, ör. Europe/London.`);
  process.exit(1);
}
const port = Number(ortam.PORT || 8080);
const isle = uygulama({
  dist: resolve(ortam.DIST || 'dist'),
  mcpAcik: mcpAcikMi(ortam),
  izinliKaynaklar: (ortam.IZINLI_KAYNAKLAR || 'https://termin.ysfdurak.com').split(',').map((s) => s.trim()).filter(Boolean),
  mcpDakikada: Number(ortam.MCP_DAKIKADA || 60),
  sayfaDakikada: Number(ortam.SAYFA_DAKIKADA || 600),
  govdeSiniri: 512 * 1024,
  kayit: (m) => console.error(new Date().toISOString(), m),
  geriBildirim: { adres: ortam.TERMIN_GERI_BILDIRIM_ADRES, kapali: ortam.TERMIN_GERI_BILDIRIM === 'kapali' },
});

const sunucu = createServer({ requestTimeout: 30000, headersTimeout: 15000 }, (req, res) => void isle(req, res));
// Boşta bağlantı 65 sn açık kalır (Node varsayılanı 5 sn): Caddy ve tarayıcı bağlantıyı yeniden kullanır. 5 sn'de
// kapanınca yük altında her istek yeni bağlantı açıyor, kabul kuyruğu taşıyordu (Zimmet yük testi, Aralık 2026).
sunucu.keepAliveTimeout = 65_000;
sunucu.listen({ port, backlog: 2048 }, () => console.log(`Termin Olasılığı http://127.0.0.1:${port} (MCP: ${mcpAcikMi(ortam) ? '/mcp' : 'kapalı'})`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => sunucu.close(() => process.exit(0)));
