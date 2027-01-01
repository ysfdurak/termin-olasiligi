import { useRef, useState } from 'react';
import { csvOkuAyrintili, DosyaHatasi, METIN_SINIRI, metinCoz, satirlardanProje } from '../../cekirdek/ice-aktar.ts';
import { dogrula, hataVar } from '../../cekirdek/ag.ts';
import { ARALIK_SINIRI, VARSAYILAN_ARALIK } from '../../cekirdek/ms-project.ts';
import { bugun, ilkIsGunu } from '../../cekirdek/takvim.ts';
import { ornekProjeler } from '../../cekirdek/ornekler.ts';
import { bulguMetni } from '../../cekirdek/metin.ts';
import { useDil } from '../i18n.js';
import { hamSayi, tarih } from '../bicim.js';
import { DOSYA_SINIRI, indir, xlsxOku, xlsxYaz } from '../xlsx.js';
import { YEDEK_SINIRI, yedekMetni, yedektenOku } from '../depo.js';
import { olay } from '../olcum.js';
import { Giris } from '../kabuk.js';
import { sablonSayfalari } from '../disaAktar.js';

function Kart({ p, ornek, degisti, sil, sifirla, kopyala }) {
  const { t, dil } = useDil();
  return (
    <article className="proje-kart">
      <div className="pk-ust">
        {ornek && <span className="rozet">{t('ornek_etiket')}</span>}
        {degisti && <span className="rozet soluk">{t('degisti')}</span>}
        <span className="soluk kucuk">{t('is_sayisi', { n: p.isler.length })}</span>
      </div>
      <h3>
        <a href={`#/p/${p.id}/sonuc`}>{p.ad}</a>
      </h3>
      {p.aciklama && <p className="soluk kucuk">{p.aciklama}</p>}
      <dl className="pk-tarih">
        <div>
          <dt>{t('baslangic')}</dt>
          <dd>{tarih(p.baslangic, dil)}</dd>
        </div>
        <div>
          <dt>{t('plan_tarihi')}</dt>
          <dd>{tarih(p.planTarihi, dil)}</dd>
        </div>
      </dl>
      <div className="pk-alt">
        <a className="dugme" href={`#/p/${p.id}/sonuc`}>
          {t('ac')}
        </a>
        <button type="button" className="dugme ikincil" onClick={kopyala}>
          {t('kopyala')}
        </button>
        {sifirla && degisti && (
          <button type="button" className="dugme metin" onClick={sifirla}>
            {t('sifirla')}
          </button>
        )}
        {sil && (
          <button type="button" className="dugme metin tehlike" onClick={sil}>
            {t('sil')}
          </button>
        )}
      </div>
    </article>
  );
}

export function Projeler({ ornekler, kendi, degisenOrnek, projeEkle, projeSil, ornekSifirla, yeniKimlik }) {
  const { t, dil } = useDil();
  const dosya = useRef(null);
  const yedek = useRef(null);
  const [aktarma, setAktarma] = useState(null);
  const [ileti, setIleti] = useState(null);

  // Kitaplıkların İngilizce iletisi ekrana çıkmaz; bilinmeyen hata genel bir cümleye düşer
  const hataMetni = (err) => (err instanceof DosyaHatasi ? t('dh_' + err.kod, { d: err.deger }) : t('dh_bilinmeyen'));

  function kopyala(p) {
    projeEkle({ ...structuredClone(p), id: yeniKimlik(), ad: p.ad + (dil === 'en' ? ' (copy)' : ' (kopya)') });
  }
  function yeni() {
    olay('yeni_proje');
    const id = yeniKimlik();
    projeEkle({ id, ad: dil === 'en' ? 'New project' : 'Yeni proje', baslangic: ilkIsGunu(bugun()), isler: [{ kod: 'A', ad: dil === 'en' ? 'First task' : 'İlk iş', iyimser: NaN, olasi: NaN, kotumser: NaN, onculler: [] }] }, false);
    location.hash = `#/p/${id}/isler`;
  }
  async function dosyaSec(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    setIleti(null);
    if (!f) return;
    if (f.size > DOSYA_SINIRI) return setIleti({ hata: true, metin: t('dosya_buyuk', { mb: 5 }) });
    try {
      let satirlar, okumaUyarilari = [];
      const bayt = new Uint8Array(await f.arrayBuffer());
      // Dosya türü uzantıdan değil içerikten: .xlsx bir zip arşividir ("PK" ile başlar)
      if (bayt[0] === 0x50 && bayt[1] === 0x4b) satirlar = xlsxOku(bayt);
      else if (bayt[0] === 0xd0 && bayt[1] === 0xcf) throw new DosyaHatasi('eski_xls', 'eski .xls biçimi');
      else {
        if (f.size > METIN_SINIRI) return setIleti({ hata: true, metin: t('dosya_buyuk', { mb: 2 }) });
        ({ satirlar, uyarilar: okumaUyarilari } = csvOkuAyrintili(metinCoz(bayt), dil));
      }
      const ad = f.name.replace(/\.(xlsx|csv|txt)$/i, '').slice(0, 80);
      const ust = { id: yeniKimlik(), ad, baslangic: ilkIsGunu(bugun()), dil };
      const r = satirlardanProje(satirlar, ust);
      if (r.dosyaBaslangici) r.proje.baslangic = r.dosyaBaslangici;
      // Başlamış projede başlangıç bugün olamaz: boş bırakılır ki kullanıcı gerçek tarihi yazsın
      if (r.proje.isler.some((is) => is.durum === 'bitti' || is.durum === 'devam')) Object.assign(r.proje, { baslangic: r.dosyaBaslangici ?? '', durumTarihi: bugun() });
      setAktarma({ ...r, satirlar, okumaUyarilari, ust, istenen: VARSAYILAN_ARALIK });
      olay('excel_yukle');
    } catch (err) {
      setIleti({ hata: true, metin: t('dosya_okunamadi', { e: hataMetni(err) }) });
    }
  }
  // Tek süreli dosyada aralık değişince tahminler dosyadan yeniden kurulur; elle yazılan tarihler korunur
  function aralikDegis(ek) {
    setAktarma((a) => {
      const istenen = { ...a.istenen, ...ek };
      const r = satirlardanProje(a.satirlar, a.ust, istenen);
      const { baslangic, planTarihi, durumTarihi } = a.proje;
      return { ...a, ...r, istenen, proje: { ...r.proje, baslangic, ...(planTarihi ? { planTarihi } : {}), ...(durumTarihi ? { durumTarihi } : {}) } };
    });
  }
  async function yedekSec(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    setIleti(null);
    if (!f) return;
    if (f.size > YEDEK_SINIRI) return setIleti({ hata: true, metin: t('dosya_buyuk', { mb: 50 }) });
    try {
      const liste = yedektenOku(await f.text(), yeniKimlik);
      const varolan = new Set(kendi.map((p) => p.id));
      liste.forEach((p) => projeEkle(varolan.has(p.id) || p.id.startsWith('ornek-') ? { ...p, id: yeniKimlik() } : p, false));
      setIleti({ metin: t('yedek_yuklendi', { n: liste.length }) });
      olay('yedek_yukle');
    } catch (err) {
      setIleti({ hata: true, metin: t('yedek_gecersiz', { e: hataMetni(err) }) });
    }
  }
  function sablon() {
    olay('sablon_indir');
    indir(xlsxYaz(sablonSayfalari(ornekProjeler(undefined, dil)[0], dil)), dil === 'en' ? 'deadline-odds-template.xlsx' : 'termin-olasiligi-sablon.xlsx');
  }

  return (
    <>
      <Giris t={t} />

      <h2 className="bolum">{t('ornekler')}</h2>
      <div className="kartlar">
        {ornekler.map((p) => (
          <Kart key={p.id} p={p} ornek degisti={!!degisenOrnek[p.id]} sifirla={() => ornekSifirla(p.id)} kopyala={() => kopyala(p)} />
        ))}
      </div>

      <h2 className="bolum">{t('kendi')}</h2>
      <div className="arac-cubugu">
        <button type="button" className="dugme" onClick={yeni}>
          {t('yeni_proje')}
        </button>
        <button type="button" className="dugme ikincil" onClick={() => dosya.current.click()}>
          {t('excel_yukle')}
        </button>
        <button type="button" className="dugme metin" onClick={sablon}>
          {t('sablon_indir')}
        </button>
        <button type="button" className="dugme metin" onClick={() => yedek.current.click()}>
          {t('yedek_yukle')}
        </button>
        {kendi.length > 0 && (
          <button type="button" className="dugme metin" onClick={() => indir(new Blob([yedekMetni(kendi)], { type: 'application/json' }), 'termin-yedek.json')}>
            {t('yedek_indir')}
          </button>
        )}
        <input ref={dosya} type="file" accept=".xlsx,.csv,.txt" hidden onChange={dosyaSec} />
        <input ref={yedek} type="file" accept=".json,application/json" hidden onChange={yedekSec} />
      </div>
      <p className="soluk kucuk">{t('tarayicida')}</p>
      {ileti && (
        <p className={'ileti' + (ileti.hata ? ' hata' : '')} role="status">
          {ileti.metin}
        </p>
      )}
      {aktarma && <AktarmaOnizleme r={aktarma} aralikDegis={aralikDegis} vazgec={() => setAktarma(null)} degis={(ek) => setAktarma((r) => ({ ...r, proje: { ...r.proje, ...ek } }))} tamam={() => (projeEkle(aktarma.proje), setAktarma(null))} />}
      {kendi.length ? (
        <div className="kartlar">
          {kendi.map((p) => (
            <Kart key={p.id} p={p} kopyala={() => kopyala(p)} sil={() => confirm(t('sil_onay', { ad: p.ad })) && projeSil(p.id)} />
          ))}
        </div>
      ) : (
        !aktarma && <p className="bos">{t('kendi_bos')}</p>
      )}

      <section className="kart mcp-kart">
        <h2>{t('mcp_baslik')}</h2>
        <p>
          {t('mcp_metin')}
          <code>https://termin.ysfdurak.com/mcp</code>
        </p>
        <p className="soluk">{t('mcp_ornek')}</p>
      </section>
    </>
  );
}

function AktarmaOnizleme({ r, vazgec, tamam, degis, aralikDegis }) {
  const { t, dil } = useDil();
  const basladi = r.proje.isler.some((is) => is.durum === 'bitti' || is.durum === 'devam');
  // Boş başlangıç aşağıda ayrıca isteniyor; hata listesinde yinelenmesin
  const bulgular = r.eksik.length ? [] : r.proje.baslangic ? dogrula(r.proje, bugun()) : dogrula({ ...r.proje, baslangic: '2000-01-03', planTarihi: undefined, durumTarihi: undefined });
  const tarihAlani = (k, ad) => (
    <label>
      {ad}
      <input type="date" value={r.proje[k] || ''} onChange={(e) => degis({ [k]: e.target.value || (k === 'baslangic' ? '' : undefined) })} />
    </label>
  );
  const alanAd = { kod: 'sut_kod', ad: 'sut_ad', iyimser: 'sut_iyimser', olasi: 'sut_olasi', kotumser: 'sut_kotumser', onculler: 'sut_onculler', sorumlu: 'sut_sorumlu', kategori: 'sut_kategori', durum: 'sut_durum', gerceklesen: 'sut_gerceklesen', basladi: 'baslangic', bitti: 'tamamlanma', sure: 'sut_sure', yuzde: 'sut_yuzde', ozet: 'sut_ozet', duzey: 'sut_duzey', wbs: 'sut_wbs' };
  return (
    <section className="kart aktarma" aria-labelledby="aktarma-b">
      <h3 id="aktarma-b">{t('aktarma_baslik')}: {r.proje.ad}</h3>
      <p className="kucuk">
        {t('is_sayisi', { n: r.proje.isler.length })} · {t('aktarma_eslesen')}:{' '}
        {Object.entries(r.eslesen)
          .map(([alan, baslik]) => `${t(alanAd[alan])} ← "${baslik}"`)
          .join(', ')}
      </p>
      {r.okumaUyarilari.map((u) => (
        <p key={u} className="ileti hata">
          {u}
        </p>
      ))}
      {r.eksik.length > 0 && <p className="ileti hata">{t('aktarma_eksik', { s: r.eksik.map((a) => t(alanAd[a])).join(', ') })}</p>}
      {r.aralik && (
        <fieldset className="aktarma-aralik">
          <legend>{t('aktarma_aralik')}</legend>
          <p className="kucuk">{t('aktarma_tek_sure')}</p>
          <div className="proje-ayar">
            {[['alt', 'aktarma_kisa'], ['ust', 'aktarma_uzun']].map(([k, ad]) => (
              <label key={k}>
                {t(ad)}
                <input type="number" inputMode="numeric" min="0" max={ARALIK_SINIRI[k]} value={Number.isFinite(r.istenen[k]) ? r.istenen[k] : ''} onChange={(e) => aralikDegis({ [k]: e.target.valueAsNumber })} />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {r.beklemeler > 0 && <p className="kucuk">{t('aktarma_bekleme', { n: r.beklemeler })}</p>}
      {r.farkliBaglar.length > 0 && <p className="uyari-metin kucuk">{t('aktarma_bag', { n: r.farkliBaglar.length, s: r.farkliBaglar.slice(0, 5).join(' · ') + (r.farkliBaglar.length > 5 ? ' …' : '') })}</p>}
      {r.tipliBaglar > 0 && <p className="kucuk">{t('aktarma_tipli', { n: r.tipliBaglar })}</p>}
      {r.ozetSatir > 0 && <p className="kucuk">{t('aktarma_ozet', { n: r.ozetSatir })}</p>}
      {r.ozetUclari > 0 && <p className="kucuk">{t('aktarma_ozet_ucu', { n: r.ozetUclari })}</p>}
      {r.ozetBagi > 0 && <p className="kucuk">{t('aktarma_ozet_bagi', { n: r.ozetBagi, m: r.ozetBagiIs })}</p>}
      {r.ozetBilinmiyor && <p className="uyari-metin kucuk">{t('aktarma_ozet_yok')}</p>}
      {!r.eksik.length && (
        <p className="kucuk soluk">
          {r.proje.isler.slice(0, 3).map((is) => `${is.kod} · ${is.ad} (${[is.iyimser, is.olasi, is.kotumser].map((v) => hamSayi(v, dil) || '?').join('–')})`).join(' | ')}
          {r.proje.isler.length > 3 && ' …'}
        </p>
      )}
      {r.cifteSutun && <p className="uyari-metin kucuk">{t('aktarma_cifte_sutun', { s: r.cifteSutun.join(', ') })}</p>}
      {r.toplamSatiri && <p className="kucuk">{t('aktarma_toplam', { s: r.toplamSatiri })}</p>}
      {r.belirsizSayi && <p className="uyari-metin kucuk">{t('aktarma_belirsiz', { s: r.belirsizSayi })}</p>}
      {r.otomatikKod && <p className="kucuk">{t('aktarma_otomatik_kod')}</p>}
      {r.tarihtenHesaplanan > 0 && <p className="kucuk">{t('aktarma_tarih', { n: r.tarihtenHesaplanan })}</p>}
      {r.atlanan.bos + r.atlanan.iptal > 0 && <p className="kucuk">{t('aktarma_atlanan', { n: r.atlanan.bos + r.atlanan.iptal })}</p>}
      {bulgular.length > 0 && (
        <ul className={'bulgular' + (hataVar(bulgular) ? ' hata' : '')}>
          {bulgular.slice(0, 8).map((b, i) => (
            <li key={i} className={b.seviye}>
              {bulguMetni(b, dil)}
            </li>
          ))}
          {bulgular.length > 8 && <li>…</li>}
        </ul>
      )}
      {!r.eksik.length && (
        <>
          <p className="kucuk">{t('aktarma_kapsam')}</p>
          <div className="proje-ayar">
            {tarihAlani('baslangic', t('baslangic'))}
            {tarihAlani('planTarihi', t('plan_tarihi'))}
            {basladi && tarihAlani('durumTarihi', t('veri_tarihi'))}
          </div>
          {!r.proje.baslangic && <p className="ileti">{t('aktarma_baslangic_iste')}</p>}
        </>
      )}
      <div className="arac-cubugu">
        <button type="button" className="dugme" disabled={r.eksik.length > 0 || !r.proje.isler.length || !r.proje.baslangic} onClick={tamam}>
          {t('aktarma_ok')}
        </button>
        <button type="button" className="dugme metin" onClick={vazgec}>
          {t('vazgec')}
        </button>
      </div>
    </section>
  );
}
