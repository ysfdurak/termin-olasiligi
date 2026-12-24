import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sinirAnahtari } from '../server/guvenlik.ts';

test('sınır anahtarı: IPv6 /64 bloğuna indirgenir, IPv4 olduğu gibi kalır (DIY-02)', () => {
  assert.equal(sinirAnahtari('203.0.113.9'), '203.0.113.9');
  assert.equal(sinirAnahtari('::ffff:10.0.0.5'), '10.0.0.5');
  assert.notEqual(sinirAnahtari('::ffff:10.0.0.5'), sinirAnahtari('::ffff:10.0.0.6'));
  assert.equal(sinirAnahtari('2A02:0001:2:3:aaaa:bbbb:cccc:dddd'), '2a02:1:2:3::/64');
  assert.equal(sinirAnahtari('2a02::1'), '2a02:0:0:0::/64');
  assert.notEqual(sinirAnahtari('2a02:1:2:3::1'), sinirAnahtari('2a02:1:2:4::1'));
  assert.equal(sinirAnahtari(''), '');
});
