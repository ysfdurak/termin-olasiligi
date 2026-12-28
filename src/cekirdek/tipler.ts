// Termin Olasılığı çekirdeğinin veri tipleri.
// Çekirdek bağımlılıksızdır; web arayüzü, Web Worker ve MCP sunucusu aynı dosyaları çağırır.
// Yalnız "silinebilir" TypeScript sözdizimi kullanılır (enum, namespace, parametre özelliği yok):
// Node bu dosyaları derlemeden çalıştırır (tip ayıklama), Vite de aynı dosyaları paketler.

/** Dosyadan gelen bekleme süresinin kategorisi: süresi bilerek sabittir, "üç tahmin aynı" uyarısı verilmez. */
export const BEKLEME = { tr: 'Bekleme', en: 'Wait' } as const;

/** 30'dan çok uçlu özetin araya giren sıfır süreli "Faz (bitiş)" / "Faz (başlangıç)" satırının kategorisi. */
export const OZET_UCU = { tr: 'Özet ucu', en: 'Summary point' } as const;

export type Durum = 'bekliyor' | 'devam' | 'bitti';

/** Bağ türü (MS Project yazımı): FS bitince başlar, SS birlikte başlar, FF birlikte biter, SF başlayınca biter. */
export type BagTuru = 'FS' | 'SS' | 'FF' | 'SF';
export const BAG_TURLERI: readonly BagTuru[] = ['FS', 'SS', 'FF', 'SF'];

/**
 * "Bitince başlar"dan farklı bağ. `bekleme` iş günüdür, eksi olabilir (öne çekme). Kısıtlar:
 * FS: iş.başlangıç ≥ öncül.bitiş + bekleme · SS: iş.başlangıç ≥ öncül.başlangıç + bekleme ·
 * FF: iş.bitiş ≥ öncül.bitiş + bekleme · SF: iş.bitiş ≥ öncül.başlangıç + bekleme.
 */
export interface IsBagi {
  oncul: string;
  tur: BagTuru;
  bekleme: number;
}

/** Projedeki tek bir iş. Süreler iş günüdür. */
export interface Is {
  kod: string;
  ad: string;
  iyimser: number;
  olasi: number;
  kotumser: number;
  /** Öncül işlerin kodları. `baglar`da kaydı olmayan öncül "bitiş → başlangıç" bağıdır (bekleme yok). */
  onculler: string[];
  /** Türü ya da beklemesi farklı bağlar (MS Project'ten gelir ya da "A SS+2" diye yazılır). `onculler`de olmayan öncülün kaydı hesaba girmez. */
  baglar?: IsBagi[];
  sorumlu?: string;
  kategori?: string;
  durum?: Durum;
  /** Biten işin gerçek süresi. Bitmiş işte tahmin yerine bu kullanılır. */
  gerceklesen?: number;
}

export interface Proje {
  id: string;
  ad: string;
  /** İlk iş gününün tarihi, YYYY-MM-DD. */
  baslangic: string;
  /** Söz verilen tarih (isteğe bağlı), YYYY-MM-DD. */
  planTarihi?: string;
  /**
   * Veri tarihi (YYYY-MM-DD, isteğe bağlı): sürmekte olan projede "bugün". Bitmemiş işler bu tarihten önce
   * başlayamaz, devam eden işler bu tarihten önce bitemez. Verilmezse proje başlamamış sayılır.
   */
  durumTarihi?: string;
  aciklama?: string;
  isler: Is[];
  /** Tatil ve kapalı günler (YYYY-MM-DD). Hafta sonu gibi iş günü sayılmaz. */
  tatiller?: string[];
  /**
   * Kaynak kısıtı: açıksa aynı sorumlunun işleri aynı anda yürümez; sırayı kritikliğe göre araç verir.
   * Kapalıysa (varsayılan) sorumlu yalnız uyarı için kullanılır.
   */
  kaynakKisiti?: boolean;
  /** Birden çok işi aynı anda geciktirebilen ortak riskler (ör. "tedarikçi gecikir"). */
  riskler?: Risk[];
}

/**
 * Ortak risk: her turda `olasilik` ile gerçekleşir; gerçekleşirse aynı gecikme (üç noktalı tahminden
 * bir kez çekilir) listelenen her işin süresine eklenir. Bu yüzden işler birlikte kayar.
 */
export interface Risk {
  kod: string;
  ad: string;
  /** Gerçekleşme olasılığı, 0–1. */
  olasilik: number;
  /** Gecikme (iş günü), üç noktalı tahmin. */
  iyimser: number;
  olasi: number;
  kotumser: number;
  /** Etkilenen işlerin kodları. */
  isler: string[];
}

/** Doğrulama bulgusu. Metin değil kod döner; arayüz ve MCP kendi dilinde yazar. */
export interface Bulgu {
  seviye: 'hata' | 'uyari';
  kod:
    | 'bos_proje'
    | 'cok_is'
    | 'kod_bos'
    | 'kod_bicim'
    | 'kod_tekrar'
    | 'ad_bos'
    | 'sayi_degil'
    | 'negatif'
    | 'sira'
    | 'cok_buyuk'
    | 'bilinmeyen_oncul'
    | 'kendine_oncul'
    | 'cok_oncul'
    | 'dongu'
    | 'tek_nokta'
    | 'kopuk'
    | 'cakisan_sorumlu'
    | 'tarih_bicim'
    | 'plan_once'
    | 'tatil_bicim'
    | 'cok_tatil'
    | 'cok_risk'
    | 'risk_kod'
    | 'risk_olasilik'
    | 'risk_sure'
    | 'risk_is'
    | 'risk_eksik'
    | 'bitti_sure_yok'
    | 'sirasi_ters'
    | 'gercek_uzun'
    | 'veri_tarihi_yok'
    | 'cok_sorumlu'
    | 'devam_asti'
    | 'devam_ters'
    | 'veri_tarihi_eski'
    | 'baslangic_gelecek'
    | 'dar_aralik';
  isler?: string[];
  deger?: string;
}

export interface IsSonucu {
  kod: string;
  ad: string;
  /** Turların ne kadarında kritik yoldaydı (0–1). */
  kritiklik: number;
  /** İş süresi ile proje süresi arasındaki korelasyon (−1…1). */
  duyarlilik: number;
  ortalama: number;
  sabit: boolean;
}

export interface RiskSonucu {
  kod: string;
  ad: string;
  /** Turların ne kadarında gerçekleşti (0–1). */
  gerceklesme: number;
  /** Gerçekleştiği turlarda proje süresi, gerçekleşmediği turlara göre ortalama kaç iş günü uzun. */
  etki: number;
  /** Gerçekleştiği turlarda ortalama gecikme (iş günü), işlere eklenen. */
  ortalamaGecikme: number;
}

export interface TekTur {
  sureler: Record<string, number>;
  baslangic: Record<string, number>;
  bitis: Record<string, number>;
  kritikYol: string[];
  toplam: number;
  /** Bu turda gerçekleşen ortak risklerin işe eklediği gün: iş kodu → [{ risk, gun }]. */
  eklenen?: Record<string, { risk: string; gun: number }[]>;
  /** Kaynak kısıtında iş, sorumlusunun önceki işini beklediyse o işin kodu. */
  bekledigi?: Record<string, string>;
}

export interface Sonuc {
  tur: number;
  tohum: number;
  ortalama: number;
  stdSapma: number;
  enKisa: number;
  enUzun: number;
  /** Yüzdelikler (iş günü). */
  p50: number;
  p85: number;
  p95: number;
  /** En olası değerlerle (üç noktalı tahminin ortası) yapılan klasik plan. */
  deterministik: number;
  deterministikYol: string[];
  /** Klasik PERT: tek kritik yol, normal yaklaşım. */
  pert: { ortalama: number; stdSapma: number; p85: number; yol: string[] };
  /** Plan tarihi verilmişse: o tarihe kadar kaç iş günü var ve tutma olasılığı. */
  plan?: { gun: number; olasilik: number };
  /** İstenen hedef tarih (iş günü) için yetişme olasılığı. */
  hedef?: { gun: number; olasilik: number };
  isler: IsSonucu[];
  /** Birikimli olasılık eğrisi: [iş günü, olasılık] çiftleri. */
  egri: [number, number][];
  /** Histogram: [kutu başı, kutu sonu, adet]. */
  histogram: [number, number, number][];
  /** Açıklama panelinde gösterilen ilk tur. */
  ornekTur: TekTur;
  /** Veri tarihine kadar geçen iş günü (verilmişse). */
  gecenGun?: number;
  /** Kaynak kısıtıyla mı hesaplandı. */
  kaynakKisiti?: boolean;
  /** Ortak risklerin turlardaki etkisi (risk varsa). */
  riskler?: RiskSonucu[];
  sureMs: number;
}

export interface SimSecenek {
  tur?: number;
  tohum?: number;
  /** Yetişme olasılığı sorulan iş günü sayısı. */
  hedefGun?: number;
}
