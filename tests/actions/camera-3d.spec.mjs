// The camera of the 3D view (houseplan-card#1953): eight exact views by the
// buttons, a free one by hand, and the ways between them, the flat plan and
// the editors. Places on the screen come from the painted camera.
import { expect, test } from '../lib/actions.mjs';
import { centre, FLAT, installTwoFloors, kept, SMALLER, Walk, WIDE } from '../lib/camera-sweep.mjs';
import { Camera, known, stageBox } from '../lib/camera.mjs';
import { declares, installedContract } from '../lib/contract.mjs';
import { card, expectPlanDrawn } from '../lib/ha-page.mjs';
import { headerActionTarget } from '../lib/header-actions.mjs';
import { HP, hp } from '../lib/hooks.mjs';
import { enterEditor, leaveEditor } from '../lib/plan.mjs';
import { onScreen, painted, switch3d } from '../lib/scene-3d.mjs';

// a test machine draws 3D in software: a minute is not always enough there
test.describe.configure({ timeout: 150_000 });

/** The corners of the flat on the floor; what stands above them does not matter here. */
const MARKS = [[0, 0], [700, 0], [700, 300], [0, 300], [350, 560]];

class Camera3d {
  constructor(plan) { this.plan = plan; }
  get host() { return this.plan.host; }
  get page() { return this.plan.page; }
  async look() { await painted(this.host); return Promise.all(MARKS.map((at) => onScreen(this.host, at))); }
  async press(name) { await (await headerActionTarget(this.host, hp(name))).click(); await this.page.waitForTimeout(150); return this.look(); }
  async same(before, name, pixels = 2) {
    await expect.poll(async () => Math.max(...(await this.look()).map((p, i) => Math.hypot(p.x - before[i].x, p.y - before[i].y))), { message: name, timeout: 8_000 }).toBeLessThan(pixels);
  }
  async differs(before, name) { expect(Math.max(...(await this.look()).map((p, i) => Math.hypot(p.x - before[i].x, p.y - before[i].y))), name).toBeGreaterThan(20); }
  async fitted(name = 'the whole flat is on the screen') {
    const [marks, box] = [await this.look(), await stageBox(this.host)];
    const out = marks.filter((p) => p.x < box.x - 1 || p.y < box.y - 1 || p.x > box.x + box.width + 1 || p.y > box.y + box.height + 1);
    expect(out, name).toEqual([]);
    const size = (key) => Math.max(...marks.map((p) => p[key])) - Math.min(...marks.map((p) => p[key]));
    expect(Math.max(size('x') / box.width, size('y') / box.height), `${name} and is not tiny`).toBeGreaterThan(0.45);
    return marks;
  }
  /** Pull with a button of the mouse from an empty place beside the house. */
  async pull({ dx, dy }, button = 'left') {
    const box = await stageBox(this.host), from = { x: box.x + 60, y: box.y + box.height - 60 };
    await this.page.mouse.move(from.x, from.y, { steps: 3 });
    await this.page.mouse.down({ button });
    for (let i = 1; i <= 10; i++) await this.page.mouse.move(from.x + dx * i / 10, from.y + dy * i / 10);
    await this.page.waitForTimeout(120); // the hand stops before it lets go: no swing
    await this.page.mouse.up({ button });
    return this.look();
  }
  async wheel(notches) {
    const box = await stageBox(this.host);
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < Math.abs(notches); i++) await this.page.mouse.wheel(0, notches > 0 ? -100 : 100);
    await this.page.waitForTimeout(150);
    return this.look();
  }
}
const width = (marks) => Math.hypot(marks[0].x - marks[1].x, marks[0].y - marks[1].y) + Math.hypot(marks[1].x - marks[2].x, marks[1].y - marks[2].y);

async function open(plan, path) {
  await plan.prepare({ volume: true });
  // the software renderer of a test machine draws a smaller picture in time
  await plan.page.setViewportSize({ width: 1280, height: 800 });
  if (path) { await plan.page.goto(path); plan.host = card(plan.page); await expectPlanDrawn(plan.page, plan.host); } else await plan.open(null, { area: null });
  await painted(plan.host);
  return new Camera3d(plan);
}

test('camera 3d · eight views', async ({ plan }) => {
  test.setTimeout(150_000);
  const camera = await open(plan);
  const stored = await plan.read();
  const first = await camera.fitted();
  for (let i = 1; i <= 8; i++) {
    const before = await camera.look();
    await camera.press('rotate-right');
    await camera.differs(before, `view ${i} is another one`);
    await camera.fitted(`view ${i}: the whole flat is on the screen`);
  }
  await camera.same(first, 'eight turns are a whole turn');
  await camera.press('rotate-left');
  await camera.press('rotate-right');
  await camera.same(first, 'there and back');
  expect(await plan.read(), 'looking stores nothing').toEqual(stored);
});
test('camera 3d · by hand and back to an exact view', async ({ plan }) => {
  // about 80 s on a usual CI machine and over two minutes on a slow one
  test.setTimeout(240_000);
  const camera = await open(plan);
  await camera.press('rotate-right');
  const exact = await camera.press('rotate-right');
  const turned = await camera.pull({ dx: 260, dy: -40 });
  await camera.differs(exact, 'the house turned after the hand');
  const aside = await camera.pull({ dx: 120, dy: -60 }, 'right');
  const middle = (marks) => ({ x: marks.reduce((sum, p) => sum + p.x, 0) / marks.length, y: marks.reduce((sum, p) => sum + p.y, 0) / marks.length });
  expect(middle(aside).x - middle(turned).x, 'the right button moved the house aside').toBeGreaterThan(50);
  expect(middle(aside).y - middle(turned).y, 'and up').toBeLessThan(-20);
  expect(width(await camera.wheel(3)), 'the house is closer').toBeGreaterThan(width(aside) * 1.1);
  const box = await stageBox(plan.host);
  await plan.page.mouse.dblclick(box.x + 40, box.y + 40);
  await plan.page.waitForTimeout(400);
  await camera.fitted('fitted from a free view, the whole flat');
  // whatever the hand did, a button ends in one of the exact views
  const views = [await camera.press('rotate-right'), await camera.press('rotate-right'), await camera.press('rotate-right')];
  await camera.press('rotate-left');
  await camera.pull({ dx: 40, dy: 30 });
  const reached = await camera.press('rotate-right');
  const away = views.map((view) => Math.max(...view.map((p, k) => Math.hypot(p.x - reached[k].x, p.y - reached[k].y))));
  expect(Math.min(...away), 'an exact view is exact').toBeLessThan(2);
});
test('camera 3d · to the flat plan and back', async ({ plan }) => {
  const camera = await open(plan);
  await camera.pull({ dx: 200, dy: -30 });
  const free = await camera.wheel(2);
  await switch3d(plan.host, false);
  await switch3d(plan.host, true);
  await camera.same(free, 'the free view is as it was left');
});
test('camera 3d · opened in 3d, then flat', async ({ plan }) => {
  await open(plan);
  await switch3d(plan.host, false);
  await known({ issue: 'houseplan-card#1956', until: 'v2.2.0-beta.7' }, async () => {
    await new Camera(plan).fitted();
    await switch3d(plan.host, true);
    await switch3d(plan.host, false);
    await new Camera(plan).fitted();
  });
});
test('camera 3d · to an editor and back', async ({ plan }) => {
  const camera = await open(plan);
  await camera.pull({ dx: -180, dy: -20 });
  const free = await camera.wheel(2);
  for (const editor of ['plan', 'devices']) {
    await enterEditor(plan.host, editor);
    await expect(plan.host.locator('canvas[data-hp-plan-3d]')).toHaveCount(0);
    const flat = new Camera(plan);
    await flat.showAll();
    await flat.pan({ dx: 60, dy: 30 }, { at: await flat.pixel([450, 500]) });
    await leaveEditor(plan.host);
    await camera.same(free, `the free view after the ${editor} editor`);
  }
});
test('camera 3d · reload', async ({ plan }) => {
  const camera = await open(plan);
  const exact = await camera.press('rotate-right');
  await plan.page.reload();
  plan.host = card(plan.page);
  await expectPlanDrawn(plan.page, plan.host);
  await painted(plan.host); // the time to load 3D is not a part of the comparison
  await camera.same(exact, 'the exact view after a reload');
  await camera.fitted();
});
test('camera 3d · a click after moving', async ({ plan }) => {
  const camera = await open(plan);
  await camera.pull({ dx: 220, dy: -30 });
  await camera.wheel(2);
  const icon = plan.host.locator(hp('device', { id: 'lamp' })).first();
  const box = await icon.boundingBox();
  await plan.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(plan.host.locator(HP.dialog()).or(plan.page.locator('ha-more-info-dialog')).first(), 'the lamp under the pointer answers').toBeVisible();
});
test('camera 3d · pinch', async ({ plan }) => {
  const camera = await open(plan);
  const before = await camera.look(), box = await stageBox(plan.host);
  const session = await plan.page.context().newCDPSession(plan.page);
  const fingers = (d) => [-1, 1].map((side, id) => ({ x: box.x + box.width / 2 + side * d / 2, y: box.y + box.height / 2, id }));
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(120) });
  for (let i = 1; i <= 8; i++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(120 + 15 * i) });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await session.detach();
  await plan.page.waitForTimeout(200);
  const factor = width(await camera.look()) / width(before);
  expect(factor, 'fingers twice as far apart bring the house about twice as close').toBeGreaterThan(1.5);
  expect(factor).toBeLessThan(3);
});
test('camera 3d · kiosk', async ({ plan }) => {
  const camera = await open(plan, '/houseplan/kiosk/1');
  const start = await camera.fitted();
  await camera.pull({ dx: 200, dy: -20 });
  await camera.differs(start, 'the house turned after the hand');
  await camera.wheel(3);
  const box = await stageBox(plan.host);
  await plan.page.mouse.dblclick(box.x + 40, box.y + box.height - 40);
  await camera.same(start, 'a double click returns the view of the screen');
});

// --- one thing after another: combinations of the sweep (CAMERA-SWEEP.md) that have failed once ---

async function walk(plan, volume) {
  await plan.page.setViewportSize(WIDE);
  await installTwoFloors({ volume });
  await plan.page.goto('/houseplan');
  const steps = new Walk(plan.page);
  await steps.rest({ space: FLAT, mode: 'view', volume });
  return steps;
}
test('camera 3d · the window changes on the way to 3d', async ({ plan }) => {
  const steps = await walk(plan, false);
  await steps.press(hp('view-3d'));
  await plan.page.waitForTimeout(60);
  await plan.page.setViewportSize(SMALLER);
  await steps.rest({ volume: true });
  await known({ issue: 'houseplan-card#2001', until: 'v2.2.1-beta.1', sometimes: true }, async () => { expect(await steps.whole(), 'the whole flat in the new window').toEqual([]); });
});
test('camera 3d · to every editor and back, whole', async ({ plan }) => {
  const steps = await walk(plan, false);
  await steps.press(hp('view-3d'));
  await steps.rest({ volume: true });
  await known({ issue: 'houseplan-card#2008', until: 'v2.2.1-beta.2' }, async () => {
    for (const editor of ['plan', 'decor', 'devices']) {
      await steps.tab(editor);
      await steps.rest({ mode: editor });
      expect(await steps.whole({ pressFit: false }), `the whole flat in the ${editor} editor`).toEqual([]);
      await steps.leave();
      await steps.rest({ mode: 'view', volume: true });
      expect(await steps.whole({ pressFit: false }), `and after the ${editor} editor`).toEqual([]);
    }
    await steps.tab('decor');
    await steps.rest({ mode: 'decor' });
    expect(await steps.whole(), 'and «Fit all» changes nothing').toEqual([]);
  });
});
test('camera 3d · a floor created from 3d', async ({ plan }) => {
  const steps = await walk(plan, true);
  await steps.create('New floor');
  await steps.rest({ mode: 'plan', volume: false });
  await known({ issue: 'houseplan-card#2081', until: 'v2.3.0-beta.3' }, async () => { expect(await steps.whole(), 'the new floor stands in the middle').toEqual([]); });
});

const paints = () => { const contract = installedContract(); return !contract || declares(contract, 'paint-panel'); };
test('camera 3d · paint gives the flat plan back', async ({ plan }) => {
  test.skip(!paints(), 'Paint came with v2.3.0-beta.1');
  const steps = await walk(plan, false), before = await steps.look();
  await steps.tab('paint');
  await steps.rest({ mode: 'paint', volume: true });
  await steps.tab('decor');
  const editor = await steps.rest({ mode: 'decor' });
  // the panel of the editor may take its room: then the whole plan fits what is left
  const faults = kept(before, editor).off < 4 ? [] : await steps.whole();
  await steps.leave();
  await steps.rest({ mode: 'view', volume: false });
  await steps.fit();
  const start = await steps.look();
  await steps.tab('paint');
  await steps.rest({ mode: 'paint', volume: true });
  await steps.leave();
  const back = await steps.rest({ mode: 'view', volume: false });
  await known({ issue: 'houseplan-card#2078', until: 'v2.3.0-beta.3' }, async () => {
    expect(kept(start, back).off, 'the flat plan is where it was').toBeLessThan(4);
    expect(faults, 'and so it is in another editor').toEqual([]);
  });
});
test('camera 3d · from an editor to paint', async ({ plan }) => {
  test.skip(!paints(), 'Paint came with v2.3.0-beta.1');
  const steps = await walk(plan, false);
  await steps.tab('decor');
  await steps.rest({ mode: 'decor' });
  await steps.change('decor');
  const before = centre(await steps.rest({ mode: 'decor' }));
  await steps.tab('paint');
  const now = centre(await steps.rest({ mode: 'paint', volume: true }));
  await known({ issue: 'houseplan-card#2079', until: 'v2.3.0-beta.3' }, async () => {
    expect(Math.hypot(before.at[0] - now.at[0], before.at[1] - now.at[1]), 'the same place in the middle, cm').toBeLessThan(10);
    expect(Math.abs(now.scale / before.scale - 1), 'the same scale').toBeLessThan(0.1);
  });
});
test('camera 3d · a floor created from paint', async ({ plan }) => {
  test.skip(!paints(), 'Paint came with v2.3.0-beta.1');
  const steps = await walk(plan, false);
  await steps.tab('paint');
  await steps.rest({ mode: 'paint', volume: true });
  await steps.create('New floor');
  await known({ issue: 'houseplan-card#2080', until: 'v2.3.0-beta.3' }, async () => {
    await expect(steps.host.locator('[data-hp="paint-panel"]'), 'one editor is open').toHaveCount(0);
    await steps.rest({ mode: 'plan', volume: false });
    expect(await steps.whole(), 'the new floor is whole').toEqual([]);
  });
});
