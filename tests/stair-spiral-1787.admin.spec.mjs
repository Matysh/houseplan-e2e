import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { installedRecord, requireHooks } from './lib/contract.mjs';
import { compareTags } from '../scripts/tags.mjs';
import { accessToken } from './lib/ha-api.mjs';
import { planConfig, spaceOf, waitForConfig, wsCall } from './lib/ha-ws.mjs';
import { hp } from './lib/hooks.mjs';
import { currentSpace, enterEditor, field, openPlan, useTool } from './lib/plan.mjs';
import { restoreSeedAfterEach } from './lib/seed-guard.mjs';

requireHooks(test, 'stair', 'field');
restoreSeedAfterEach(test);

// No furniture should be needed to request the spiral model.
async function ensureCatalog(request) {
  const headers = { Authorization: 'Bearer ' + await accessToken() };
  const path = '/api/houseplan/furniture/catalog';
  if (process.env.HP_FURNITURE_ZIP) {
    const install = await request.post(path, {
      headers: { ...headers, 'Content-Type': 'application/zip' },
      data: await readFile(process.env.HP_FURNITURE_ZIP),
    });
    expect(install.ok()).toBeTruthy();
  }
  await expect.poll(async () => {
    const response = await request.get(path, { headers });
    expect(response.ok()).toBeTruthy();
    const snapshot = await response.json();
    return snapshot.manifest?.items?.stairs_spiral?.model && snapshot.status.recommendationState;
  }, { timeout: 45000, message: 'A current catalog with spiral stairs (offline: set HP_FURNITURE_ZIP)' }).toBe('current');
}

// As in the device-height journey, locate an actual visible WebGL surface
// in the painted camera, then exercise the browser's real pointer handling.
async function follow(page, host, id, target, info) {
  let point;
  await expect.poll(async () => {
    point = await host.evaluate((node, id) => {
      const scene = node._plan3dHost;
      const camera = scene?.viewport.painted?.camera;
      const stairs = scene?.presentation?.world.stairs;
      if (!camera || node._floorSwitch || !scene.canvas.hasAttribute('data-hp-plan-3d-ready')
        || stairs?.length !== 1 || stairs[0].id !== id) return null;
      const { volume, catalog } = stairs[0];
      if (id === 'helix' && !(volume.helix && volume.descending && catalog)) return null;
      const center = axis => volume.footprint.reduce((sum, p) => sum + p[axis], 0) / volume.footprint.length;
      const v = camera.position.clone().set(center(0), volume.descending ? 0 : volume.height / 2, center(1)).project(camera);
      const rect = scene.canvas.getBoundingClientRect();
      for (const [dx, dy] of [[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20]]) {
        const x = rect.left + (v.x + 1) * rect.width / 2 + dx;
        const y = rect.top + (1 - v.y) * rect.height / 2 + dy;
        if (scene.pickPaintedDevice(x, y) === 'stair:' + id) return { x, y };
      }
      return null;
    }, id);
    return !!point;
  }, { timeout: 20000, message: 'one visible, pickable ' + id }).toBe(true);
  await info.attach(id, { body: await page.screenshot(), contentType: 'image/png' });
  await page.mouse.click(point.x, point.y);
  await expect.poll(() => currentSpace(host)).toBe(target);
}

test('#1787 spiral down without furniture loads its model, persists and links both ways', async ({ page, request }, info) => {
  const version = installedRecord()?.version;
  test.skip(version && compareTags('v' + version, 'v2.1.3-beta.4') < 0, 'descending spiral not supported');
  test.setTimeout(150000);
  await ensureCatalog(request);
  await page.setViewportSize({ width: 1440, height: 900 });
  const seed = await planConfig();
  const helix = { id: 'helix', kind: 'spiral', x: .28, y: .36, radius: .107, angle: 0,
    railing: 'both', direction: 'counterclockwise', target_space_id: 'f2' };
  const flight = { id: 'flight', kind: 'straight', x: .64, y: .26, angle: 90, length: .24,
    width: .10, direction: 'forward', target_space_id: 'f1' };
  seed.config.markers = [];
  seed.config.settings.volumetric_view = true;
  for (const [id, stair] of [['f1', helix], ['f2', flight]]) {
    const space = spaceOf(seed.config, id);
    space.decor = [];
    space.stairs = [stair];
    space.settings.show_names = false;
  }
  await wsCall({ type: 'houseplan/config/set', config: seed.config, expected_rev: seed.rev,
    opening_features_api: 1, scene_heights_api: 1 });
  const host = await openPlan(page, { space: 'f1' });
  await enterEditor(host, 'plan');
  await useTool(host, 'stairs');
  await useTool(host, 'spiral');
  await host.locator(hp('stair', { id: helix.id })).filter({ visible: true }).last().click({ timeout: 10000 });
  await field(host, 'properties-stair_travel', 'down').click({ timeout: 10000 });
  await waitForConfig(config => spaceOf(config, 'f1')?.stairs?.[0]?.descending);
  await page.reload();
  await expect.poll(() => currentSpace(host)).toBe('f1');
  expect(spaceOf((await planConfig()).config, 'f1').stairs).toMatchObject([{ ...helix, descending: true }]);
  await follow(page, host, 'helix', 'f2', info);
  await follow(page, host, 'flight', 'f1', info);
});
