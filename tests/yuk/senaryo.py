"""Termin Olasılığı yük senaryosu: proje yöneticilerinin ekranı gerçekte nasıl kullandığı.

Kaynak çerçeve: ysfdurak.com/sablonlar/kurum-paketi/yuk/tarayici.py (katman 1) ve oynat.mjs (katman 2).
Benzetim (Monte Carlo) tarayıcıda, bir Web Worker'da çalışır; sunucu yalnız sayfayı ve statik dosyaları verir.
Bu yüzden yük testinin ölçtüğü şey sayfa ve dosya teslimidir; kullanıcının veri girmesi sunucuya istek doğurmaz.
Senaryo yine de ekrandaki gerçek akışı izler ki istek dizisi (sayfa, betik, stil, worker) arayüzünkiyle aynı olsun.

Roller (alan gözüyle):
- planlayici: proje açar, sonuç eğrisine bakar, işleri ve senaryoyu inceler.
- yonetici: yalnız sonuç ekranına bakar (telefondan da gelir).

Kurum kipi (kurumun kendi sunucusu, kurulum/KURULUM.md): hesap yok, fark sunucu ayarındadır. MCP kapalı, "Geri bildirim
ver" kurumun adresine gider (TERMIN_GERI_BILDIRIM_ADRES), ölçüm yüklenmez ve sayfa dışarıya hiç istek atmaz ("Dışarıya ne
gider? Hiçbir şey"). YUK_KURUM_GERI_BILDIRIM verilirse senaryo bu kipte koşar: girişte sayfadaki geri bildirim adresinin
kurumunki olduğuna, her adımda uygulamanın kendi adresi dışına istek gitmediğine bakar; bozuksa adım düşer. PR'da ci.yml
demo koşusundan sonra kurum ayarlı ikinci sunucuyla koşar (ysfdurak.com#887 karar 8). Değişken yoksa demo davranışı aynı.
"""
import os
import random
from urllib.parse import urlsplit

ROLLER = {"planlayici": 3, "yonetici": 1}
ROL_EKRAN = {"yonetici": 390}
DUSUNME = {"planlayici": (15, 45), "yonetici": (20, 60)}
ADRES = {}
PROJELER = ["ornek-yontem"]
KURUM_GERI_BILDIRIM = os.environ.get("YUK_KURUM_GERI_BILDIRIM")
DIS_ISTEK = {}


def dis_istek_denetle(sayfa):
    """Kurum kipinde uygulamanın kendi adresi dışına giden istek varsa adım düşer (demo kipinde bir şey yapmaz)."""
    if KURUM_GERI_BILDIRIM and DIS_ISTEK.get(id(sayfa)):
        raise RuntimeError(f"kurum kurulumu dışarıya istek attı: {', '.join(sorted(set(DIS_ISTEK[id(sayfa)])))}")


def basla(sayfa, adres, rol):
    ADRES[id(sayfa)] = adres
    if KURUM_GERI_BILDIRIM:
        kok = urlsplit(adres).netloc
        DIS_ISTEK[id(sayfa)] = []
        sayfa.on("request", lambda r: DIS_ISTEK[id(sayfa)].append(urlsplit(r.url).netloc)
                 if urlsplit(r.url).scheme in ("http", "https", "ws", "wss") and urlsplit(r.url).netloc != kok else None)
    sayfa.goto(adres)
    sayfa.get_by_role("button", name="TR").click()
    sayfa.wait_for_selector("text=Yöntem örneği")
    if KURUM_GERI_BILDIRIM:
        gb = sayfa.locator('meta[name="geri-bildirim"]').get_attribute("data-adres")
        if gb != KURUM_GERI_BILDIRIM:
            raise RuntimeError(f"geri bildirim kurumun adresine gitmiyor: sayfada {gb!r}, ayarda {KURUM_GERI_BILDIRIM!r}")
        dis_istek_denetle(sayfa)


def git(sayfa, yol, bekle):
    hedef = ADRES[id(sayfa)] + yol
    # Aynı #/adrese goto hashchange doğurmaz: kullanıcı menüye basmış gibi yenile
    if sayfa.url == hedef:
        sayfa.reload()
    else:
        sayfa.goto(hedef)
    sayfa.wait_for_selector(bekle)
    dis_istek_denetle(sayfa)


def projeler(sayfa):
    git(sayfa, "", "text=Yöntem örneği")


def proje_ac(sayfa):
    projeler(sayfa)
    sayfa.get_by_role("link", name="Aç").nth(random.randrange(sayfa.get_by_role("link", name="Aç").count())).click()
    sayfa.wait_for_selector("text=Bitiş olasılığı eğrisi")
    dis_istek_denetle(sayfa)


def sonuc(sayfa):
    git(sayfa, f"#/p/{random.choice(PROJELER)}/sonuc", "text=Bitiş olasılığı eğrisi")


def isler(sayfa):
    proje_ac(sayfa)
    sayfa.get_by_role("link", name="İşler").first.click()
    sayfa.wait_for_selector("main table, main input")
    dis_istek_denetle(sayfa)


def senaryo(sayfa):
    proje_ac(sayfa)
    sayfa.get_by_role("link", name="Senaryo").first.click()
    sayfa.wait_for_selector("main h2, main h3")
    dis_istek_denetle(sayfa)


ADIMLAR = {
    "planlayici": [("proje_ac", proje_ac), ("isler", isler), ("senaryo", senaryo), ("sonuc", sonuc)],
    "yonetici": [("sonuc", sonuc), ("projeler", projeler), ("proje_ac", proje_ac)],
}
