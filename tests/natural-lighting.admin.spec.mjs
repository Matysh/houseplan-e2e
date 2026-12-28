import { test, expect } from '@playwright/test';
import { HP, hp } from './lib/hooks.mjs';
import { evidence } from './lib/ha-page.mjs';
import { openPlan } from './lib/plan.mjs';
import { planConfig, spaceOf, waitForConfig, wsCall } from './lib/ha-ws.mjs';
import { exportArchive } from './lib/backup.mjs';

const floorId = 'f1';
const settingsOf = config => spaceOf(config, floorId).settings;

test('natural lighting saves a separate ambient preset and preserves it in backups', async ({page}, info) => {
  test.setTimeout(120000);
  const installed = await planConfig();
  test.skip(installed.plan_lighting_api !== 1, 'requires independent space lighting capabilities');
  expect(settingsOf(installed.config).plan_lighting_version).toBe(1);
  const before = structuredClone(installed.config);
  const openSettings = async () => {
    const host = await openPlan(page, {space:floorId});
    await host.locator(hp('space-settings', {id:floorId})).first().click();
    const dialog = host.locator(HP.dialog('space')).first();
    await expect(dialog).toBeVisible();
    await dialog.locator(hp('settings-section', {kind:'space', section:'lighting'})).first().click();
    return dialog;
  };
  const timeout = {message: 'twilight is stored by Home Assistant'};
  try {
    const dialog = await openSettings();
    await dialog.getByText('Constant', {exact:true}).click();
    const ambient = dialog.locator('select[name="space-constant-light-3d"]');
    await expect(ambient).toHaveValue('day');
    await ambient.selectOption('twilight');
    await dialog.getByText('Realistic', {exact:true}).click();
    await expect(ambient).toHaveCount(0);
    await dialog.getByText('Constant', {exact:true}).click();
    await expect(ambient).toHaveValue('twilight');
    await dialog.locator(HP.dialogConfirm).first().click();
    await expect(dialog).toBeHidden();
    const saved = await waitForConfig(c => settingsOf(c).constant_light_3d === 'twilight', timeout);
    const setting = settingsOf(saved);
    expect(setting.time_lighting_3d).toBe(false);
    expect(setting.bg_mode).toBe(settingsOf(before).bg_mode);
    expect(saved.spaces.filter(s=>s.id!==floorId)).toEqual(before.spaces.filter(s=>s.id!==floorId));
    const legacy = structuredClone(saved);
    legacy.settings = {...legacy.settings, bg_mode:'static', sun_ray_origin:'inner'};
    legacy.spaces.find(s=>s.id===floorId).title += ' e2e';
    const fresh = await planConfig();
    await wsCall({type:'houseplan/config/set', expected_rev:fresh.rev, coordinate_api:1, config:legacy});
    await page.reload();
    const reopened = await openSettings();
    await expect(reopened.locator('select[name="space-constant-light-3d"]')).toHaveValue('twilight');
    await evidence(info,page,'constant-ambient-preserved');
    const {document} = await exportArchive();
    expect(settingsOf(document.payload.config)).toMatchObject({
      plan_lighting_version:1, time_lighting_3d:false, constant_light_3d:'twilight', bg_mode:setting.bg_mode,
    });
    expect(document.payload.config.settings).not.toHaveProperty('bg_mode');
    const {document:portable} = await wsCall({type:'houseplan/export/create',kind:'space',space_id:floorId,plan_only:true,card_version:'e2e'});
    expect(settingsOf(portable.payload.config)).toMatchObject({constant_light_3d:'twilight',plan_lighting_version:1});
  } finally {
    const latest = await planConfig();
    await wsCall({type:'houseplan/config/set',expected_rev:latest.rev,config:before,coordinate_api:1,plan_lighting_api:1});
  }
});
