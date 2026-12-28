// İş ağı: doğrulama, sıralama (topolojik), kritik yol.
import { gecenIsGunu, isGunuSay } from './takvim.ts';
import { BAG_TURLERI, BEKLEME, OZET_UCU, type Bulgu, type Is, type Proje, type Risk } from './tipler.ts';

export const SINIR = { is: 500, oncul: 30, sure: 5000, kodUzunluk: 20, adUzunluk: 120, tatil: 400, risk: 30 } as const;
const KOD_BICIM = /^[\p{L}\p{N}._-]{1,20}$/u;
const TARIH = /^\d{4}-\d{2}-\d{2}$/;

/** Bitmiş ve gerçek süresi girilmiş iş sabit süreli sayılır. */
export function bittiMi(is: Is): boolean {
  return is.durum === 'bitti' && typeof is.gerceklesen === 'number' && Number.isFinite(is.gerceklesen);
}

/** Simülasyonda kullanılacak üç nokta: biten işte gerçekleşen süre, diğerlerinde tahmin. */
export function ucNokta(is: Is): [number, number, number] {
  if (bittiMi(is)) {
    const g = is.gerceklesen as number;
    return [g, g, g];
  }
  return [is.iyimser, is.olasi, is.kotumser];
}

/** Dosyada olmayan, içe aktarmanın eklediği satırlar: "Faz (bitiş)" ucu ve "Bekleme: A → B". Durumlarını kullanıcı bilmez. */
const ozetUcuMu = (is: Is) => (is.kategori === OZET_UCU.tr || is.kategori === OZET_UCU.en) && is.kotumser === 0;
const beklemeMi = (is: Is) => (is.kategori === BEKLEME.tr || is.kategori === BEKLEME.en) && /^(Bekleme|Wait): .+ → /.test(is.ad || '') && is.iyimser === is.kotumser;
export const araSatirMi = (is: Is) => ozetUcuMu(is) || beklemeMi(is);

/**
 * Ara satırların durumu komşularından çıkar (28 Aralık 2026: biten fazın "Faz (bitiş)" satırı bitmemiş sayılıyor, sonraki iş
 * 18 yerine 22. güne kayıyordu; iki ucu bitmiş bekleme düşüyor, plan 14 yerine 7 gün çıkıyordu):
 * özet ucu, öncüllerinin hepsi bitmişse biter; bekleme, öncülü bitmiş ve ardılı başlamışsa biter. Kullanıcının yazdığı durum kalır.
 * Ara satırı olmayan projede aynı dizi döner.
 */
export function etkinIsler(isler: Is[]): Is[] {
  if (!isler.some(araSatirMi)) return isler;
  const indeks = new Map(isler.map((is, i) => [is.kod, i]));
  const basladi = new Set<string>();
  for (const is of isler) if (is.durum === 'devam' || is.durum === 'bitti') for (const o of is.onculler) basladi.add(o);
  const son = new Map<number, boolean>();
  const bitti = (i: number | undefined): boolean => {
    if (i === undefined) return false;
    if (son.has(i)) return son.get(i)!;
    son.set(i, false); // döngüde bitmemiş say
    const is = isler[i];
    const v = bittiMi(is) || (araSatirMi(is) && !is.durum?.match(/devam|bitti/) && is.onculler.length > 0 && (ozetUcuMu(is) || basladi.has(is.kod)) && is.onculler.every((o) => bitti(indeks.get(o))));
    son.set(i, v);
    return v;
  };
  return isler.map((is, i) => (araSatirMi(is) && !bittiMi(is) && bitti(i) ? { ...is, durum: 'bitti' as const, gerceklesen: is.olasi } : is));
}

/** Projede yapılacak iş kaldı mı? Ara satırlar kendi başına iş sayılmaz. */
export const hepsiBitti = (p: Proje): boolean => etkinIsler(p.isler).every(bittiMi);

/** Ara satırın ardındaki gerçek işler; bekleme süresi birikir. Gerçek işin kendisi döner. */
function gercekOnculler(isler: Is[], indeks: Map<string, number>, j: number, bekleme = 0, gorulen = new Set<number>()): { j: number; bekleme: number }[] {
  const is = isler[j];
  if (!araSatirMi(is) || !is.onculler.length) return [{ j, bekleme }];
  if (gorulen.has(j)) return [];
  gorulen.add(j);
  return is.onculler.flatMap((o) => gercekOnculler(isler, indeks, indeks.get(o)!, bekleme + is.olasi, gorulen));
}

/** Henüz doldurulmamış risk satırı: hesaba girmez, hata da sayılmaz (yarım dolu satır hatadır). */
export function riskBos(r: Risk): boolean {
  return [r?.olasilik, r?.iyimser, r?.olasi, r?.kotumser].every((x) => !Number.isFinite(x));
}

/**
 * Proje geçmişte başlamış, bitmemiş iş var ama veri tarihi yok: hesap bitmemiş işleri geçmişe yazar.
 * Bugünün tarihi dışarıdan verilir; çekirdek saate bakmaz.
 */
export function veriTarihiGerekli(p: Proje, bugunTarih: string): boolean {
  if (p.durumTarihi || !tarihGecerli(p.baslangic) || p.baslangic >= bugunTarih) return false;
  return etkinIsler(p.isler).some((is) => is.durum !== 'bitti') || bitenSonu(p) > isGunuSay(p.baslangic, bugunTarih, p.tatiller);
}

/** Bütün işler bittiyse gerçekleşen sürelerle proje sonu (iş günü); süresi eksik ya da bağı bozuk projede 0. */
function bitenSonu(p: Proje): number {
  const isler = etkinIsler(p.isler);
  const indeks = new Map(isler.map((is, i) => [is.kod, i]));
  if (!isler.every((is) => bittiMi(is) && is.onculler.every((o) => indeks.has(o)))) return 0;
  const bitis = isler.map(() => 0);
  for (const i of siraBul(isler).sira) bitis[i] = Math.max(0, ...isler[i].onculler.map((o) => bitis[indeks.get(o)!])) + (isler[i].gerceklesen as number);
  return Math.max(0, ...bitis);
}

/** Veri tarihi girilmiş ama bugünden eski ve iş sürüyor: kendiliğinden güncellenmez (durumlar da eskidir), uyarılır. */
export function veriTarihiEski(p: Proje, bugunTarih: string): boolean {
  return !!p.durumTarihi && tarihGecerli(p.durumTarihi) && p.durumTarihi < bugunTarih && etkinIsler(p.isler).some((is) => is.durum !== 'bitti');
}

export function tarihGecerli(t: string): boolean {
  if (!TARIH.test(t)) return false;
  const d = new Date(t + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

/**
 * Projeyi denetler. Hata varsa simülasyon çalışmaz; uyarılar yalnızca gösterilir.
 * Kurallar kapsam dokümanındaki "Doğrulama kuralları" bölümünden.
 * `bugunTarih` verilirse eksik veri tarihi de uyarılır.
 */
export function dogrula(p: Proje, bugunTarih?: string): Bulgu[] {
  const b: Bulgu[] = [];
  const isler = Array.isArray(p?.isler) ? p.isler : [];
  if (!isler.length) return [{ seviye: 'hata', kod: 'bos_proje' }];
  if (isler.length > SINIR.is) return [{ seviye: 'hata', kod: 'cok_is', deger: String(SINIR.is) }];
  if (!p.baslangic || !tarihGecerli(p.baslangic)) b.push({ seviye: 'hata', kod: 'tarih_bicim', deger: 'baslangic' });
  if (p.planTarihi) {
    if (!tarihGecerli(p.planTarihi)) b.push({ seviye: 'hata', kod: 'tarih_bicim', deger: 'planTarihi' });
    else if (p.baslangic && tarihGecerli(p.baslangic) && p.planTarihi < p.baslangic) b.push({ seviye: 'hata', kod: 'plan_once' });
  }
  if (p.durumTarihi && (!tarihGecerli(p.durumTarihi) || (tarihGecerli(p.baslangic) && p.durumTarihi < p.baslangic))) b.push({ seviye: 'hata', kod: 'tarih_bicim', deger: 'durumTarihi' });
  const tatiller = Array.isArray(p.tatiller) ? p.tatiller : [];
  if (tatiller.length > SINIR.tatil) b.push({ seviye: 'hata', kod: 'cok_tatil', deger: String(SINIR.tatil) });
  else {
    const kotu = tatiller.find((t) => typeof t !== 'string' || !tarihGecerli(t));
    if (kotu !== undefined) b.push({ seviye: 'hata', kod: 'tatil_bicim', deger: String(kotu).slice(0, 20) });
  }

  const kodlar = new Map<string, number>();
  for (const is of isler) {
    const kod = String(is?.kod ?? '').trim();
    if (!kod) {
      b.push({ seviye: 'hata', kod: 'kod_bos', isler: [String(is?.ad ?? '')] });
      continue;
    }
    if (!KOD_BICIM.test(kod)) b.push({ seviye: 'hata', kod: 'kod_bicim', isler: [kod.slice(0, 30)] });
    kodlar.set(kod, (kodlar.get(kod) || 0) + 1);
  }
  for (const [kod, adet] of kodlar) if (adet > 1) b.push({ seviye: 'hata', kod: 'kod_tekrar', isler: [kod] });

  for (const is of isler) {
    const kod = String(is?.kod ?? '');
    if (!String(is?.ad ?? '').trim()) b.push({ seviye: 'hata', kod: 'ad_bos', isler: [kod] });
    const ucu = [is.iyimser, is.olasi, is.kotumser];
    if (bittiMi(is)) {
      if ((is.gerceklesen as number) < 0) b.push({ seviye: 'hata', kod: 'negatif', isler: [kod] });
      else if ((is.gerceklesen as number) > SINIR.sure) b.push({ seviye: 'hata', kod: 'cok_buyuk', isler: [kod], deger: String(SINIR.sure) });
    } else if (is.durum === 'bitti') {
      b.push({ seviye: 'hata', kod: 'bitti_sure_yok', isler: [kod] });
    } else if (ucu.some((x) => typeof x !== 'number' || !Number.isFinite(x))) {
      b.push({ seviye: 'hata', kod: 'sayi_degil', isler: [kod] });
    } else if (ucu.some((x) => x < 0)) {
      b.push({ seviye: 'hata', kod: 'negatif', isler: [kod] });
    } else if (ucu.some((x) => x > SINIR.sure)) {
      b.push({ seviye: 'hata', kod: 'cok_buyuk', isler: [kod], deger: String(SINIR.sure) });
    } else if (!(is.iyimser <= is.olasi && is.olasi <= is.kotumser)) {
      b.push({ seviye: 'hata', kod: 'sira', isler: [kod] });
    } else if (is.iyimser === is.kotumser && is.kotumser > 0 && is.kategori !== BEKLEME.tr && is.kategori !== BEKLEME.en) {
      // Süresi sıfır olan kilometre taşı ve dosyadan gelen bekleme bilerek sabittir
      b.push({ seviye: 'uyari', kod: 'tek_nokta', isler: [kod] });
    }
    const onc = Array.isArray(is.onculler) ? is.onculler : [];
    if (onc.length > SINIR.oncul) b.push({ seviye: 'hata', kod: 'cok_oncul', isler: [kod], deger: String(SINIR.oncul) });
    for (const o of onc) {
      if (o === kod) b.push({ seviye: 'hata', kod: 'kendine_oncul', isler: [kod] });
      else if (!kodlar.has(o)) b.push({ seviye: 'hata', kod: 'bilinmeyen_oncul', isler: [kod], deger: String(o).slice(0, 30) });
    }
  }
  riskDenetle(p, kodlar, b);
  if (b.some((x) => x.seviye === 'hata')) return b;

  const sira = siraBul(isler);
  if (!sira.tamam) {
    b.push({ seviye: 'hata', kod: 'dongu', isler: donguKodlari(isler, sira.dongu) });
    return b;
  }

  // Kopuk iş: birden çok işli projede ne öncülü ne ardılı olan iş (büyük ihtimalle bağımlılık unutulmuş).
  if (isler.length > 1) {
    const ardilVar = new Set<string>();
    for (const is of isler) for (const o of is.onculler) ardilVar.add(o);
    const kopuk = isler.filter((is) => !is.onculler.length && !ardilVar.has(is.kod)).map((is) => is.kod);
    if (kopuk.length) b.push({ seviye: 'uyari', kod: 'kopuk', isler: kopuk });
  }

  bitenleriDenetle(p, etkinIsler(isler), sira.sira, b);
  if (bugunTarih && veriTarihiGerekli(p, bugunTarih)) b.push({ seviye: 'uyari', kod: 'veri_tarihi_yok' });
  if (bugunTarih && veriTarihiEski(p, bugunTarih)) b.push({ seviye: 'uyari', kod: 'veri_tarihi_eski', deger: p.durumTarihi });
  if (bugunTarih && p.baslangic > bugunTarih) {
    const basladi = isler.filter((is) => is.durum === 'bitti' || is.durum === 'devam').map((is) => is.kod);
    if (basladi.length) b.push({ seviye: 'uyari', kod: 'baslangic_gelecek', isler: basladi, deger: p.baslangic });
  }

  // Aynı sorumluya paralel yürüyebilen iki iş verilmişse ve kaynak kısıtı kapalıysa bunu söyler.
  darAralik(isler, b);
  // Kaynak kısıtı açıksa araç bu işleri zaten sıraya koyar; uyarıya gerek yok.
  if (p.kaynakKisiti) {
    // Sorumlu hücresi tek kaynak sayılır; "Ali, Veli" yazılırsa Ali başka işte aynı anda çalışabilir görünür.
    const cok = isler.filter((is) => !bittiMi(is) && /[,;/&+]/.test(is.sorumlu || ''));
    if (cok.length) b.push({ seviye: 'uyari', kod: 'cok_sorumlu', isler: cok.map((is) => is.kod), deger: cok[0].sorumlu });
    return b;
  }
  const atalar = ataKumeleri(isler, sira.sira);
  const sorumluya = new Map<string, Is[]>();
  for (const is of isler) {
    const s = (is.sorumlu || '').trim();
    if (s && !bittiMi(is)) sorumluya.set(s, [...(sorumluya.get(s) || []), is]);
  }
  for (const [s, liste] of sorumluya) {
    for (let i = 0; i < liste.length; i++) {
      for (let j = i + 1; j < liste.length; j++) {
        const x = liste[i].kod;
        const y = liste[j].kod;
        if (!atalar.get(x)!.has(y) && !atalar.get(y)!.has(x)) {
          b.push({ seviye: 'uyari', kod: 'cakisan_sorumlu', isler: [x, y], deger: s });
        }
      }
    }
  }
  return b;
}

/**
 * Biten işler kendi içinde tutarlı mı: öncülü bitmeden bitmiş iş ve veri tarihine kadar geçen süreye sığmayan
 * gerçekleşen süre. Hesap ikisinde de biten işi geleceğe taşımaz; uyarı verinin düzeltilmesi için.
 */
function bitenleriDenetle(p: Proje, isler: Is[], sira: number[], b: Bulgu[]): void {
  const indeks = new Map(isler.map((is, i) => [is.kod, i]));
  const ust = p.durumTarihi ? isGunuSay(p.baslangic, p.durumTarihi, p.tatiller) : Infinity;
  const gecen = p.durumTarihi ? gecenIsGunu(p.baslangic, p.durumTarihi, p.tatiller) : 0;
  const bitis = new Float64Array(isler.length);
  /** Beklemesiz bitiş: gerçekte ne kadar beklendiği bilinmez, "sığmıyor" uyarısı yalnız işlerin süresine bakar. */
  const enErken = new Float64Array(isler.length);
  /** Bitmemiş öncüller, ara satır yerine ardındaki gerçek işin koduyla. */
  const bitmeyen = (o: string) => [...new Set(gercekOnculler(isler, indeks, indeks.get(o)!).map((x) => isler[x.j]).filter((x) => !bittiMi(x)).map((x) => x.kod))];
  const uzun: string[] = [];
  for (const i of sira) {
    const is = isler[i];
    if (!bittiMi(is)) {
      if (is.durum === 'devam') for (const o of new Set(is.onculler.flatMap(bitmeyen))) b.push({ seviye: 'uyari', kod: 'devam_ters', isler: [is.kod], deger: o });
      // Kötümser tahminini aşmış devam işi her turda tam veri tarihinde biter; kullanıcı bunu bilmeli
      if (gecen > 0 && is.durum === 'devam' && is.onculler.every((o) => bittiMi(isler[indeks.get(o)!]))) {
        const bas = Math.max(0, ...is.onculler.map((o) => bitis[indeks.get(o)!]));
        if (bas + is.kotumser <= gecen) b.push({ seviye: 'uyari', kod: 'devam_asti', isler: [is.kod], deger: String(gecen) });
      }
      continue;
    }
    let bas = 0;
    let erken = 0;
    for (const o of is.onculler) {
      const j = indeks.get(o)!;
      if (bittiMi(isler[j])) { bas = Math.max(bas, bitis[j]); erken = Math.max(erken, enErken[j]); }
    }
    for (const o of new Set(is.onculler.flatMap(bitmeyen))) b.push({ seviye: 'uyari', kod: 'sirasi_ters', isler: [is.kod], deger: o });
    const ara = araSatirMi(is);
    enErken[i] = Math.min(ust, erken + (ara ? 0 : (is.gerceklesen as number)));
    bitis[i] = Math.min(ust, bas + (is.gerceklesen as number));
    if (!ara && erken + (is.gerceklesen as number) > ust + 1e-9) uzun.push(is.kod);
  }
  if (uzun.length) b.push({ seviye: 'uyari', kod: 'gercek_uzun', isler: uzun, deger: String(ust) });
}

/**
 * Aralıklar gerçekte olduğundan dar mı? 3.867 gerçek yazılım işinde (SiP veri kümesi) on işten biri tahminin 2,25 katını aştı.
 * Aynı işler ±%20 aralıkla girilince "%85" denen tarih gerçekte ancak %57 tuttu (docs/PROJE.md §4.9). Hesap doğru olsa da
 * girdi dar olunca olasılık iyimser çıkar; kullanıcı bunu sonuçtan göremez. Biten işler aralıkların tuttuğunu gösteriyorsa susar.
 */
function darAralik(isler: Is[], b: Bulgu[]): void {
  const biten = isler.filter((is) => is.durum === 'bitti' && typeof is.gerceklesen === 'number' && is.gerceklesen > 0 && is.kotumser > 0);
  if (biten.length >= 10 && biten.filter((is) => is.gerceklesen! > is.kotumser).length <= biten.length * 0.1) return;
  const kat = isler.filter((is) => !bittiMi(is) && is.olasi > 0 && is.kotumser > is.olasi).map((is) => is.kotumser / is.olasi).sort((x, y) => x - y);
  if (kat.length < 5) return;
  const orta = kat[kat.length >> 1];
  if (orta < DAR_KAT) b.push({ seviye: 'uyari', kod: 'dar_aralik', deger: String(Math.round((orta - 1) * 100)) });
}
/** Kötümser / olası oranının ortancası bunun altındaysa aralık dar sayılır. */
const DAR_KAT = 1.5;

/** Ortak risklerin denetimi: kod, olasılık, üç noktalı gecikme ve etkilenen işler. */
function riskDenetle(p: Proje, kodlar: Map<string, number>, b: Bulgu[]): void {
  const riskler = Array.isArray(p.riskler) ? p.riskler : [];
  if (!riskler.length) return;
  if (riskler.length > SINIR.risk) {
    b.push({ seviye: 'hata', kod: 'cok_risk', deger: String(SINIR.risk) });
    return;
  }
  const gorulen = new Set<string>();
  for (const r of riskler) {
    const kod = String(r?.kod ?? '').trim();
    if (!kod || !KOD_BICIM.test(kod) || gorulen.has(kod)) {
      b.push({ seviye: 'hata', kod: 'risk_kod', isler: [kod.slice(0, 30)] });
      continue;
    }
    gorulen.add(kod);
    if (riskBos(r)) {
      b.push({ seviye: 'uyari', kod: 'risk_eksik', isler: [kod] });
      continue;
    }
    if (typeof r.olasilik !== 'number' || !(r.olasilik >= 0 && r.olasilik <= 1)) b.push({ seviye: 'hata', kod: 'risk_olasilik', isler: [kod] });
    const u = [r.iyimser, r.olasi, r.kotumser];
    if (u.some((x) => typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > SINIR.sure) || !(r.iyimser <= r.olasi && r.olasi <= r.kotumser)) {
      b.push({ seviye: 'hata', kod: 'risk_sure', isler: [kod] });
    }
    const il = Array.isArray(r.isler) ? r.isler : [];
    if (!il.length || il.length > SINIR.is) b.push({ seviye: 'hata', kod: 'risk_is', isler: [kod], deger: '' });
    else {
      const yok = il.find((x) => !kodlar.has(x));
      if (yok !== undefined) b.push({ seviye: 'hata', kod: 'risk_is', isler: [kod], deger: String(yok).slice(0, 30) });
    }
  }
}

export function hataVar(b: Bulgu[]): boolean {
  return b.some((x) => x.seviye === 'hata');
}

/** Kahn algoritması. Döngü varsa döngüdeki (sıralanamayan) işleri döner. */
export function siraBul(isler: Is[]): { tamam: boolean; sira: number[]; dongu: string[] } {
  const indeks = new Map(isler.map((is, i) => [is.kod, i]));
  const giris = isler.map((is) => is.onculler.length);
  const ardil: number[][] = isler.map(() => []);
  isler.forEach((is, i) => is.onculler.forEach((o) => ardil[indeks.get(o)!].push(i)));
  const kuyruk: number[] = [];
  giris.forEach((g, i) => g === 0 && kuyruk.push(i));
  const sira: number[] = [];
  while (kuyruk.length) {
    const i = kuyruk.shift()!;
    sira.push(i);
    for (const j of ardil[i]) if (--giris[j] === 0) kuyruk.push(j);
  }
  const tamam = sira.length === isler.length;
  return { tamam, sira, dongu: tamam ? [] : donguBul(isler, giris, indeks) };
}

/**
 * Sıralanamayan işlerin içinden asıl döngüyü öncül → ardıl sırasıyla çıkarır (A → B → A). Sıralanamayan her işin en az bir
 * öncülü de sıralanamamıştır; öncüllerden geriye yürüyünce bir iş ikinci kez görülür, ikisinin arası döngüdür. Eskiden döngüye
 * bağlı bütün ardıllar da "döngüde" yazılıyordu (ek tur, 19 Aralık 2026).
 */
function donguBul(isler: Is[], giris: number[], indeks: Map<string, number>): string[] {
  const kalan = (i: number) => giris[i] > 0;
  let i = giris.findIndex((g) => g > 0);
  const yol: number[] = [];
  const gorulen = new Map<number, number>();
  while (!gorulen.has(i)) {
    gorulen.set(i, yol.length);
    yol.push(i);
    const o = isler[i].onculler.map((k) => indeks.get(k)!).find(kalan);
    if (o === undefined) return isler.filter((_, j) => kalan(j)).map((is) => is.kod);
    i = o;
  }
  const halka = yol.slice(gorulen.get(i)).reverse();
  return [...halka, halka[0]].map((j) => isler[j].kod);
}

/** Döngü iletisinde ara satır kodu geçmez; başı ve sonu aynı iş kalır. */
function donguKodlari(isler: Is[], dongu: string[]): string[] {
  const ara = new Set(isler.filter(araSatirMi).map((is) => is.kod));
  const l = dongu.filter((k) => !ara.has(k));
  return l.length > 1 && l.length < dongu.length && l[0] !== l[l.length - 1] ? [...l, l[0]] : l;
}

function ataKumeleri(isler: Is[], sira: number[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const i of sira) {
    const is = isler[i];
    const s = new Set<string>();
    for (const o of is.onculler) {
      s.add(o);
      for (const a of m.get(o)!) s.add(a);
    }
    m.set(is.kod, s);
  }
  return m;
}

/** Derlenmiş ağ: simülasyon döngüsünde nesne yerine dizi kullanılır (hız). */
export interface Ag {
  n: number;
  kod: string[];
  ad: string[];
  sira: number[];
  oncul: number[][];
  ardil: number[][];
  a: Float64Array;
  m: Float64Array;
  b: Float64Array;
  sabit: Uint8Array;
  /** Veri tarihi sınırı: bitmemiş iş bu günden önce başlayamaz (bekliyor) ya da bitemez (devam). */
  basAlt: Float64Array;
  bitAlt: Float64Array;
  /** Biten iş bu günden sonra bitmiş olamaz (veri tarihi dahil geçen iş günü); bitmemiş işte sonsuz. */
  bitUst: Float64Array;
  /** Kaynak kısıtı açıksa işin sorumlusunun sırası, yoksa −1. Biten işler kaynak tutmaz. */
  kaynak: Int32Array;
  kaynakSayisi: number;
  /** İşin topolojik sıradaki yeri (eşitlik bozmak için). */
  sirada: Int32Array;
  /** Ağda "bitince başlar"dan farklı bağ var mı? Yoksa eski, yalın geçiş koşar (sonuç birebir aynı kalır). */
  tipli: boolean;
  /** `oncul[i]` ile aynı sırada bağ türü (0 FS, 1 SS, 2 FF, 3 SF) ve bekleme (iş günü). */
  bagTur: Uint8Array[];
  bagGun: Float64Array[];
}

/** `bitenUst`: veri tarihi (dahil) kadar geçen iş günü. Biten iş bundan sonra bitmiş olamaz. */
export function agKur(ham: Is[], gecenGun = 0, kaynakKisiti = false, bitenUst = Infinity): Ag {
  const isler = etkinIsler(ham);
  const n = isler.length;
  const indeks = new Map(isler.map((is, i) => [is.kod, i]));
  const { sira, tamam } = siraBul(isler);
  if (!tamam) throw new Error('Bağımlılıklar döngü içeriyor.');
  // Biten iş, bitmemiş öncülünü bekleyemez: gerçekte sıra dışı yapılmıştır. O bağ hesaba girmez (dogrula uyarır).
  // Aynı öncüle birden çok bağ olabilir (düz + SS gibi): her bağ `oncul` dizisinde ayrı kayıttır.
  let tipli = false;
  const oncul: number[][] = [];
  const bagTur: Uint8Array[] = [];
  const bagGun: Float64Array[] = [];
  isler.forEach((is) => {
    const o: number[] = [];
    const t: number[] = [];
    const g: number[] = [];
    for (const kod of is.onculler) {
      const j = indeks.get(kod)!;
      const kayitlar = Array.isArray(is.baglar) ? is.baglar.filter((b) => b && b.oncul === kod) : [];
      if (bittiMi(is) && !bittiMi(isler[j])) {
        // Ara satır bitmemişse ardındaki bitmiş işlerin bağı yine geçerlidir
        if (araSatirMi(isler[j])) for (const x of gercekOnculler(isler, indeks, j)) {
          if (!bittiMi(isler[x.j])) continue;
          for (const b of kayitlar.length ? kayitlar : [{ tur: 'FS' as const, bekleme: 0 }]) {
            const tur = Math.max(0, BAG_TURLERI.indexOf(b.tur));
            const gun = (Number.isFinite(b.bekleme) ? b.bekleme : 0) + x.bekleme;
            if (tur !== 0 || gun !== 0) tipli = true;
            o.push(x.j); t.push(tur); g.push(gun);
          }
        }
        continue;
      }
      if (!kayitlar.length) { o.push(j); t.push(0); g.push(0); continue; }
      for (const b of kayitlar) {
        // Güven sınırı: tanınmayan tür "bitince başlar", sayı olmayan bekleme 0 sayılır
        const tur = Math.max(0, BAG_TURLERI.indexOf(b.tur));
        const gun = Number.isFinite(b.bekleme) ? Math.min(Math.max(b.bekleme, -SINIR.sure), SINIR.sure) : 0;
        if (tur !== 0 || gun !== 0) tipli = true;
        o.push(j); t.push(tur); g.push(gun);
      }
    }
    oncul.push(o);
    bagTur.push(Uint8Array.from(t));
    bagGun.push(Float64Array.from(g));
  });
  const ardil: number[][] = isler.map(() => []);
  oncul.forEach((l, i) => l.forEach((o) => ardil[o].push(i)));
  const a = new Float64Array(n);
  const m = new Float64Array(n);
  const b = new Float64Array(n);
  const sabit = new Uint8Array(n);
  const basAlt = new Float64Array(n);
  const bitAlt = new Float64Array(n);
  const bitUst = new Float64Array(n).fill(Infinity);
  isler.forEach((is, i) => {
    if (bittiMi(is)) bitUst[i] = bitenUst;
    // Ara satır (özet ucu, bekleme) iş değildir: veri tarihi onu değil, ardındaki işleri sınırlar. Bekleme öncülün
    // bitişinden sayılır; veri tarihine itilince geçmiş günler yeniden sayılıyordu (28 Aralık 2026)
    if (gecenGun > 0 && !bittiMi(is) && !araSatirMi(is)) {
      if (is.durum === 'devam') bitAlt[i] = gecenGun;
      else basAlt[i] = gecenGun;
    }
    const [x, y, z] = ucNokta(is);
    a[i] = x;
    m[i] = y;
    b[i] = z;
    sabit[i] = z - x <= 0 ? 1 : 0;
  });
  const kaynak = new Int32Array(n).fill(-1);
  const kaynakNo = new Map<string, number>();
  if (kaynakKisiti) {
    isler.forEach((is, i) => {
      const s = (is.sorumlu || '').trim().toLocaleLowerCase('tr');
      if (!s || bittiMi(is)) return;
      if (!kaynakNo.has(s)) kaynakNo.set(s, kaynakNo.size);
      kaynak[i] = kaynakNo.get(s)!;
    });
  }
  const sirada = new Int32Array(n);
  sira.forEach((i, k) => (sirada[i] = k));
  return { n, kod: isler.map((x) => x.kod), ad: isler.map((x) => x.ad), sira, oncul, ardil, a, m, b, sabit, basAlt, bitAlt, bitUst, kaynak, kaynakSayisi: kaynakNo.size, sirada, tipli, bagTur, bagGun };
}

/** Kaynak kısıtlı geçiş için her turda yeniden kullanılan diziler (döngüde bellek ayırmamak için). */
export interface KaynakTampon {
  lf0: Float64Array;
  es0: Float64Array;
  liste: Int32Array;
  serbest: Float64Array;
  sonIs: Int32Array;
  onceki: Int32Array;
  sonraki: Int32Array;
}

/** Kaynak kısıtı yoksa (ya da hiçbir işin sorumlusu yoksa) null döner; o zaman düz `gecis` kullanılır. */
export function kaynakTamponu(ag: Ag): KaynakTampon | null {
  if (!ag.kaynakSayisi) return null;
  return {
    lf0: new Float64Array(ag.n),
    es0: new Float64Array(ag.n),
    liste: new Int32Array(ag.n),
    serbest: new Float64Array(ag.kaynakSayisi),
    sonIs: new Int32Array(ag.kaynakSayisi),
    onceki: new Int32Array(ag.n),
    sonraki: new Int32Array(ag.n),
  };
}

/**
 * Kaynak kısıtlı geçiş (iki geçişli, kritikliğe duyarlı seri zamanlama):
 * 1. Kaynak yokmuş gibi ağ hesaplanır; her işin en geç bitişi (LF) önceliği verir: LF'si küçük iş daha kritiktir.
 * 2. İşler (LF, en erken başlangıç, topolojik sıra) düzeninde tek tek yerleştirilir. Bu düzen bağımlılıklara uyar:
 *    öncülün LF'si ardılınkinden büyük olamaz. İş, öncülleri bittiğinde VE sorumlusu boşaldığında başlar.
 *    Sorumlu boşluk doldurmaz (önceki bir boşluğa sonraki iş sıkıştırılmaz); bu, tahmini biraz kötümser yapar.
 * 3. Geri geçişte aynı sorumludaki sonraki iş de ardıl sayılır; böylece kritik zincir kaynak beklemesini de gösterir.
 * Proje süresini döner. `t.onceki[i]` işin sorumlusunda kendinden önce yapılan iş (yoksa −1).
 */
export function gecisKaynakli(ag: Ag, sure: Float64Array, es: Float64Array, ef: Float64Array, lf: Float64Array, kritik: Uint8Array, t: KaynakTampon): number {
  gecis(ag, sure, t.es0, ef, t.lf0, kritik);
  const L = t.liste;
  for (let i = 0; i < ag.n; i++) L[i] = i;
  const lf0 = t.lf0;
  const es0 = t.es0;
  const sr = ag.sirada;
  if (ag.tipli) {
    // SS/FF/SF bağında öncülün LF'si ardılınkinden büyük olabilir: öncelik öncüle taşınır ve eşitlikte topolojik sıra
    // kullanılır ki yerleştirme sırası bağlara uysun (ardıl, başlangıcı henüz hesaplanmamış öncülü okumasın).
    for (let k = ag.n - 1; k >= 0; k--) {
      const i = ag.sira[k];
      for (const o of ag.oncul[i]) if (lf0[i] < lf0[o]) lf0[o] = lf0[i];
    }
    L.sort((x, y) => lf0[x] - lf0[y] || sr[x] - sr[y]);
  } else L.sort((x, y) => lf0[x] - lf0[y] || es0[x] - es0[y] || sr[x] - sr[y]);
  t.serbest.fill(0);
  t.sonIs.fill(-1);
  t.onceki.fill(-1);
  t.sonraki.fill(-1);
  let toplam = 0;
  for (let k = 0; k < ag.n; k++) {
    const i = L[k];
    let bas = ag.basAlt[i];
    if (ag.tipli) bas = onculSiniri(ag, i, sure[i], es, ef);
    else for (const o of ag.oncul[i]) if (ef[o] > bas) bas = ef[o];
    const r = ag.kaynak[i];
    if (r >= 0) {
      if (t.serbest[r] > bas) bas = t.serbest[r];
      const once = t.sonIs[r];
      t.onceki[i] = once;
      if (once >= 0) t.sonraki[once] = i;
    }
    es[i] = bas;
    ef[i] = Math.min(Math.max(bas + sure[i], ag.bitAlt[i]), ag.bitUst[i]);
    if (r >= 0) {
      t.serbest[r] = ef[i];
      t.sonIs[r] = i;
    }
    if (ef[i] > toplam) toplam = ef[i];
  }
  if (ag.tipli) {
    lf.fill(toplam);
    for (let k = ag.n - 1; k >= 0; k--) {
      const i = L[k];
      const s2 = t.sonraki[i];
      if (s2 >= 0) {
        const ls = lf[s2] - (ef[s2] - es[s2]);
        if (ls < lf[i]) lf[i] = ls;
      }
      kritik[i] = lf[i] - ef[i] <= 1e-9 * (1 + toplam) ? 1 : 0;
      geriIt(ag, i, es, ef, lf);
    }
    return toplam;
  }
  for (let k = ag.n - 1; k >= 0; k--) {
    const i = L[k];
    let son = toplam;
    for (const s of ag.ardil[i]) {
      const ls = lf[s] - (ef[s] - es[s]);
      if (ls < son) son = ls;
    }
    const s2 = t.sonraki[i];
    if (s2 >= 0) {
      const ls = lf[s2] - (ef[s2] - es[s2]);
      if (ls < son) son = ls;
    }
    lf[i] = son;
    kritik[i] = son - ef[i] <= 1e-9 * (1 + toplam) ? 1 : 0;
  }
  return toplam;
}

/**
 * İşin en erken başlangıcı: veri tarihi sınırı ve her bağın kısıtı (bağ türleri tipler.ts › IsBagi).
 * FF ve SF işin BİTİŞİNİ bağlar; başlangıç, bitiş eksi işin o turdaki süresidir.
 */
export function onculSiniri(ag: Ag, i: number, sure: number, es: Float64Array, ef: Float64Array): number {
  let bas = ag.basAlt[i];
  const o = ag.oncul[i];
  const t = ag.bagTur[i];
  const g = ag.bagGun[i];
  for (let k = 0; k < o.length; k++) {
    const j = o[k];
    const x = (t[k] === 0 || t[k] === 2 ? ef[j] : es[j]) + g[k] - (t[k] >= 2 ? sure : 0);
    if (x > bas) bas = x;
  }
  return bas;
}

/** Bağ bu işin başlangıcını (ya da bitişini) belirliyor mu? Kritik yol çizimi için. */
function surukler(ag: Ag, i: number, k: number, es: Float64Array, ef: Float64Array): boolean {
  const j = ag.oncul[i][k];
  const t = ag.bagTur[i][k];
  const x = (t === 0 || t === 2 ? ef[j] : es[j]) + ag.bagGun[i][k];
  const hedef = t >= 2 ? ef[i] : es[i];
  return Math.abs(x - hedef) <= 1e-9 * (1 + Math.abs(ef[i]));
}

/** Geri geçişin bir adımı: işin en geç bitişinden öncüllerinin en geç bitişine. */
function geriIt(ag: Ag, i: number, es: Float64Array, ef: Float64Array, lf: Float64Array): void {
  const o = ag.oncul[i];
  const t = ag.bagTur[i];
  const g = ag.bagGun[i];
  const ls = lf[i] - (ef[i] - es[i]);
  for (let k = 0; k < o.length; k++) {
    const j = o[k];
    // SS ve SF öncülün BAŞLANGICINI bağlar: en geç bitişi, en geç başlangıcı artı kendi süresidir
    const c = (t[k] >= 2 ? lf[i] : ls) - g[k] + (t[k] === 1 || t[k] === 3 ? ef[j] - es[j] : 0);
    if (c < lf[j]) lf[j] = c;
  }
}

/** Bağ türlü ağda ileri ve geri geçiş (gecis ile aynı sözleşme). */
function gecisTipli(ag: Ag, sure: Float64Array, es: Float64Array, ef: Float64Array, lf: Float64Array, kritik: Uint8Array): number {
  let toplam = 0;
  for (const i of ag.sira) {
    const bas = onculSiniri(ag, i, sure[i], es, ef);
    es[i] = bas;
    ef[i] = Math.min(Math.max(bas + sure[i], ag.bitAlt[i]), ag.bitUst[i]);
    if (ef[i] > toplam) toplam = ef[i];
  }
  lf.fill(toplam);
  for (let k = ag.sira.length - 1; k >= 0; k--) {
    const i = ag.sira[k];
    kritik[i] = lf[i] - ef[i] <= 1e-9 * (1 + toplam) ? 1 : 0;
    geriIt(ag, i, es, ef, lf);
  }
  return toplam;
}

/**
 * Verilen sürelerle ileri ve geri geçiş. es/ef: en erken başlangıç/bitiş.
 * Kritik işler (bolluk ≈ 0) `kritik` dizisinde 1 olur. Proje süresini döner.
 */
export function gecis(ag: Ag, sure: Float64Array, es: Float64Array, ef: Float64Array, lf: Float64Array, kritik: Uint8Array): number {
  if (ag.tipli) return gecisTipli(ag, sure, es, ef, lf, kritik);
  let toplam = 0;
  for (const i of ag.sira) {
    let bas = ag.basAlt[i];
    for (const o of ag.oncul[i]) if (ef[o] > bas) bas = ef[o];
    es[i] = bas;
    ef[i] = Math.min(Math.max(bas + sure[i], ag.bitAlt[i]), ag.bitUst[i]);
    if (ef[i] > toplam) toplam = ef[i];
  }
  for (let k = ag.sira.length - 1; k >= 0; k--) {
    const i = ag.sira[k];
    let son = toplam;
    for (const s of ag.ardil[i]) {
      const ls = lf[s] - (ef[s] - es[s]);
      if (ls < son) son = ls;
    }
    lf[i] = son;
    kritik[i] = son - ef[i] <= 1e-9 * (1 + toplam) ? 1 : 0;
  }
  return toplam;
}

/**
 * Kritik işlerden başlangıçtan sona tek bir yol seçer (gösterim için).
 * Kaynak kısıtlı turda `t` verilir: aynı sorumludaki önceki/sonraki iş de zincirin halkası sayılır.
 */
export function kritikYol(ag: Ag, ef: Float64Array, kritik: Uint8Array, es: Float64Array, t?: KaynakTampon | null): number[] {
  const ardilKritik = (i: number) => ag.ardil[i].some((s) => kritik[s]) || (!!t && t.sonraki[i] >= 0 && kritik[t.sonraki[i]] === 1);
  let son = -1;
  for (let i = 0; i < ag.n; i++) if (kritik[i] && !ardilKritik(i) && (son < 0 || ef[i] > ef[son])) son = i;
  const yol: number[] = [];
  const gorulen = new Uint8Array(ag.n);
  let i = son;
  while (i >= 0 && !gorulen[i]) {
    gorulen[i] = 1;
    yol.push(i);
    const bas = es[i];
    const esik = 1e-9 * (1 + ef[i]);
    let sonraki = -1;
    if (ag.tipli) {
      for (let k = 0; k < ag.oncul[i].length; k++) if (kritik[ag.oncul[i][k]] && surukler(ag, i, k, es, ef)) sonraki = ag.oncul[i][k];
    } else for (const o of ag.oncul[i]) if (kritik[o] && Math.abs(ef[o] - bas) <= esik) sonraki = o;
    if (sonraki < 0 && t) {
      const o = t.onceki[i];
      if (o >= 0 && kritik[o] && Math.abs(ef[o] - bas) <= esik) sonraki = o;
    }
    i = sonraki;
  }
  return yol.reverse();
}
