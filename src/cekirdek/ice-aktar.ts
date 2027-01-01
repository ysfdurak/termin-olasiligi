// İçe aktarma: Excel/CSV satırlarından proje. Başlıklar esnek eşlenir (Türkçe, İngilizce, Pusula dışa aktarması).
// Kodlama, ayraç, tırnak, başlık satırı ve formül koruması ortak paketten gelir (ice-aktarma.mjs, kaynağı ysfdurak.com/sablonlar).
// Bu bir güven sınırıdır: her değer tür, uzunluk ve aralık denetiminden geçer; hatalı satır projeyi bozmaz,
// doğrulama bulgusu olarak görünür.
import { bittiMi, SINIR, tarihGecerli } from './ag.ts';
import { baslikAnahtari, csvYaz as tabloYaz, IceAktarmaHatasi, metinCoz as paketMetinCoz, tabloOku, uyariMetni } from './ice-aktarma.mjs';
import { ARALIK_SINIRI, bagEkle, baglariOku, gunAdiAt, onculMetni, ozetBul, sureOku, VARSAYILAN_ARALIK, type Bag, type TahminAraligi } from './ms-project.ts';
import { isGunuSay } from './takvim.ts';
import { BEKLEME, OZET_UCU, type BagTuru, type Durum, type Is, type Proje } from './tipler.ts';

export const METIN_SINIRI = 2_000_000; // 2 MB CSV metni
export const SATIR_SINIRI = SINIR.is;

type Alan =
  | 'kod' | 'ad' | 'iyimser' | 'olasi' | 'kotumser' | 'onculler' | 'sorumlu' | 'kategori' | 'durum' | 'gerceklesen' | 'basladi' | 'bitti'
  | 'sure' | 'yuzde' | 'ozet' | 'duzey' | 'wbs';

const ESLER: Record<Alan, string[]> = {
  kod: ['is_kodu', 'kod', 'is_kod', 'kodu', 'id', 'no', 'task_id', 'key', 'code', 'wbs'],
  ad: ['is_adi', 'ad', 'adi', 'is', 'baslik', 'gorev', 'gorev_adi', 'task', 'task_name', 'name', 'title', 'summary'],
  iyimser: ['iyimser_gun', 'iyimser', 'en_iyi', 'optimistic', 'optimistic_days', 'min', 'best_case'],
  olasi: ['olasi_gun', 'olasi', 'en_olasi', 'most_likely', 'most_likely_days', 'likely', 'tahmin', 'tahmini_sure', 'estimate'],
  kotumser: ['kotumser_gun', 'kotumser', 'en_kotu', 'pessimistic', 'pessimistic_days', 'max', 'worst_case'],
  onculler: ['onculler', 'oncul', 'oncul_isler', 'bagimlilik', 'bagimliliklar', 'predecessors', 'predecessor', 'depends_on', 'dependencies'],
  sorumlu: ['sorumlu', 'sorumlular', 'atanan', 'kisi', 'assignee', 'assignees', 'owner'],
  kategori: ['kategori', 'is_turu', 'tur', 'ekip', 'category', 'type', 'team'],
  durum: ['durum', 'status', 'state'],
  gerceklesen: ['gerceklesen_gun', 'gerceklesen', 'gercek_sure', 'gercek', 'actual', 'actual_days'],
  basladi: ['baslangic', 'baslama', 'baslangic_tarihi', 'start', 'start_date', 'started'],
  bitti: ['tamamlanma', 'bitis', 'bitis_tarihi', 'tamamlanma_tarihi', 'finish', 'finish_date', 'finished', 'completed', 'done_date'],
  // MS Project (ms-project.ts): tek süre, yüzde ve özet satırı ipuçları
  sure: ['sure', 'duration', 'is_suresi', 'task_duration'],
  yuzde: ['complete', 'percent_complete', 'tamamlanma_yuzdesi', 'yuzde_tamamlanma', 'yuzde_tamamlandi'],
  ozet: ['summary_task', 'ozet_gorev', 'ozet', 'is_summary', 'summary'],
  duzey: ['outline_level', 'anahat_duzeyi', 'duzey', 'level'],
  wbs: ['wbs', 'outline_number', 'anahat_numarasi', 'ihl'],
};

/** Başlık metnini karşılaştırılabilir biçime getirir: "İyimser (gün)" → "iyimser_gun". */
export const basligiSadelestir = (b: string): string => baslikAnahtari(b);

/** Dosya hatası: metin Türkçedir (MCP olduğu gibi gösterir), `kod` arayüzün kendi dilinde yazması içindir. */
export class DosyaHatasi extends Error {
  kod: string;
  deger: string;
  constructor(kod: string, metin: string, deger = '') {
    super(metin);
    this.kod = kod;
    this.deger = deger;
  }
}

const PAKET_HATASI: Record<string, [string, string]> = {
  xls: ['eski_xls', 'Eski .xls biçimi okunamaz; .xlsx ya da CSV olarak kaydedin.'],
  'bayt-siniri': ['buyuk', 'Dosya çok büyük (en çok 2 MB).'],
  'kapanmayan-tirnak': ['tirnak', 'Açılan bir tırnak dosyanın sonuna kadar kapanmıyor; dosya okunmadı.'],
  'baslik-uyusmuyor': ['baslik_uyusmuyor', 'Satırların çoğunda başlıktakinden fazla sütun var; dosya okunmadı.'],
  'satir-siniri': ['cok_satir', `En çok ${SATIR_SINIRI} iş içe aktarılabilir.`],
};
/** Paketin hatasını bu projenin iletisine çevirir. */
function cevir(e: unknown): never {
  if (!(e instanceof IceAktarmaHatasi)) throw e;
  const [kod, metin] = PAKET_HATASI[e.kod] ?? ['metin_degil', 'Dosya metin dosyası değil. CSV ya da .xlsx seçin.'];
  throw new DosyaHatasi(kod, metin, kod === 'buyuk' ? '2' : kod === 'cok_satir' ? String(SATIR_SINIRI) : '');
}

/** Metin dosyasının baytları → metin (UTF-8, UTF-16, olmazsa Türkçe Excel'in Windows-1254'ü). Boş dosya boş metindir. */
export function metinCoz(bayt: Uint8Array): string {
  try {
    return paketMetinCoz(bayt).metin;
  } catch (e) {
    if (e instanceof IceAktarmaHatasi && e.kod === 'bos') return '';
    return cevir(e);
  }
}

/** Bu başlıklarla proje kurulabilmesi için eksik kalan zorunlu alanlar. */
export function zorunluEksik(basliklar: string[]): Alan[] {
  const e = basliklariEsle(basliklar);
  if (tekSureMi(e)) return e.ad ? [] : ['ad'];
  return (['ad', 'iyimser', 'olasi', 'kotumser'] as Alan[]).filter((a) => !e[a]);
}

/** Dosyada üç tahmin yerine tek süre mi var? İyimser ya da kötümserden biri varsa tahmin uydurulmaz, eksik sütun söylenir. */
const tekSureMi = (e: Partial<Record<Alan, string>>) => !e.iyimser && !e.kotumser && !!(e.olasi || e.sure);

export function basliklariEsle(basliklar: string[]): Partial<Record<Alan, string>> {
  const sade = basliklar.map((b) => ({ ham: b, s: basligiSadelestir(b) }));
  const sonuc: Partial<Record<Alan, string>> = {};
  const kullanildi = new Set<string>();
  for (const alan of Object.keys(ESLER) as Alan[]) {
    for (const aday of ESLER[alan]) {
      const bulunan = sade.find((x) => (x.s === aday || x.s === aday + '_gun' || x.s === aday + '_days') && !kullanildi.has(x.ham));
      if (bulunan) {
        sonuc[alan] = bulunan.ham;
        kullanildi.add(bulunan.ham);
        break;
      }
    }
  }
  return sonuc;
}

/** "2,5" → 2.5; boş → undefined; sayı değilse NaN (doğrulama "sayı değil" der). */
export function sayiOku(v: unknown): number | undefined {
  if (v === null || v === undefined) return undefined;
  if (typeof v === 'number') return v;
  const s = String(v).trim();
  if (!s) return undefined;
  const t = s.replace(/\s/g, '').replace(/^(\d{1,3}(?:\.\d{3})+),(\d+)$/, (_m, a, b) => a.replace(/\./g, '') + '.' + b).replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/** Dosyanın gün-ay sırası: 12'den büyük parça gündür. "1/25/2024" okunamayıp altındaki "1/2/2024" 1 Şubat sayılmasın (ABD dosyaları). */
export function ayBasta(degerler: unknown[]): boolean {
  let gun = 0;
  let ay = 0;
  for (const v of degerler) {
    const m = typeof v === 'string' && v.trim().match(/^(\d{1,2})\/(\d{1,2})\/\d{2,4}/);
    if (!m) continue;
    if (+m[1] > 12) gun++;
    else if (+m[2] > 12) ay++;
  }
  return ay > gun;
}

/** "2026-03-12", "12.03.2026", "12/03/2026" → "2026-03-12"; us: "03/12/2026" ve "3/12/26" (ay başta). */
export function tarihOku(v: unknown, us = false): string | undefined {
  if (v === null || v === undefined) return undefined;
  // Excel tarih seri numarası (1900 sistemi): 46000 → 2025-12-09
  if (typeof v === 'number') return v > 20000 && v < 80000 ? new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10) : undefined;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return tarihGecerli(`${m[1]}-${m[2]}-${m[3]}`) ? `${m[1]}-${m[2]}-${m[3]}` : undefined;
  m = us ? s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/) : null;
  if (m) {
    const t = `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    return tarihGecerli(t) ? t : undefined;
  }
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (m) {
    const t = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return tarihGecerli(t) ? t : undefined;
  }
  return undefined;
}

export function durumOku(v: unknown): Durum | 'iptal' {
  const s = basligiSadelestir(String(v ?? ''));
  if (/^(bitti|tamam|tamamlandi|kapandi|done|complete|completed|closed|finished)$/.test(s)) return 'bitti';
  if (/^(devam|devam_ediyor|suruyor|in_progress|doing|started|active)$/.test(s)) return 'devam';
  if (/^(iptal|cancelled|canceled)$/.test(s)) return 'iptal';
  return 'bekliyor';
}

function kirp(v: unknown, n: number): string {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
}

export interface AktarmaRaporu {
  proje: Proje;
  eslesen: Partial<Record<Alan, string>>;
  eksik: Alan[];
  satir: number;
  atlanan: { bos: number; iptal: number };
  /** Gerçekleşen süre Pusula'daki Başlangıç/Tamamlanma tarihlerinden hesaplandıysa adet. */
  tarihtenHesaplanan: number;
  otomatikKod: boolean;
  /** "1.000" gibi hem bin hem 1 okunabilen ilk süre. Nokta ondalık sayılır; kullanıcıya söylenir. */
  belirsizSayi?: string;
  /** Başlığı dosyada birden çok kez geçen ve değerleri ayrışan sütunlar; ilki alındı, kullanıcıya söylenir. */
  cifteSutun?: string[];
  /** Listenin sonundaki TOPLAM satırı iş sayılmadı. */
  toplamSatiri?: string;
  /** Dosyada tek süre vardı: iyimser ve kötümser bu aralıkla önerildi. */
  aralik?: TahminAraligi;
  /** Bekleme süreli bağ başına eklenen bekleme işi sayısı. */
  beklemeler: number;
  /** 30'dan çok uçlu özet için araya giren sıfır süreli satır sayısı ("Faz (bitiş)"). */
  ozetUclari: number;
  /**
   * Yaklaşık alınan bağlar (5: 3XX+1 day): türü tanınmayan ya da beklemesi okunamayan bağ "bitince başlar" sayılır; yüzde ve
   * geçen gün (edays) beklemesi yaklaşık çevrilir. Termin gerçekte olduğundan erken de geç de çıkabilir; kullanıcıya adıyla söylenir.
   */
  farkliBaglar: string[];
  /** Türüyle hesaba giren bağlar: SS, FF, SF ve öne çekme (eksi bekleme). */
  tipliBaglar: number;
  /** Özet satırına verilmiş, alt işlerine dağıtılan öncül bağı sayısı ve bağı alan iş sayısı. */
  ozetBagi: number;
  ozetBagiIs: number;
  /** İş sayılmayan özet satırları. */
  ozetSatir: number;
  /** Tek süreli dosyada özet satırlarını ayıracak bilgi yok. */
  ozetBilinmiyor?: boolean;
  /** Dosyadaki en erken başlangıç (yalnız tek süreli dosyada ve gün-ay sırası kesinse). */
  dosyaBaslangici?: string;
}

/** Aynı başlık ikinci kez geçerse "ad (2)" olur (CSV okuyucusuyla aynı yazım): satır nesnesinde sonraki sütun öncekini ezmesin. */
export function basliklariAyir(basliklar: string[]): string[] {
  const mevcut = new Set(basliklar);
  const gorulen = new Set<string>();
  return basliklar.map((b) => {
    let ad = b;
    for (let n = 2; gorulen.has(ad) || (ad !== b && mevcut.has(ad)); n++) ad = `${b} (${n})`;
    gorulen.add(ad);
    return ad;
  });
}

/** Kullanılan sütunun başlığı dosyada yineleniyor ve değerleri tutmuyor mu? Hangisinin geçerli olduğunu dosya söylemez. */
function cifteBul(basliklar: string[], eslesen: Partial<Record<Alan, string>>, satirlar: Record<string, unknown>[]): string[] {
  const duz = (v: unknown) => String(v ?? '').trim();
  return [...new Set(Object.values(eslesen))].filter((ad) => basliklar.some((b) => b.startsWith(`${ad} (`) && /^ \(\d+\)$/.test(b.slice(ad.length)) && satirlar.some((s) => duz(s[ad]) !== duz(s[b]))));
}

const TOPLAM_ADI = /^(?:(?:genel|ara|alt)_)?toplam(?:lar)?(?:_(?:sure|gun))?$|^(?:(?:grand|sub)_?)?totals?(?:_(?:duration|days))?$/;
/** Listenin en altındaki TOPLAM satırı: iş kodu ve öncülü yoktur, adı yalnız "toplam" der. Ortadaki ya da kodlu "Toplam" iş sayılır. */
function toplamBul(satirlar: Record<string, unknown>[], e: Partial<Record<Alan, string>>): number {
  const al = (i: number, a: Alan) => (e[a] ? String(satirlar[i][e[a] as string] ?? '').trim() : '');
  let i = satirlar.length - 1;
  while (i > 0 && Object.values(satirlar[i]).every((v) => String(v ?? '').trim() === '')) i--;
  if (i < 1 || (al(i, 'kod') && al(i, 'ad')) || al(i, 'onculler')) return -1;
  return TOPLAM_ADI.test(basligiSadelestir(al(i, 'ad') || al(i, 'kod'))) ? i : -1;
}

/**
 * Satırlardan proje kurar. Zorunlu alanlar: iş adı ve üç tahmin. Kod sütunu yoksa satır sırası kod olur
 * (öncüller de satır numarasıyla yazılabilir). Fazla satır sessizce kesilmez: hata döner.
 */
export function satirlardanProje(satirlar: Record<string, unknown>[], ust: { id: string; ad: string; baslangic: string; planTarihi?: string; dil?: 'tr' | 'en' }, aralik: TahminAraligi = VARSAYILAN_ARALIK): AktarmaRaporu {
  if (satirlar.length > SATIR_SINIRI) throw new DosyaHatasi('cok_satir', `En çok ${SATIR_SINIRI} iş içe aktarılabilir (dosyada ${satirlar.length} satır var).`, String(SATIR_SINIRI));
  const basliklar = [...new Set(satirlar.flatMap((s) => Object.keys(s)))];
  const e = basliklariEsle(basliklar);
  const eksik = zorunluEksik(basliklar);
  const otomatikKod = !e.kod;
  const isler: Is[] = [];
  const atlanan = { bos: 0, iptal: 0 };
  const cifteSutun = cifteBul(basliklar, e, satirlar);
  const toplamSira = toplamBul(satirlar, e);
  let tarihtenHesaplanan = 0;
  let belirsizSayi: string | undefined;
  const tekSure = tekSureMi(e);
  const sinirla = (x: number, ust: number) => (Number.isFinite(x) ? Math.min(Math.max(x, 0), ust) : 0);
  const pay = { alt: sinirla(aralik.alt, ARALIK_SINIRI.alt), ust: sinirla(aralik.ust, ARALIK_SINIRI.ust) };
  // Tek süreli dosyada tarihler "Mon 1/4/27" gibi gün adıyla gelir
  if (tekSure) satirlar = satirlar.map((s) => ({ ...s, ...Object.fromEntries((['basladi', 'bitti'] as const).filter((a) => e[a]).map((a) => [e[a]!, gunAdiAt(s[e[a]!])])) }));
  const tarihler = satirlar.flatMap((s) => [e.basladi && s[e.basladi], e.bitti && s[e.bitti]]);
  const us = ayBasta(tarihler);
  // Satır sırası → iş ya da özet; özet satırı ve ona verilen bağlar aşağıda alt işlere dağıtılır
  const ozetler = tekSure ? ozetBul(satirlar.map((s) => ({ ozet: e.ozet && s[e.ozet], duzey: e.duzey && s[e.duzey], wbs: s[(e.wbs ?? (e.kod && basligiSadelestir(e.kod) === 'wbs' ? e.kod : '')) as string], ad: String(s[e.ad as string] ?? '') }))) : null;
  const satirKod = satirlar.map((s, i) => (otomatikKod ? String(i + 1) : kirp(s[e.kod as string], 40)));
  const kodlar = new Set(satirKod);
  const baglar = new Map<Is, Bag[]>();
  const satirIsi = new Map<number, Is>();
  const ozetBaglari = new Map<number, Bag[]>();
  satirlar.forEach((s, i) => {
    if (i === toplamSira) return; // süreler iki kez hesaba girmesin
    const al = (a: Alan) => (e[a] ? s[e[a] as string] : undefined);
    const ad = kirp(al('ad'), SINIR.adUzunluk);
    const kod = satirKod[i];
    const bos = !ad && (!kod || tekSure) && [al('iyimser'), al('olasi'), al('kotumser'), al('sure')].every((x) => x === undefined || String(x).trim() === '');
    if (bos) return void atlanan.bos++;
    let durum = e.durum ? durumOku(al('durum')) : undefined;
    if (durum === 'iptal') return void atlanan.iptal++;
    if (ozetler?.ozet[i]) {
      // Özet satırının kendi öncülü atılmaz: alt işlerine miras kalır (baglariYaz)
      const kendi = baglariOku(kirp(al('onculler'), 2000), kodlar);
      if (kendi.length) ozetBaglari.set(i, kendi);
      return;
    }
    const sure = tekSure ? sureOku(al(e.olasi ? 'olasi' : 'sure')) ?? NaN : NaN;
    if (tekSure && e.yuzde) {
      const y = sayiOku(String(al('yuzde') ?? '').replace('%', '')) ?? 0;
      // Excel'de yüzde hücresi 0-1 arası sayıdır; metinde "100%" yazar
      const oran = typeof al('yuzde') === 'number' && y <= 1 ? y * 100 : y;
      durum = oran >= 100 ? 'bitti' : oran > 0 ? 'devam' : 'bekliyor';
    }
    for (const a of ['iyimser', 'olasi', 'kotumser', 'gerceklesen'] as const) {
      const h = al(a);
      if (typeof h === 'string' && /^\d{1,3}\.\d{3}$/.test(h.trim())) belirsizSayi ??= h.trim();
    }
    const is: Is = {
      kod,
      ad,
      iyimser: tekSure ? yuvarla(sure * (1 - pay.alt / 100)) : sayiOku(al('iyimser')) ?? NaN,
      olasi: tekSure ? sure : sayiOku(al('olasi')) ?? NaN,
      kotumser: tekSure ? yuvarla(sure * (1 + pay.ust / 100)) : sayiOku(al('kotumser')) ?? NaN,
      onculler: [],
    };
    baglar.set(is, baglariOku(kirp(al('onculler'), 2000), kodlar));
    satirIsi.set(i, is);
    const sorumlu = kirp(al('sorumlu'), 80);
    if (sorumlu) is.sorumlu = sorumlu;
    const kategori = kirp(al('kategori'), 60);
    if (kategori) is.kategori = kategori;
    if (durum) is.durum = durum;
    let g = sayiOku(al('gerceklesen'));
    if (tekSure && durum === 'bitti' && (g === undefined || Number.isNaN(g))) g = sureOku(al('gerceklesen')) ?? (Number.isFinite(sure) ? sure : undefined);
    if (durum === 'bitti' && g === undefined) {
      const b1 = tarihOku(al('basladi'), us);
      const b2 = tarihOku(al('bitti'), us);
      if (b1 && b2 && b2 >= b1) {
        g = isGunuSay(b1, b2);
        tarihtenHesaplanan++;
      }
    }
    if (g !== undefined && Number.isFinite(g)) is.gerceklesen = g;
    // Bitmiş ve gerçek süresi bilinen işte tahmin zorunlu değil (simülasyon gerçek süreyi kullanır).
    if (is.durum === 'bitti' && is.gerceklesen !== undefined) {
      for (const k of ['iyimser', 'olasi', 'kotumser'] as const) if (!Number.isFinite(is[k])) is[k] = is.gerceklesen;
    }
    isler.push(is);
  });
  const { beklemeler, ozetUclari, farkliBaglar, tipliBaglar, ozetBagi, ozetBagiIs } = baglariYaz(isler, baglar, satirIsi, satirKod, ozetler, ozetBaglari, BEKLEME[ust.dil === 'en' ? 'en' : 'tr'], (kod) => kirp(satirlar[satirKod.indexOf(kod)]?.[e.ad as string], SINIR.adUzunluk - 10) || kod);
  if (isler.length > SATIR_SINIRI) throw new DosyaHatasi('cok_satir', `En çok ${SATIR_SINIRI} iş içe aktarılabilir (bekleme süreleriyle ${isler.length} oldu).`, String(SATIR_SINIRI));
  const proje: Proje = { id: ust.id, ad: kirp(ust.ad, 120) || 'Yeni proje', baslangic: ust.baslangic, isler };
  if (ust.planTarihi) proje.planTarihi = ust.planTarihi;
  const baslangiclar = tekSure && e.basladi && (us || !tarihler.some((x) => typeof x === 'string' && x.includes('/'))) ? satirlar.map((s) => tarihOku(s[e.basladi!], us)).filter((x): x is string => !!x).sort() : [];
  return {
    proje, eslesen: e, eksik, satir: satirlar.length, atlanan, tarihtenHesaplanan, otomatikKod, ...(belirsizSayi ? { belirsizSayi } : {}),
    ...(cifteSutun.length ? { cifteSutun } : {}), ...(toplamSira >= 0 ? { toplamSatiri: kirp((e.ad && satirlar[toplamSira][e.ad]) || (e.kod && satirlar[toplamSira][e.kod]), 40) } : {}),
    beklemeler, ozetUclari, farkliBaglar, tipliBaglar, ozetBagi, ozetBagiIs, ozetSatir: ozetler ? ozetler.ozet.filter(Boolean).length : 0,
    ...(tekSure ? { aralik: pay } : {}), ...(tekSure && !ozetler ? { ozetBilinmiyor: true } : {}), ...(baslangiclar.length ? { dosyaBaslangici: baslangiclar[0] } : {}),
  };
}

const yuvarla = (x: number) => Math.round(x * 100) / 100;

/**
 * Bağları işlere yazar. Düz "bitince başlar" bağında bekleme süresi araya giren sabit süreli bir iş olur; kullanıcı beklemeyi
 * listede görüp değiştirebilir. SS, FF, SF ve öne çekme (eksi bekleme) işin `baglar` alanına türüyle yazılır, hesap o kısıtı uygular.
 * Özet satırı iki yönde de dağıtılır: ÖNCÜL olarak anılan özet alt işlerinin sonuna (başlangıca bağlı türlerde başına) çevrilir;
 * özet satırının KENDİ öncülü alt işlerine miras kalır (MS Project kuralı: alt iş, özetin öncülü bitmeden başlayamaz).
 */
function baglariYaz(isler: Is[], baglar: Map<Is, Bag[]>, satirIsi: Map<number, Is>, satirKod: string[], ozetler: ReturnType<typeof ozetBul>, ozetBaglari: Map<number, Bag[]>, beklemeAdi: string, ozetAdi: (kod: string) => string) {
  const farkli = new Set<string>();
  const sayilan = new Set<Bag>();
  let beklemeler = 0;
  let ozetUclari = 0;
  const kodlar = new Set(isler.map((x) => x.kod));
  const isBul = new Map(isler.map((x) => [x.kod, x]));
  /** Özetin altındaki işler (alt özetlerinkiler dahil). */
  const altIsler = (ozet: number) => [...satirIsi].filter(([i]) => { for (let u = ozetler!.ust[i]; u >= 0; u = ozetler!.ust[u]) if (u === ozet) return true; return false; }).map(([, is]) => is);
  const ozetSira = new Map(ozetler ? satirKod.map((k, i) => [k, i] as const).filter(([, i]) => ozetler.ozet[i]) : []);
  /**
   * Özetin BİTİŞİ en geç biten alt işindir, BAŞLANGICI en erken başlayanın. Bir alt iş ancak özetin içindeki başka bir iş ondan
   * önce bitemiyorsa (o işin ona FS ya da FF bağı, eksi olmayan beklemeyle) bitiş uçlarından düşer. SS, SF ya da öne çekme bunu
   * güvence altına almaz: "b, a başlayınca başlar" yazılınca a daha geç bitebilir (28 Aralık 2026: 12 yerine 10 gün, uyarısız).
   */
  const oncesinde = (y: Is, x: Is, turler: readonly BagTuru[]) => !!baglar.get(y)?.some((z) => turler.includes(z.tur) && (z.yuzde ?? z.bekleme) >= 0
    && (z.kod === x.kod || (ozetSira.has(z.kod) && altIsler(ozetSira.get(z.kod)!).includes(x))));
  const bitisUclari = (h: Is[]) => h.filter((x) => !h.some((y) => y !== x && !(bittiMi(y) && !bittiMi(x)) && oncesinde(y, x, ['FS', 'FF'])));
  const basaMi = (b: Bag) => b.tur === 'SS' || b.tur === 'SF';
  /** Bağın öncülü özet satırıysa yerine geçen alt işler; değilse null. Özetin başı, altındaki işlerden öncülü olmayanlardır. */
  const ucBellek = new Map<string, Is[]>();
  const ucBul = (b: Bag): Is[] | null => {
    if (!ozetSira.has(b.kod)) return null;
    const anahtar = `${basaMi(b)}|${b.kod}`;
    if (!ucBellek.has(anahtar)) ucBellek.set(anahtar, uclariAyikla(altIsler(ozetSira.get(b.kod)!), basaMi(b)));
    return ucBellek.get(anahtar)!;
  };
  const uclariAyikla = (h: Is[], basa: boolean) => {
    return basa ? h.filter((x) => !baglar.get(x)?.some((z) => h.some((y) => y.kod === z.kod))) : bitisUclari(h);
  };
  /** İşe sığmayacak kadar çok uç varsa (en çok 30 öncül) özetin sonu ya da başı sıfır süreli tek satır olur: "Faz 1 (bitiş)". */
  const ekUclar = new Map<string, string>();
  const ozetUcu = (ozet: string, uclar: Is[], basa: boolean): string => {
    const anahtar = `${basa}|${ozet}`;
    if (ekUclar.has(anahtar)) return ekUclar.get(anahtar)!;
    const [ek, ad] = basa ? ['bas', beklemeAdi === BEKLEME.en ? 'start' : 'başlangıç'] : ['son', beklemeAdi === BEKLEME.en ? 'end' : 'bitiş'];
    let liste = uclar.map((x) => x.kod);
    for (let n = 1; ; n++) {
      const son = liste.length <= SINIR.oncul;
      const kalan: string[] = [];
      for (let i = 0; i < liste.length; i += SINIR.oncul) {
        const onculler = liste.slice(i, i + SINIR.oncul);
        let kod = `${ozet}-${ek}${son ? '' : `${n}.${i / SINIR.oncul + 1}`}`.slice(-20);
        for (let k = 2; kodlar.has(kod); k++) kod = `${ek}${k}-${ozet}`.slice(0, 20);
        kodlar.add(kod);
        const satir: Is = { kod, ad: `${ozetAdi(ozet)} (${ad})`.slice(0, SINIR.adUzunluk), iyimser: 0, olasi: 0, kotumser: 0, onculler, kategori: beklemeAdi === BEKLEME.en ? OZET_UCU.en : OZET_UCU.tr };
        if (basa) satir.baglar = onculler.map((oncul) => ({ oncul, tur: 'SS', bekleme: 0 }));
        isler.push(satir);
        ozetUclari++;
        isBul.set(kod, satir);
        kalan.push(kod);
      }
      if (son) { ekUclar.set(anahtar, kalan[0]); return kalan[0]; }
      liste = kalan;
    }
  };
  // Özet satırının kendi öncülü: altındaki her işe geçer. Aynı özetin içinde düz bir öncülü olan iş zaten o zincirin ucunu
  // bekler (uç bağı alır), ona yeniden yazılmaz; liste okunur kalır, hesap aynıdır.
  const mirasHedefi = new Map([...ozetBaglari.keys()].map((sira) => {
    const altlar = altIsler(sira);
    const icKod = new Set(altlar.map((x) => x.kod));
    return [sira, altlar.filter((x) => !baglar.get(x)?.some((z) => icKod.has(z.kod) && z.tur === 'FS' && !z.farkli && z.bekleme >= 0 && (z.yuzde ?? 0) >= 0))] as const;
  }));
  /** İşin alacağı bütün öncüller (kendi bağları ve üst özetlerden gelenler) sınırı aşıyor mu? */
  const tasan = new Set(isler.filter((is) => {
    const hepsi = [...(baglar.get(is) ?? [])];
    for (const [sira, hedef] of mirasHedefi) if (hedef.includes(is)) hepsi.push(...ozetBaglari.get(sira)!);
    return hepsi.some((b) => ozetSira.has(b.kod)) && new Set(hepsi.flatMap((b) => ucBul(b)?.map((x) => x.kod) ?? [b.kod])).size > SINIR.oncul;
  }));
  /** `sahip`: bağın yazıldığı satırın kodu (özet satırından miras kalan bağda özetin kodu). `dogrudan`: işin kendi bağı. */
  const ekle = (is: Is, liste: Bag[], sahip: string, dogrudan: boolean) => {
    for (const b of liste) {
      const hedefler = ozetSira.has(b.kod) ? altIsler(ozetSira.get(b.kod)!) : null;
      const baslangica = basaMi(b);
      const uclar = ucBul(b);
      // Özetin başlangıcı alt işlerinin EN ERKEN başlayanıdır; "hepsinden sonra" diye yazılabilir, o yüzden yaklaşıktır (geç yönde).
      // Uç sayılmayan bir alt iş öncülünden önce başlayabiliyorsa (FF, SF, öne çekme) en erken başlayan o olabilir: yine yaklaşık.
      const erkenci = !!hedefler && baslangica && hedefler.some((x) => !uclar!.includes(x) && !hedefler.some((y) => y !== x && oncesinde(x, y, ['FS', 'SS'])));
      // Özet satırına bitişten bağ (FF, SF) MS Project'te yoktur; alt işlerin hepsine uygulanır (geç yönde).
      const yaklasik = b.farkli || b.yaklasik || (!!uclar && baslangica && uclar.length > 1) || erkenci || (!dogrudan && (b.tur === 'FF' || b.tur === 'SF'));
      if (yaklasik) farkli.add(`${sahip}: ${b.ham}`);
      for (const kod of !uclar ? [b.kod] : tasan.has(is) && uclar.length > 1 && b.yuzde === undefined ? [ozetUcu(b.kod, uclar, baslangica)] : uclar.map((x) => x.kod)) {
        if (kod === is.kod) continue;
        const oncul = isBul.get(kod);
        const gun = yuvarla(b.yuzde !== undefined ? ((oncul?.olasi || 0) * b.yuzde) / 100 : b.bekleme) || 0;
        if (b.tur !== 'FS' || gun < 0 || (gun > 0 && !dogrudan)) {
          if (b.tur !== 'FS' || gun < 0) sayilan.add(b);
          bagEkle(is, kod, b.tur, gun);
          continue;
        }
        if (!(gun > 0)) { bagEkle(is, kod); continue; }
        let ara = `${kod}-${is.kod}-b`.slice(-20);
        for (let n = 2; kodlar.has(ara); n++) ara = `b${n}-${is.kod}`.slice(0, 20);
        kodlar.add(ara);
        beklemeler++;
        isler.splice(isler.indexOf(is), 0, { kod: ara, ad: `${beklemeAdi}: ${kod} → ${is.kod}`, iyimser: gun, olasi: gun, kotumser: gun, onculler: [kod], kategori: beklemeAdi });
        is.onculler.push(ara);
      }
    }
  };
  for (const [is, liste] of baglar) ekle(is, liste, is.kod, true);
  let ozetBagi = 0;
  const alan = new Set<Is>();
  for (const [sira, liste] of ozetBaglari) {
    const hedef = mirasHedefi.get(sira)!;
    if (!hedef.length) continue;
    ozetBagi += liste.length;
    for (const is of hedef) {
      alan.add(is);
      ekle(is, liste, satirKod[sira], false);
    }
  }
  for (const is of isler) is.onculler = is.onculler.slice(0, SINIR.oncul + 1);
  return { beklemeler, ozetUclari, farkliBaglar: [...farkli], tipliBaglar: sayilan.size, ozetBagi, ozetBagiIs: alan.size };
}

/**
 * CSV/TSV metnini satır nesnelerine çevirir. Başlık ilk satırda olmak zorunda değil (üstteki rapor adı atlanır).
 * "Örnek …" adlı iş atlanmaz: "Örnek üretimi" gerçek bir iş olabilir. Uzun hücre atılmaz, satirlardanProje sınıra kısaltır.
 */
export function csvOku(metin: string): Record<string, string>[] {
  return csvOkuAyrintili(metin).satirlar;
}

/**
 * csvOku + okuyucunun uyarıları. Alınmayan satır projeden düşen iştir: bitiş tarihi olduğundan erken çıkar, bu yüzden ekran ve
 * MCP uyarıyı her zaman gösterir (29 Aralık 2026).
 */
export function csvOkuAyrintili(metin: string, dil: 'tr' | 'en' = 'tr'): { satirlar: Record<string, string>[]; uyarilar: string[] } {
  if (!metin.trim()) return { satirlar: [], uyarilar: [] };
  try {
    const t = tabloOku(metin, { alanlar: ESLER, enCokBayt: METIN_SINIRI, enCokSatir: SATIR_SINIRI, ornekDenetimi: false, enUzunHucre: Infinity });
    return { satirlar: t.satirlar.map((s) => Object.fromEntries(t.basliklar.map((b, i) => [b, s.hucreler[i]]))), uyarilar: t.uyarilar.map((u) => uyariMetni(u, dil)) };
  } catch (e) {
    return cevir(e);
  }
}

/** Projeyi kapsam dokümanındaki şablon sütunlarıyla satırlara çevirir (dışa aktarma ve şablon). */
const BASLIK = {
  tr: ['is_kodu', 'is_adi', 'iyimser_gun', 'olasi_gun', 'kotumser_gun', 'onculler', 'sorumlu', 'kategori', 'durum', 'gerceklesen_gun'],
  en: ['task_id', 'task_name', 'optimistic_days', 'most_likely_days', 'pessimistic_days', 'predecessors', 'owner', 'category', 'status', 'actual_days'],
};
const DURUM_ADI = {
  tr: { bekliyor: 'Bekliyor', devam: 'Devam', bitti: 'Bitti' },
  en: { bekliyor: 'Waiting', devam: 'In progress', bitti: 'Done' },
};

export function sablonBasliklari(dil: 'tr' | 'en' = 'tr'): string[] {
  return BASLIK[dil] ?? BASLIK.tr;
}

/** Boş bırakılmış süre (NaN) hücreye "NaN" yazılmaz. */
const sayiHucre = (x?: number) => (typeof x === 'number' && Number.isFinite(x) ? x : '');

export function projedenSatirlar(p: Proje, dil: 'tr' | 'en' = 'tr'): (string | number)[][] {
  const durumAd = DURUM_ADI[dil] ?? DURUM_ADI.tr;
  return p.isler.map((is) => [
    is.kod,
    is.ad,
    sayiHucre(is.iyimser),
    sayiHucre(is.olasi),
    sayiHucre(is.kotumser),
    onculMetni(is).join(','),
    is.sorumlu || '',
    is.kategori || '',
    is.durum ? durumAd[is.durum] : '',
    sayiHucre(is.gerceklesen),
  ]);
}

/** Excel'de doğrudan açılan CSV; formül koruması pakette, geri okurken kalkar. Türkçe Excel ; ve ondalık virgül,
 * İngilizce Excel , ve ondalık nokta bekler (yanlış ayraçta dosya tek sütunda açılır). */
export function csvYaz(basliklar: string[], satirlar: (string | number)[][], dil: 'tr' | 'en' = 'tr'): string {
  return tabloYaz([basliklar, ...satirlar], { dil, ayrac: dil === 'en' ? ',' : ';' });
}
