import { useState } from "react";
import {
  tahminSapmasi,
  kalibrasyonYorumu,
  tamponOnerisi,
  kalibrasyonDegisiklikleri,
  KALIBRASYON_ESIGI,
} from "../../cekirdek/sapma.ts";
import {
  csvYaz,
  SABLON_BASLIKLARI,
  projedenSatirlar,
} from "../../cekirdek/ice-aktar.ts";
import { bulguMetni } from "../../cekirdek/metin.ts";
import { useDil } from "../i18n.js";
import { gunTarih, sayi, tamSayi, tarih, yuzde } from "../bicim.js";
import { Egri } from "../bilesenler/Egri.jsx";
import { dosyaAdi, indir, xlsxYaz } from "../xlsx.js";
import { sonucSayfalari } from "../disaAktar.js";
import { olay } from "../olcum.js";
import { senaryoHesapla } from "../useSim.js";
import { suresiEksik } from "../depo.js";

export function Bulgular({ bulgular, baslik }) {
  const { dil } = useDil();
  if (!bulgular.length) return null;
  return (
    <div className="bulgu-kutu">
      {baslik && <h3>{baslik}</h3>}
      <ul className="bulgular">
        {bulgular.map((b, i) => (
          <li key={i} className={b.seviye}>
            {bulguMetni(b, dil)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function olasilikSinifi(p) {
  return p >= 0.8 ? "iyi" : p >= 0.5 ? "orta" : "kotu";
}

export function Sonuc({ proje, sim, bulgular, gecerli, tur }) {
  const { t, dil } = useDil();
  const [tumu, setTumu] = useState(false);
  const [kopya, setKopya] = useState(false);
  const eksik = suresiEksik(proje);
  if (eksik.length)
    return (
      <div className="kart">
        <p className="ileti">
          {t("sure_eksik", { liste: eksik.map((is) => is.kod).join(", ") })}
        </p>
        <a className="dugme" href={`#/p/${proje.id}/isler`}>
          {t("islere_git")}
        </a>
      </div>
    );
  if (!gecerli)
    return (
      <div className="kart">
        <p className="ileti hata">{t("hata_var")}</p>
        <Bulgular bulgular={bulgular.filter((b) => b.seviye === "hata")} />
        <a className="dugme" href={`#/p/${proje.id}/isler`}>
          {t("islere_git")}
        </a>
      </div>
    );
  const s = sim.sonuc;
  if (!s) return <div className="kart yukleniyor">{t("hesaplaniyor")}</div>;
  const isAd = Object.fromEntries(proje.isler.map((i) => [i.kod, i]));
  const sirali = [...s.isler]
    .filter((x) => isAd[x.kod])
    .sort((a, b) => b.duyarlilik - a.duyarlilik || b.kritiklik - a.kritiklik);
  const gorunen = tumu ? sirali : sirali.slice(0, 8);
  const sapma = tahminSapmasi(proje);
  const tampon = tamponOnerisi(proje);
  const tamponK = new Map(tampon.kategoriler.map((k) => [k.kategori, k]));
  const uyarilar = bulgular.filter((b) => b.seviye === "uyari");
  const enBuyuk = Math.max(s.deterministik, s.pert.p85, s.p85);

  const enRiskli = sirali.find((x) => !x.sabit) || sirali[0];
  const ozetCumle = t("ozet_cumle", {
    ad: proje.ad,
    p85: gunTarih(proje, s.p85, dil, true),
    p50: gunTarih(proje, s.p50, dil, true),
    plan: s.plan
      ? t("ozet_plan", {
          tarih: tarih(proje.planTarihi, dil, true),
          olas: yuzde(s.plan.olasilik, dil),
        })
      : "",
    risk: enRiskli ? `${enRiskli.kod} · ${isAd[enRiskli.kod].ad}` : "—",
  });
  async function kopyala() {
    try {
      await navigator.clipboard.writeText(ozetCumle);
      setKopya(true);
      setTimeout(() => setKopya(false), 2000);
    } catch {
      /* pano izni yoksa metin zaten seçilebilir */
    }
  }

  function excel() {
    olay("disa_aktar");
    indir(xlsxYaz(sonucSayfalari(proje, s, dil)), dosyaAdi(proje.ad) + ".xlsx");
  }
  function csv() {
    olay("disa_aktar");
    indir(
      new Blob([csvYaz(SABLON_BASLIKLARI, projedenSatirlar(proje))], {
        type: "text/csv;charset=utf-8",
      }),
      dosyaAdi(proje.ad) + ".csv",
    );
  }

  return (
    <div className={"sonuc" + (sim.hesapliyor ? " eskiyor" : "")}>
      <section className="kart manset">
        {s.plan ? (
          <p className="plan-cumle">
            {t("plan_cumle", {
              tarih: tarih(proje.planTarihi, dil, true),
              gun: s.plan.gun,
            })}{" "}
            <b className={"olasilik " + olasilikSinifi(s.plan.olasilik)}>
              {yuzde(s.plan.olasilik, dil)}
            </b>
          </p>
        ) : (
          <p className="soluk">{t("plan_yok")}</p>
        )}
        <div className="yuzdelikler">
          {[
            ["p50", s.p50],
            ["p85", s.p85],
            ["p95", s.p95],
          ].map(([k, v]) => (
            <div key={k} className={"yuzdelik " + k}>
              <span className="yz-ad">{t(k + "_ad")}</span>
              <b>{gunTarih(proje, v, dil, true)}</b>
              <span className="yz-gun">
                {t("is_gunu", { n: sayi(v, dil) })}
              </span>
              <span className="yz-alt">{t(k + "_alt")}</span>
            </div>
          ))}
        </div>
        {s.gecenGun !== undefined && (
          <p className="soluk kucuk">
            {t("veri_tarihi_not", {
              tarih: tarih(proje.durumTarihi, dil),
              n: s.gecenGun,
            })}
          </p>
        )}
        {(s.kaynakKisiti || proje.tatiller?.length || s.riskler) && (
          <p className="soluk kucuk hesap-kapsam">
            {[
              s.kaynakKisiti && t("kapsam_kaynak"),
              proje.tatiller?.length &&
                t("kapsam_tatil", { n: proje.tatiller.length }),
              s.riskler && t("kapsam_risk", { n: s.riskler.length }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        <div className="ozet-cumle">
          <span className="ozet-etiket">{t("ozet_baslik")}</span>
          <p>{ozetCumle}</p>
          <button
            type="button"
            className="dugme metin"
            onClick={kopyala}
            aria-live="polite"
          >
            {kopya ? t("kopyalandi") : t("kopyala_dugme")}
          </button>
        </div>
      </section>

      <section className="kart">
        <h2>{t("egri_baslik")}</h2>
        <Egri proje={proje} sonuc={s} />
      </section>

      <div className="iki">
        <section className="kart">
          <h2>{t("riskli_baslik")}</h2>
          <p className="soluk kucuk">{t("riskli_alt")}</p>
          <div className="tablo-kap" tabIndex={0}>
            <table className="tablo riskli">
              <thead>
                <tr>
                  <th>{t("sut_is")}</th>
                  <th className="sayi">{t("sut_duyarlilik")}</th>
                  <th className="sayi">{t("sut_kritiklik")}</th>
                </tr>
              </thead>
              <tbody>
                {gorunen.map((x) => (
                  <tr key={x.kod}>
                    <td>
                      <span className="kod-rozet">{x.kod}</span> {isAd[x.kod].ad}
                      {x.sabit && (
                        <span className="soluk kucuk">
                          {" "}
                          ·{" "}
                          {isAd[x.kod].durum === "bitti"
                            ? t("bitti_etiket")
                            : t("sabit")}
                        </span>
                      )}
                    </td>
                    <td className="sayi">
                      <span className="cubuk-hucre">
                        <span
                          className="cubuk-ic duy"
                          style={{ width: `${Math.max(0, x.duyarlilik) * 100}%` }}
                        />
                      </span>
                      {sayi(x.duyarlilik, dil, 2)}
                    </td>
                    <td className="sayi">
                      <span className="cubuk-hucre">
                        <span
                          className="cubuk-ic kr"
                          style={{ width: `${x.kritiklik * 100}%` }}
                        />
                      </span>
                      {yuzde(x.kritiklik, dil)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sirali.length > 8 && (
            <button
              type="button"
              className="dugme metin"
              onClick={() => setTumu(!tumu)}
            >
              {tumu ? "−" : `+ ${sirali.length - 8}`}
            </button>
          )}
        </section>

        <section className="kart">
          <h2>{t("klasik_baslik")}</h2>
          <div className="kiyas">
            {[
              ["klasik_olasi", s.deterministik],
              ["klasik_pert", s.pert.p85],
              ["klasik_mc", s.p85],
            ].map(([k, v]) => (
              <div key={k} className={"kiyas-satir " + k}>
                <span>{t(k)}</span>
                <span className="kiyas-cubuk">
                  <span style={{ width: `${(v / enBuyuk) * 100}%` }} />
                </span>
                <b>{sayi(v, dil)}</b>
              </div>
            ))}
          </div>
          <p className="kucuk">{t("klasik_aciklama")}</p>
          <Bulgular bulgular={uyarilar} baslik={t("uyarilar")} />
        </section>
      </div>

      {s.riskler && (
        <section className="kart">
          <h2>{t("risk_sonuc_baslik")}</h2>
          <p className="soluk kucuk">{t("risk_sonuc_alt")}</p>
          <div className="tablo-kap" tabIndex={0}>
            <table className="tablo dar">
              <thead>
                <tr>
                  <th>{t("risk_sut_ad")}</th>
                  <th className="sayi">{t("risk_sut_gerceklesme")}</th>
                  <th className="sayi">{t("risk_sut_gecikme")}</th>
                  <th className="sayi">{t("risk_sut_etki")}</th>
                </tr>
              </thead>
              <tbody>
                {[...s.riskler]
                  .sort((a, b) => b.etki * b.gerceklesme - a.etki * a.gerceklesme)
                  .map((r) => (
                    <tr key={r.kod}>
                      <td>
                        <span className="kod-rozet">{r.kod}</span> {r.ad}
                      </td>
                      <td className="sayi">{yuzde(r.gerceklesme, dil)}</td>
                      <td className="sayi">
                        {t("is_gunu", { n: sayi(r.ortalamaGecikme, dil) })}
                      </td>
                      <td className="sayi">
                        <b>{t("is_gunu", { n: sayi(r.etki, dil) })}</b>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {sapma.toplam && (
        <section className="kart">
          <h2>{t("sapma_baslik")}</h2>
          <p>
            {t("sapma_metin", {
              n: sapma.toplam.adet,
              oran: yuzde(Math.abs(sapma.toplam.oran - 1), dil),
              yon: sapma.toplam.oran >= 1 ? t("sapma_uzun") : t("sapma_kisa"),
            })}
          </p>
          {(() => {
            // GH-034: kalibrasyon göstergesi — biten işlerin gerçek süresi tahmin aralığına düşüyor mu?
            const k = kalibrasyonYorumu(sapma.toplam);
            const metin = t(
              k.durum === "az-veri"
                ? "kalibrasyon_az"
                : k.durum === "iyi"
                  ? "kalibrasyon_iyi"
                  : "kalibrasyon_dar",
              {
                esik: KALIBRASYON_ESIGI,
                n: sapma.toplam.adet,
                ic: yuzde(sapma.toplam.aralikIcinde, dil),
                ust: yuzde(sapma.toplam.ustuneTasan, dil),
              },
            );
            return (
              <p className={k.durum === "iyi" ? "soluk" : "uyari-metin"}>
                {metin}
              </p>
            );
          })()}
          <div className="tablo-kap" tabIndex={0}>
            <table className="tablo dar">
              <thead>
                <tr>
                  <th>{t("sut_kategori")}</th>
                  <th className="sayi">{t("sut_adet")}</th>
                  <th className="sayi">{t("sut_oran")}</th>
                  <th className="sayi">{t("sut_aralik")}</th>
                  <th className="sayi">{t("sut_tampon")}</th>
                </tr>
              </thead>
              <tbody>
                {sapma.kategoriler.map((k) => (
                  <tr key={k.kategori}>
                    <td>{k.kategori}</td>
                    <td className="sayi">{k.adet}</td>
                    <td className="sayi">× {sayi(k.oran, dil, 2)}</td>
                    <td className="sayi">{yuzde(k.aralikIcinde, dil)}</td>
                    <td className="sayi" title={t("tampon_agirlik", { w: yuzde(tamponK.get(k.kategori)?.agirlik ?? 0, dil) })}>
                      × {sayi(tamponK.get(k.kategori)?.tampon ?? 1, dil, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {tampon.genel && (
            <TamponKutusu proje={proje} tampon={tampon} tur={tur} t={t} dil={dil} />
          )}
          <p className="soluk kucuk">
            {t("sapma_not", { esik: KALIBRASYON_ESIGI })}
          </p>
        </section>
      )}

      <section className="kart disa">
        <h2>{t("disa_aktar")}</h2>
        <div className="arac-cubugu">
          <button type="button" className="dugme ikincil" onClick={excel}>
            {t("excel_indir")}
          </button>
          <button type="button" className="dugme ikincil" onClick={csv}>
            {t("csv_indir")}
          </button>
          <button
            type="button"
            className="dugme ikincil"
            onClick={() => (olay("disa_aktar"), window.print())}
          >
            {t("yazdir")}
          </button>
        </div>
        <p className="soluk kucuk">{t("sinir_notu")}</p>
        <p className="soluk kucuk">
          {t("tur_bilgi", {
            tur: tamSayi(s.tur, dil),
            ms: s.sureMs,
            tohum: s.tohum,
          })}
        </p>
      </section>
    </div>
  );
}

/* Ö-024: kötümser tamponu önerisi ve "kalibre edilmiş tahminle dene" (kayıtlı tahminler değişmez). */
function TamponKutusu({ proje, tampon, tur, t, dil }) {
  const [sonuc, setSonuc] = useState(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const degisiklikler = kalibrasyonDegisiklikleri(proje, tampon);
  const g = tampon.genel;
  async function dene() {
    setCalisiyor(true);
    try {
      setSonuc(await senaryoHesapla(proje, degisiklikler, tur));
    } finally {
      setCalisiyor(false);
    }
  }
  return (
    <div className="tampon-kutu">
      <p>
        {g.tampon > 1
          ? t("tampon_metin", { c: sayi(g.tampon, dil, 2), asan: yuzde(g.asanPay, dil), hedef: yuzde(tampon.tau, dil) })
          : t("tampon_gerekmez", { hedef: yuzde(tampon.tau, dil) })}
      </p>
      {degisiklikler.length > 0 && (
        <p className="arac-cubugu">
          <button type="button" className="dugme ikincil" disabled={calisiyor} onClick={dene}>
            {t("tampon_dene", { n: degisiklikler.length })}
          </button>
          {sonuc && (
            <span className="kucuk">
              {t("tampon_sonuc", {
                p85: sayi(sonuc.sonra.p85, dil),
                fark: sayi(sonuc.fark.p85, dil),
              })}
              {sonuc.fark.plan !== undefined && " " + t("tampon_plan", { p: yuzde(sonuc.sonra.plan.olasilik, dil) })}
            </span>
          )}
        </p>
      )}
      <p className="soluk kucuk">{t("tampon_not", { k: tampon.kappa })}</p>
    </div>
  );
}
