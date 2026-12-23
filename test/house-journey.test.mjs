import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cm, facts, identities, wallKey } from '../tests/lib/house-journey.mjs';

const at = (x, y) => [x / 240, y / 240];
const plan = () => ({
  config: {
    model_version: 11, settings: { theme: 'a' },
    spaces: [
      { id: 'j', title: 'J', settings: { fill: 1 },
        rooms: [{ id: 'r1', name: 'Living', poly: [at(-200, 0), at(150, 0), at(150, 300), at(-200, 300)] }],
        wall_segments: [{ id: 'w1', a: at(150, 0), b: at(150, 300), cm: 15 }], partitions: [],
        openings: [{ id: 'o1', type: 'door', x: 150 / 240, y: 210 / 240, angle: -90, length: 90 / 240 }],
        decor: [{ id: 'd1', kind: 'furniture', symbol: 'sofa', x: -150 / 240, y: 105 / 240, w: 180 / 240, h: 90 / 240 }] },
      { id: 'other', rooms: [] },
    ],
    markers: [{ id: 'm1', name: 'Lamp', binding: 'virtual', space: 'j', room_id: 'r1' }, { id: 'm2', name: 'Else', space: 'other' }],
  },
  layout: { m1: { s: 'j', x: 70 / 240, y: 60 / 240 }, m2: { s: 'other', x: 0.1, y: 0.1 } },
});

test('the stored plan is read in centimetres', () => {
  const result = facts(plan(), 'j');
  assert.deepEqual(result.walls, { '150,0 – 150,300': 15 });
  assert.deepEqual(result.openings, { door: { x: 150, y: 210, length: 90, angle: 90 } });
  assert.deepEqual(result.furniture, [{ symbol: 'sofa', x: -60, y: 150, w: 180, h: 90, angle: 0 }]);
  assert.deepEqual(result.devices, [{ name: 'Lamp', binding: 'virtual', room: 'Living', x: 70, y: 60 }]);
  assert.equal(cm(-0), 0);
  assert.equal(wallKey([150, 300], [150, 0]), wallKey([150, 0], [150, 300]));
});

test('direction and starting corner do not matter, a centimetre does', () => {
  const same = plan();
  same.config.spaces[0].rooms[0].poly = [...same.config.spaces[0].rooms[0].poly.slice(2), ...same.config.spaces[0].rooms[0].poly.slice(0, 2)].reverse();
  Object.assign(same.config.spaces[0].wall_segments[0], { a: at(150, 300), b: at(150, 0) });
  assert.deepEqual(facts(same, 'j'), facts(plan(), 'j'));
  for (const change of [
    (p) => { p.config.spaces[0].rooms[0].poly[1] = at(151, 0); },
    (p) => { p.config.spaces[0].wall_segments[0].cm = 16; },
    (p) => { p.config.spaces[0].openings[0].y = 211 / 240; },
    (p) => { p.config.spaces[0].decor[0].angle = 1; },
    (p) => { p.layout.m1.x = 71 / 240; },
  ]) { const p = plan(); change(p); assert.notDeepEqual(facts(p, 'j'), facts(plan(), 'j')); }
});

test('a change outside the step is seen: another space, its device, settings', () => {
  for (const change of [
    (p) => { p.config.spaces[1].title = 'renamed'; },
    (p) => { p.config.spaces[0].settings.fill = 2; },
    (p) => { p.config.settings.theme = 'b'; },
    (p) => { p.config.markers[1].name = 'x'; },
    (p) => { p.layout.m2.x = 0.2; },
  ]) { const p = plan(); change(p); assert.notDeepEqual(facts(p, 'j').other, facts(plan(), 'j').other); }
});

test('identities name every object of the space only', () => {
  assert.deepEqual(identities(plan(), 'j'), ['rooms r1', 'wall_segments w1', 'openings o1', 'decor d1', 'markers m1']);
});
