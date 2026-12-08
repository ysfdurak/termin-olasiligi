// Proje takvimi, kaynak kısıtı ve ortak riskler (V2). İşler sekmesinde tablonun altında durur.
import { useEffect, useState } from 'react';
import { sayiOku } from '../../cekirdek/ice-aktar.ts';
import { tarihGecerli, SINIR } from '../../cekirdek/ag.ts';
import { sabitResmiTatiller } from '../../cekirdek/takvim.ts';
import { useDil } from '../i18n.js';
import { olay } from '../olcum.js';

/** Satır satır ya da virgülle yazılmış tarihleri ayıklar; geçersizleri ayrı döner. */
function tarihleriAyikla(metin) {
  const parcalar = metin.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  const gecerli = [...new Set(parcalar.filter(tarihGecerli))].sort();
  const gecersiz = parcalar.filter((x) => !tarihGecerli(x));
  return { gecerli, gecersiz };
}

/** Düzenlenirken bozulmayan metin hücresi (İşler tablosundaki gibi). */
function Alan({ deger, degis, sayi, etiket, ...kalan }) {
  const goster = (v) => (v === undefined || v === null || (typeof v === 'number' && Number.isNaN(v)) ? '' : String(v));
  const [metin, setMetin] = useState(goster(deger));
  useEffect(() => {
    if (sayi ? sayiOku(metin) !== deger && !(Number.isNaN(deger) && metin.trim()) : metin !== goster(deger)) setMetin(goster(deger));
  }, [deger]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input
      {...kalan}
      aria-label={etiket}
      value={metin}
      inputMode={sayi ? 'decimal' : undefined}
      onChange={(e) => {
        setMetin(e.target.value);
        degis(sayi ? (sayiOku(e.target.value) ?? NaN) : e.target.value);
      }}
    />
  );
}

export function Ayarlar({ proje, guncelle, bulgular }) {
  const { t } = useDil();
  const [tatilMetni, setTatilMetni] = useState((proje.tatiller || []).join('\n'));
  const [gecersiz, setGecersiz] = useState([]);
  useEffect(() => {
    // Dışarıdan (ör. "resmî tatilleri ekle") değişirse metni eşitle
    const { gecerli } = tarihleriAyikla(tatilMetni);
    if (gecerli.join() !== (proje.tatiller || []).join()) setTatilMetni((proje.tatiller || []).join('\n'));
  }, [proje.tatiller]); // eslint-disable-line react-hooks/exhaustive-deps

  const riskler = proje.riskler || [];
  const hataliRisk = new Set(bulgular.filter((b) => b.seviye === 'hata' && b.kod.startsWith('risk_')).flatMap((b) => b.isler || []));
  const sorumlular = [...new Set(proje.isler.map((i) => (i.sorumlu || '').trim()).filter(Boolean))];

  const tatilYaz = (metin) => {
    setTatilMetni(metin);
    const { gecerli, gecersiz: kotu } = tarihleriAyikla(metin);
    setGecersiz(kotu);
    guncelle({ ...proje, tatiller: gecerli.length ? gecerli.slice(0, SINIR.tatil) : undefined });
  };
  const resmiEkle = () => {
    olay('tatil_ekle');
    const yil = Number(proje.baslangic.slice(0, 4));
    const yeni = [...new Set([...(proje.tatiller || []), ...sabitResmiTatiller(yil), ...sabitResmiTatiller(yil + 1)])].filter((d) => d >= proje.baslangic).sort();
    guncelle({ ...proje, tatiller: yeni.slice(0, SINIR.tatil) });
  };
  const risklerYaz = (r) => guncelle({ ...proje, riskler: r.length ? r : undefined });
  const riskAlan = (i, k, v) => risklerYaz(riskler.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const riskEkle = () => {
    olay('risk_ekle');
    const kodlar = new Set(riskler.map((r) => r.kod));
    let n = riskler.length + 1;
    while (kodlar.has('R' + n)) n++;
    const kritik = proje.isler.slice(-2).map((i) => i.kod);
    risklerYaz([...riskler, { kod: 'R' + n, ad: '', olasilik: 0.3, iyimser: 2, olasi: 4, kotumser: 8, isler: kritik }]);
  };

  return (
    <section className="kart ayarlar">
      <h2>{t('ayar_baslik')}</h2>
      <p className="soluk kucuk">{t('ayar_alt')}</p>

      <h3>{t('kaynak_baslik')}</h3>
      <label className="secim">
        <input type="checkbox" checked={!!proje.kaynakKisiti} onChange={(e) => (olay('kaynak_kisiti'), guncelle({ ...proje, kaynakKisiti: e.target.checked || undefined }))} />
        {t('kaynak_ac')}
      </label>
      <p className="soluk kucuk">{sorumlular.length ? t('kaynak_aciklama', { n: sorumlular.length }) : t('kaynak_sorumlu_yok')}</p>

      <h3>{t('tatil_baslik')}</h3>
      <div className="tatil-satir">
        <label className="tatil-alan">
          <span className="gizli">{t('tatil_baslik')}</span>
          <textarea rows={4} value={tatilMetni} placeholder="2027-01-01" onChange={(e) => tatilYaz(e.target.value)} aria-describedby="tatil-not" />
        </label>
        <div>
          <button type="button" className="dugme ikincil" onClick={resmiEkle}>
            {t('tatil_resmi', { yil: proje.baslangic.slice(0, 4) })}
          </button>
          <p id="tatil-not" className="soluk kucuk">
            {t('tatil_not', { n: (proje.tatiller || []).length })}
          </p>
          {gecersiz.length > 0 && <p className="ileti hata kucuk">{t('tatil_gecersiz', { liste: gecersiz.slice(0, 5).join(', ') })}</p>}
        </div>
      </div>

      <h3>{t('risk_baslik')}</h3>
      <p className="soluk kucuk">{t('risk_aciklama')}</p>
      {riskler.length > 0 && (
        <div className="tablo-kap" tabIndex={0}>
          <table className="tablo duzen">
            <thead>
              <tr>
                <th>{t('sut_kod')}</th>
                <th className="genis">{t('risk_sut_ad')}</th>
                <th className="sayi">{t('risk_sut_olasilik')}</th>
                <th className="sayi">{t('risk_sut_iyimser')}</th>
                <th className="sayi">{t('risk_sut_olasi')}</th>
                <th className="sayi">{t('risk_sut_kotumser')}</th>
                <th>{t('risk_sut_isler')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {riskler.map((r, i) => (
                <tr key={i} className={hataliRisk.has(r.kod) ? 'satir-hata' : ''}>
                  <td>
                    <Alan className="kod" deger={r.kod} etiket={t('sut_kod')} maxLength={20} degis={(v) => riskAlan(i, 'kod', v.trim())} />
                  </td>
                  <td>
                    <Alan deger={r.ad} etiket={t('risk_sut_ad')} maxLength={120} placeholder={t('risk_ad_ornek')} degis={(v) => riskAlan(i, 'ad', v)} />
                  </td>
                  <td className="sayi">
                    <Alan sayi className="sayi" deger={Number.isFinite(r.olasilik) ? Math.round(r.olasilik * 1000) / 10 : r.olasilik} etiket={t('risk_sut_olasilik')} degis={(v) => riskAlan(i, 'olasilik', Number.isFinite(v) ? v / 100 : NaN)} />
                  </td>
                  {['iyimser', 'olasi', 'kotumser'].map((k) => (
                    <td key={k} className="sayi">
                      <Alan sayi className="sayi" deger={r[k]} etiket={t('risk_sut_' + k)} degis={(v) => riskAlan(i, k, v)} />
                    </td>
                  ))}
                  <td>
                    <Alan deger={(r.isler || []).join(', ')} etiket={t('risk_sut_isler')} maxLength={400} degis={(v) => riskAlan(i, 'isler', v.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean))} />
                  </td>
                  <td>
                    <button type="button" className="sil" aria-label={t('risk_sil', { kod: r.kod })} title={t('risk_sil', { kod: r.kod })} onClick={() => risklerYaz(riskler.filter((_, j) => j !== i))}>
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <button type="button" className="dugme ikincil" onClick={riskEkle} disabled={riskler.length >= SINIR.risk}>
        + {t('risk_ekle')}
      </button>
    </section>
  );
}
