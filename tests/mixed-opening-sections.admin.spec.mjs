import { test, expect } from '@playwright/test';
import { requireHooks } from './lib/contract.mjs';
import { HP, hp } from './lib/hooks.mjs';
import { openPlan, enterEditor, field, toClient } from './lib/plan.mjs';
import { planConfig, spaceOf, waitForConfig, wsCall } from './lib/ha-ws.mjs';
import { restoreSeedAfterEach } from './lib/seed-guard.mjs';
import { evidence } from './lib/ha-page.mjs';
import { accessToken, getState } from './lib/ha-api.mjs';
import { HA_URL } from '../scripts/users.mjs';

requireHooks(test, 'opening', 'action', 'field', 'dialog', 'dialog-confirm', 'select-trigger', 'select-option');
restoreSeedAfterEach(test);

test('mixed door and window sections retain their order, widths and entities after a real HA reload', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(12_000);
  const initial = await planConfig();
  test.skip(initial.window_sections_api !== 2, 'The installed release predates mixed window sections');
  const space = initial.config.spaces.find(s => s.openings?.some(o => o.type === 'window'));
  expect(space).toBeTruthy();
  const opening = space.openings.find(o => o.type === 'window');
  const from = config => spaceOf(config, space.id).openings.find(o => o.id === opening.id);
  let host = await openPlan(page, { space: space.id });
  const dialog = () => host.locator(HP.dialog('opening'));
  const sections = () => dialog().locator(HP.action('opening-leaf-edit'));
  const byId = id => dialog().locator(HP.action('opening-leaf-edit') + '[data-leaf-id="' + id + '"]');
  const ids = () => sections().evaluateAll(nodes => nodes.map(node => node.dataset.leafId));
  const openOpening = async () => {
    const position = await toClient(host, opening.x * 1000, opening.y * 1000);
    await page.mouse.dblclick(position.x, position.y);
    await expect(dialog()).toBeVisible();
  };
  const choose = async (id, value) => {
    const select = dialog().locator('hp-settings-select').filter({ has: page.locator(HP.field(id)) });
    await select.locator(hp('select-trigger')).click();
    await page.locator(hp('select-option', { id: value })).filter({ visible: true }).click();
  };
  const firstOption = (id, domain) => field(dialog(), id).locator('option').evaluateAll(
    (options, prefix) => options.find(option => option.value.startsWith(prefix))?.value, domain + '.');
  const width = () => dialog().getByRole('spinbutton', { name: /Section width/ });
  const save = () => dialog().locator(HP.dialogConfirm).click();

  await enterEditor(host, 'plan');
  await openOpening();
  const revision = (await planConfig()).rev;
  await field(dialog(), 'opening-length').fill('140');
  await dialog().locator(HP.action('opening-leaf-add')).click();
  await expect(sections()).toHaveCount(3);
  const [door, fixed, automatic] = await ids();

  await byId(door).click();
  await field(dialog(), 'opening-leaf-door').click();
  await choose('opening-leaf-material', 'opaque');
  const contact = await firstOption('opening-leaf-contact', 'binary_sensor');
  expect(contact).toBeTruthy();
  await choose('opening-leaf-contact', contact);
  await width().fill('60');
  await save();

  await byId(fixed).click();
  await choose('opening-leaf-hinge', 'fixed');
  await expect(field(dialog(), 'opening-leaf-contact')).toHaveCount(0);
  await field(dialog(), 'opening-leaf-shade').click();
  const shade = await firstOption('opening-leaf-shade_contact', 'cover');
  expect(shade).toBeTruthy();
  await choose('opening-leaf-shade_contact', shade);
  await width().fill('40');
  await save();
  expect((await planConfig()).rev).toBe(revision);

  await dialog().getByRole('figure').getByRole('button', { name: 'Move section 1', exact: true }).press('ArrowRight');
  await expect.poll(ids).toEqual([fixed, door, automatic]);
  await expect(byId(automatic)).toContainText('40 cm');
  await evidence(testInfo, page, 'mixed-opening-draft');
  await save();
  await expect(dialog()).toBeHidden();

  const saved = await waitForConfig(config => from(config)?.opening_features?.version === 2);
  const leaves = from(saved).opening_features.leaves;
  expect(leaves).toMatchObject([
    { id: fixed, hinge: 'fixed', width_cm: 40, shade: { enabled: true, contact: shade } },
    { id: door, hinge: 'start', door: true, opaque: true, width_cm: 60, contact },
    { id: automatic },
  ]);
  expect(leaves[2]).not.toHaveProperty('width_cm');

  await page.reload();
  host = await openPlan(page, { space: space.id });
  await enterEditor(host, 'plan');
  await openOpening();
  await expect.poll(ids).toEqual([fixed, door, automatic]);
  await byId(door).click();
  await expect(width()).toHaveValue('60');
  await expect(field(dialog(), 'opening-leaf-contact')).toHaveValue(contact);

  const original = await getState(contact);
  const setState = async state => {
    const response = await fetch(HA_URL + '/api/states/' + contact, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + await accessToken('admin'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ state, attributes: original.attributes }),
    });
    expect(response.ok).toBe(true);
  };
  try {
    await setState('unavailable');
    await expect(field(dialog(), 'opening-leaf-position')).toHaveValue('unknown');
    await setState('on');
    await expect(field(dialog(), 'opening-leaf-position')).not.toHaveValue('unknown');
  } finally {
    await setState(original.state);
  }
  await evidence(testInfo, page, 'mixed-door-after-reload');

  const current = await planConfig();
  const legacy = structuredClone(current.config);
  from(legacy).opening_features.leaves[1].width_cm = 70;
  await expect(wsCall({
    type: 'houseplan/config/set', config: legacy, expected_rev: current.rev, opening_features_api: 1,
  })).rejects.toMatchObject({ code: 'opening_features_client_outdated' });
  expect(from((await planConfig()).config).opening_features.leaves).toEqual(leaves);
});
