import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cevirici } from './src/web/i18n.js';
import { OncedenCizim } from './src/web/kabuk.js';

// Açılış ekranının değişmeyen kısmı (üst çubuk, giriş metni) iki dilde index.html'e önceden çizilir; public/ilk-dil.js
// sayfanın dilini React'ten önce seçer, stil.css öteki dili gizler. React açılınca #kok'u kendi çizimiyle değiştirir.
// Neden: telefonda yavaş ağda (ekran testinin kayma bölümü) ilk metin tek React paketini bekleyince ~2,7 sn'de çiziliyordu.
function oncedenCiz() {
  return {
    name: 'onceden-ciz',
    apply: 'build',
    transformIndexHtml(html) {
      const ciz = (dil) =>
        `<div data-onceden="${dil}">${renderToStaticMarkup(createElement(OncedenCizim, { t: cevirici(dil), dil }))}</div>`;
      return {
        html: html.replace('<div id="kok"></div>', `<div id="kok">${ciz('tr')}${ciz('en')}</div>`),
        tags: [{ tag: 'script', attrs: { src: '/ilk-dil.js' }, injectTo: 'head' }],
      };
    },
  };
}

// Web arayüzü: npm run build → dist/. Sunucu (server/index.ts) dist/ klasörünü sunar.
// Çekirdek (src/cekirdek/*.ts) hem burada paketlenir hem de sunucuda derlenmeden çalışır.
export default defineConfig({
  plugins: [react(), oncedenCiz()],
  worker: { format: 'es' },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false, target: 'es2022' },
  server: { port: 5173 },
});
