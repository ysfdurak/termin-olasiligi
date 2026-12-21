# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 0.3.3. 0.3.3: güvenlik, Docker imajı Node.js 26.15.1'e sabitlendi (CVE-2026-143945, JSON.parse; 26.15.0 ve öncesi etkilenir), uygulama kodu değişmedi. 0.3.2 (karar 19 Aralık 2026: MCP'de aynı anda en çok 1 ağır hesap, ikincisi 429 "meşgul"; hesap adım adım koşar, sayfa beklemez). 0.3.0 (19. tarama düzeltmeleri: veri tarihi, biten iş, iş silme, iki sekme, Excel/CSV gidiş-dönüş, sabit tohum, telefonda iş kartları) |
| **Son doğrulama** | 2026-12-21 · 0.3.3 Node.js 26.15.1 imajı: npm run build, typecheck, npm test 70/70; imaj etiketi Docker Hub'da var (amd64, arm64) · önceki 2026-12-19 · 0.3.1: tests/kararlar-19.test.ts (ayrı süreçte sunucu: üç eşzamanlı ağır istekte 200/429/429, ardışık 15 istekte hepsi 200, hesap sürerken /healthz bekletilmez; eski kodda kırmızı; adımlı hesap tek seferlikle birebir aynı), npm test 69/69, typecheck, derleme · önceki: 2026-12-19 · tur 2 (herkese açık MCP): senaryo_dene de tur × iş bütçesine girer (500 işte 20.000 tur sunucuyu ~14 sn kilitliyordu); npm test 65/65 (on-test.test.ts eski kodda kırmızı), typecheck · önceki: 2026-12-18 · Ön test: MCP'de tur × iş bütçesi (1.000.000; 500 işlik projede 20.000 tur sunucuyu ~3,5 sn kilitliyordu), kısaltma sonuçta yazılıyor; Monte Carlo sonucu bağımsız Python hesabıyla (200.000 tur, paralel + seri PERT) %0,1 içinde, tatil ve hafta sonu takvimi elle doğrulandı; 65 test, ekran testi 66 denetim 0 bulgu, hoyrat dosya ve maymun (tohum 20261218) 0 bulgu · önceki: 2026-12-17 · 19. tarama: typecheck, derleme, 63 test, tarayıcı duman testi, 66 ekran denetimi (eski sürümde kırmızı), hoyrat testinin beş bölümü · önceki: 2026-12-15 · kurum kurulumunda "Geri bildirim ver" (ağ isteği yok; TERMIN_GERI_BILDIRIM_ADRES / =kapali): typecheck, derleme, 39 test, yerel sunucu ve gerçek Chromium (TR/EN, uygulama içi dil değişimi, kurum adresi, kapalı; dış istek yok) · önceki: 2026-12-14 · kötümser tamponu önerisi (τ %10, kategori büzülmesi n/(n+10)), "Kalibre edilmiş tahminle dene", MCP'de kotumserTamponu; 37 test ve tarayıcı testi (17 kontrol) geçti |
| **Test** | `typecheck` → derleme → `npm test` → `npm run test:e2e` → `tests/ekran/ekran_testleri.py`; haftalık `tests/ekran/hoyrat.py` |
| **Demo** | https://termin.ysfdurak.com/ |
| **Yayın** | VPS, Docker Compose + Caddy (ters vekil); elle `docker compose up -d` |
| **Bilinen sınır** | Geçmiş proje verisiyle kalibre edilmedi; sapma göstergesi bunu ekranda söyler. |
| **Sonraki adım** | Belirli bir iş yok; haftalık güncellik taramasında gözden geçirilir. |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
