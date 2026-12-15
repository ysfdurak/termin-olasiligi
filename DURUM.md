# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 0.2.2 (kurum kurulumunda "Geri bildirim ver"; adres ve kapatma TERMIN_GERI_BILDIRIM_*) |
| **Son doğrulama** | 2026-12-15 · kurum kurulumunda "Geri bildirim ver" (ağ isteği yok; TERMIN_GERI_BILDIRIM_ADRES / =kapali): typecheck, derleme, 39 test, yerel sunucu ve gerçek Chromium (TR/EN, uygulama içi dil değişimi, kurum adresi, kapalı; dış istek yok) · önceki: 2026-12-14 · kötümser tamponu önerisi (τ %10, kategori büzülmesi n/(n+10)), "Kalibre edilmiş tahminle dene", MCP'de kotumserTamponu; 37 test ve tarayıcı testi (17 kontrol) geçti |
| **Test** | `typecheck` → derleme → `npm test` |
| **Demo** | https://termin.ysfdurak.com/ |
| **Yayın** | VPS, Docker Compose + Caddy (ters vekil); elle `docker compose up -d` |
| **Bilinen sınır** | Geçmiş proje verisiyle kalibre edilmedi; sapma göstergesi bunu ekranda söyler. |
| **Sonraki adım** | Belirli bir iş yok; haftalık güncellik taramasında gözden geçirilir. |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
