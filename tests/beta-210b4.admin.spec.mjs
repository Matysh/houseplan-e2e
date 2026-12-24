import { test, expect } from '@playwright/test';
import { compareTags } from '../scripts/tags.mjs';
import { installedRecord } from './lib/contract.mjs';
import { card, deviceMarker, evidence, expectPlanDrawn } from './lib/ha-page.mjs';
import { planConfig, planLayout, spaceOf, waitForConfig, wsCall } from './lib/ha-ws.mjs';
import { HP, hp } from './lib/hooks.mjs';
import { chooseBackup, openMaintenance } from './lib/backup.mjs';
import { liveFrame } from './lib/iso-raster-release.mjs';
import { field, openPlan, selectSpace, stage } from './lib/plan.mjs';
import { restoreSeedAfterEach } from './lib/seed-guard.mjs';

const sourceId = 'f1';
const lamp = 'light.wall_lamp_1';
const installed = installedRecord()?.version;
test.skip(!!installed && compareTags('v' + installed, 'v2.1.0-beta.4') < 0,
  'These 3D resume and floor transfer corrections first ship in beta.4');
restoreSeedAfterEach(test);

async function setVolumetric(volumetric_view) {
  const { config, rev, opening_features_api, furniture_workstation_api } = await planConfig();
  await wsCall({ type: 'houseplan/config/set', expected_rev: rev,
    config: { ...config, settings: { ...config.settings, volumetric_view } },
    opening_features_api, furniture_workstation_api });
}

test('#1677 HA suspends and remounts the 3D panel with visible geometry', async ({ page }, info) => {
  await setVolumetric(true);
  await page.addInitScript(() => {
    let hidden = false;
    const timer = window.setTimeout.bind(window);
    // Accelerate only the HA visibility suspension deadline. Its own handling
    // of visibility, socket suspension and custom-panel removal remains live.
    window.setTimeout = (fn, delay, ...args) => timer(fn, hidden && delay === 300000 ? 50 : delay, ...args);
    Object.defineProperties(document, {
      hidden: { configurable: true, get: () => hidden },
      visibilityState: { configurable: true, get: () => hidden ? 'hidden' : 'visible' },
    });
    window.setE2eTabHidden = value => {
      hidden = value;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  const host = await openPlan(page, { space: sourceId });
  const svg = stage(host);
  await expect(svg).toHaveAttribute('data-projection', 'iso');
  await expect.poll(() => svg.evaluate(liveFrame, { green: false }), { timeout: 40_000 }).toBeTruthy();
  const previous = await page.locator('houseplan-panel').elementHandle();
  expect(previous).toBeTruthy();
  await page.evaluate(() => window.setE2eTabHidden(true));
  await expect(page.locator('houseplan-panel')).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => previous.evaluate(el => el.isConnected)).toBe(false);
  await page.evaluate(() => window.setE2eTabHidden(false));
  await expectPlanDrawn(page, host);
  await expect.poll(() => svg.evaluate(liveFrame, { green: false }), { timeout: 40_000 }).toBeTruthy();
  await expect(deviceMarker(host, lamp)).toBeVisible();
  await evidence(info, page, 'ha-suspension-3d-remounted');
});

test('#1680 Copy devices preserves the automatic MDI icon and stores a static copy', async ({ page }, info) => {
  await setVolumetric(false);
  const { config: before } = await planConfig();
  const { layout } = await planLayout();
  const original = before.markers.find(marker => marker.binding === 'entity:' + lamp);
  expect(original.icon || '').toBe('');
  const host = await openPlan(page, { space: sourceId });
  const originalIcon = deviceMarker(host, lamp).locator('[icon^="mdi:"], [data-icon^="mdi:"]').first();
  await expect(originalIcon).toBeAttached();
  const icon = await originalIcon.getAttribute('icon') ?? await originalIcon.getAttribute('data-icon');
  expect(icon).toMatch(/^mdi:/);
  await host.locator(hp('space-settings', { id: sourceId })).first().click();
  const dialog = host.locator(HP.dialog('space')).first();
  await dialog.locator(HP.action('space-copy')).click();
  await expect(field(dialog, 'space-copy-devices')).not.toBeChecked();
  const title = 'E2E floor with static icons';
  await dialog.getByRole('textbox').fill(title);
  await field(dialog, 'space-copy-devices').setChecked(true);
  await dialog.locator(HP.dialogConfirm).first().click();
  const stored = await waitForConfig(config => config.spaces.some(s => s.title === title));
  const copy = stored.spaces.find(s => s.title === title);
  expect(spaceOf(stored, sourceId)).toEqual(spaceOf(before, sourceId));
  expect(stored.markers.find(m => m.id === original.id)).toEqual(original);
  const marker = stored.markers.find(m => m.space === copy.id && m.name === original.name);
  expect(marker).toMatchObject({ binding: 'virtual', icon, display: 'static_icon', tap_action: 'none' });
  expect(marker.controls ?? []).toHaveLength(0);
  const after = (await planLayout()).layout;
  expect(after[original.id]).toEqual(layout[original.id]);
  expect(after[marker.id]).toMatchObject({ s: copy.id, x: layout[original.id].x, y: layout[original.id].y });
  const copiedIcon = host.locator(hp('device', { id: marker.id }))
    .locator(`[icon="${icon}"], [data-icon="${icon}"]`).first();
  await selectSpace(host, copy.id);
  await expect(copiedIcon).toBeAttached();
  await page.reload();
  // Startup can temporarily show the last cached space before the live pair
  // wins. Wait for the copied marker itself, not unrelated room SVG hooks.
  await expect(async () => {
    await selectSpace(host, copy.id);
    await expect(copiedIcon).toBeAttached({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await evidence(info, page, 'static-device-icon-after-reload');
});

for (const policy of ['skip', 'virtual']) {
  test(`#1681 importing an existing floor (${policy}) leaves assigned HA areas on the source`, async ({ page }, info) => {
    await setVolumetric(false);
    const before = (await planConfig()).config;
    const source = spaceOf(before, sourceId);
    const boundRooms = source.rooms.filter(room => room.area);
    expect(boundRooms.length).toBeGreaterThan(0);
    const { document } = await wsCall({ type: 'houseplan/export/create', kind: 'space', space_id: sourceId });
    const { host, settings } = await openMaintenance(page);
    const dialog = await chooseBackup(page, host, settings, {
      name: 'occupied-floor.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(document)),
    });
    await field(dialog, 'duplicate-policy', policy).check();
    await dialog.locator(HP.dialogConfirm).first().click();
    const after = await waitForConfig(config => config.spaces.length === before.spaces.length + 1);
    const added = after.spaces.find(s => !before.spaces.some(previous => previous.id === s.id));
    expect(spaceOf(after, sourceId)).toEqual(source);
    expect(added.rooms.map(r => r.name)).toEqual(source.rooms.map(r => r.name));
    const occupied = new Set(before.spaces.flatMap(s => s.rooms.map(r => r.area).filter(Boolean)));
    expect(added.rooms.filter(room => occupied.has(room.area))).toEqual([]);
    const copies = after.markers.filter(m => m.space === added.id);
    if (policy === 'virtual') {
      // The seed also has devices that were virtual already: they keep their
      // own display settings. Here it is the live duplicate that must be static.
      const original = before.markers.find(m => m.binding === 'entity:' + lamp);
      const lampCopies = copies.filter(m => m.name === original.name);
      expect(lampCopies).toHaveLength(1);
      expect(lampCopies[0]).toMatchObject({ binding: 'virtual', display: 'static_icon' });
      expect(lampCopies[0].controls ?? []).toHaveLength(0);
      expect(copies.every(m => m.binding === 'virtual')).toBe(true);
    } else {
      expect(copies.filter(m => m.binding === 'entity:' + lamp)).toEqual([]);
    }
    await selectSpace(host, added.id);
    await evidence(info, page, `import-occupied-areas-${policy}`);
  });
}
