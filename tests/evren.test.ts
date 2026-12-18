// Örnek projeler portföyün ortak demo evrenindeki (ysfdurak.com/sablonlar/evren) depoda geçer;
// depo adı evrendekiyle aynı yazılır (TR ve EN). Kopya src/evren/evren.json, sapma haftalık taramada yakalanır.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { ornekProjeler } from '../src/cekirdek/index.ts';

const evren = JSON.parse(readFileSync(new URL('../src/evren/evren.json', import.meta.url), 'utf8'));
const depo = evren.depolar.find((d: { kod: string }) => d.kod === 'GBZ');

test('evren örnekleri: depo adı evrendekiyle aynı (TR/EN)', () => {
  for (const [dil, ad, sirket] of [['tr', depo.ad, evren.sirket.ad], ['en', depo.ad_en, evren.sirket.ad_en]] as const) {
    const evrende = ornekProjeler('2026-12-18', dil).filter((p) => p.aciklama?.includes(sirket));
    assert.ok(evrende.length >= 2, dil);
    for (const p of evrende) assert.ok(p.aciklama!.includes(`${sirket}, ${ad}`), `${dil}: ${p.aciklama}`);
  }
});
