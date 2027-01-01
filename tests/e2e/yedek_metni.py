"""Kullanıcının kendi yedeği (1 Ocak 2027): "JavaScript: giriş ekranı" adlı iş ya da "<form onay = 3>" yazan not yedeği durdurmaz.
Metin süzülmez; ekrana metin olarak basıldığını bu test gösterir: bütün metin alanlarına işaretli metin konur, yedek ekrandan
yüklenir, her ekran iki dilde ve yazdırma görünümünde açılır, hiçbirinde öğe oluşmaz. Sonra yedek alınır, içerik birebir aynıdır.
Önce: npm run build. Kullanım: python3 tests/e2e/yedek_metni.py"""
import json, os, socket, subprocess, sys, tempfile, time, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

KOK = Path(__file__).resolve().parents[2]
s = socket.socket(); s.bind(('127.0.0.1', 0)); PORT = s.getsockname()[1]; s.close()
B = f'http://127.0.0.1:{PORT}'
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


IZ = '"\'><b data-izli="1">işaretli</b><a data-izli="1" href="#x">bağ</a></textarea></option>'
OLAGAN = ['JavaScript: giriş ekranı', 'Kurulum <form onay = 3>', 'Onay = 3 gün, Online = evet', '<script> etiketi & "tırnak"', "<iframe> 'test'"]


def proje(kimlik, metinler, aciklama):
    m = lambda i: metinler[i % len(metinler)]
    isler = [{'kod': k, 'ad': m(i)[:120], 'iyimser': 2, 'olasi': 3 + i, 'kotumser': 9 + i, 'onculler': o, 'sorumlu': m(i + 1)[:80], 'kategori': m(i + 2)[:60]}
             for i, (k, o) in enumerate([('A', []), ('B', ['A']), ('C', ['A']), ('D', ['B', 'C'])])]
    return {'id': kimlik, 'ad': m(0)[:120], 'baslangic': '2027-02-01', 'isler': isler, 'planTarihi': '2027-03-01', 'aciklama': aciklama[:400], 'kaynakKisiti': True,
            'riskler': [{'kod': 'R1', 'ad': m(3)[:120], 'olasilik': 0.5, 'iyimser': 1, 'olasi': 2, 'kotumser': 4, 'isler': ['A', 'D']}]}


with sync_playwright() as p:
    t = p.chromium.launch(args=['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
    c = t.new_context(viewport={'width': 1366, 'height': 900}, locale='tr-TR', accept_downloads=True)
    c.set_default_timeout(15000)
    pg = c.new_page()
    pg.on('dialog', lambda d: d.accept())
    pg.on('pageerror', lambda e: kontrol(False, 'sayfa hatası', e))
    klasor = Path(tempfile.mkdtemp())

    def yukle(projeler, ad='yedek.json'):
        f = klasor / ad; f.write_text(json.dumps({'uygulama': 'termin-olasiligi', 'surum': 1, 'projeler': projeler}), encoding='utf-8')
        pg.goto(B + '/?dil=tr#/'); pg.reload()
        pg.locator('input[type=file][accept*="json"]').set_input_files(str(f))
        pg.locator('.ileti').first.wait_for()
        return pg.locator('.ileti').first.inner_text()

    def yedekAl():
        pg.goto(B + '/?dil=tr#/'); pg.reload(); pg.wait_for_timeout(300)
        if not pg.get_by_text('Tüm projeleri yedekle').count():
            return [{'isler': [{'ad': None, 'kod': ''}], 'id': '', 'baslangic': ''}]  # kayıtlı proje yok
        with pg.expect_download() as d:
            pg.get_by_text('Tüm projeleri yedekle').click()
        f = klasor / 'alinan.json'; d.value.save_as(f)
        return json.loads(f.read_text(encoding='utf-8'))['projeler']

    def sil():
        pg.goto(B + '/?dil=tr#/'); pg.evaluate("() => localStorage.removeItem('termin.v1')"); pg.reload()

    # 1) Olağan metin: yükle, yedek al, sil, o yedeği yükle, yeniden al.
    kendi = [proje(f'p-olagan{i}', OLAGAN[i:] + OLAGAN[:i], 'Not: ' + ' · '.join(OLAGAN)) for i in range(len(OLAGAN))]
    ileti = yukle(kendi)
    ilk = yedekAl() if 'geçersiz' not in ileti else []
    kontrol(ilk == kendi, 'Olağan metin taşıyan yedek birebir yüklenir', ileti or ilk[:1])
    sil()
    ileti = yukle(ilk)
    kontrol(bool(ilk) and yedekAl() == ilk, 'Uygulamanın kendi aldığı yedek birebir geri döner', ileti)

    # 2) Bütün metin alanlarında işaretli metin: her ekranda yazı olarak görünür, öğe olmaz.
    sil()
    ileti = yukle([proje('p-izli', [IZ], IZ)])
    kontrol('geçersiz' not in ileti, 'İşaretli metin taşıyan yedek yüklenir', ileti)
    gorunen, oge = [], []

    def bak(ad):
        pg.evaluate("() => document.querySelectorAll('details').forEach(d => d.open = true)"); pg.wait_for_timeout(80)
        n, var = pg.evaluate("() => [document.querySelectorAll('[data-izli]').length, document.body.innerText.toLowerCase().includes('data-izli') || [...document.querySelectorAll('input,textarea')].some(x => x.value.includes('data-izli'))]")
        if n: oge.append(ad)
        if var: gorunen.append(ad)

    for dil in ('tr', 'en'):
        pg.goto(B + f'/?dil={dil}#/'); pg.reload(); pg.wait_for_timeout(300); bak(dil + ' projeler')
        pg.goto(B + f'/?dil={dil}#/p/p-izli/sonuc'); pg.reload(); pg.wait_for_timeout(1500)
        for h in pg.evaluate("() => [...document.querySelectorAll('a[href^=\"#/p/p-izli/\"]')].map(a => a.getAttribute('href'))") or ['#/p/p-izli/sonuc', '#/p/p-izli/isler']:
            pg.goto(B + f'/?dil={dil}' + h); pg.wait_for_timeout(1000); bak(dil + ' ' + h.split('/')[-1])
            # Ekrandaki düğmeler ek kutu açar (kritik iş, ağ kutusu, önizleme); silme ve dosya düğmeleri atlanır.
            for i in range(min(pg.locator('main svg [tabindex], main button[aria-expanded]').count(), 6)):
                pg.locator('main svg [tabindex], main button[aria-expanded]').nth(i).click(force=True); bak(dil + ' ' + h.split('/')[-1] + ' ayrıntı')
            pg.emulate_media(media='print'); bak(dil + ' ' + h.split('/')[-1] + ' yazdırma'); pg.emulate_media(media='screen')
    ekranlar = sorted(set(gorunen)); print('metnin göründüğü ekranlar:', ', '.join(ekranlar))
    kontrol(not oge, 'Hiçbir ekranda metinden öğe oluşmaz', oge)
    kontrol(all(any(g.startswith(d + ' ') and y in g for g in ekranlar) for d in ('tr', 'en') for y in ('projeler', 'isler', 'sonuc')) and any('yazdırma' in g for g in ekranlar), 'Metin yazı olarak görünüyor (deneme boşa dönmüyor)', ekranlar)
    kontrol(yedekAl()[0]['isler'][0]['ad'] == IZ[:120], 'İşaretli metin de yedekte aynen durur')

    # 3) Yapısal alanlar izinli biçime uyar: kimlik, iş kodu, bağ türü, durum, tarih.
    sil()
    bozuk = proje('p-yapi', ['İş'], 'not'); bozuk['id'] = IZ; bozuk['baslangic'] = IZ
    bozuk['isler'][0].update(kod=IZ, durum=IZ, baglar=[{'oncul': 'B', 'tur': IZ, 'bekleme': 1}])
    yukle([bozuk]); x = yedekAl()[0]; a = x['isler'][0]
    import re
    kontrol(re.fullmatch(r'[a-z0-9-]{1,40}', x['id']) and re.fullmatch(r'\d{4}-\d\d-\d\d', x['baslangic']) and not re.search('[<>"]', a['kod']) and 'durum' not in a and 'baglar' not in a, 'Yapısal alan biçime uymuyorsa alınmaz', (x['id'], x['baslangic'], a))
    t.close()
sunucu.terminate()
print('SONUÇ', f'KALDI {len(hatalar)}' if hatalar else 'yedek metni testi geçti')
sys.exit(1 if hatalar else 0)
