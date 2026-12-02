import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requireLocal } from '../lib/local';

test('browser loopback aliases work when Next normalizes its internal request hostname', () => {
  for (const destination of ['localhost', '127.0.0.1', '[::1]']) {
    for (const source of ['localhost', '127.0.0.1', '[::1]']) {
      assert.doesNotThrow(() => requireLocal(new Request(`http://${destination}:3001/api/credentials`, { headers: { origin: `http://${source}:3001`, 'sec-fetch-site': 'same-origin' } })));
    }
  }
});
test('loopback normalization still rejects foreign hosts, ports, protocols and cross-site browser calls', () => {
  for (const origin of ['https://example.com', 'http://localhost.example.com:3001', 'http://localhost:3002', 'https://localhost:3001', 'null']) {
    assert.throws(() => requireLocal(new Request('http://127.0.0.1:3001/api/credentials', { headers: { origin } })));
  }
  assert.throws(() => requireLocal(new Request('http://localhost:3001/api/credentials', { headers: { origin: 'http://localhost:3001', 'sec-fetch-site': 'cross-site' } })));
});
