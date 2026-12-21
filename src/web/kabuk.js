// Açılış ekranının değişmeyen kısmı: üst çubuk ve giriş metni. Hem uygulama (App.jsx, Projeler.jsx) hem derleme kullanır:
// vite.config.js bu bileşenleri iki dilde index.html'e önceden çizer, böylece telefonda yavaş ağda ilk metin React paketini
// (~330 KB) beklemeden görünür (LCP ~2,7 sn → ~0,9 sn). React açılınca #kok'u kendi çizimiyle değiştirir; ikisi aynı
// bileşenden geldiği için hiçbir şey kaymaz. JSX yok: derleme sırasında Node bu dosyayı doğrudan içe aktarır.
import { createElement as h, Fragment } from 'react';

/** Üst çubuk. dilSec yoksa (önceden çizim) düğmeler yalnız görünür; geriBildirimYeri=false iken yer tutucu boş bir kutudur
 *  (ortak düğme yalnız React'in çizdiği gerçek yere girsin). */
export function UstCubuk({ t, dil, dilSec, demo = true, geriBildirimYeri = true }) {
  return h(
    'header',
    { className: 'ust' },
    h(
      'div',
      { className: 'ic' },
      h(
        'a',
        { href: '#/', className: 'marka' },
        h(
          'svg',
          { viewBox: '0 0 24 24', width: '22', height: '22', 'aria-hidden': 'true', className: 'logo' },
          h('path', { d: 'M3 20 C8 20 9 4 12 4 C15 4 16 20 21 20' }),
          h('path', { d: 'M15.2 13 V20', className: 'p85' }),
        ),
        t('marka'),
      ),
      h('span', { className: 'slogan' }, t('slogan')),
      h('span', { className: 'bosluk' }),
      // Kullanıcının kendi projesinde (ve onun PDF'inde) "kurgusal" yazmasın
      demo && h('span', { className: 'demo-etiket' }, t('demo')),
      h(
        'div',
        { className: 'dil', role: 'group', 'aria-label': 'Dil / Language' },
        ['tr', 'en'].map((d) =>
          h('button', { key: d, type: 'button', 'aria-pressed': dil === d, onClick: dilSec ? () => dilSec(d) : undefined }, d.toUpperCase()),
        ),
      ),
      // Ortak geri bildirim düğmesi buraya girer (ilk çizimde yeri hazır, başlık kaymaz)
      geriBildirimYeri ? h('span', { 'data-geri-bildirim-yer': '' }) : h('span', { className: 'gb-yer' }),
    ),
  );
}

/** Proje listesinin başındaki giriş: başlık, açıklama, üç adım. */
export function Giris({ t }) {
  return h(
    'section',
    { className: 'giris' },
    h('h1', null, t('giris_baslik')),
    h('p', { className: 'giris-metin' }, t('giris_metin')),
    h('ol', { className: 'adimlar' }, h('li', null, t('giris_adim1')), h('li', null, t('giris_adim2')), h('li', null, t('giris_adim3'))),
  );
}

/** index.html'e girecek önceden çizim (bir dil). */
export function OncedenCizim({ t, dil }) {
  return h(Fragment, null, h(UstCubuk, { t, dil, geriBildirimYeri: false }), h('main', null, h(Giris, { t })));
}
