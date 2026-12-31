/**
 * From one place to another with something before it (houseplan-card#2052): the
 * steps of the one-time sweep, shared with the lasting checks it left behind.
 * A step is a hand on the real page; the camera is read off the picture.
 */
import { expect } from '@playwright/test';
import { FLAT, flatDocuments, installFlat } from './actions-flat.mjs';
import { card } from './ha-page.mjs';
import { headerActionTarget } from './header-actions.mjs';
import { planConfig, planLayout, restorePlan } from './ha-ws.mjs';
import { HP, hp } from './hooks.mjs';
import { UNITS_PER_CM } from './house-journey.mjs';
import { currentSpace } from './plan.mjs';
import { onScreen, painted } from './scene-3d.mjs';

export const LOFT = 'loft';
export const WIDE = { width: 1600, height: 900 }, SMALLER = { width: 1360, height: 720 }, UPRIGHT = { width: 800, height: 1280 }, LYING = { width: 1280, height: 800 };
/** Corners of the outer walls, cm. The loft is tall, narrow and far from the flat: a camera left over from there shows nothing of it. */
const FLOORS = { [FLAT]: { room: 'living', marks: [[0, 0], [700, 0], [700, 560], [0, 560]] }, [LOFT]: { room: 'attic', marks: [[2000, 1000], [2300, 1000], [2300, 1900], [2000, 1900]] } };
const u = (cm) => cm / 240;

/** The second floor: one room of four walls. */
function loft(flat) {
  const [x1, y1, x2, y2] = [2000, 1000, 2300, 1900], names = ['a', 'b', 'c', 'd'], at = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]], cm = 15;
  const wall = (i) => ({ a: at[i].map(u), b: at[(i + 1) % 4].map(u), cm });
  const key = (i) => { const [a, b] = [at[i], at[(i + 1) % 4]]; return `${u((a[0] + b[0]) / 2).toFixed(6)},${u((a[1] + b[1]) / 2).toFixed(6)}@${(a[0] === b[0] ? Math.round(Math.PI / 2 * 1800) / 1800 : 0).toFixed(4)}`; };
  return { ...flat, id: LOFT, title: 'Loft', rooms: [{ id: 'attic', name: 'Attic', area: null, poly: at.map((p) => p.map(u)), wall_ids: names.map((n) => `loft-${n}`) }],
    wall_segments: names.map((n, i) => ({ id: `loft-${n}`, ...wall(i) })), walls: names.map((n, i) => ({ ...wall(i), key: key(i) })), partitions: [],
    plan_graph: { version: 1, nodes: at.map(([x, y], i) => ({ id: `loft-n${i}`, p: ['l', String(x), String(y)] })),
      edges: names.map((n, i) => ({ id: `loft-${n}`, from: `loft-n${i}`, to: `loft-n${(i + 1) % 4}`, kind: 'wall', cm })),
      rooms: [{ room: 'attic', edges: names.map((n) => ({ kind: 'wall', id: `loft-${n}`, reverse: false })) }], dependencies: [] },
    openings: [], wall_columns: [], roof_windows: [], stairs: [], decor: [], led_strips: [] };
}
export async function installTwoFloors({ volume = false } = {}) {
  await installFlat({ volume });
  const [{ config }, { layout }] = await Promise.all([planConfig(), planLayout()]);
  const flat = config.spaces.find((space) => space.id === FLAT);
  await restorePlan({ config: { ...config, spaces: [flat, loft(flat)] }, layout });
}

export class Walk {
  constructor(page) { this.page = page; this.notes = []; }
  get host() { return card(this.page); }
  async box() { return this.host.locator('.stage').first().boundingBox(); }

  // --- what is on the screen ---

  /** Mode, floor and projection, and whether anything is still on its way. */
  state() {
    return this.host.evaluate((c) => {
      const root = c.shadowRoot, canvas = root.querySelector('canvas[data-hp-plan-3d]');
      return { mode: root.querySelector('[data-hp="paint-panel"]') ? 'paint' : root.querySelector('[data-hp-mode]')?.dataset.hpMode, space: c._space, volume: !!canvas,
        busy: !root.querySelector('[data-hp-state="ready"]') || !!c._modeTransitionBusy || !!c._cameraTransition?.active || !!c._floorPreparation?.pending || !!canvas && !canvas.hasAttribute('data-hp-plan-3d-ready') };
    });
  }
  /** Marks of the floor on the screen: of a blank one, points of the drawing itself. */
  async look() {
    const { space, volume } = await this.state(), floor = FLOORS[space];
    const box = await this.box();
    let marks;
    if (volume) marks = await Promise.all((floor?.marks ?? [[0, 0], [100, 0], [100, 100], [0, 100]]).map((at) => onScreen(this.host, at)));
    else marks = await this.host.evaluate((c, [points, room, stage]) => {
      const element = (room && c.shadowRoot.querySelector(room)) || c.shadowRoot.querySelector(stage), m = element.getScreenCTM();
      return points.map(([x, y]) => { const p = new DOMPoint(x, y).matrixTransform(m); return { x: p.x, y: p.y }; });
    }, [(floor?.marks ?? [[0, 0], [100, 0], [100, 100], [0, 100]]).map((p) => p.map((v) => v * UNITS_PER_CM)), floor && hp('room', { id: floor.room }), hp('stage')]);
    return { space, volume, box, marks, known: !!floor };
  }
  /** The page rests in `wanted` and the picture no longer changes. */
  async rest(wanted = {}, timeout = 45_000) {
    let last, calm = 0, state;
    await expect.poll(async () => {
      state = await this.state().catch(() => null);
      if (!state || state.busy || Object.entries(wanted).some(([key, value]) => state[key] !== value)) { calm = 0; return { ...wanted, now: state }; }
      const now = await this.look().then((v) => JSON.stringify(v.marks.map((p) => [Math.round(p.x * 5), Math.round(p.y * 5)])), () => null);
      calm = now && now === last ? calm + 1 : 0; last = now;
      return calm >= 3;
    }, { message: `the plan rests ${JSON.stringify(wanted)}`, intervals: [120], timeout }).toBe(true);
    if (state.volume) await painted(this.host);
    return this.look();
  }

  // --- what a hand does ---

  async press(selector) { await (await headerActionTarget(this.host, selector)).click(); }
  async moveBy(from, dx, dy, button = 'left') {
    await this.page.mouse.move(from.x, from.y, { steps: 3 });
    await this.page.mouse.down({ button });
    for (let i = 1; i <= 8; i++) await this.page.mouse.move(from.x + dx * i / 8, from.y + dy * i / 8);
    await this.page.waitForTimeout(150);
    await this.page.mouse.up({ button });
  }
  /** Where nothing lies under the pointer and a press belongs to the camera. */
  async aside() {
    const now = await this.look(), b = now.box, inside = (p) => p.x > b.x + 30 && p.y > b.y + 30 && p.x < b.x + b.width - 30 && p.y < b.y + b.height - 100;
    const free = { [FLAT]: [[450, 500], [500, 450], [230, 540], [620, 320]], [LOFT]: [[1900, 1500], [2400, 1500], [1950, 1200]] }[now.space] ?? [];
    return free.map((at) => place(now, at)).find(inside) ?? { x: b.x + 50, y: b.y + b.height * 0.8 };
  }
  /** «Fit all» by its button, or by a double click where the header has none. */
  async fit() {
    const button = this.host.locator(hp('zoom-fit')).first();
    if (await button.isVisible()) await button.click();
    else { const p = await this.aside(); await this.page.mouse.move(p.x, p.y, { steps: 2 }); await this.page.mouse.dblclick(p.x, p.y); }
    await this.page.waitForTimeout(600);
    return this.rest();
  }
  async wheel(notches) {
    const b = await this.box();
    await this.page.mouse.move(b.x + b.width * 0.45, b.y + b.height * 0.45, { steps: 2 });
    for (let i = 0; i < notches; i++) await this.page.mouse.wheel(0, -100);
    await this.page.waitForTimeout(400);
  }
  async orbit() { await this.moveBy(await this.aside(), 170, -30); await this.page.waitForTimeout(300); }
  /** The scale and the place of the plan by hand: in 3D that makes the camera free. */
  async change(from) {
    if (from === 'free' || from === 'paint') { await this.wheel(2); await this.moveBy(await this.aside(), 60, -40, 'right'); }
    else {
      await this.wheel(3);
      // towards the middle: a release outside the card is another matter
      const at = await this.aside(), b = await this.box();
      await this.moveBy(at, at.x < b.x + b.width / 2 ? 110 : -110, -60);
    }
    await this.page.waitForTimeout(200);
  }
  floor(space) {
    return this.host.evaluate((c) => !!c._kiosk).then(async (kiosk) => {
      if (kiosk) {
        const button = this.host.locator(`${hp('kiosk-spaces')} [data-space="${space}"]`);
        const b = await this.box();
        if (!await button.evaluate((el) => !el.closest('nav').inert && getComputedStyle(el.closest('nav')).opacity === '1').catch(() => false)) await this.page.mouse.click(b.x + b.width - 40, b.y + b.height - 30);
        await button.click();
        return;
      }
      const select = this.host.locator(hp('space-select')).first();
      if (await select.isVisible()) {
        const trigger = select.locator(hp('select-trigger')).first();
        await trigger.click();
        await this.page.locator(`${hp('select-menu')}[id="${await trigger.getAttribute('aria-controls')}"]`).locator(hp('select-option', { id: space })).first().click();
      } else await this.host.locator(hp('space-tab', { space })).first().click();
    });
  }
  /** A new floor through its dialog. */
  async create(title) {
    await this.press(HP.spaceAdd);
    const dialog = this.host.locator(HP.dialog('space')).first();
    await dialog.locator('input[data-field$="-title"]').first().fill(title);
    await dialog.locator(HP.dialogConfirm).first().click();
    await dialog.waitFor({ state: 'detached', timeout: 20_000 });
  }
  tab(editor) { return this.press(`[data-hp="mode-tab"][data-mode="${editor}"]`); }

  /** Legacy versions close Paint with its tab when there is no editor close button. */
  async leave() {
    const { mode } = await this.state();
    if (mode === 'paint' && !await this.host.locator(HP.editorClose).count()) return this.tab('paint');
    return this.press(HP.editorClose);
  }

  // --- whether the picture is the right one ---

  /** The whole floor is on the screen, takes its room, and «Fit all» changes nothing. */
  async whole({ pressFit = true } = {}) {
    const now = await this.look(), faults = [];
    if (now.known) {
      const { box, marks } = now, xs = marks.map((p) => p.x), ys = marks.map((p) => p.y);
      const cut = Math.round(Math.max(box.x - Math.min(...xs), box.y - Math.min(...ys), Math.max(...xs) - box.x - box.width, Math.max(...ys) - box.y - box.height));
      if (cut > 1) faults.push(`cut by ${cut} px`);
      const share = Math.max((Math.max(...xs) - Math.min(...xs)) / box.width, (Math.max(...ys) - Math.min(...ys)) / box.height);
      if (share < (now.volume ? 0.45 : 0.7)) faults.push(`takes ${Math.round(share * 100)} % of the room`);
    }
    if (!now.known) { // a blank floor has nothing to measure: its view against its own frame
      const [zoom, off] = await this.host.evaluate((c) => { const v = c._view, f = c._baseVb(); return [c._zoom, Math.hypot(v.x + v.w / 2 - f[0] - f[2] / 2, v.y + v.h / 2 - f[1] - f[3] / 2) / v.w]; });
      if (off > 0.01 || zoom < 0.8 || zoom > 1.7) faults.push(`a blank floor is shown at ${Math.round(zoom * 100)} %, ${Math.round(off * 100)} % of the width aside`);
    } else if (pressFit) {
      const fitted = await this.fit(), off = apart(now, fitted);
      if (off > 3) faults.push(`«Fit all» moves it by ${Math.round(off)} px, scale ${ratio(now, fitted)} of the fitted`);
    }
    return faults;
  }
}
const size = (v) => Math.hypot(v.marks[0].x - v.marks[2].x, v.marks[0].y - v.marks[2].y);
export const ratio = (a, b) => Math.round(size(a) / size(b) * 1000) / 1000;
/** Pixels between the same marks of two pictures, whatever the place of the stage on the page. */
export const apart = (a, b) => Math.max(...a.marks.map((p, i) => Math.hypot(p.x - b.marks[i].x, p.y - b.marks[i].y)));
/** The same scale, and the same point of the plan in the middle of the stage. */
export function kept(a, b) {
  const middle = (v) => { const m = { x: v.box.x + v.box.width / 2, y: v.box.y + v.box.height / 2 }; return v.marks.map((p) => ({ x: p.x - m.x, y: p.y - m.y })); };
  const [p, q] = [middle(a), middle(b)];
  return { ratio: ratio(b, a), off: Math.round(Math.max(...p.map((v, i) => Math.hypot(v.x - q[i].x, v.y - q[i].y))) * 10) / 10 };
}
/** Floor ↔ screen through the four marks: a flat plan and a 3D one alike. */
function homography(from, to) {
  const m = from.flatMap(([x, y], i) => [[x, y, 1, 0, 0, 0, -x * to[i][0], -y * to[i][0], to[i][0]], [0, 0, 0, x, y, 1, -x * to[i][1], -y * to[i][1], to[i][1]]]);
  for (let c = 0; c < 8; c++) {
    const best = m.slice(c).reduce((b, row, i) => (Math.abs(row[c]) > Math.abs(m[b][c]) ? c + i : b), c);
    [m[c], m[best]] = [m[best], m[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k]; }
  }
  const h = m.map((row, i) => row[8] / row[i]);
  return ([x, y]) => { const w = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
}
const floorMarks = (v) => FLOORS[v.space].marks;
export function place(v, at) { const [x, y] = homography(floorMarks(v), v.marks.map((p) => [p.x, p.y]))(at); return { x, y }; }
/** The point of the plan in the middle of the stage, cm, and the physical scale there: screen pixels of the least foreshortened centimetre. */
export function centre(v) {
  const back = homography(v.marks.map((p) => [p.x, p.y]), floorMarks(v)), at = back([v.box.x + v.box.width / 2, v.box.y + v.box.height / 2]);
  const o = place(v, at), scale = Math.max(...Array.from({ length: 36 }, (_, i) => { const p = place(v, [at[0] + Math.cos(i * Math.PI / 36), at[1] + Math.sin(i * Math.PI / 36)]); return Math.hypot(p.x - o.x, p.y - o.y); }));
  return { at: at.map((n) => Math.round(n)), scale: Math.round(scale * 1000) / 1000 };
}
/** A 3D picture is as tall as its window: the same camera in another window is the same picture to scale. */
export function resized(v, box) {
  const k = box.height / v.box.height, [x, y] = [v.box.x + v.box.width / 2, v.box.y + v.box.height / 2];
  return { ...v, box, marks: v.marks.map((p) => ({ x: box.x + box.width / 2 + (p.x - x) * k, y: box.y + box.height / 2 + (p.y - y) * k })) };
}
export { FLAT, flatDocuments };
