import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessToken } from '../tests/lib/ha-api.mjs';

test('an access token is reused while it is fresh and replaced before Home Assistant expires it', async (t) => {
  let issued = 0;
  t.mock.method(globalThis, 'fetch', async (url) => ({ json: async () => (String(url).endsWith('/auth/token')
    ? { access_token: `token-${++issued}`, expires_in: 1800 }
    : { flow_id: 'flow', type: 'create_entry', result: 'code' }) }));
  const minute = 60_000;
  const at = (minutes) => () => 1_000_000 + minutes * minute;
  assert.equal(await accessToken('admin', at(0)), 'token-1');
  assert.equal(await accessToken('admin', at(19)), 'token-1');
  assert.equal(await accessToken('admin', at(21)), 'token-2');
  assert.equal(await accessToken('admin', at(40)), 'token-2');
  assert.equal(issued, 2);
});
