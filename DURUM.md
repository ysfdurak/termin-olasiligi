# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 0.2.1 |
| **Son doğrulama** | 2026-12-14 · kötümser tamponu önerisi (τ %10, kategori büzülmesi n/(n+10)), "Kalibre edilmiş tahminle dene", MCP'de kotumserTamponu; 37 test ve tarayıcı testi (17 kontrol) geçti · önceki: 2026-12-08 · telefonda büyük yazıyla yatay taşma giderildi (Sonuç ve Senaryo tabloları kaydırma kapsayıcısında, kart genişliği sınırlı; 3 örnek proje × 3 ekran 360 px + %125 yazıda 0 px); Senaryo ekranına başlık (TR/EN); %85 etiketi karşıtlığı ve kaydırılan bölgeler klavyeyle (axe 0); ortak ajan senaryo adımlarına artık ulaşıyor; 36 test, 16 e2e kontrolü · önceki: 2026-12-01 · GitHub proje denetim kaydı (GH-001…038) gözden geçirmesi, CI yeşil |
| **Test** | `typecheck` → derleme → `npm test` |
| **Demo** | https://termin.ysfdurak.com/ |
| **Yayın** | VPS, Docker Compose + Caddy (ters vekil); elle `docker compose up -d` |
| **Bilinen sınır** | Geçmiş proje verisiyle kalibre edilmedi; sapma göstergesi bunu ekranda söyler. |
| **Sonraki adım** | Belirli bir iş yok; haftalık güncellik taramasında gözden geçirilir. |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
