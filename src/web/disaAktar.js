// Excel dışa aktarma: sonuç özeti, işler (kritiklik ve duyarlılıkla), eğri, hesabın varsayımları. Ayrıca boş şablon.
import { sablonBasliklari, projedenSatirlar } from '../cekirdek/ice-aktar.ts';
import { riskBos } from '../cekirdek/ag.ts';
import { bitisTarihi } from '../cekirdek/takvim.ts';

const B = {
  tr: { ozet: 'Sonuç', isler: 'İşler', egri: 'Eğri', aciklama: 'Açıklama', olcu: 'Ölçü', deger: 'İş günü', tarih: 'Tarih', olasilik: 'Olasılık', kritiklik: 'kritiklik', duyarlilik: 'duyarlilik', varsayim: 'Varsayımlar' },
  en: { ozet: 'Result', isler: 'Tasks', egri: 'Curve', aciklama: 'Notes', olcu: 'Measure', deger: 'Working days', tarih: 'Date', olasilik: 'Probability', kritiklik: 'criticality', duyarlilik: 'sensitivity', varsayim: 'Assumptions' },
};

export function sonucSayfalari(p, s, dil) {
  const b = B[dil] || B.tr;
  const tr = dil !== 'en';
  const gunH = (gun) => ({ v: gun, gun: true }); // yuvarlanmamış: 53,00 ile 53,02 ayrı güne düşer, aynı görünmesin
  const tarihH = (t) => (t ? { tarih: t } : '');
  const satir = (ad, gun, olas) => [ad, gunH(gun), tarihH(bitisTarihi(p.baslangic, gun, p.tatiller)), olas ?? ''];
  const ozet = [
    [b.olcu, b.deger, b.tarih, b.olasilik],
    [tr ? 'Proje' : 'Project', p.ad, '', ''],
    [tr ? 'Başlangıç' : 'Start', '', tarihH(p.baslangic), ''],
    satir(tr ? '%50 ihtimalle bitiş' : '50% finish', s.p50, 0.5),
    satir(tr ? '%85 ihtimalle bitiş' : '85% finish', s.p85, 0.85),
    satir(tr ? '%95 ihtimalle bitiş' : '95% finish', s.p95, 0.95),
    satir(tr ? 'En olası sürelerle plan' : 'Plan with most likely durations', s.deterministik),
    satir(tr ? 'Klasik PERT %85' : 'Classic PERT 85%', s.pert.p85),
  ];
  if (p.planTarihi && s.plan) ozet.push([tr ? 'Plan tarihinin tutma olasılığı' : 'Chance of meeting the committed date', gunH(s.plan.gun), tarihH(p.planTarihi), s.plan.olasilik]);
  ozet.push([tr ? 'Tur sayısı / tohum' : 'Runs / seed', s.tur, String(s.tohum), '']);
  const kr = Object.fromEntries(s.isler.map((x) => [x.kod, x]));
  const isler = [[...sablonBasliklari(dil), b.kritiklik, b.duyarlilik], ...projedenSatirlar(p, dil).map((r) => [...r, kr[r[0]]?.kritiklik ?? '', gunH(Math.round((kr[r[0]]?.duyarlilik ?? 0) * 100) / 100)])];
  const egri = [[b.deger, b.tarih, b.olasilik], ...s.egri.filter((_, i) => i % 5 === 0).map(([g, o]) => [gunH(g), tarihH(bitisTarihi(p.baslangic, g, p.tatiller)), o])];
  const evet = (v) => (v ? (tr ? 'Açık' : 'On') : tr ? 'Kapalı' : 'Off');
  const riskler = (p.riskler || []).filter((r) => !riskBos(r));
  const varsayim = [
    [tr ? 'Varsayım' : 'Assumption', tr ? 'Değer' : 'Value', '', '', '', '', ''],
    [tr ? 'Başlangıç' : 'Start', tarihH(p.baslangic)],
    [tr ? 'Veri tarihi (bugün)' : 'Status date (today)', p.durumTarihi ? tarihH(p.durumTarihi) : tr ? 'Girilmedi' : 'Not entered'],
    [tr ? 'Kaynak kısıtı' : 'Resource limits', evet(p.kaynakKisiti)],
    [tr ? 'Çalışılmayan günler' : 'Non-working days', tr ? 'Cumartesi, pazar ve aşağıdaki tatiller' : 'Saturday, Sunday and the holidays below'],
    ...(p.tatiller?.length ? p.tatiller.map((t, i) => [tr ? `Tatil ${i + 1}` : `Holiday ${i + 1}`, tarihH(t)]) : [[tr ? 'Tatil' : 'Holidays', tr ? 'Girilmedi' : 'None entered']]),
    [],
    tr ? ['Ortak risk', 'Ad', 'Olasılık %', 'Gecikme iyimser', 'Gecikme olası', 'Gecikme kötümser', 'Etkilenen işler'] : ['Shared risk', 'Name', 'Probability %', 'Delay optimistic', 'Delay most likely', 'Delay pessimistic', 'Affected tasks'],
    ...(riskler.length ? riskler.map((r) => [r.kod, r.ad, Math.round(r.olasilik * 1000) / 10, r.iyimser, r.olasi, r.kotumser, r.isler.join(',')]) : [[tr ? 'Girilmedi' : 'None entered']]),
  ];
  return [
    { ad: b.ozet, satirlar: ozet, genislik: [38, 16, 14, 12], yuzde: [3] },
    { ad: b.isler, satirlar: isler, genislik: [8, 40, 12, 12, 12, 12, 18, 14, 10, 14, 11, 11], yuzde: [10] },
    { ad: b.egri, satirlar: egri, genislik: [14, 14, 12], yuzde: [2] },
    { ad: b.varsayim, satirlar: varsayim, genislik: [24, 40, 14, 16, 16, 18, 24] },
  ];
}

export function sablonSayfalari(ornek, dil) {
  const tr = dil !== 'en';
  const aciklama = tr
    ? [
        ['Sütun', 'Zorunlu', 'Açıklama'],
        ['is_kodu', 'Hayır', 'Benzersiz kısa kod (A, B, 1, 2…). Yoksa satır numarası kullanılır.'],
        ['is_adi', 'Evet', 'İşin adı'],
        ['iyimser_gun', 'Evet', 'Her şey yolunda giderse kaç iş günü'],
        ['olasi_gun', 'Evet', 'En olası süre'],
        ['kotumser_gun', 'Evet', 'Ciddi bir sorun çıkarsa'],
        ['onculler', 'Hayır', 'Önce bitmesi gereken işlerin kodları, virgülle (B,C)'],
        ['sorumlu', 'Hayır', 'Kişi ya da ekip; aynı anda yürüyebilen işler uyarı verir'],
        ['kategori', 'Hayır', 'İş türü (V2 kalibrasyonu bununla gruplanır)'],
        ['durum', 'Hayır', 'Bekliyor / Devam / Bitti'],
        ['gerceklesen_gun', 'Hayır', 'Biten işin gerçek süresi (Bitti yazılan işte zorunlu); hesapta tahmin yerine bu kullanılır'],
        ['', '', ''],
        ['Pusula', '', 'Pusula’nın Excel dışa aktarması da okunur (İş, Durum, Sorumlular, Başlangıç, Tamamlanma). Üç tahmin sütununu eklemen yeterli.'],
      ]
    : [
        ['Column', 'Required', 'Description'],
        ['task_id', 'No', 'Short unique code (A, B, 1, 2…). Row number is used if missing.'],
        ['task_name', 'Yes', 'Task name'],
        ['optimistic_days', 'Yes', 'Working days if everything goes well'],
        ['most_likely_days', 'Yes', 'Most likely duration'],
        ['pessimistic_days', 'Yes', 'If a serious problem occurs'],
        ['predecessors', 'No', 'Codes of tasks that must finish first, comma separated (B,C)'],
        ['owner', 'No', 'Person or team; tasks that can overlap are flagged'],
        ['category', 'No', 'Task type (V2 calibration groups by this)'],
        ['status', 'No', 'Waiting / In progress / Done'],
        ['actual_days', 'No', 'Actual duration of a finished task (required when Done); used instead of the estimate'],
        ['', '', ''],
        ['Turkish headers', '', 'is_kodu, is_adi, iyimser_gun, olasi_gun, kotumser_gun, onculler, sorumlu, kategori, durum, gerceklesen_gun also work.'],
      ];
  return [
    { ad: tr ? 'İşler' : 'Tasks', satirlar: [sablonBasliklari(dil), ...projedenSatirlar(ornek, dil)], genislik: [8, 32, 12, 12, 12, 12, 16, 14, 10, 14] },
    { ad: tr ? 'Açıklama' : 'Notes', satirlar: aciklama, genislik: [18, 10, 90] },
  ];
}
