// houseplan-card#2152: real HA, native input and a real Chromium process restart.
import { chromium } from '@playwright/test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HA_URL, USERS } from '../../scripts/users.mjs';
import { expect, test } from '../lib/actions.mjs';
import { FLAT } from '../lib/actions-flat.mjs';
import { installedRecord } from '../lib/contract.mjs';
import { expectPlanDrawn } from '../lib/ha-page.mjs';
import { coordinateWriteFields, planConfig, wsCall } from '../lib/ha-ws.mjs';
import { screenDefaults } from '../lib/profile-fixtures.mjs';
import { painted } from '../lib/scene-3d.mjs';

const savedTag = installedRecord()?.installed;
test.skip(/^v(?:[01]\.|2\.[012]\.|2\.3\.0-beta\.[1-7]$)/.test(savedTag ?? ''),
  'Published releases through 2.3.0-beta.7 do not persist all camera placements.');

async function provision(mode) {
  const snapshot = await planConfig();
  const config = structuredClone(snapshot.config);
  config.settings.default_floor = FLAT;
  const old = config.settings.external_screens ?? {next_id: 1, screens: []};
  const id = old.next_id;
  const screens = [id, id + 1].map(profile => ({
    ...screenDefaults(profile, 3), space: FLAT, lock_camera: false, reduced_shadows: false,
    default_view: {...screenDefaults(profile, 3).default_view, view: mode, zoom: 1.35,
      rotation: 90, summary: 'hide'},
  }));
  config.settings.external_screens = {version: 3, next_id: id + 2, screens: [...old.screens, ...screens]};
  await wsCall({type: 'houseplan/config/set', expected_rev: snapshot.rev, config, ...coordinateWriteFields(snapshot)});
  const route = 'e2e-viewport-2152';
  const dashboard = await wsCall({type: 'lovelace/dashboards/create', url_path: route, title: 'Viewport persistence',
    mode: 'storage', show_in_sidebar: false, require_admin: false});
  await wsCall({type: 'lovelace/config/save', url_path: route, config: {views: [
    {title: 'Plan', path: 'plan', type: 'masonry', cards: [0, 1].map(() => ({
      type: 'custom:houseplan-card', floor: FLAT, view: mode,
    }))},
  ]}});
  return {dashboard, id, routes: {main: '/houseplan', card: '/'+route+'/plan',
    screen: '/houseplan?hpprofile='+id, 'second-screen': '/houseplan?hpprofile='+(id+1)}};
}

async function start(profile, role = 'admin') {
  const auth = JSON.parse(await readFile(USERS[role].storageState, 'utf8'));
  const tokens = auth.origins.find(({origin}) => origin === HA_URL)?.localStorage.find(({name}) => name === 'hassTokens');
  expect(tokens).toBeTruthy();
  const context = await chromium.launchPersistentContext(profile, {
    baseURL: HA_URL, headless: true, viewport: {width: 1330, height: 900},
    reducedMotion: 'reduce', args: ['--enable-unsafe-swiftshader'],
  });
  await context.addInitScript(({origin, entry}) => {
    if (location.origin === origin && !localStorage.getItem(entry.name)) localStorage.setItem(entry.name, entry.value);
  }, {origin: HA_URL, entry: tokens});
  return context;
}

function host(page,index=0) { return page.locator('houseplan-card').nth(index); }

async function capture(card) {
  return card.evaluate(element => {
    const view = element._view ?? element._cameraView(element._baseVb());
    const pose = element._plan3dHost?.freeCameraPose;
    const paintedCamera = element._plan3dHost?.viewport.painted?.camera;
    const state = {space: element._space, mode: element._renderProjection, rotation: element._rotation,
      profile: element._externalScreen.profile ?? null, free: !!pose,
      crop: [element._zoom, view.x + view.w/2, view.y + view.h/2]};
    if (pose && paintedCamera) state.pose = [...pose.position, ...pose.focus, pose.yaw, pose.elevation,
      ...paintedCamera.quaternion.toArray(), ...paintedCamera.projectionMatrix.elements];
    return state;
  });
}

async function ready(page, mode, index = 0) {
  const card = host(page,index);
  if (mode === 'iso') {
    await expect(card).toBeVisible({timeout:60_000});
    await painted(card);
  } else {
    await expectPlanDrawn(page,card);
    await expect(card.locator('[data-hp="stage"]')).toHaveAttribute('data-projection',mode);
  }
  return card;
}

function assertView(actual, expected, message) {
  for (const key of ['space','mode','rotation','profile','free'])
    expect(actual[key], message+' '+key).toBe(expected[key]);
  const a = actual.free ? actual.pose : actual.crop;
  const b = actual.free ? expected.pose : expected.crop;
  expect(a, message).toHaveLength(b.length);
  for (const [index,value] of a.entries())
    expect(Math.abs(value-b[index]), message+' coordinate '+index).toBeLessThan(expected.free ? .05 : .25);
}

async function gestures(page, card, mode, index) {
  const stage = card.locator('.stage');
  await stage.scrollIntoViewIfNeeded();
  const rect = await stage.boundingBox();
  const x = rect.x + rect.width * .4, y = rect.y + rect.height * .45;
  await page.mouse.move(x, y);
  if (mode === 'iso') {
    await page.mouse.down();
    await page.mouse.move(x+55+17*index, y-28, {steps: 12});
    await page.waitForTimeout(140);
    await page.mouse.up();
    await page.mouse.move(x+34,y+33);
    await page.mouse.down({button:'right'});
    await page.mouse.move(x+49+16*index,y+45,{steps:10});
    await page.mouse.up({button:'right'});
    await page.mouse.wheel(0,-120);
    await painted(card);
  } else {
    await page.mouse.wheel(0,-130-36*index);
    await expect.poll(async () => card.evaluate(element => !element._cameraTransition.active)).toBe(true);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x+42+17*index,y-25,{steps:10});
    await page.mouse.up();
  }
}

for (const mode of ['flat','iso']) {
  test(`viewport persistence #2152 · ${mode}`, async ({plan}, info) => {
    test.setTimeout(300_000);
    await plan.prepare({volume: mode === 'iso'});
    const {dashboard, id, routes} = await provision(mode);
    const directory = await mkdtemp(join(tmpdir(),'hp-2152-chromium-'));
    const cleanDirectory = await mkdtemp(join(tmpdir(),'hp-2152-clean-chromium-'));
    const outcomes = [];
    let context;
    try {
      const expected = new Map(), initial = new Map();
      const navigate = async (target, index = 0) => {
        const page = await context.newPage();
        await page.goto(routes[target]);
        return {page, card: await ready(page,mode,index)};
      };
      context = await start(directory);
      for (const [target,index,effect] of [['main',0,1],['card',0,2],['card',1,3],['screen',0,4],['second-screen',0,5]]) {
        const key = target+'-'+index;
        const {page,card} = await navigate(target,index);
        await expect.poll(async () => (await capture(card)).profile).toBe(target === 'screen' ? id : target === 'second-screen' ? id+1 : null);
        const first = await capture(card);
        initial.set(key,first);
        await gestures(page, card, mode,effect);
        const changed = await capture(card);
        if (mode === 'iso') {
          expect(changed.free, key+' uses the free camera').toBe(true);
          expect(changed.pose?.every(Number.isFinite), key+' painted free pose').toBe(true);
        } else {
          expect(Math.abs(changed.crop[0]-first.crop[0]), key+' zoom changed').toBeGreaterThan(.1);
          expect(Math.hypot(changed.crop[1]-first.crop[1],changed.crop[2]-first.crop[2]),key+' centre changed').toBeGreaterThan(1);
        }
        expected.set(key,changed);
        await page.reload();
        assertView(await capture(await ready(page,mode,index)), changed, key+' reload');
        outcomes.push({key,event:'reload',camera:changed});
        await page.close();
      }
      await context.close();
      context = await start(directory);
      for (const [target,index] of [['main',0],['card',0],['card',1],['screen',0],['second-screen',0]]) {
        const key = target+'-'+index;
        const {page,card} = await navigate(target,index);
        assertView(await capture(card), expected.get(key), key+' Chromium restart');
        outcomes.push({key,event:'Chromium restart',camera:await capture(card)});
        if (target === 'screen') {
          const box = await card.locator('.stage').boundingBox();
          await page.mouse.dblclick(box.x + 45, box.y + 45);
          await expect.poll(async () => {
            try { assertView(await capture(card),initial.get(key),key+' profile defaults'); return true; }
            catch { return false; }
          },{timeout:15_000}).toBe(true);
          await page.reload();
          assertView(await capture(await ready(page,mode)),initial.get(key),key+' reload after reset');
        }
        await page.close();
      }
      await context.close();
      context = await start(cleanDirectory, 'viewer');
      const clean = await navigate('screen');
      assertView(await capture(clean.card),initial.get('screen-0'),'fresh browser profile and HA user');
      await clean.page.close();
    } finally {
      await info.attach('camera-2152.json',{body:JSON.stringify(outcomes,null,2),contentType:'application/json'});
      await context?.close();
      await rm(directory,{force:true,recursive:true});
      await rm(cleanDirectory,{force:true,recursive:true});
      await wsCall({type:'lovelace/dashboards/delete',dashboard_id:dashboard.id});
    }
  });
}
