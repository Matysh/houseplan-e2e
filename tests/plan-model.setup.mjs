// The seed plan was saved by House Plan 2.1.3: plan model 11 with a graph,
// still in grid cells. A newer product converts it to centimetres at startup.
// One real edit through the editor, undone at once, brings the stored plan to
// the form this product writes before any journey snapshots it, so a scenario
// can put it back. It is also a check of its own: a plan of an older version
// survives the conversion and the first edit with every room, opening and wall.
import { test as setup, expect } from '@playwright/test';
import { seedVariant } from './lib/ha-ctl.mjs';
import { requireHooks } from './lib/contract.mjs';
import { planConfig, planLayout, restorePlan, snapshotPlan, waitForConfig } from './lib/ha-ws.mjs';
import { action, clickFloor, enterEditor, leaveEditor, openPlan, stage, gridStep, useTool } from './lib/plan.mjs';
import { visiblePlanSegment } from './lib/visible-plan-target.mjs';
import { USERS } from '../scripts/users.mjs';

setup.use({ storageState: USERS.admin.storageState });

const YARD = 'smrwhw9la';
const census = (config) => config.spaces.map((s) => ({
  id: s.id, rooms: s.rooms.map((r) => r.id).sort(), openings: (s.openings || []).length, partitions: (s.partitions || []).length,
}));

setup('the seed plan reaches the current plan model through one undone edit', async ({ page }, testInfo) => {
  setup.skip(seedVariant() !== 'house', 'only the house seed has a plan');
  // a product without the editor hooks has nothing that edits the plan: skipped, not failed
  requireHooks(setup, 'stage@data-grid-step', 'action');
  const before = await planConfig();
  const placed = (await planLayout()).layout;
  expect(before.config.model_version).toBe(11);
  const host = await openPlan(page, { space: YARD });
  await enterEditor(host, 'plan');
  await useTool(host, 'draw');
  const witness = await stage(host).evaluate(visiblePlanSegment, { step: await gridStep(host) });
  await testInfo.attach('native-migration-targets.json', { body: JSON.stringify(witness, null, 2), contentType: 'application/json' });
  const { a, b } = witness;
  const originalCount = before.config.spaces.find(s => s.id === YARD).partitions?.length ?? 0;
  await clickFloor(page, host, a.x, a.y);
  await clickFloor(page, host, b.x, b.y);
  await page.keyboard.press('Escape');
  await waitForConfig(config => (config.spaces.find(s => s.id === YARD).partitions?.length ?? 0) === originalCount + 1,
    { message: 'visible native migration segment is committed by HA' });
  const committed = await planConfig();
  expect(committed.rev).toBeGreaterThan(before.rev);
  const undo = action(host, 'geometry-undo'); await expect(undo).toBeEnabled(); await undo.click();
  await waitForConfig(config => (config.spaces.find(s => s.id === YARD).partitions?.length ?? 0) === originalCount,
    { message: 'native Undo is accepted by HA' });
  const undone = await planConfig();
  expect(undone.rev).toBeGreaterThan(committed.rev);
  await leaveEditor(host);
  const after = await planConfig();
  expect(after.config.model_version).toBeGreaterThanOrEqual(before.config.model_version);
  expect(census(after.config)).toEqual(census(before.config));

  // Positions of the older version are stored with its own last digit; the
  // first write rounds them the way this product does. Make that write here:
  // the journeys compare the pair before and after an edit exactly.
  await restorePlan(await snapshotPlan());
  const rounded = (await planLayout()).layout;
  expect(Object.keys(rounded).sort()).toEqual(Object.keys(placed).sort());
  for (const [id, at] of Object.entries(placed)) {
    expect(rounded[id].s).toBe(at.s);
    expect(Math.hypot(rounded[id].x - at.x, rounded[id].y - at.y), id).toBeLessThan(1e-9);
  }
});
