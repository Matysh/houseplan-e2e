// Seed variant `empty`: the very first contact of an administrator — the
// step where the cold Reddit user was lost (#486). Ends with a persisted
// first space; model11 candidates also cross the native graph write/history seam.
import { test, expect } from '@playwright/test';
import { seedVariant } from '../lib/ha-ctl.mjs';
import { card, editorTabs, evidence, spaceEntries, stageOf } from '../lib/ha-page.mjs';
import { HP, confirmIn } from '../lib/hooks.mjs';
import {installedRecord} from '../lib/contract.mjs';
import {compareTags} from '../../scripts/tags.mjs';
import {exactGraphFirstSpace} from '../lib/exact-graph-first-space.mjs';
import {planConfig, restorePlan, snapshotPlan} from '../lib/ha-ws.mjs';
import {expectIntrinsicHeader} from '../lib/header-actions.mjs';
import {hasNamedSpaceHeaderContract} from '../lib/panel-release-contract.mjs';

test.skip(() => seedVariant() !== 'empty', 'needs the empty seed variant');

test('from the sidebar page to a saved first space without any image', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await page.goto('/houseplan');
  await expect(page.locator('houseplan-panel')).toBeVisible({ timeout: 60_000 });
  const host = card(page);
  const empty = host.locator(HP.empty).first();
  await expect(empty).toBeVisible({ timeout: 60_000 });
  const trace = empty.locator('[data-hp="trace-space"]');
  const installedVersion = installedRecord()?.version;
  if (installedVersion && compareTags('v' + installedVersion, 'v2.3.0-beta.1') >= 0)
    await expect(trace).toBeVisible();
  const firstPlan = await trace.isVisible();
  const dialog = host.locator(`${HP.dialog('onboarding')}, ${HP.dialog('space')}`).first();
  if (firstPlan) {
    await expect(empty).toContainText('How would you like to start?');
    await expect(host.locator(HP.dialog('import'))).toHaveCount(0);
    await expect(empty.locator('[data-hp="convert-space"]')).toHaveAttribute('href', 'https://houseplan.tech/convert/');
    await evidence(testInfo, page, 'empty-admin.png');

    // Installed artifact + real HA: the bundled file goes through real import validation
    // and is only persisted after the user confirms the preview.
    const snapshot = await snapshotPlan();
    const example = empty.locator('[data-hp="example-space"]');
    const preview = host.locator(HP.dialog('backup')).first();
    await example.click();
    await expect(confirmIn(preview)).toBeEnabled({ timeout: 30_000 });
    await expect(preview).toContainText('houseplan-space-furniture-showroom.json');
    await expect(preview.locator('[data-hp="dialog-cancel"]').last()).toBeEnabled();
    await preview.locator('[data-hp="dialog-cancel"]').last().click();
    await expect(preview).toHaveCount(0);
    expect((await planConfig()).config.spaces).toHaveLength(0);
    await expect(example).toBeFocused();
    try {
      await example.click();
      await expect(confirmIn(preview)).toBeEnabled({ timeout: 30_000 });
      await confirmIn(preview).click();
      await expect.poll(async () => (await planConfig()).config.spaces.length, { timeout: 30_000 }).toBe(1);
      const [showroom] = (await planConfig()).config.spaces;
      expect(showroom.title).toBe('Furnished example');
      expect(showroom.rooms.map(room => room.name)).toEqual(['Furniture showroom']);
      expect(showroom.plan_graph.rooms.length).toBeGreaterThan(0);
      expect(showroom.decor.filter(item => item.kind === 'furniture').length).toBeGreaterThan(0);
    } finally {
      await restorePlan(snapshot);
    }
    await page.reload();
    await expect(trace).toBeVisible({ timeout: 60_000 });
    await trace.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('radio', { name: /image/i }).first()).toBeChecked();
  } else {
    await expect(empty).toContainText(/add the first space/i);
    await evidence(testInfo, page, 'empty-admin.png');
    // Earlier releases can open the first-space form automatically.
    await expect(async () => {
      if (await dialog.isVisible()) return;
      await host.locator(HP.createSpace).first().click({ timeout: 2_000 });
      await expect(dialog).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
  }
  await dialog.locator('input[type="text"]').first().fill('Ground floor');
  // drawing instead of an image (the dialog redesigned in #600, 1.77.0)
  await dialog.getByRole('radio', { name: /draw it myself/i }).check();
  await evidence(testInfo, page, 'first-space-dialog.png');
  await confirmIn(dialog).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });

  await expect(spaceEntries(host)).toHaveCount(1);
  await expect(spaceEntries(host).first()).toContainText('Ground floor');
  await expect(stageOf(host)).toBeVisible();
  await expect(editorTabs(host)).toHaveCount(3);
  await evidence(testInfo, page, 'first-space-created.png');

  if (hasNamedSpaceHeaderContract()) {
    const originalViewport = page.viewportSize();
    await page.setViewportSize({width:390,height:844});
    await expectIntrinsicHeader(host);
    await expect(host.locator('[data-hp="space-name"]')).toHaveText('Ground floor');
    await evidence(testInfo,page,'single-space-narrow-header.png');
    await page.setViewportSize(originalViewport);
  }

  // The fixed beta first-use journey now crosses the model11 render/write seam.
  // Historical releases keep their own first-space behavior, not a silent pass
  // of graph expectations unsupported by their installed version.
  const version=installedRecord()?.version;
  const saved=await planConfig();
  if(!version||compareTags('v'+version,'v1.84.0-beta.3')>=0||saved.graph_change_api===2)
    await exactGraphFirstSpace(page,host,testInfo,saved);

  // the space lives on the server, not in this tab
  await page.reload();
  await expect(spaceEntries(page.locator('houseplan-card').first())).toHaveCount(1, { timeout: 60_000 });
  await expect(spaceEntries(page.locator('houseplan-card').first()).first()).toContainText('Ground floor');
});
