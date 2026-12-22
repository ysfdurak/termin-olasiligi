// Doğrulama bulgularının metni (TR/EN). Web ve MCP aynı cümleyi kullanır.
import type { Bulgu } from './tipler.ts';

type Dil = 'tr' | 'en';

const M: Record<Bulgu['kod'], Record<Dil, (l: string, d: string) => string>> = {
  bos_proje: { tr: () => 'Projede hiç iş yok.', en: () => 'The project has no tasks.' },
  cok_is: { tr: (_l, d) => `En çok ${d} iş olabilir.`, en: (_l, d) => `At most ${d} tasks are allowed.` },
  kod_bos: { tr: (l) => `Kodu boş bir iş var${l ? ` (${l})` : ''}.`, en: (l) => `A task has no code${l ? ` (${l})` : ''}.` },
  kod_bicim: { tr: (l) => `${l}: kod en çok 20 karakter olmalı; harf, rakam, nokta, tire, alt çizgi.`, en: (l) => `${l}: a code is at most 20 letters, digits, dots, dashes or underscores.` },
  kod_tekrar: { tr: (l) => `${l} kodu birden fazla işte kullanılmış.`, en: (l) => `Code ${l} is used by more than one task.` },
  ad_bos: { tr: (l) => `${l}: iş adı boş.`, en: (l) => `${l}: task name is empty.` },
  sayi_degil: { tr: (l) => `${l}: üç tahminin üçü de sayı olmalı.`, en: (l) => `${l}: all three estimates must be numbers.` },
  negatif: { tr: (l) => `${l}: süre negatif olamaz.`, en: (l) => `${l}: a duration cannot be negative.` },
  sira: { tr: (l) => `${l}: iyimser ≤ olası ≤ kötümser olmalı.`, en: (l) => `${l}: optimistic ≤ most likely ≤ pessimistic is required.` },
  cok_buyuk: { tr: (l, d) => `${l}: süre en çok ${d} iş günü olabilir.`, en: (l, d) => `${l}: a duration can be at most ${d} working days.` },
  bilinmeyen_oncul: { tr: (l, d) => `${l}: öncül "${d}" projede yok.`, en: (l, d) => `${l}: predecessor "${d}" does not exist.` },
  kendine_oncul: { tr: (l) => `${l}: iş kendi öncülü olamaz.`, en: (l) => `${l}: a task cannot depend on itself.` },
  cok_oncul: { tr: (l, d) => `${l}: en çok ${d} öncül olabilir.`, en: (l, d) => `${l}: at most ${d} predecessors.` },
  dongu: { tr: (l) => `Bağımlılıklar döngü oluşturuyor: ${l}.`, en: (l) => `The dependencies form a loop: ${l}.` },
  tek_nokta: { tr: (l) => `${l}: üç tahmin aynı; iş sabit süreli sayılır, belirsizliği yok.`, en: (l) => `${l}: all three estimates are equal; the task is treated as fixed, with no uncertainty.` },
  kopuk: { tr: (l) => `Hiçbir işe bağlı olmayan iş: ${l}. Bağımlılık unutulmuş olabilir.`, en: (l) => `Not connected to any task: ${l}. A dependency may be missing.` },
  cakisan_sorumlu: {
    tr: (l, d) => `${d}: ${l} aynı anda yürüyebilir. Bir kişi ikisini birden yapamıyorsa "Kaynak kısıtı"nı açın ya da öncül ekleyin.`,
    en: (l, d) => `${d}: ${l} can run at the same time. If one person cannot do both at once, turn on "Resource limits" or add a predecessor.`,
  },
  tarih_bicim: {
    tr: (_l, d) => (d === 'planTarihi' ? 'Plan tarihi geçerli bir tarih değil.' : d === 'durumTarihi' ? 'Veri tarihi geçerli değil ya da başlangıçtan önce.' : 'Başlangıç tarihi geçerli bir tarih değil.'),
    en: (_l, d) => (d === 'planTarihi' ? 'The committed date is not a valid date.' : d === 'durumTarihi' ? 'The status date is invalid or before the start.' : 'The start date is not a valid date.'),
  },
  plan_once: { tr: () => 'Plan tarihi başlangıçtan önce olamaz.', en: () => 'The committed date cannot be before the start date.' },
  tatil_bicim: { tr: (_l, d) => `Tatil listesinde geçersiz tarih: "${d}".`, en: (_l, d) => `Invalid date in the holiday list: "${d}".` },
  cok_tatil: { tr: (_l, d) => `En çok ${d} tatil günü girilebilir.`, en: (_l, d) => `At most ${d} holidays are allowed.` },
  cok_risk: { tr: (_l, d) => `En çok ${d} ortak risk girilebilir.`, en: (_l, d) => `At most ${d} shared risks are allowed.` },
  risk_kod: { tr: (l) => `Risk kodu boş, geçersiz ya da tekrar ediyor${l ? ` (${l})` : ''}.`, en: (l) => `A risk code is empty, invalid or repeated${l ? ` (${l})` : ''}.` },
  risk_olasilik: { tr: (l) => `${l}: risk olasılığı %0 ile %100 arasında olmalı.`, en: (l) => `${l}: the risk probability must be between 0% and 100%.` },
  risk_sure: { tr: (l) => `${l}: gecikme tahminleri sayı olmalı ve iyimser ≤ olası ≤ kötümser sırasında olmalı.`, en: (l) => `${l}: delay estimates must be numbers with optimistic ≤ most likely ≤ pessimistic.` },
  risk_eksik: { tr: (l) => `${l}: risk henüz doldurulmadı; hesaba girmiyor.`, en: (l) => `${l}: the risk is not filled in yet; it is not included in the calculation.` },
  bitti_sure_yok: { tr: (l) => `${l}: bitti işaretli ama süresi boş. "Gerçekleşen" sütununa kaç iş günü sürdüğünü yaz.`, en: (l) => `${l}: marked done but its duration is empty. Enter how many working days it took in the "Actual" column.` },
  sirasi_ters: { tr: (l, d) => `${l} bitti ama öncülü ${d} bitmedi. Hesap ${l} işini bitmiş sayar; ${d} işinin durumunu ya da bağımlılığı denetle.`, en: (l, d) => `${l} is done but its predecessor ${d} is not. ${l} is counted as done; check the status of ${d} or the dependency.` },
  gercek_uzun: { tr: (l, d) => `${l}: gerçekleşen süreler, başlangıçtan veri tarihine kadar geçen ${d} iş gününe sığmıyor. İş en geç veri tarihinde bitmiş sayıldı; süreyi ya da tarihleri denetle.`, en: (l, d) => `${l}: the actual durations do not fit in the ${d} working days between the start and the status date. The task is counted as finished by the status date; check the duration or the dates.` },
  veri_tarihi_yok: { tr: () => 'Proje geçmişte başlamış ama veri tarihi (bugün) boş: bitmemiş işler geçmişe yazılıyor, tarihler olduğundan erken çıkar.', en: () => 'The project started in the past but has no status date (today): unfinished tasks are placed in the past, so the dates come out too early.' },
  devam_ters: { tr: (l, d) => `${l} devam ediyor ama öncülü ${d} bitmedi. Hesap ${l} işini ${d} bitince başlatır; ${d} işinin durumunu ya da bağımlılığı denetle.`, en: (l, d) => `${l} is in progress but its predecessor ${d} is not done. The calculation starts ${l} after ${d} finishes; check the status of ${d} or the dependency.` },
  dar_aralik: { tr: (_l, d) => `Kötümser tahminler olasının yalnız %${d} üstünde (ortanca). Gerçek projelerde on işten biri tahminin iki katından uzun sürüyor; bu kadar dar aralıkla %85 tarihi olduğundan iyimser çıkar. Kötümser süreyi "işler ters giderse" diye yeniden düşün.`, en: (_l, d) => `Pessimistic estimates are only ${d}% above the most likely ones (median). In real projects one task in ten takes more than twice its estimate, so with ranges this narrow the 85% date is too optimistic. Rethink the pessimistic values as "if things go wrong".` },
  veri_tarihi_eski: { tr: (_l, d) => `Veri tarihi eski (${d}): bitmemiş işler o günden hesaplanıyor, tarihler olduğundan erken çıkabilir. Durumları gözden geçirip veri tarihini bugüne al.`, en: (_l, d) => `The status date is old (${d}): unfinished tasks are calculated from that day, so the dates may come out too early. Review the statuses and move the status date to today.` },
  baslangic_gelecek: { tr: (l, d) => `Başlangıç tarihi gelecekte (${d}) ama başlamış ya da bitmiş iş var: ${l}. Başlangıç tarihini denetle.`, en: (l, d) => `The start date is in the future (${d}) but some tasks have started or finished: ${l}. Check the start date.` },
  devam_asti: { tr: (l, d) => `${l}: devam ediyor ama kötümser tahmini veri tarihinde (${d}. iş günü) dolmuş. Hesap işi bugün bitmiş sayar, kalan süre eklemez; gerçekçi bir bitiş için olası ve kötümser süreyi kalan iş kadar artır.`, en: (l, d) => `${l}: still in progress, but its pessimistic estimate had run out by the status date (working day ${d}). The calculation treats it as finishing today and adds no remaining time; for a realistic finish, raise the most likely and pessimistic durations by the work that is left.` },
  cok_sorumlu: { tr: (l, d) => `${l}: "${d}" tek bir sorumlu sayılıyor; içindeki kişiler başka işte aynı anda çalışıyor görünebilir. Kaynak kısıtı için tek ad yaz ya da işi kişilere böl.`, en: (l, d) => `${l}: "${d}" counts as a single owner, so the people in it may appear to work elsewhere at the same time. For resource limits, enter one name or split the task.` },
  risk_is: {
    tr: (l, d) => (d ? `${l}: etkilenen iş "${d}" projede yok.` : `${l}: riskin etkilediği en az bir iş seçin.`),
    en: (l, d) => (d ? `${l}: affected task "${d}" does not exist.` : `${l}: pick at least one task the risk affects.`),
  },
};

export function bulguMetni(b: Bulgu, dil: Dil = 'tr'): string {
  const ve = dil === 'tr' ? ' ve ' : ' and ';
  const l = (b.isler || []).join(b.kod === 'dongu' ? ' → ' : b.kod === 'cakisan_sorumlu' ? ve : ', ');
  return M[b.kod][dil](l, b.deger || '');
}
