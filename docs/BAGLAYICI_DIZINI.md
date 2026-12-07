# Claude bağlayıcı dizini (Connectors Directory) başvurusu

Başvuru claude.ai'deki geliştirici portalından yapılır: https://claude.ai/directory/manage → **Submit new** → **MCP connector**. Portal araçları canlı sunucudan çeker; başvurudan önce sunucunun güncel sürümde (İngilizce başlıklar ve açıklamalar) çalıştığından emin ol.

Aşağıdaki metinler forma olduğu gibi yapıştırılmak için İngilizce yazıldı.

## Ön koşul listesi

| Şart | Durum |
| --- | --- |
| Uzak sunucu, HTTPS | `https://termin.ysfdurak.com/mcp` (Streamable HTTP) |
| Kimlik doğrulama | Yok: kullanıcı hesabına dokunmaz, veri saklamaz (dizin kuralına uygun: herkese açık hesap aracı) |
| Her araçta `title` ve `readOnlyHint` / `destructiveHint` | Var; araçların hepsi salt okunur; `tests/sunucu.test.ts` denetler |
| Gizlilik politikası | https://ysfdurak.com/en/privacy/ (2. bölüm, Termin'in Claude bağlantısı) |
| Belgeler | https://github.com/ysfdurak/termin-olasiligi#readme |
| Destek iletişimi | contact@ysfdurak.com |
| Simge | `docs/img/termin-ikon-512.png` (512×512 PNG) |
| Test hesabı | Gerekmez; hazır örnek projeler var |
| MCP App ekran görüntüleri | `bitis_olasiligi` sohbet içinde olasılık eğrisi açar: 3–5 PNG, en az 1000 px genişlik, yalnız uygulama yanıtı |

## 3. Listing

- **Server name (≤100):** Termin – Schedule Risk (Monte Carlo)
- **One-liner (≤200):** Ask when your project will really finish: Monte Carlo simulation gives P50/P85/P95 dates, the chance of meeting a deadline, the riskiest tasks and what-if scenarios.
- **Description (≤2000):**

  Termin turns a task list with three-point estimates (optimistic, most likely, pessimistic) into a probability of finishing by any date. Instead of a single date that is almost always late, you get P50, P85 and P95 finish dates and the chance of meeting your plan.

  What you can do:
  - Start from a sample project or paste your own task list as CSV/Excel text (task, estimates, predecessors; English and Turkish headers are recognised).
  - Ask "will we make 30 March?" and see the probability curve as an interactive chart in the conversation.
  - Find the tasks that drive the deadline (sensitivity and criticality).
  - Try what-if scenarios such as "what if we add a person to the data extraction work?"; both runs use the same random numbers, so the difference is the effect of the change.
  - Update an estimate or mark a task done with its actual duration and recalculate.
  - Optional: holidays, one-person-at-a-time resource limits and shared risks that delay several tasks together.

  No sign-in. The server stores nothing: project data is processed in memory for the calculation and returned to Claude. All tools are read-only. Output is available in English (dil: "en") and Turkish.

- **Categories:** Project management; Productivity
- **Documentation URL:** https://github.com/ysfdurak/termin-olasiligi#readme
- **Privacy policy URL:** https://ysfdurak.com/en/privacy/
- **Support contact:** contact@ysfdurak.com
- **Slug (kalıcı):** `termin-schedule-risk`

## 4. Use cases

- **Primary use cases:** Probability of finishing a project by a date; finding which tasks put the deadline at risk; comparing scenarios before committing to a date.
- **What users need before connecting:** Nothing; no account.
- **Reads, writes or both:** Reads only (calculations; nothing is stored).

## 5. Company

- **Company name:** Yusuf Durak (independent developer)
- **Website:** https://ysfdurak.com/en/
- **Primary contact:** contact@ysfdurak.com

## 6. Authentication

- **Authentication requirement:** None.

## 7. Data handling

- **API:** Our own service (termin.ysfdurak.com). **Personal health data:** No. **Sponsored content:** No.

## 8. Test & launch (inceleyici için)

> Add a custom connector in Claude with URL `https://termin.ysfdurak.com/mcp` (no sign-in). Try: "List the sample projects in English", "When will the warehouse performance dashboard rollout finish?", "Will it finish by <a date 3 months from now>?", "Which tasks drive the deadline?", "What if task C took 3, 5 and 8 days instead?", "Task A finished in 7 days, update it". Each call works on the built-in samples; no credentials are needed.

## Sonra

Otomatik taramadan geçince "Community" olarak listelenir; durum portalda görünür. Takılırsa: `mcp-review@anthropic.com`.
