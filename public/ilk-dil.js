// Önceden çizilen açılışın (vite.config.js → oncedenCiz) doğru dilde görünmesi için sayfanın dilini React'ten önce seçer.
// Sıra src/web/i18n.js → dilBul ile aynıdır: adres (?dil / ?lang), kayıt, tarayıcı dili. Proje adresinde önceden çizim gizlenir.
(function () {
  var d;
  try {
    var q = new URLSearchParams(location.search);
    var a = q.get('dil') || q.get('lang');
    if (a === 'tr' || a === 'en') d = a;
    else {
      var k = localStorage.getItem('termin.dil');
      if (k === 'tr' || k === 'en') d = k;
    }
  } catch (e) {
    /* kayıt kapalı olabilir */
  }
  if (!d) d = (navigator.language || 'tr').toLowerCase().indexOf('tr') === 0 ? 'tr' : 'en';
  document.documentElement.lang = d;
  if (/^#\/p\//.test(location.hash)) document.documentElement.setAttribute('data-rota', 'proje');
})();
