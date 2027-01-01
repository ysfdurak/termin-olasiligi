// Kullanıcı metni süzülmez, metin olarak basılır. Bu söz ancak HTML basan bir yol yoksa geçerlidir: eklenirse bu test durur;
// ya o yol kaldırılır ya da basılan değer izinli öğe listesinden geçirilip burada adıyla istisna yazılır.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const YOL = /innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML|document\.write|srcdoc|createContextualFragment|setHTMLUnsafe|parseFromString\([^)]*text\/html|window\.open\(/i;

test('src altında metni HTML olarak basan yol yok', () => {
  const dosyalar = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(jsx?|tsx?|mjs|html)$/.test(f));
  assert.ok(dosyalar.length > 30);
  const bulunan = dosyalar.flatMap((f) => readFileSync('src/' + f, 'utf8').split('\n').map((s, i) => `${f}:${i + 1} ${s.trim()}`).filter((s) => YOL.test(s.replace(/\/\/.*$/, ''))));
  assert.deepEqual(bulunan, []);
});
