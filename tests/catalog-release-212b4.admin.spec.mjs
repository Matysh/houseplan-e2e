import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { compareTags } from '../scripts/tags.mjs';
import { HA_URL } from '../scripts/users.mjs';
import { requireHooks, installedRecord } from './lib/contract.mjs';
import { accessToken } from './lib/ha-api.mjs';
import { planConfig, spaceOf, waitForConfig, wsCall } from './lib/ha-ws.mjs';
import { HP, hp } from './lib/hooks.mjs';
import { enterEditor, openPlan, stage, useTool } from './lib/plan.mjs';
import { restoreSeedAfterEach } from './lib/seed-guard.mjs';

const minimum = 'v2.1.2-beta.4';
const catalogUrl = HA_URL + '/api/houseplan/furniture/catalog';
const floor = 'smrwhw9la';
const status = async (value, role = 'admin') => fetch(catalogUrl, {
  headers: { Authorization: 'Bearer ' + await accessToken(role),
    ...(value ? { 'Content-Type': 'application/json' } : {}) },
  ...(value ? { method: 'POST', body: JSON.stringify(value) } : {}),
});
const data = async response => {
  expect(response.ok, 'Home Assistant furniture catalog endpoint').toBe(true);
  return response.json();
};

requireHooks(test, 'support', 'stage', 'furniture-category', 'furniture-item');
const version = installedRecord()?.version;
test.skip(!!version && compareTags('v' + version, minimum) < 0, 'Catalog placement shipped in ' + minimum);
restoreSeedAfterEach(test);

test('a recommended catalog ZIP installs through About and the monitor lands on a desk', async ({ page }) => {
  test.setTimeout(150_000);
  const saved = await data(await status());
  try {
    await data(await status({ automatic: false }));
    expect((await status({ refresh: true }, 'viewer')).status).toBe(403);
    const host = await openPlan(page, { space: floor });
    await host.locator(HP.support).first().click();
    const about = host.locator(HP.dialog('support'));
    const archive = about.getByRole('link', { name: /download.*catalog/i });
    await expect(archive).toBeVisible();
    const href = await archive.getAttribute('href');
    expect(href).toMatch(/^https:\/\/raw\.githubusercontent\.com\/Matysh\/houseplan-card\/furniture-catalog\/v1\/packages\/[a-f0-9]{64}\.zip$/);
    const ref = (await data(await status())).status.recommended;
    await expect(about).toContainText('Recommended for this release: ' + ref.version);
    await expect(about.getByRole('button', { name: 'Update catalog' })).toBeEnabled();
    const zip = await fetch(href, { signal: AbortSignal.timeout(35_000) });
    expect(zip.ok).toBe(true);
    const buffer = Buffer.from(await zip.arrayBuffer());
    expect(createHash('sha256').update(buffer).digest('hex')).toBe(href.split('/').at(-1).slice(0, -4));
    const picked = page.waitForResponse(response => response.url() === catalogUrl && response.request().method() === 'POST');
    await about.locator('input[accept=".zip,application/zip"]').setInputFiles({ name: 'catalog.zip', mimeType: 'application/zip', buffer });
    expect((await picked).ok()).toBe(true);
    await expect(about).toContainText('Installed: ' + ref.version);
    const installed = await data(await status());
    expect(installed.reference.version).toBe(ref.version);
    expect(installed.automatic).toBe(false);
    expect(installed.manifest.items.computer_desktop.hidden).not.toBe(true);
    expect(installed.manifest.items.stairs_top_landing.hidden).not.toBe(true);
    const before = await planConfig();
    const space = spaceOf(before.config, floor);
    space.decor = [
      { kind: 'furniture', id: 'release-e2e-desk', symbol: 'desk', x: .30, y: .48, w: .26, h: .19, height_cm: 84, elevation_cm: 12 },
      { kind: 'furniture', id: 'release-e2e-computer', symbol: 'computer', x: .63, y: .26, w: .08, h: .10 },
    ];
    await wsCall({ type: 'houseplan/config/set', config: before.config, expected_rev: before.rev, scene_heights_api: 1 });
    await page.reload();
    const ready = await openPlan(page, { space: floor });
    await enterEditor(ready, 'decor');
    await useTool(ready, 'furniture');
    await ready.locator(hp('furniture-category', { id: 'computer' })).click();
    await ready.locator(hp('furniture-item', { id: 'computer_desktop' })).click();
    const target = await stage(ready).evaluate(svg => {
      const { x, y } = new DOMPoint(430, 575).matrixTransform(svg.getScreenCTM());
      const hit = svg.getRootNode().elementFromPoint(x, y);
      return { x, y, covered: !hit || !!hit.closest('button,input,aside,[role="dialog"],[role="toolbar"]') };
    });
    expect(target.covered, 'table center must not sit below a palette control').toBe(false);
    await page.keyboard.down('Shift');
    try { await page.mouse.click(target.x, target.y); }
    finally { await page.keyboard.up('Shift'); }
    const monitor = config => spaceOf(config, floor)?.decor?.find(item => item.symbol === 'computer_desktop');
    const changed = await waitForConfig(config => monitor(config)?.elevation_cm === 96,
      { message: 'real HA persisted the monitor at the tabletop' });
    expect(spaceOf(changed, floor).decor.find(item => item.id === 'release-e2e-computer').elevation_cm).toBeUndefined();
    await page.reload();
    await openPlan(page, { space: floor });
    expect(monitor((await planConfig()).config)).toEqual(monitor(changed));
  } finally {
    await data(await status({ automatic: saved.automatic }));
  }
});
