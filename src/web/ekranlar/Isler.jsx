import { useEffect, useRef, useState } from 'react';
import { SINIR } from '../../cekirdek/ag.ts';
import { geriAlEksik, isGeriAl, isSil, kayitKodu, kodDegistir } from '../../cekirdek/duzenle.ts';
import { hamSayi } from '../bicim.js';
import { sayiOku } from '../../cekirdek/ice-aktar.ts';
import { onculleriOku, onculMetni } from '../../cekirdek/ms-project.ts';
import { bugun } from '../../cekirdek/takvim.ts';
import { GeriAl } from '../bilesenler/GeriAl.jsx';
import { suresiEksik } from '../depo.js';
import { useDil } from '../i18n.js';
import { Ag } from '../bilesenler/Ag.jsx';
import { Bulgular } from './Sonuc.jsx';
import { Ayarlar } from './Ayarlar.jsx';
import { olay } from '../olcum.js';

/** Hangi hata iletisi hangi sütunu işaretler (aria-invalid). */
const SURE = ['iyimser', 'olasi', 'kotumser'];
const HATA_ALANI = {
  kod_bos: ['kod'], kod_bicim: ['kod'], kod_tekrar: ['kod'], ad_bos: ['ad'], sayi_degil: SURE, negatif: SURE, sira: SURE, cok_buyuk: SURE,
  bilinmeyen_oncul: ['onculler'], kendine_oncul: ['onculler'], cok_oncul: ['onculler'], dongu: ['onculler'], bitti_sure_yok: ['gerceklesen'],
};

/** Metin olarak düzenlenen hücre: yazarken bozulmaz, değer her tuşta üst bileşene gider. */
function Hucre({ deger, degis, bitince, sayi, etiket, ...kalan }) {
  const { dil } = useDil();
  const goster = (v) => (typeof v === 'number' ? hamSayi(v, dil) : String(v ?? ''));
  const [metin, setMetin] = useState(goster(deger));
  useEffect(() => {
    const disari = goster(deger);
    if (sayi ? sayiOku(metin) !== deger && !(Number.isNaN(deger) && metin.trim()) : metin !== disari) setMetin(disari);
  }, [deger]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input
      {...kalan}
      aria-label={etiket}
      value={metin}
      inputMode={sayi ? 'decimal' : undefined}
      maxLength={sayi ? 12 : kalan.maxLength}
      onChange={(e) => {
        setMetin(e.target.value);
        degis(sayi ? (sayiOku(e.target.value) ?? NaN) : e.target.value);
      }}
      onBlur={bitince}
    />
  );
}

function sonrakiKod(isler) {
  const kodlar = new Set(isler.map((i) => i.kod));
  if (isler.every((i) => /^\d+$/.test(i.kod)) && isler.length) return String(Math.max(...isler.map((i) => Number(i.kod))) + 1);
  const harf = (n) => (n < 26 ? String.fromCharCode(65 + n) : harf(Math.floor(n / 26) - 1) + String.fromCharCode(65 + (n % 26)));
  for (let n = 0; ; n++) if (!kodlar.has(harf(n))) return harf(n);
}

export function Isler({ proje, guncelle, bulgular, sim, tarihIste, tatilTaslak, setTatilTaslak }) {
  const { t } = useDil();
  const [eskiKod, setEskiKod] = useState({});
  const [silinen, setSilinen] = useState(null); // { metin, kayit }
  const tatilKotu = tatilTaslak?.kotu || [];
  const govde = useRef(null);
  const hataliKod = new Set(bulgular.filter((b) => b.seviye === 'hata').flatMap((b) => b.isler || []));
  const uyariKod = new Set(bulgular.filter((b) => b.seviye === 'uyari').flatMap((b) => b.isler || []));
  const islerGuncelle = (isler, ek) => guncelle({ ...proje, isler, ...ek });
  const alan = (i, k, v) => {
    const yeni = proje.isler.slice();
    const is = { ...yeni[i] };
    if (v === '' || v === undefined) delete is[k];
    else is[k] = v;
    yeni[i] = is;
    // Durum seçildiyse proje yürüyor demektir: veri tarihi boşsa bugün yazılır (başlangıç gelecekteyse dokunulmaz)
    const tarihYaz = k === 'durum' && v && !proje.durumTarihi && proje.baslangic <= bugun();
    islerGuncelle(yeni, tarihYaz ? { durumTarihi: bugun() } : undefined);
  };
  // Öncül hücresi bağ türünü de taşır ("A, B SS+2"): öncüller ve bağ kayıtları birlikte yazılır, biri eskide kalmaz
  const onculYaz = (i, v) => {
    const o = onculleriOku(v, proje.isler);
    const yeni = proje.isler.slice();
    const is = { ...yeni[i], onculler: o.onculler.slice(0, SINIR.oncul + 1) };
    if (o.baglar.length) is.baglar = o.baglar;
    else delete is.baglar;
    yeni[i] = is;
    islerGuncelle(yeni);
  };
  // Kod değişince (alan bırakılınca) öncüllerdeki eski kod da yenilenir
  const kodBitti = (i) => {
    if (!eskiKod[i]) return;
    const yeni = kodDegistir(proje.isler, i, eskiKod[i]);
    if (!yeni) return; // kod boş ya da yinelenen: eski kod unutulmaz, düzeltilince bağlar yerine oturur
    setEskiKod((m) => ({ ...m, [i]: undefined }));
    const eski = eskiKod[i];
    if (yeni !== proje.isler) {
      setSilinen((s) => (s?.kayit ? { ...s, kayit: kayitKodu(s.kayit, eski, yeni[i].kod) } : s));
      islerGuncelle(yeni);
    }
  };
  const ekle = () => {
    olay('is_ekle');
    const son = proje.isler[proje.isler.length - 1];
    islerGuncelle([...proje.isler, { kod: sonrakiKod(proje.isler), ad: '', iyimser: NaN, olasi: NaN, kotumser: NaN, onculler: son ? [son.kod] : [] }]);
  };
  const sil = (i) => {
    const { proje: yeni, kayit } = isSil(proje, i);
    const { kod, onculler } = kayit.is;
    const liste = kayit.baglar.map((b) => b.kod).join(', ');
    setEskiKod({});
    guncelle(yeni);
    setSilinen({ kayit, metin: liste ? t(onculler.length ? 'is_silindi_baglandi' : 'is_silindi_ardil', { kod, liste, onc: onculler.join(', ') }) : t('is_silindi', { kod: kod || '?' }) });
    // Klavyeyle silince odak kaybolmasın: aynı yerdeki satırın, o da yoksa son satırın silme düğmesine geçer
    requestAnimationFrame(() => {
      const d = govde.current?.querySelectorAll('.sil') || [];
      d[Math.min(i, d.length - 1)]?.focus();
    });
  };
  const geriAl = () => {
    const { kayit } = silinen;
    const { oncul, ardil } = geriAlEksik(proje, kayit);
    setEskiKod({});
    guncelle(isGeriAl(proje, kayit));
    setSilinen(oncul.length || ardil.length ? { metin: [oncul.length && t('is_geri_oncul', { kod: kayit.is.kod, onc: oncul.join(', ') }), ardil.length && t('is_geri_ardil', { kod: kayit.is.kod, liste: ardil.join(', ') })].filter(Boolean).join(' ') } : null);
  };
  const eksik = suresiEksik(proje);
  // Ekran okuyucu hücrenin hangi işe ait ve hatalı olduğunu söylesin
  const hataliAlan = new Set(bulgular.filter((b) => b.seviye === 'hata').flatMap((b) => (b.isler || []).flatMap((k) => (HATA_ALANI[b.kod] || []).map((a) => `${k} ${a}`))));
  const erisim = (is, alanAdi) => ({
    etiket: `${is.kod || '?'} ${t('sut_' + alanAdi)}`,
    ...(hataliAlan.has(`${is.kod ?? ''} ${alanAdi}`) ? { 'aria-invalid': true, 'aria-describedby': 'is-durumu' } : {}),
  });
  const hatalar = bulgular.filter((b) => b.seviye === 'hata');
  const uyarilar = bulgular.filter((b) => b.seviye === 'uyari');

  return (
    <>
      <section className="kart">
        <p className="soluk kucuk">{t('isler_alt')}</p>
        <div id="is-durumu" aria-live="polite">
        {eksik.length ? <p className="ileti">{t('sure_eksik', { liste: eksik.map((is) => is.kod).join(', ') })}</p> : hatalar.length ? <Bulgular bulgular={hatalar} baslik={t('hatalar')} /> : tatilKotu.length ? <p className="ileti hata">{t('tatil_gecersiz', { liste: tatilKotu.slice(0, 5).join(', ') })}</p> : tarihIste || <p className="ileti tamam">{uyarilar.length ? t('sorun_yok_uyari', { n: uyarilar.length }) : t('sorun_yok')}</p>}
        </div>
        <div className="tablo-kap" tabIndex={0}>
          <table className="tablo duzen">
            <thead>
              <tr>
                <th>{t('sut_kod')}</th>
                <th className="genis">{t('sut_ad')}</th>
                <th className="sayi">{t('sut_iyimser')}</th>
                <th className="sayi">{t('sut_olasi')}</th>
                <th className="sayi">{t('sut_kotumser')}</th>
                <th>{t('sut_onculler')}</th>
                <th>{t('sut_sorumlu')}</th>
                <th>{t('sut_kategori')}</th>
                <th>{t('sut_durum')}</th>
                <th className="sayi">{t('sut_gerceklesen')}</th>
                <th />
              </tr>
            </thead>
            <tbody ref={govde}>
              {proje.isler.map((is, i) => {
                const bitti = is.durum === 'bitti';
                return (
                  <tr key={i} className={(hataliKod.has(is.kod) ? 'satir-hata' : uyariKod.has(is.kod) ? 'satir-uyari' : '') + (bitti ? ' satir-bitti' : '')}>
                    <td className="h-kod" data-etiket={t('sut_kod')}>
                      <Hucre className="kod" deger={is.kod} {...erisim(is, 'kod')} maxLength={20} degis={(v) => (eskiKod[i] === undefined && setEskiKod((m) => ({ ...m, [i]: is.kod })), alan(i, 'kod', v.trim()))} bitince={() => kodBitti(i)} />
                    </td>
                    <td className="h-ad" data-etiket={t('sut_ad')}>
                      <Hucre deger={is.ad} {...erisim(is, 'ad')} maxLength={120} degis={(v) => alan(i, 'ad', v)} />
                    </td>
                    {['iyimser', 'olasi', 'kotumser'].map((k) => (
                      <td key={k} className="sayi" data-etiket={t('sut_' + k)}>
                        <Hucre sayi className="sayi" deger={is[k]} {...erisim(is, k)} degis={(v) => alan(i, k, v)} disabled={bitti && is.gerceklesen !== undefined} />
                      </td>
                    ))}
                    <td className="h-yarim" data-etiket={t('sut_onculler')}>
                      <Hucre
                        deger={onculMetni(is).join(', ')}
                        {...erisim(is, 'onculler')}
                        maxLength={200}
                        degis={(v) => onculYaz(i, v)}
                      />
                    </td>
                    <td className="h-yarim" data-etiket={t('sut_sorumlu')}>
                      <Hucre deger={is.sorumlu || ''} {...erisim(is, 'sorumlu')} maxLength={80} degis={(v) => alan(i, 'sorumlu', v)} />
                    </td>
                    <td className="h-yarim" data-etiket={t('sut_kategori')}>
                      <Hucre deger={is.kategori || ''} {...erisim(is, 'kategori')} maxLength={60} degis={(v) => alan(i, 'kategori', v)} />
                    </td>
                    <td className="h-yarim" data-etiket={t('sut_durum')}>
                      <select aria-label={`${is.kod || '?'} ${t('sut_durum')}`} value={is.durum || 'bekliyor'} onChange={(e) => alan(i, 'durum', e.target.value === 'bekliyor' ? '' : e.target.value)}>
                        <option value="bekliyor">{t('durum_bekliyor')}</option>
                        <option value="devam">{t('durum_devam')}</option>
                        <option value="bitti">{t('durum_bitti')}</option>
                      </select>
                    </td>
                    <td className="sayi h-yarim" data-etiket={t('sut_gerceklesen')}>
                      <Hucre sayi className="sayi" deger={is.gerceklesen} {...erisim(is, 'gerceklesen')} disabled={!bitti} degis={(v) => alan(i, 'gerceklesen', Number.isFinite(v) ? v : undefined)} />
                    </td>
                    <td className="h-sil">
                      <button type="button" className="sil" aria-label={t('is_sil', { kod: is.kod })} title={t('is_sil', { kod: is.kod })} onClick={() => sil(i)}>
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button type="button" className="dugme ikincil" onClick={ekle} disabled={proje.isler.length >= 500}>
          + {t('is_ekle')}
        </button>
        <GeriAl metin={silinen?.metin} geriAl={silinen?.kayit && geriAl} kapat={() => setSilinen(null)} />
        {uyarilar.length > 0 && <Bulgular bulgular={uyarilar} baslik={t('uyarilar')} />}
      </section>
      <Ayarlar proje={proje} guncelle={guncelle} bulgular={bulgular} tatilTaslak={tatilTaslak} setTatilTaslak={setTatilTaslak} />
      {!hatalar.length && (
        <section className="kart">
          <h2>{t('ag_baslik')}</h2>
          <p className="soluk kucuk">{t('ag_alt')}</p>
          <Ag proje={proje} kritikYol={sim.sonuc?.deterministikYol} kritiklik={sim.sonuc?.isler} />
        </section>
      )}
    </>
  );
}
