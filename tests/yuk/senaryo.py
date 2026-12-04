"""Termin Olasılığı yük senaryosu: proje yöneticilerinin ekranı gerçekte nasıl kullandığı.

Kaynak çerçeve: ysfdurak.com/sablonlar/kurum-paketi/yuk/tarayici.py (katman 1) ve oynat.mjs (katman 2).
Benzetim (Monte Carlo) tarayıcıda, bir Web Worker'da çalışır; sunucu yalnız sayfayı ve statik dosyaları verir.
Bu yüzden yük testinin ölçtüğü şey sayfa ve dosya teslimidir; kullanıcının veri girmesi sunucuya istek doğurmaz.
Senaryo yine de ekrandaki gerçek akışı izler ki istek dizisi (sayfa, betik, stil, worker) arayüzünkiyle aynı olsun.

Roller (alan gözüyle):
- planlayici: proje açar, sonuç eğrisine bakar, işleri ve senaryoyu inceler.
- yonetici: yalnız sonuç ekranına bakar (telefondan da gelir).
"""
import random

ROLLER = {"planlayici": 3, "yonetici": 1}
ROL_EKRAN = {"yonetici": 390}
DUSUNME = {"planlayici": (15, 45), "yonetici": (20, 60)}
ADRES = {}
PROJELER = ["ornek-yontem"]


def basla(sayfa, adres, rol):
    ADRES[id(sayfa)] = adres
    sayfa.goto(adres)
    sayfa.get_by_role("button", name="TR").click()
    sayfa.wait_for_selector("text=Yöntem örneği")


def git(sayfa, yol, bekle):
    hedef = ADRES[id(sayfa)] + yol
    # Aynı #/adrese goto hashchange doğurmaz: kullanıcı menüye basmış gibi yenile
    if sayfa.url == hedef:
        sayfa.reload()
    else:
        sayfa.goto(hedef)
    sayfa.wait_for_selector(bekle)


def projeler(sayfa):
    git(sayfa, "", "text=Yöntem örneği")


def proje_ac(sayfa):
    projeler(sayfa)
    sayfa.get_by_role("link", name="Aç").nth(random.randrange(sayfa.get_by_role("link", name="Aç").count())).click()
    sayfa.wait_for_selector("text=Bitiş olasılığı eğrisi")


def sonuc(sayfa):
    git(sayfa, f"#/p/{random.choice(PROJELER)}/sonuc", "text=Bitiş olasılığı eğrisi")


def isler(sayfa):
    proje_ac(sayfa)
    sayfa.get_by_role("link", name="İşler").first.click()
    sayfa.wait_for_selector("main table, main input")


def senaryo(sayfa):
    proje_ac(sayfa)
    sayfa.get_by_role("link", name="Senaryo").first.click()
    sayfa.wait_for_selector("main h2, main h3")


ADIMLAR = {
    "planlayici": [("proje_ac", proje_ac), ("isler", isler), ("senaryo", senaryo), ("sonuc", sonuc)],
    "yonetici": [("sonuc", sonuc), ("projeler", projeler), ("proje_ac", proje_ac)],
}
