// Tarayıcı kaydı: kullanıcının projeleri ve değiştirilmiş örnekler yalnız bu tarayıcıda durur.
// Kayıt ve yedek dosyası güven sınırıdır: alanlar tek tek seçilir; tür, biçim ve uzunluk denetlenir (projeTemizle). Kimlik, iş
// kodu, tarih, durum ve bağ türü yalnız izinli biçimde alınır. Kullanıcının yazdığı metin süzülmez: "JavaScript: giriş ekranı"
// olağan bir iş adıdır, süzgeç uygulamanın kendi yedeğini reddettiriyordu (1 Ocak 2027). Metin ekrana yalnız metin olarak
// basılır: src/ altında HTML basan yol yoktur (tests/html-yolu.test.ts) ve tests/e2e/yedek_metni.py her ekranda dener.
import { SINIR, tarihGecerli } from '../cekirdek/ag.ts';
import { BAG_TURLERI } from '../cekirdek/tipler.ts';
import { DosyaHatasi } from '../cekirdek/ice-aktar.ts';
import { bugun } from '../cekirdek/takvim.ts';

const ANAHTAR = 'termin.v1';
// Tarayıcı kaydı en çok ~5 milyon karakterdir; yedeği girintiyle yazılınca birkaç katına çıkar. Sınır, uygulamanın verdiği hiçbir yedeği geri çevirmez.
export const YEDEK_SINIRI = 50 * 1024 * 1024;
const YEDEK_PROJE = 5000;
const KOD = /^[\p{L}\p{N}._-]{1,20}$/u;

function oku() {
  try {
    const ham = localStorage.getItem(ANAHTAR);
    return ham ? JSON.parse(ham) : null;
  } catch {
    return null;
  }
}

export function kayitVarMi() {
  try {
    const k = '__termin_deneme';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/** Üç süresi de boş olan işler: hata değil, henüz doldurulmamış. Hazır süre yazılmaz, sonuç süre girilince çıkar. */
export const suresiEksik = (p) => p.isler.filter((is) => is.durum !== 'bitti' && [is.iyimser, is.olasi, is.kotumser].every((x) => !Number.isFinite(x)));

/** Tek projeyi temizler. Geçersizse null döner. Kimlik biçimi bozuksa yenisi verilir. */
export function projeTemizle(p, yeniKimlik) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.isler)) return null;
  const metin = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n);
  const sayiMi = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
  const id = /^[a-z0-9-]{1,40}$/.test(String(p.id)) ? String(p.id) : yeniKimlik();
  const isler = p.isler.slice(0, SINIR.is).map((is) => {
    const t = {
      kod: metin(is?.kod, 20),
      ad: metin(is?.ad, SINIR.adUzunluk),
      iyimser: sayiMi(is?.iyimser),
      olasi: sayiMi(is?.olasi),
      kotumser: sayiMi(is?.kotumser),
      onculler: Array.isArray(is?.onculler) ? is.onculler.slice(0, SINIR.oncul + 1).map((o) => metin(o, 20)) : [],
    };
    // Bağ türleri (SS, FF, SF, öne çekme): bozuk kayıt atılır, öncül "bitince başlar" kalır
    const baglar = (Array.isArray(is?.baglar) ? is.baglar : [])
      .filter((b) => b && BAG_TURLERI.includes(b.tur) && typeof b.bekleme === 'number' && Number.isFinite(b.bekleme))
      .slice(0, 2 * (SINIR.oncul + 1))
      .map((b) => ({ oncul: metin(b.oncul, 20), tur: b.tur, bekleme: Math.min(Math.max(b.bekleme, -SINIR.sure), SINIR.sure) }));
    if (baglar.length) t.baglar = baglar;
    if (is?.sorumlu) t.sorumlu = metin(is.sorumlu, 80);
    if (is?.kategori) t.kategori = metin(is.kategori, 60);
    if (['bekliyor', 'devam', 'bitti'].includes(is?.durum)) t.durum = is.durum;
    if (typeof is?.gerceklesen === 'number' && Number.isFinite(is.gerceklesen)) t.gerceklesen = is.gerceklesen;
    return t;
  });
  const temiz = {
    id,
    ad: metin(p.ad, 120) || 'Proje',
    baslangic: tarihGecerli(String(p.baslangic)) ? String(p.baslangic) : bugun(),
    isler,
  };
  if (p.planTarihi && tarihGecerli(String(p.planTarihi))) temiz.planTarihi = String(p.planTarihi);
  if (p.durumTarihi && tarihGecerli(String(p.durumTarihi))) temiz.durumTarihi = String(p.durumTarihi);
  if (p.aciklama) temiz.aciklama = metin(p.aciklama, 400);
  if (Array.isArray(p.tatiller)) {
    const t = [...new Set(p.tatiller.slice(0, SINIR.tatil).map(String).filter(tarihGecerli))].sort();
    if (t.length) temiz.tatiller = t;
  }
  if (p.kaynakKisiti === true) temiz.kaynakKisiti = true;
  if (Array.isArray(p.riskler)) {
    const r = p.riskler.slice(0, SINIR.risk).filter((x) => x && typeof x === 'object').map((x) => ({
      kod: metin(x.kod, 20),
      ad: metin(x.ad, SINIR.adUzunluk),
      olasilik: sayiMi(x.olasilik),
      iyimser: sayiMi(x.iyimser),
      olasi: sayiMi(x.olasi),
      kotumser: sayiMi(x.kotumser),
      isler: Array.isArray(x.isler) ? x.isler.slice(0, SINIR.is).map((o) => metin(o, 20)) : [],
    }));
    if (r.length) temiz.riskler = r;
  }
  return temiz;
}

export function yukle() {
  const k = oku();
  const yeni = () => 'p-' + Math.random().toString(36).slice(2, 10);
  if (!k || !Array.isArray(k.projeler)) return { projeler: [], ornekDegisiklik: {} };
  const projeler = k.projeler.map((p) => projeTemizle(p, yeni)).filter(Boolean);
  const ornekDegisiklik = {};
  for (const [id, p] of Object.entries(k.ornekDegisiklik || {})) {
    if (!/^ornek-[a-z]+$/.test(id)) continue;
    const t = projeTemizle(p, () => id);
    if (t) ornekDegisiklik[id] = { ...t, id };
  }
  return { projeler, ornekDegisiklik };
}

/**
 * Üç yollu birleştirme: bu sekmenin son bildiği hâl (`onceki`) ile şimdiki hâli (`yeni`) arasındaki fark, depodaki
 * güncel hâle uygulanır. Böylece öbür sekmede yapılan değişiklik, bu sekmenin eski listesiyle ezilmez.
 */
export function birlestir(onceki, yeni, depodaki) {
  const harita = (l) => new Map(l.map((p) => [p.id, p]));
  const o = harita(onceki.projeler), y = harita(yeni.projeler), sonuc = harita(depodaki.projeler);
  for (const id of o.keys()) if (!y.has(id)) sonuc.delete(id);
  for (const [id, p] of y) if (o.get(id) !== p) sonuc.set(id, p);
  const ornek = { ...depodaki.ornekDegisiklik };
  for (const id of Object.keys(onceki.ornekDegisiklik)) if (!yeni.ornekDegisiklik[id]) delete ornek[id];
  for (const [id, p] of Object.entries(yeni.ornekDegisiklik)) if (onceki.ornekDegisiklik[id] !== p) ornek[id] = p;
  return { projeler: [...sonuc.values()], ornekDegisiklik: ornek };
}

/** Öbür sekmeden gelen kayıtta değişmemiş projelerin nesnesi korunur; yoksa buradaki sonuç ve senaryo boşuna silinir. */
export function ayniyiKoru(eski, yeni) {
  const esit = (a, b) => a && JSON.stringify(projeTemizle(a, () => a.id)) === JSON.stringify(b);
  const e = new Map(eski.projeler.map((p) => [p.id, p]));
  const sec = (a, b) => (esit(a, b) ? a : b);
  return {
    projeler: yeni.projeler.map((p) => sec(e.get(p.id), p)),
    ornekDegisiklik: Object.fromEntries(Object.entries(yeni.ornekDegisiklik).map(([id, p]) => [id, sec(eski.ornekDegisiklik[id], p)])),
  };
}

/** Öbür sekme kaydı değiştirince çağrılır. Dönen işlev dinlemeyi bırakır. */
export function kayitDinle(f) {
  const g = (e) => (e.key === ANAHTAR || e.key === null) && f();
  addEventListener('storage', g);
  return () => removeEventListener('storage', g);
}

/** Bu sekmenin değişikliklerini depodaki güncel kayda işler. Yazılamazsa (yer doldu, kayıt kapalı) false. */
export function kaydet(onceki, yeni) {
  try {
    const durum = birlestir(onceki, yeni, yukle());
    localStorage.setItem(ANAHTAR, JSON.stringify({ surum: 1, projeler: durum.projeler, ornekDegisiklik: durum.ornekDegisiklik }));
    return true;
  } catch {
    return false;
  }
}

/** Yedek dosyası (JSON) → projeler. Hata metni fırlatır. */
export function yedektenOku(metin, yeniKimlik) {
  if (metin.length > YEDEK_SINIRI) throw new DosyaHatasi('buyuk', '50 MB', '50');
  let j;
  try {
    j = JSON.parse(metin);
  } catch {
    throw new DosyaHatasi('yedek_json', 'JSON');
  }
  const liste = Array.isArray(j?.projeler) ? j.projeler : Array.isArray(j?.isler) ? [j] : null;
  if (!liste) throw new DosyaHatasi('yedek_bicim', 'projeler');
  if (liste.length > YEDEK_PROJE) throw new DosyaHatasi('yedek_cok', `> ${YEDEK_PROJE}`);
  const sonuc = liste.map((p) => projeTemizle(p, yeniKimlik)).filter(Boolean);
  for (const p of sonuc) for (const is of p.isler) if (is.kod && !KOD.test(is.kod)) is.kod = is.kod.replace(/[^\p{L}\p{N}._-]/gu, '').slice(0, 20) || 'X';
  if (!sonuc.length) throw new DosyaHatasi('yedek_bicim', '0');
  return sonuc;
}

export function yedekMetni(projeler) {
  return JSON.stringify({ uygulama: 'termin-olasiligi', surum: 1, tarih: new Date().toISOString(), projeler }, null, 2);
}
