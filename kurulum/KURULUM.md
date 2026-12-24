# Termin Olasılığı: kurumda kurulum (Docker)

Termin Olasılığı kurumun kendi sunucusunda Docker ile çalışır; veri kurum ağında, `/data` biriminde kalır. Monte Carlo ile proje takvimi riski: "bu tarihe yetişme olasılığı yüzde kaç?"

> **Kısaca:** [Sürümler](https://github.com/ysfdurak/termin-olasiligi/releases) sayfasından `termin-olasiligi-<sürüm>-kurulum-kiti.zip`
> indirin → `.env.ornek`'i `.env` olarak kopyalayıp doldurun → `docker compose up -d` → önüne HTTPS veren ters vekil koyun.

## 1. Gerekenler

| Gereken | Not |
|---|---|
| Linux sunucu (ya da Windows Server + Docker) | 1 çekirdek, 256 MB bellek yeter |
| Docker Engine 24+ ve Compose | `docker compose version` |
| HTTPS veren ters vekil | Caddy, nginx ya da IIS (ARR). Uygulama yalnız `127.0.0.1:8080` dinler. |
| İnternet | **Gerekmez.** İnternetsiz sunucuda imaj arşivi kullanılır (aşağıda). |

## 2. Paketi indirip doğrulayın

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
unzip termin-olasiligi-<sürüm>-kurulum-kiti.zip && cd termin-olasiligi-<sürüm>-kurulum-kiti
```

**İnternetsiz sunucu:** imajı arşivden yükleyin; compose aynı adı bulur ve dışarıdan çekmez.

```bash
gunzip -c termin-olasiligi-<sürüm>-docker-imaji.tar.gz | docker load
```

## 3. Ayarlar ve çalıştırma

```bash
cp .env.ornek .env
nano .env        # aşağıdaki tablodaki zorunlu alanlar
docker compose up -d
docker compose ps            # "healthy" görünmeli
curl -s http://127.0.0.1:8080/healthz
```

| Ayar | Ne yazılır |
|---|---|
| `IZINLI_KAYNAKLAR` | Uygulamanın adresi (ör. `https://termin.kurum.local`) |
| `MCP_ACIK` | `0` (Claude bağlantısı kapalı) |

**Hesap yok:** hesaplama tarayıcıdan gelen veriyle yapılır, sunucuda kayıt tutulmaz.

## 4. HTTPS (ters vekil)

```caddy
# Caddyfile örneği
termin.kurum.local {
    reverse_proxy 127.0.0.1:8080
}
```

nginx'te `proxy_pass http://127.0.0.1:8080;` ile `proxy_set_header Host $host; proxy_set_header X-Forwarded-Proto https;
proxy_set_header X-Forwarded-For $remote_addr;` satırları yeter; sonuncusu olmazsa bütün çalışanlar tek adres görünür. `APP_URL` bu adresle aynı olmalı (çerezler buna göre `Secure` olur).

## 5. BT için: veri nerede, dışarıya ne gider?

| Soru | Cevap |
|---|---|
| Veri nerede? | `/data` Docker biriminde (kalıcı veri tutmaz). |
| Yedek | Birimi yedekleyin: `docker run --rm -v termin_veri:/v -v $PWD:/y alpine tar czf /y/termin-yedek.tgz -C /v .` |
| Dışarıya ne gider? | Hiçbir şey. |
| Kap güvenliği | Kök dosya sistemi salt okunur, Linux yetkileri kapalı, yetki yükseltme yok, bellek ve süreç sınırlı (`compose.yml`). |
| Güncelleme | `.env`'de `SURUM`'u yeni sürüme yazın → `docker compose pull && docker compose up -d` (internetsiz: yeni imaj arşivini `docker load`). Veri birimi korunur. |
| Claude bağlantısı (MCP) | Varsayılan **kapalı** (`MCP_ENABLED=false`). Açılırsa erişim anahtarla; ayrıntı depodaki `docs/MCP.md`. |

Ayrıntılı sunucu notları ve kurum hesabıyla giriş (OIDC): depodaki [deploy/KURULUM.md](https://github.com/ysfdurak/termin-olasiligi/blob/main/deploy/KURULUM.md).

## 6. Kullanıyorsanız haber verin (isteğe bağlı)

Uygulama kendiliğinden bildirim göndermez. Kurumunuzda kullanıyorsanız [bir e-posta](mailto:iletisim@ysfdurak.com?subject=Termin%20Olasılığı%20kurumda%20kullan%C4%B1l%C4%B1yor)
bizi sevindirir ve güvenlik güncellemelerinden haberdar olmanızı sağlar.

## 7. Lisans

Apache-2.0 (açık kaynak): herkes ücretsiz kullanabilir, değiştirebilir ve dağıtabilir; dağıtılan kopyada `LICENSE` ve
`NOTICE` korunur (`LICENSE`).

---

## English summary

Termin Olasılığı runs on your own server with Docker; data stays in the `/data` volume on your network. Download the install kit
from [Releases](https://github.com/ysfdurak/termin-olasiligi/releases), copy `.env.ornek` to `.env` and fill in the required
settings, then `docker compose up -d` and put an HTTPS reverse proxy in front (the app listens on `127.0.0.1:8080`).
No internet needed: load the image archive with `docker load`. Each release is smoke-tested in CI in a container with
no network, a read-only root and no Linux capabilities. MCP (Claude connection) is off by default. Nothing is sent out
unless you configure it. Licence: Apache-2.0 (open source; keep LICENSE and NOTICE in copies).
