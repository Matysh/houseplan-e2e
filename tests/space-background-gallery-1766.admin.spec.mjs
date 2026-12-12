import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { compareTags } from '../scripts/tags.mjs';
import { installedRecord, requireHooks } from './lib/contract.mjs';
import { HP, hp } from './lib/hooks.mjs';
import { spaceOf, waitForConfig } from './lib/ha-ws.mjs';
import { openPlan } from './lib/plan.mjs';
import { restoreSeedAfterEach } from './lib/seed-guard.mjs';

requireHooks(test, 'space-settings', 'image-upload', 'field', 'action');
const version = installedRecord()?.version;
test.skip(!!version && compareTags('v' + version, 'v2.1.2-beta.4') < 0, 'Gallery shipped in 2.1.2-beta.4');
restoreSeedAfterEach(test);

// Two lossless 20 × 10 WebP frames, 320 ms each. Compare the served bytes:
// caching or upload must not flatten the animation to a single frame.
const bytes = Buffer.from('UklGRogAAABXRUJQVlA4WAoAAAACAAAAEwAACQAAQU5JTQYAAAAAAAAAAABBTk1GKgAAAAAAAAAAABMAAAkAAEABAAJWUDhMEQAAAC8TQAIAB1CQ6jek/4GI6H8AAEFOTUYqAAAAAAAAAAAAEwAACQAAQAEAAFZQOEwRAAAALxNAAgAHUORCtKf/gYjofwAA', 'base64');
const asset = createHash('sha256').update(bytes).digest('hex');
const stored = (config, space) => spaceOf(config, space)?.settings?.background_images?.all;

test('an animated background is served intact and reused on a second real space', async ({ page }) => {
  const imageURL = response => response.ok() && response.request().method() === 'GET'
    && response.url().includes('/api/houseplan/content/assets/')
    && response.url().includes(asset);
  for (const [index, space] of ['f1', 'f2'].entries()) {
    const host = await openPlan(page, { space });
    await host.locator(hp('space-settings', { id: space })).first().click();
    const form = host.locator(HP.dialog('space'));
    await form.getByRole('button', { name: 'Background and lighting' }).click();
    const mode = form.getByRole('button', { name: /^Background images:/ });
    if (!(await mode.textContent()).includes('One image all day')) {
      await mode.click();
      await page.getByRole('option', { name: 'One image all day' }).click();
    }
    if (index === 0) {
      await form.locator(hp('image-upload', { kind: 'space-background' })).setInputFiles({
        name: 'release-gallery.webp', mimeType: 'image/webp', buffer: bytes,
      });
    } else {
      await form.getByRole('button', { name: /already uploaded/i }).click();
      await form.getByRole('button', { name: 'release-gallery.webp' }).click();
    }
    await form.locator(HP.dialogConfirm).click();
    await expect(form).toBeHidden();
    await waitForConfig(config => stored(config, space) === asset,
      { message: 'the same animated asset is referenced in the real HA space' });
    const response = page.waitForResponse(imageURL);
    await openPlan(page, { space });
    // CDP may expose no body for a browser cache hit. Use the URL the UI
    // actually signed and requested to make a separate unconditional GET.
    const storedFile = await fetch((await response).url(), { cache: 'no-store' });
    expect(storedFile.ok).toBe(true);
    expect(Buffer.from(await storedFile.arrayBuffer())).toEqual(bytes);
  }
});
