import { test, expect } from '@playwright/test';
import { PNG } from 'pngjs';
import { createHash } from 'node:crypto';
import { HA_URL, USERS } from '../scripts/users.mjs';
import { accessToken, getState } from './lib/ha-api.mjs';
import { requireHooks } from './lib/contract.mjs';
import { card, editorTabs, expectPlanDrawn } from './lib/ha-page.mjs';
import { planConfig, spaceOf, wsCall } from './lib/ha-ws.mjs';
import { HP, hp } from './lib/hooks.mjs';
import { selectSpace } from './lib/plan.mjs';
import { restoreSeedAfterEach } from './lib/seed-guard.mjs';

const space = 'f1';
const dashboardPath = 'e2e-space-background';
const png = new PNG({ width: 20, height: 12 });
png.data.fill(135);
for (let i = 3; i < png.data.length; i += 4) png.data[i] = 255;

const image = {
  day: { name: 'e2e-background-day.png', mimeType: 'image/png', buffer: PNG.sync.write(png) },
  dusk: { name: 'e2e-background-dusk.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16"><rect width="24" height="16" fill="#584582"/></svg>') },
  cancelled: { name: 'e2e-background-cancel.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16"><rect width="24" height="16" fill="#ff663d"/></svg>') },
};

requireHooks(test, 'image-upload@data-slot');
restoreSeedAfterEach(test);
let existingAssets;
test.afterEach(async () => {
  if (!existingAssets) return;
  const fixtureNames = new Set(Object.values(image).map(file => file.name));
  for (const asset of await assets()) {
    if (fixtureNames.has(asset.name) && !existingAssets.has(asset.asset_id))
      await wsCall({ type: 'houseplan/assets/delete', asset_id: asset.asset_id });
  }
});

async function setSun(state, attributes) {
  const response = await fetch(HA_URL + '/api/states/sun.sun', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ state, attributes }),
  });
  expect(response.ok, 'the disposable HA accepted the sun state').toBe(true);
}

async function editBackground(host) {
  await selectSpace(host, space);
  await host.locator(hp('space-settings', { id: space })).first().click();
  const dialog = host.locator(HP.dialog('space'));
  await dialog.locator('[data-section-target="sun"]').click();
  const mode = dialog.locator('select[data-field$="-background-image-mode"]');
  await expect(mode).toBeVisible();
  return { dialog, mode };
}

function upload(dialog, slot, file) {
  return dialog.locator(hp('image-upload', { kind: 'space-background', slot }))
    .setInputFiles(file);
}

async function save(dialog) {
  await dialog.locator(HP.dialogConfirm).click();
  await expect(dialog).toHaveCount(0);
}

const layer = host => host.locator('.hp-space-background-image');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function observeSignedImages(page) {
  const images = new Map();
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin !== new URL(HA_URL).origin || !url.searchParams.get('authSig') || !response.ok()
        || !/^\/api\/houseplan\/content\/assets\/_\/[a-f0-9]{64}\.(?:png|svg)$/.test(url.pathname)) return;
    images.set(url.pathname, response.body().then(bytes => hash(bytes), () => null));
  });
  return images;
}

async function expectSignedImage(host, images, assetId, format, width) {
  const path = '/api/houseplan/content/assets/_/' + assetId + '.' + format;
  await expect.poll(() => images.get(path) ?? null, {
    message: 'HA served the exact asset over a successful signed same-origin request',
  }).toEqual(assetId);
  await expect.poll(async () => {
    if (await layer(host).count() !== 1) return null;
    const rendered = await layer(host).evaluate(async (img, path) => {
      const url = new URL(img.currentSrc || img.src);
      if (!img.complete || !img.naturalWidth || !img.checkVisibility({ visibilityProperty: true })
          || url.origin !== location.origin) return null;
      // Older versions paint the signed URL; newer versions paint the same
      // bytes from a per-tab blob. A visible placeholder cannot pass either path.
      if (url.protocol !== 'blob:' && (url.pathname !== path || !url.searchParams.get('authSig'))) return null;
      if (url.protocol !== 'blob:') return { width: img.naturalWidth };
      try {
        const response = await fetch(url);
        if (!response.ok) return null;
        return { width: img.naturalWidth, bytes: Array.from(new Uint8Array(await response.arrayBuffer())) };
      } catch {
        return null;
      }
    }, path);
    if (!rendered) return null;
    return { width: rendered.width, sha256: rendered.bytes ? hash(Buffer.from(rendered.bytes)) : await images.get(path) };
  }, { message: 'the visible image contains the exact signed asset bytes' }).toEqual({ width, sha256: assetId });
}

const assets = async () => (await wsCall({ type: 'houseplan/assets/list' })).assets;
const background = async () => spaceOf((await planConfig()).config, space).settings?.background_images;

test('space backgrounds upload in the editor and load as signed images in read-only HA', async ({ browser, page }) => {
  const adminImages = observeSignedImages(page);
  const sun = await getState('sun.sun');
  existingAssets = new Set((await assets()).map(asset => asset.asset_id));
  const dashboard = await wsCall({ type: 'lovelace/dashboards/create', url_path: dashboardPath,
    title: 'E2E space background', icon: 'mdi:floor-plan', show_in_sidebar: false, require_admin: false });
  try {
    await wsCall({ type: 'lovelace/config/save', url_path: dashboardPath, config: { views: [
      { title: 'Background', path: 'plan', type: 'panel', cards: [{ type: 'custom:houseplan-space-card', space }] },
    ] } });
    const setDay = () => setSun('above_horizon', { ...sun.attributes, elevation: 25, azimuth: 180, rising: false });
    await page.goto('/houseplan');
    const host = card(page);
    await expectPlanDrawn(page, host);
    let { dialog, mode } = await editBackground(host);
    await mode.selectOption('single');
    await upload(dialog, 'all', image.day);
    await save(dialog);
    await expect.poll(background).toMatchObject({ mode: 'single', all: expect.stringMatching(/^[a-f0-9]{64}$/) });
    const all = (await background()).all;
    await expectSignedImage(host, adminImages, all, 'png', 20);

    ({ dialog, mode } = await editBackground(host));
    await mode.selectOption('phases');
    await upload(dialog, 'day', image.day);
    await upload(dialog, 'dusk', image.dusk);
    await save(dialog);
    await expect.poll(background).toMatchObject({ mode: 'phases', day: all, dusk: expect.stringMatching(/^[a-f0-9]{64}$/) });
    const saved = await background();
    expect(saved.dusk).not.toBe(all);

    const reader = await browser.newContext({ baseURL: HA_URL, storageState: USERS.viewer.storageState,
      viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    try {
      const panel = await reader.newPage();
      const staticPage = await reader.newPage();
      const panelImages = observeSignedImages(panel), staticImages = observeSignedImages(staticPage);
      await panel.goto('/houseplan');
      const readerCard = card(panel);
      await expectPlanDrawn(panel, readerCard);
      await selectSpace(readerCard, space);
      await expect(editorTabs(readerCard)).toHaveCount(0);
      expect((await wsCall({ type: 'houseplan/config/get' }, 'viewer')).can_write).toBe(false);
      await staticPage.goto('/' + dashboardPath + '/plan');
      const staticCard = staticPage.locator('houseplan-space-card');
      await expect(staticCard.locator('ha-card').first()).toBeVisible();
      await setDay();
      await Promise.all([expectSignedImage(readerCard, panelImages, saved.day, 'png', 20),
        expectSignedImage(staticCard, staticImages, saved.day, 'png', 20)]);

      await Promise.all([panel.setViewportSize({ width: 390, height: 844 }),
        staticPage.setViewportSize({ width: 390, height: 844 })]);
      await setSun('below_horizon', { ...sun.attributes, elevation: -2, azimuth: 265, rising: false });
      await Promise.all([expectSignedImage(readerCard, panelImages, saved.dusk, 'svg', 24),
        expectSignedImage(staticCard, staticImages, saved.dusk, 'svg', 24)]);

      await setSun('below_horizon', { ...sun.attributes, elevation: -20, azimuth: 300, rising: false });
      for (const surface of [readerCard, staticCard]) {
        await expect(layer(surface)).toHaveCount(0);
        await expect(surface.locator('ha-card').first()).toBeVisible();
      }
    } finally {
      await reader.close();
    }

    const assetsBeforeCancel = (await assets()).map(asset => asset.asset_id).sort();
    expect(assetsBeforeCancel).toEqual(expect.arrayContaining([saved.day, saved.dusk]));
    ({ dialog } = await editBackground(host));
    await upload(dialog, 'day', image.cancelled);
    await dialog.locator('.hpf-footer').locator(HP.dialogCancel).click();
    await host.locator(HP.dialog('confirm')).locator(HP.dialogConfirm).click();
    await expect(dialog).toHaveCount(0);
    adminImages.clear();
    await page.reload();
    await expectPlanDrawn(page, card(page));
    await setDay();
    await expectSignedImage(card(page), adminImages, saved.day, 'png', 20);
    expect(await background()).toEqual(saved);
    expect((await assets()).map(asset => asset.asset_id).sort()).toEqual(assetsBeforeCancel);
  } finally {
    await wsCall({ type: 'lovelace/dashboards/delete', dashboard_id: dashboard.id });
    await setSun(sun.state, sun.attributes);
  }
});
