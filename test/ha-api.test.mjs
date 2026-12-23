import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessToken } from '../tests/lib/ha-api.mjs';
import { wsCall } from '../tests/lib/ha-ws.mjs';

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

test('a rejected cached session is renewed before sending the websocket command', async (t) => {
  let issued = 0;
  t.mock.method(globalThis, 'fetch', async (url) => ({ json: async () => (String(url).endsWith('/auth/token')
    ? { access_token: `session-${++issued}`, expires_in: 1800 }
    : { flow_id: 'flow', type: 'create_entry', result: 'code' }) }));
  const authentications = [], commands = [];
  let closed = 0;
  class TestSocket extends EventTarget {
    constructor() {
      super();
      this.reply({ type: 'auth_required' });
    }
    reply(data) {
      queueMicrotask(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) })));
    }
    send(data) {
      const message = JSON.parse(data);
      if (message.type === 'auth') {
        authentications.push(message.access_token);
        this.reply({ type: message.access_token === 'session-1' ? 'auth_invalid' : 'auth_ok' });
      } else {
        commands.push(message.type);
        this.reply({ type: 'result', id: message.id, success: true, result: { rev: 42 } });
      }
    }
    close() { closed++; }
  }
  t.mock.method(globalThis, 'WebSocket', function () { return new TestSocket(); });
  assert.equal(await accessToken('viewer'), 'session-1');
  assert.deepEqual(await wsCall({ type: 'houseplan/config/get' }, 'viewer'), { rev: 42 });
  assert.deepEqual(authentications, ['session-1', 'session-2']);
  assert.deepEqual(commands, ['houseplan/config/get']);
  assert.equal(closed, 2);
});
