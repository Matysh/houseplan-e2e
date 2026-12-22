// Log both test users in through the real login page once; every journey
// starts from the saved browser state, the way a returning user does.
import { expect, test as setup } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { HA_URL, USERS } from '../scripts/users.mjs';
import { accessToken, getState } from './lib/ha-api.mjs';
import { loginThroughUi } from './lib/ha-page.mjs';
import { wsCall } from './lib/ha-ws.mjs';

mkdirSync('.auth', { recursive: true });

for (const [role, user] of Object.entries(USERS)) {
  setup(`login as ${role} (${user.username})`, async ({ page }) => {
    await loginThroughUi(page, user);
    await page.context().storageState({ path: user.storageState });
  });
}

// New spaces follow the sun, so their frames would show the hour of the run
// (houseplan-card#1920). The disposable HA keeps one early afternoon: its Sun
// integration is off and sun.sun is a plain state, which scenarios may change.
setup('the sun of the test home stands still', async () => {
  for (const entry of await wsCall({ type: 'config_entries/get', domain: 'sun' })) {
    if (!entry.disabled_by) await wsCall({ type: 'config_entries/disable', entry_id: entry.entry_id, disabled_by: 'user' });
  }
  const response = await fetch(`${HA_URL}/api/states/sun.sun`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ state: 'above_horizon', attributes: { friendly_name: 'Sun', azimuth: 200, elevation: 40, rising: false } }),
  });
  expect(response.ok, 'the test home accepted a fixed sun').toBe(true);
  expect((await getState('sun.sun')).attributes.elevation).toBe(40);
});
