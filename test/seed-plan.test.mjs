// The seed house must open in every House Plan the suites start from: 2.1.3
// (upgrade), the latest release and dev. That is plan model 11 with a graph on
// every floor, still in grid cells. The older document is only an import and
// refusal fixture (houseplan-card#1975).
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gridJsonPlan, oldJsonPlan } from '../tests/lib/backup-fixtures.mjs';
import { refusesPregraphPlans } from '../tests/lib/contract.mjs';

const stored = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

test('the seed plan is model 11 with a graph on every floor, in grid cells', () => {
  const { config } = stored('seed/.storage/houseplan.config').data;
  assert.equal(config.model_version, 11);
  assert.deepEqual(config.spaces.map((space) => [space.id, space.plan_graph?.version, space.coordinate_version, space.cell_cm]),
    [['f1', 1, undefined, 5], ['f2', 1, undefined, 5], ['smrwhw9la', 1, undefined, 28.2885]]);
  assert.deepEqual(Object.keys(stored('seed/.storage/houseplan.layout').data).sort(), ['layout', 'rev']);
});

test('the seed is the same house as the document it was made from', () => {
  const now = stored('seed/.storage/houseplan.config').data.config;
  const old = stored('fixtures/backups/model5-store-config.json').data.config;
  const census = (config) => config.spaces.map((space) => [space.id, space.rooms.map((room) => room.id),
    (space.openings ?? []).map((opening) => opening.id), (space.decor ?? []).map((shape) => shape.id)]);
  assert.deepEqual(census(now), census(old));
  assert.deepEqual(now.markers, old.markers);
  const at = (path) => Object.entries(stored(path).data.layout).sort(([a], [b]) => (a < b ? -1 : 1));
  const [left, right] = [at('seed/.storage/houseplan.layout'), at('fixtures/backups/model5-store-layout.json')];
  assert.equal(left.length, right.length);
  left.forEach(([id, pos], i) => {
    assert.deepEqual([id, pos.s], [right[i][0], right[i][1].s]);
    assert.ok(Math.hypot(pos.x - right[i][1].x, pos.y - right[i][1].y) < 1e-9, id);
  });
});

test('import fixtures: 1.62 has no graph, 2.1.3 has one on every floor', () => {
  const old = oldJsonPlan().document, grid = gridJsonPlan().document;
  assert.equal(old.model_version, 5);
  assert.ok(old.payload.config.spaces.every((space) => !space.plan_graph));
  assert.equal(grid.model_version, 11);
  assert.ok(grid.payload.config.spaces.every((space) => space.plan_graph));
});

test('the refusal of plans without a graph is read from the installed product', () => {
  const run = mkdtempSync(join(tmpdir(), 'hp-e2e-'));
  const product = join(run, 'custom_components/houseplan');
  assert.equal(refusesPregraphPlans(run), true, 'unknown product: the newest');
  mkdirSync(product, { recursive: true });
  writeFileSync(join(product, 'strings.json'), JSON.stringify({ issues: { broken_plan: {} } }));
  assert.equal(refusesPregraphPlans(run), false);
  writeFileSync(join(product, 'strings.json'), JSON.stringify({ issues: { plan_upgrade_obsolete_plan_format: {} } }));
  assert.equal(refusesPregraphPlans(run), true);
});
