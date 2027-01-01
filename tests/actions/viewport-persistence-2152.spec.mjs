// houseplan-card#2152: real HA, native input and a real Chromium process restart.
import { chromium } from '@playwright/test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HA_URL, USERS } from '../../scripts/users.mjs';
import { expect, test } from '../lib/actions.mjs';
import { BACKDROP, FLAT } from '../lib/actions-flat.mjs';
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

async function loginEntry(role) {
  const auth = JSON.parse(await readFile(USERS[role].storageState, 'utf8'));
  const entry = auth.origins.find(({origin}) => origin === HA_URL)?.localStorage.find(({name}) => name === 'hassTokens');
  expect(entry).toBeTruthy();
  return entry;
}

async function start(profile, role = 'admin') {
  const tokens = await loginEntry(role);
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
        let changed = await capture(card);
        if (mode === 'flat' && target === 'main') {
          const box = await card.locator('.stage').boundingBox();
          const x = box.x + box.width * .42, y = box.y + box.height * .44;
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x - 64, y + 31, {steps: 9});
          const pending = await capture(card);
          expect(Math.hypot(pending.crop[1] - changed.crop[1], pending.crop[2] - changed.crop[2]),
            'the held drag changes the rendered center before pagehide').toBeGreaterThan(1);
          changed = pending;
          outcomes.push({key,event:'pagehide while pointer held',camera:changed});
          // Reload below without releasing the pointer or giving its handler a settling delay.
        }
        if (mode === 'iso') {
          expect(changed.free, key+' uses the free camera').toBe(true);
          expect(changed.pose?.every(Number.isFinite), key+' painted free pose').toBe(true);
        } else {
          expect(Math.abs(changed.crop[0]-first.crop[0]), key+' zoom changed').toBeGreaterThan(.1);
          expect(Math.hypot(changed.crop[1]-first.crop[1],changed.crop[2]-first.crop[2]),key+' centre changed').toBeGreaterThan(1);
        }
        expected.set(key,changed);
        await page.reload();
        if (mode === 'flat' && target === 'main') await page.mouse.up();
        assertView(await capture(await ready(page,mode,index)), changed, key+' reload');
        outcomes.push({key,event:'reload',camera:changed});
        if (mode === 'flat' && target === 'main') {
          const visit = async space => {
            await card.evaluate((element, next) => element._pickSpace(next), space);
            await expect.poll(() => card.evaluate(element =>
              !element._floorSwitch && !element._floorPreparation?.pending && element._view && element._space),
            { timeout: 15_000 }).toBe(space);
          };
          await visit(BACKDROP);
          const other = await capture(card);
          expect(other.crop[0], 'another floor does not inherit the zoom').not.toBe(changed.crop[0]);
          await visit(FLAT);
          assertView(await capture(card), changed, 'the first floor keeps its own crop');
          outcomes.push({key,event:'change space and return',camera:changed});
        }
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
      const switched = await navigate('second-screen');
      const viewer = await loginEntry('viewer');
      await switched.page.evaluate(entry => {
        localStorage.setItem(entry.name, entry.value);
      }, viewer);
      await switched.page.reload();
      const viewerCard = await ready(switched.page, mode);
      await expect.poll(() => viewerCard.evaluate(card => card.hass?.user?.is_admin)).toBe(false);
      assertView(await capture(viewerCard),initial.get('second-screen-0'),'different HA user in the same browser profile');
      await switched.page.close();
      await context.close();
      context = await start(cleanDirectory);
      const clean = await navigate('second-screen');
      assertView(await capture(clean.card),initial.get('second-screen-0'),'same HA user in a fresh browser profile');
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

test('viewport persistence #2152 · leaving during 3D motion', async ({plan}, info) => {
  test.setTimeout(420_000);
  await plan.prepare({volume: true});
  const directory = await mkdtemp(join(tmpdir(), 'hp-2152-departure-'));
  const context = await start(directory);
  const witness = 'houseplan-e2e-2152-departure';
  const results = [];
  try {
    const page = await context.newPage();
    await page.goto('/houseplan');
    for (const exit of ['route', 'reload']) for (const action of ['coast', 'fit', 'rotation']) {
      const card = await ready(page, 'iso');
      await page.emulateMedia({reducedMotion:'reduce'});
      await gestures(page, card, 'iso', 2);
      await page.emulateMedia({reducedMotion:'no-preference'});
      await card.evaluate((element, {witness, action}) => {
        sessionStorage.removeItem(witness);
        const camera = element._plan3dHost;
        const flush = camera.flushPendingPose.bind(camera);
        camera.flushPendingPose = () => {
          const motion = action === 'coast' ? camera.coasting
            : action === 'fit' ? camera.returning && !camera.returning.preset
            : camera.returnPending || camera.returning?.preset;
          if (!sessionStorage.getItem(witness)) {
            const target = action === 'fit' ? camera.freeCameraTarget : camera.freeCameraPose;
            sessionStorage.setItem(witness, JSON.stringify({
              inMotion: !!motion, rotation: element._rotation, target,
            }));
          }
          flush();
        };
      }, {witness, action});
      const navigate = card.evaluate((element, {action, exit}) => {
        if (action === 'coast') {
          // Supply a reproducible short input sample to the real inertia
          // controller. Browser event delivery can exceed its 120 ms window.
          const camera = element._plan3dHost, at = performance.now();
          camera.beginOrbit(0, 0, at);
          camera.navigate('orbit', 86, -26);
          camera.sampleOrbit(86, -26, at + 25);
          camera.releaseOrbit(at + 26);
          if (!camera.coasting) throw Error('the recorded input did not start 3D inertia');
        }
        if (action === 'fit') element.renderRoot.querySelector('[data-hp="zoom-fit"]').click();
        if (action === 'rotation') element.renderRoot.querySelector('[data-hp="rotate-right"]').click();
        if (exit === 'route') {
          history.pushState(null, '', '/config/dashboard');
          window.dispatchEvent(new CustomEvent('location-changed', {detail:{replace:false}}));
        } else {
          setTimeout(() => location.reload(), 0);
        }
      }, {action, exit});
      if (exit === 'route') {
        await navigate;
        await page.waitForURL(/\/config\/dashboard/);
        await expect(host(page)).toHaveCount(0, {timeout: 30_000});
        await page.goto('/houseplan');
      } else {
        await Promise.all([page.waitForEvent('load'), navigate]);
      }
      const restored = await ready(page,'iso');
      const expected = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), witness);
      expect(expected?.inMotion, action+' before '+exit).toBe(true);
      const actual = await capture(restored);
      expect(actual.rotation, action+' angle after '+exit).toBe(expected.rotation);
      if (action === 'rotation') {
        expect(actual.free, 'the selected preset wins over the obsolete camera').toBe(false);
      } else {
        expect(actual.free, action+' after '+exit).toBe(true);
        const pose = [...expected.target.position, ...expected.target.focus, expected.target.yaw, expected.target.elevation];
        for (const [index,value] of pose.entries())
          expect(Math.abs(actual.pose[index]-value), action+' coordinate '+index+' after '+exit).toBeLessThan(.05);
      }
      results.push({action, exit, expected, actual});
    }
  } finally {
    await info.attach('3d-departure-2152.json',{body:JSON.stringify(results,null,2),contentType:'application/json'});
    await context.close();
    await rm(directory,{force:true,recursive:true});
  }
});
