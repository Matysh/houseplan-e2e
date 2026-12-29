/**
 * The one-time sweep of the camera (houseplan-card#2052): every combination of
 * tests/actions/camera-sweep.mjs on a real Home Assistant. Nothing stops it: a
 * wrong camera is written down with its picture, and the run goes on.
 *
 *   npx playwright test --config=playwright.sweep.config.mjs
 *
 * SWEEP_OUT is the folder of results: a .json and the frames of every combination.
 * SWEEP_PART=1/3 takes every third one: several Home Assistants share the run.
 */
import { test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { COMBINATIONS } from '../actions/camera-sweep.mjs';
import { apart, centre, FLAT, installTwoFloors, kept, LOFT, LYING, ratio, resized, SMALLER, UPRIGHT, Walk, WIDE } from '../lib/camera-sweep.mjs';
import { planConfig, restorePlan, planLayout } from '../lib/ha-ws.mjs';
import { HP, hp } from '../lib/hooks.mjs';

const OUT = resolve(process.env.SWEEP_OUT || 'sweep-out');
mkdirSync(OUT, { recursive: true });
const EDITORS = ['plan', 'decor', 'devices', 'paint'];
const ADDRESS = { card: '/house-plan/plan', kiosk: '/houseplan/kiosk' };

const [part, parts] = (process.env.SWEEP_PART || '1/1').split('/').map(Number);
for (const row of COMBINATIONS.filter((c) => c.end).filter((_, i) => i % parts === part - 1)) {
  test(row.id, async ({ page: first, browser }, info) => {
    const { from, to, before, end } = row, volume = from === 'exact' || from === 'free', editor = EDITORS.includes(from);
    const name = row.id.replace(/ > /g, '--'), result = { ...row, faults: [], notes: [] }, started = Date.now();
    const pages = [];
    let page = first;
    const shot = async (step) => page.screenshot({ path: resolve(OUT, `${name}--${step}.jpg`), type: 'jpeg', quality: 60 }).catch(() => {});
    try {
      page.setDefaultTimeout(40_000);
      let walk = new Walk(page);
      await page.setViewportSize(before === 'rotated' ? UPRIGHT : WIDE);
      await installTwoFloors({ volume });
      await page.goto(ADDRESS[from] ?? '/houseplan');
      const home = await walk.rest({ space: FLAT, mode: 'view', volume });
      // the place it starts from
      if (from === 'free') await walk.orbit();
      const arrives = editor && before !== 'unfinished';
      if (arrives) await walk.tab(from);
      const here = { mode: editor ? from : 'view', space: FLAT, volume: volume || from === 'paint' };
      let start = await walk.rest(arrives || !editor ? here : {});
      // what was before
      if (before === 'moved') { await walk.change(from); const now = await walk.rest(here); if (apart(now, start) < 20) result.notes.push('the hand did not move the plan'); start = now; }
      if (before === 'resized') { await page.setViewportSize(SMALLER); await page.waitForTimeout(400); start = await walk.rest(here); }
      if (before === 'rotated') { await page.setViewportSize(LYING); await page.waitForTimeout(400); start = await walk.rest(here); }
      if (before === 'unfinished') {
        if (from === 'kiosk') await walk.floor(LOFT); else if (editor) await walk.tab(from); else await walk.press(hp('view-3d'));
        await page.waitForTimeout(60);
      }
      await shot('1');
      // the way itself
      let wanted = {};
      const back = before === 'unfinished' && from === 'kiosk';
      const act = async () => {
        if (to === 'floor') { await walk.floor(back ? FLAT : LOFT); wanted = { space: back ? FLAT : LOFT }; }
        else if (to === 'created') await walk.create('New floor');
        else if (to === 'projection') { await walk.press(hp('view-3d')); wanted = { mode: 'view', volume: before === 'unfinished' ? volume : !volume }; }
        else if (to === 'leave') { await walk.leave(); wanted = { mode: 'view', volume: false }; }
        else if (to.startsWith('editor-')) { const mode = to.slice(7); await walk.tab(mode); wanted = { mode, volume: mode === 'paint' }; }
        else if (to === 'reload') { await page.reload(); }
        else if (to === 'cold') {
          const context = await browser.newContext({ ...info.project.use, storageState: await page.context().storageState(), viewport: page.viewportSize() });
          const address = page.url();
          await page.context().close();
          page = await context.newPage(); pages.push(context); page.setDefaultTimeout(40_000);
          walk = new Walk(page);
          await page.goto(address);
        } else if (to === 'reread') {
          const [{ config }, { layout }] = await Promise.all([planConfig(), planLayout()]);
          const next = structuredClone(config);
          next.spaces.find((s) => s.id === LOFT).title = 'Attic floor';
          await restorePlan({ config: next, layout });
          await page.waitForTimeout(1500);
        }
      };
      const asked = Date.now();
      await act();
      if (Date.now() - asked > 8_000 && to !== 'cold' && to !== 'reload') result.notes.push(`the command was accepted after ${Math.round((Date.now() - asked) / 1000)} s`);
      if (before === 'during') { await page.waitForTimeout(60); await page.setViewportSize(SMALLER); await page.waitForTimeout(400); }
      let now;
      try { now = await walk.rest(wanted, before === 'unfinished' ? 20_000 : 60_000); } catch (error) {
        if (before !== 'unfinished') throw error;
        result.notes.push('the command given during the transition did not work, given again');
        await shot('dropped');
        await walk.rest();
        await act(); now = await walk.rest(wanted);
      }
      if (to === 'created' && [FLAT, LOFT].includes(now.space)) throw new Error(`the created floor is not open: ${now.space}`);
      const state = await walk.state();
      result.reached = `${state.mode} ${state.volume ? '3D' : '2D'} ${[FLAT, LOFT].includes(state.space) ? state.space : 'created'}`;
      await shot('2');
      if (now.known && start.known) result.stages = [home.box, start.box, now.box].map((v) => `${Math.round(v.width)}×${Math.round(v.height)}`), result.places = [centre(home), centre(start), now.space === FLAT ? centre(now) : null];

      const fault = (text) => result.faults.push(text);
      const same = (a, b, what, pixels = 4) => { const k = kept(a, b); result[what] = k; if (k.off > pixels) fault(`${what}: off by ${k.off} px, scale ×${k.ratio}`); };
      /** A flat editor keeps the camera of the flat View and may cut a plan that was whole there: then it is whole again after the editor. */
      const wholeOutside = async () => {
        const { mode } = await walk.state();
        if (!['plan', 'decor', 'devices'].includes(mode) || !now.known) return ['no flat editor to leave'];
        await walk.leave();
        await walk.rest({ mode: 'view' });
        return walk.whole();
      };
      if (end === 'whole' || end === 'pose') {
        const faults = await walk.whole({ pressFit: !(to.startsWith('editor-') && before === 'unfinished') });
        const outside = faults.length && before === 'unfinished' && to.startsWith('editor-') ? await wholeOutside() : faults;
        if (faults.length && !outside.length) result.notes.push(`entered from the flat plan: ${faults.join('; ')}`); else faults.forEach(fault);
      }
      if (end === 'kept') {
        if (now.volume === start.volume) same(now.volume ? resized(start, now.box) : start, now, 'kept', now.volume ? 25 : 4);
        else { // another projection: the way back tells whether the place was carried over
          const [a, b] = [centre(start), centre(now)]; result.across = [a, b];
          const cm = Math.round(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]));
          if (cm > 10 || Math.abs(b.scale / a.scale - 1) > 0.1) fault(`the middle of the screen is another place, ${cm} cm away, scale ×${Math.round(b.scale / a.scale * 100) / 100}`);
          if (to === 'projection') { await walk.press(hp('view-3d')); same(start, await walk.rest({ mode: 'view', volume: start.volume }), 'there and back'); }
          else if (start.volume) { await walk.leave(); same(start, await walk.rest({ mode: 'view', volume: true }), 'there and back'); }
        }
      }
      if (end === 'either') {
        const k = kept(start, now), faults = k.off < 4 ? [] : to === 'leave' ? await walk.whole() : await wholeOutside();
        result.kept = k; faults.forEach((text) => fault(to === 'leave' ? text : `after the editor: ${text}`));
      }
      if (end === 'view') same(start, now, 'view');
      if (end === 'returned') { const k = kept(home, now); result.returned = k; if (k.off > 4) (await walk.whole()).forEach((text) => fault(`${text}; was off by ${k.off} px, scale ×${k.ratio}`)); }
      if (end === 'pose') {
        await (to === 'projection' ? walk.press(hp('view-3d')) : walk.leave());
        const again = await walk.rest({ mode: 'view', volume: true });
        same(before === 'during' ? resized(start, again.box) : start, again, 'pose');
      }
      if (end === 'scale') {
        result.scale = ratio(now, start);
        if (Math.abs(result.scale - 1) > 0.01) fault(`scale ×${result.scale} of the chosen one`);
        const fitted = await walk.fit(), mean = (v) => ({ x: (v.marks[0].x + v.marks[2].x) / 2, y: (v.marks[0].y + v.marks[2].y) / 2 }), [a, b] = [mean(now), mean(fitted)];
        const middle = { x: now.box.x + now.box.width / 2, y: now.box.y + now.box.height / 2 }, k = ratio(now, fitted);
        // the frame has its own middle: a centred plan grows around it
        const off = Math.round(Math.hypot(a.x - middle.x - (b.x - middle.x) * k, a.y - middle.y - (b.y - middle.y) * k));
        if (off > 6) fault(`not centred: off by ${off} px`);
      }
    } catch (error) { result.error = String(error.message).replace(/\u001b\[\d+m/g, '').split('\n').slice(0, 14).join(' | ').slice(0, 900); await shot('error'); }
    result.seconds = Math.round((Date.now() - started) / 1000);
    writeFileSync(resolve(OUT, `${name}.json`), JSON.stringify(result, null, 1));
    console.log(`${result.error ? 'ERROR' : result.faults.length ? 'WRONG' : 'ok'} · ${row.id} · ${result.reached ?? ''} · ${[...result.faults, ...result.notes, result.error ?? ''].join('; ').slice(0, 300)}`);
    for (const context of pages) await context.close();
  });
}
