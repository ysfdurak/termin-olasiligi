// "Bugün": sunucuda kurumun saat dilimi (TERMIN_SAAT_DILIMI), sayfada kişinin cihazı (27 Aralık 2026).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { bugun } from '../src/cekirdek/takvim.ts';
import { saatDilimiKur } from '../src/cekirdek/saat-dilimi.mjs';

test('bugun() kurulan dilimin günüdür', () => {
  const gun = (d: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: d }).format(new Date());
  assert.equal(bugun(), gun('Europe/Istanbul'));
  try {
    for (const d of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) { // aralarında 25 saat var: biri mutlaka Türkiye'den ayrı gündedir
      assert.ok(saatDilimiKur(d));
      assert.equal(bugun(), gun(d));
    }
  } finally { saatDilimiKur(''); }
});
test('tanınmayan ad sunucuyu açık iletiyle durdurur', () => {
  const r = spawnSync(process.execPath, ['server/index.ts'], { env: { ...process.env, TERMIN_SAAT_DILIMI: 'Londra' }, encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /TERMIN_SAAT_DILIMI tanınmadı: Londra/);
});
