// stdio girişi: HTTP sunucusundaki aynı MCP araçlarını stdin/stdout üzerinden açar.
// Kim kullanır: Glama'nın derleme testi (mcp-proxy) ve sunucu kurmadan yerelde Claude Desktop'a bağlamak isteyenler.
// Çalıştırma: npm run mcp:stdio   (önce npm run build: grafik kaynağı dist-mcp-app/egri.html'den okunur; yoksa grafiksiz çalışır)
// stdout yalnız MCP iletileri içindir; kayıtlar stderr'e yazılır.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { mcpIsleyici } from './mcp.ts';

const kok = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const grafikYolu = resolve(kok, 'dist-mcp-app', 'egri.html');
const grafikHtml = existsSync(grafikYolu) ? readFileSync(grafikYolu, 'utf8') : null;

const { sunucuKur } = mcpIsleyici({ grafikHtml, kayit: (m) => console.error(new Date().toISOString(), m) });
const sunucu = sunucuKur();
await sunucu.connect(new StdioServerTransport() as any);
