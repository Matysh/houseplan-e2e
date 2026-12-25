// houseplan-card#1975: a House Plan that no longer rebuilds plans saved before
// v1.84.0 must keep such a plan untouched and say how to convert it. The file
// sorts after upgrade.admin.spec.mjs because it leaves the old plan in place.
// Release profiles can execute this file alone in a separate upgrade lab.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import { refusesPregraphPlans } from '../lib/contract.mjs';
import { installedHouseplan, installHouseplan, restartHaWithStore, storedFile } from '../lib/ha-ctl.mjs';
import { evidence } from '../lib/ha-page.mjs';
import { planConfig, wsCall } from '../lib/ha-ws.mjs';

const TARGET = process.env.HOUSEPLAN_REF || 'latest';

test('a plan saved before v1.84.0 is kept as it is and Repairs says how to convert it', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  if (installedHouseplan().ref !== TARGET) installHouseplan(TARGET);
  test.skip(!refusesPregraphPlans(), 'this House Plan still migrates plans without a graph');
  const fixture = (name) => resolve(import.meta.dirname, `../../fixtures/backups/model5-store-${name}.json`);
  const names = ['houseplan.config', 'houseplan.layout'];
  restartHaWithStore({ 'houseplan.config': fixture('config'), 'houseplan.layout': fixture('layout') });
  const kept = [readFileSync(fixture('config'), 'utf8'), readFileSync(fixture('layout'), 'utf8')];

  const { issues } = await wsCall({ type: 'repairs/list_issues' });
  expect(issues.filter((issue) => issue.domain === 'houseplan').map((issue) => issue.translation_key))
    .toContain('plan_upgrade_obsolete_plan_format');
  await expect(planConfig()).rejects.toThrow(/coordinate_recovery_required/);

  await page.goto('/config/repairs');
  // the row is the button; its text lies under it
  await page.locator('ha-list-item-button, ha-md-list-item, ha-list-item').filter({ hasText: 'Unsupported saved plan format' }).first().click({ timeout: 30_000 });
  await expect(page.getByText(/Temporarily install House Plan v2\.2\.0/).first()).toBeVisible();
  await evidence(testInfo, page, 'old-plan-repairs', { view: 'page' });

  await page.goto('/houseplan');
  await expect(page.locator('houseplan-panel')).toBeVisible({ timeout: 60_000 });
  await evidence(testInfo, page, 'old-plan-panel', { view: 'page' });
  expect(names.map(storedFile)).toEqual(kept);
});
