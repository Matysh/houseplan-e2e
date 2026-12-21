// The update path (the "configuration error after the new beta" class):
// House Plan N is open in a browser, the household updates to N+1 through
// HACS and restarts HA, then keeps using the same browser — no cache
// clearing, no Ctrl+F5. The plan must come back on the new bundle.
import { test, expect } from '@playwright/test';
import { installHouseplan, installedBundleFingerprint, installedHouseplan, restartHa } from '../lib/ha-ctl.mjs';
import { card, evidence, expectPlanDrawn, navigateInApp } from '../lib/ha-page.mjs';
import { planConfig, planLayout, wsCall } from '../lib/ha-ws.mjs';

const TARGET = process.env.HOUSEPLAN_REF || 'latest';
const pageFingerprint = (page) => page.evaluate(() => globalThis.__HOUSEPLAN_BUILD_FINGERPRINT__ || null);
const resourceVersions = (page) => page.evaluate(async () => {
  const hass = document.querySelector('home-assistant').hass;
  const resources = await hass.callWS({ type: 'lovelace/resources' });
  return resources.map((r) => r.url).filter((u) => u.includes('houseplan'));
});
const edges = poly => poly.map((point, i) => [point, poly[(i + 1) % poly.length]]);
const area = poly => Math.abs(edges(poly).reduce((sum, [[x, y], [u, v]]) => sum + x*v - y*u, 0) / 2);
const liesOnBoundary = ([x, y], poly) => edges(poly).some(([[a, b], [c, d]]) => {
  const dx = c-a, dy = d-b, len2 = dx*dx + dy*dy;
  const t = len2 ? Math.min(1, Math.max(0, ((x-a)*dx+(y-b)*dy)/len2)) : 0;
  return Math.hypot(x-a-t*dx, y-b-t*dy) < 1e-8;
});

test('an open browser follows an integration update after the HA restart', async ({ page }, testInfo) => {
  test.setTimeout(420_000);
  const before = installedHouseplan();
  await page.goto('/house-plan/plan');
  await expectPlanDrawn(page);
  const fpBefore = installedBundleFingerprint();
  expect(await pageFingerprint(page)).toBe(fpBefore);
  const [configBefore, layoutBefore] = await Promise.all([planConfig(), planLayout()]);
  // frame names stay the same from release to release, so the frames pair with
  // the stable baseline; the versions go into the report as annotations
  testInfo.annotations.push({ type: 'upgrade from', description: before.version });
  await evidence(testInfo, page, 'before-update');

  const after = installHouseplan(TARGET);
  expect(after.version).not.toBe(before.version);
  const fpAfter = installedBundleFingerprint();
  expect(fpAfter).not.toBe(fpBefore);
  restartHa();

  // 1. the same tab, reconnected, moving inside the app: the old bundle is
  //    still loaded — the product must either keep working or say clearly
  //    that versions differ; a silent blank plan is the failure
  await navigateInApp(page, '/house-plan/kiosk');
  await navigateInApp(page, '/house-plan/plan');
  const host = card(page);
  const mismatch = page.getByText(/versions do not match/i);
  await expect(host.locator('[data-hp="room"]').first().or(mismatch).first()).toBeVisible({ timeout: 90_000 });
  testInfo.annotations.push({
    type: 'same-tab after update',
    description: (await mismatch.count()) ? 'version mismatch notice shown' : 'plan kept drawing on the old bundle',
  });
  await evidence(testInfo, page, 'after-restart-same-tab.png');

  // 2. an ordinary reload (HTTP cache intact): the new bundle must load
  await page.reload();
  await expectPlanDrawn(page);
  await expect.poll(() => pageFingerprint(page), { timeout: 60_000 }).toBe(fpAfter);
  const urls = await resourceVersions(page);
  expect(urls.some((u) => u.includes(`v=${after.version}`))).toBe(true);
  await expect(page.getByText(/versions do not match/i)).toHaveCount(0);
  const [configAfter, layoutAfter] = await Promise.all([planConfig(), planLayout()]);
  if (configAfter.coordinate_api === 1 && configBefore.coordinate_api !== 1) {
    // Same physical plan after a real update; the old writer must not change
    // either document or increment its revision after the conversion.
    const factors = new Map(configBefore.config.spaces.map(space => [space.id, space.cell_cm ?? 5]));
    for (const old of configBefore.config.spaces) {
      const current = configAfter.config.spaces.find(space => space.id === old.id);
      expect(current?.coordinate_version).toBe(1);
      const factor = factors.get(old.id);
      for (const room of old.rooms || []) {
        const next = current.rooms.find(entry => entry.id === room.id);
        expect(next?.poly?.length).toBeGreaterThanOrEqual(3);
        const physical = room.poly.map(point => point.map(value => value * factor));
        // The current graph may split shared edges into more atoms. Require
        // the same actual boundary in both directions, not the same vertex list.
        expect(next.poly.every(point => liesOnBoundary(point, physical))).toBe(true);
        expect(physical.every(point => liesOnBoundary(point, next.poly))).toBe(true);
        expect(area(next.poly)).toBeCloseTo(area(physical), 8);
      }
    }
    let positionsChecked = 0;
    for (const [key, pos] of Object.entries(layoutBefore.layout)) {
      const factor = factors.get(pos.s);
      if (factor === undefined) continue;
      const current = layoutAfter.layout[key];
      expect(current?.s).toBe(pos.s);
      expect(current.x).toBeCloseTo(pos.x * factor, 8);
      expect(current.y).toBeCloseTo(pos.y * factor, 8);
      positionsChecked++;
    }
    expect(positionsChecked).toBeGreaterThan(0);
    await expect(wsCall({ type: 'houseplan/config/set', config: configBefore.config,
      expected_rev: configAfter.rev })).rejects.toThrow(/coordinate_api required|update|reload/i);
    expect(await planConfig()).toEqual(configAfter);
    expect(await planLayout()).toEqual(layoutAfter);
  }
  testInfo.annotations.push({ type: 'upgrade to', description: after.version });
  await evidence(testInfo, page, 'after-reload-new-bundle');

  // 3. the sidebar page of the new version works in that same browser
  await page.goto('/houseplan');
  await expect(page.locator('houseplan-panel')).toBeVisible({ timeout: 60_000 });
  await expectPlanDrawn(page, page.locator('houseplan-panel houseplan-card'));
});
