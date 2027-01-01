"""Uç durumlar tarayıcıda (1 Ocak 2027): iş kodu "constructor" olunca Nasıl ekranı açılır; öbür sekmede kodu değişen öncül geri
almada söylenir; 60 projelik yedek geri yüklenir. Önce: npm run build. Kullanım: python3 tests/e2e/uc_durum.py"""
import datetime, json, os, socket, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

KOK = Path(__file__).resolve().parents[2]
s = socket.socket(); s.bind(('127.0.0.1', 0)); PORT = s.getsockname()[1]; s.close()
B = f'http://127.0.0.1:{PORT}/?lang='
sunucu = subprocess.Popen(['node', 'server/index.ts'], cwd=KOK, env={**os.environ, 'PORT': str(PORT)}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(50):
    try:
        socket.create_connection(('127.0.0.1', PORT), 0.2).close(); break
    except OSError:
        time.sleep(0.1)
hatalar = []


def kontrol(kosul, ad, ek=''):
    print(('GEÇTİ ' if kosul else 'KALDI ') + ad + ('' if kosul else f'  → {str(ek)[:240]}'))
    if not kosul:
        hatalar.append(ad)


def isi(kod, onc=()):
    return dict(kod=kod, ad='iş ' + kod, iyimser=2, olasi=5, kotumser=14, onculler=list(onc))


def proje(isler, **ek):
    return dict(id='p-dene', ad='Deneme', baslangic=(datetime.date.today() + datetime.timedelta(7)).isoformat(), isler=isler, **ek)


def ac(c, pr, ekran, dil='tr', bekle='main'):
    p = c.new_page(); p.on('pageerror', lambda e: hatalar.append('sayfa hatası: ' + str(e)[:160]))
    p.goto(B + dil); p.evaluate("v => localStorage.setItem('termin.v1', v)", json.dumps(dict(surum=1, projeler=[pr], ornekDegisiklik={})))
    p.goto('about:blank'); p.goto(B + dil + '#/p/p-dene/' + ekran); p.wait_for_selector(bekle, timeout=30000)
    return p


try:
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for riskli in (False, True):
            c = b.new_context(locale='tr-TR')
            pr = proje([isi('constructor'), isi('toString', ['constructor'])], **({'riskler': [dict(kod='R', ad='r', olasilik=1, iyimser=3, olasi=3, kotumser=3, isler=['toString'])]} if riskli else {}))
            p = ac(c, pr, 'nasil', bekle='.nasil'); kontrol('constructor' in p.inner_text('.nasil'), f'Nasıl ekranı "constructor" koduyla açılır (risk: {riskli})', p.inner_text('main')[:200]); c.close()
        for dil, soz in (('tr', 'öncülü B listede yok'), ('en', 'predecessor B is not in the list')):
            c = b.new_context(locale='tr-TR')
            x = ac(c, proje([isi('A'), isi('B', ['A']), isi('C', ['B'])]), 'isler', dil, '.sil'); y = c.new_page(); y.goto(B + dil + '#/p/p-dene/isler'); y.wait_for_selector('.sil')
            y.locator('.sil').nth(2).click(); x.wait_for_function("() => document.querySelectorAll('.sil').length === 2")
            f = x.locator('input.kod').nth(1); f.fill('B2'); f.press('Tab'); y.wait_for_function("() => [...document.querySelectorAll('input.kod')].some(e => e.value === 'B2')")
            y.locator('.geri-al button').first.click(); y.wait_for_function("() => document.querySelectorAll('.sil').length === 3")
            kontrol(soz in y.inner_text('.geri-al-kap'), f'{dil}: kurulamayan bağ söylenir', y.inner_text('.geri-al-kap')); kontrol(y.locator('.geri-al button.dugme').count() == 0, f'{dil}: iletide ikinci "Geri al" yok')
            f = y.locator('input.kod').nth(0); f.fill('A9'); f.press('Tab'); y.wait_for_timeout(300); kontrol(y.locator('.sil').count() == 3, f'{dil}: ileti açıkken kod değiştirmek ekranı bozmaz')
            y.locator('.sil').nth(2).click(); y.locator('.geri-al button.dugme').click(); y.wait_for_function("() => document.querySelectorAll('.sil').length === 3"); kontrol(y.locator('.geri-al').count() == 0, f'{dil}: tek sekmede geri al eskisi gibi'); c.close()
        c = b.new_context(locale='tr-TR'); p = c.new_page(); p.goto(B + 'tr'); p.wait_for_selector('input[accept*=json]', state='attached')
        yedek = json.dumps(dict(uygulama='termin-olasiligi', surum=1, projeler=[{**proje([isi('A')]), 'id': f'p-y{i}', 'ad': f'Proje {i}'} for i in range(60)]))
        p.set_input_files('input[accept*=json]', dict(name='termin-yedek.json', mimeType='application/json', buffer=yedek.encode()))
        p.wait_for_selector('.ileti'); kontrol('hata' not in (p.get_attribute('.ileti', 'class') or ''), '60 projelik yedek yüklenir', p.inner_text('.ileti'))
        kontrol(p.evaluate("() => JSON.parse(localStorage.getItem('termin.v1')).projeler.length") == 60, '60 projenin hepsi kayıtta'); b.close()
finally:
    sunucu.terminate()
print('TAMAM' if not hatalar else f'{len(hatalar)} HATA: {hatalar}'); sys.exit(1 if hatalar else 0)
