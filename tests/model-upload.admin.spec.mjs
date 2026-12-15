// houseplan-card#1695: exercise the native upload route, not a mocked frontend error.
import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { compareTags } from '../scripts/tags.mjs';
import { installedRecord, requireHooks } from './lib/contract.mjs';
import { wsCall } from './lib/ha-ws.mjs';
import { enterEditor, openPlan, useTool } from './lib/plan.mjs';

requireHooks(test, 'mode-tab', 'tool@data-tool');

const uploadPath = '/api/houseplan/assets/upload';
const hash = (file) => createHash('sha256').update(file).digest('hex');

/** Expand House Plan's asymmetric tetrahedron fixture with valid indexed faces.
 * One mesh is deliberately under the triangle limit; its two instances are not.
 * No external geometry, textures, alternate limits or malformed attributes.
 */
function tetrahedronGlb(triangles, instances) {
  const points = [0, 0, 0, 1.5, 0, 0, 0, 0, .75, .3, 1.2, .2];
  const faces = [0, 1, 2, 0, 3, 1, 1, 3, 2, 2, 3, 0];
  const positionBytes = points.length * 4;
  const indexCount = triangles * 3;
  const bufferBytes = positionBytes + indexCount * 2;
  const bin = Buffer.alloc(Math.ceil(bufferBytes / 4) * 4);
  points.forEach((value, i) => bin.writeFloatLE(value, i * 4));
  for (let i = 0; i < indexCount; i++) bin.writeUInt16LE(faces[i % faces.length], positionBytes + i * 2);
  const scene = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: Array.from({ length: instances }, (_, i) => i) }],
    nodes: Array.from({ length: instances }, (_, i) => ({ mesh: 0, translation: [i * 2, 0, 0] })),
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: bufferBytes }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positionBytes },
      { buffer: 0, byteOffset: positionBytes, byteLength: indexCount * 2 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: points.length / 3, type: 'VEC3',
        min: [0, 0, 0], max: [1.5, 1.2, .75] },
      { bufferView: 1, componentType: 5123, count: indexCount, type: 'SCALAR' },
    ],
  };
  let encoded = JSON.stringify(scene);
  encoded = Buffer.from(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, ' '));
  const result = Buffer.alloc(28 + encoded.length + bin.length);
  result.write('glTF', 0);
  result.writeUInt32LE(2, 4);
  result.writeUInt32LE(result.length, 8);
  result.writeUInt32LE(encoded.length, 12);
  result.writeUInt32LE(0x4e4f534a, 16);
  encoded.copy(result, 20);
  result.writeUInt32LE(bin.length, 20 + encoded.length);
  result.writeUInt32LE(0x004e4942, 24 + encoded.length);
  bin.copy(result, 28 + encoded.length);
  return result;
}

test('a GLB rejected by the HA triangle budget can be corrected in the same dialog', async ({ page }) => {
  // The behaviour changes without a new declared hook. Older packaged
  // releases intentionally have the generic alert; an unknown lab must run it.
  const version = installedRecord()?.version;
  test.skip(!!version && compareTags(version, '2.1.0-beta.6') < 0, 'Installed version predates the detailed GLB error');

  const invalid = tetrahedronGlb(50_004, 2), valid = tetrahedronGlb(4, 1);
  const invalidId = hash(invalid), assetId = hash(valid);
  expect(invalid.byteLength).toBeLessThan(10 * 1024 * 1024);
  const list = async () => (await wsCall({ type: 'houseplan/assets/list' })).assets;
  expect((await list()).some((row) => row.asset_id === invalidId || row.asset_id === assetId)).toBe(false);

  const host = await openPlan(page);
  await enterEditor(host, 'decor');
  await useTool(host, 'model3d');
  // HA projects the visible title and controls into its dialog shell. The
  // picker has no named dialog hook, so identify it by its visible GLB hint.
  const hint = 'Export a self-contained GLB. Up to 10 MiB per model.';
  const dialog = host.locator('hp-dialog').filter({ hasText: hint });
  await expect(dialog.getByText(hint, { exact: true })).toBeVisible();
  const file = dialog.locator('input[type="file"]');
  const putFile = async (name, buffer) => {
    const response = page.waitForResponse((response) =>
      new URL(response.url()).origin === new URL(page.url()).origin &&
      new URL(response.url()).pathname === uploadPath && response.request().method() === 'POST');
    await file.setInputFiles({ name, mimeType: 'model/gltf-binary', buffer });
    return response;
  };
  const error = dialog.getByRole('alert');
  const place = dialog.getByRole('button', { name: 'Place', exact: true });
  try {
    const rejected = await putFile('glb-triangle-budget-rejected.glb', invalid);
    expect(rejected.status()).toBe(400);
    expect(await rejected.json()).toMatchObject({ error: 'model_limit', reason: 'triangles', limit: 100_000 });
    await expect(error).toContainText('too many triangles');
    await expect(error).toContainText('100,000');
    await expect(error).toContainText('Simplify the mesh');
    await expect(place).toBeDisabled();
    expect((await list()).some((row) => row.asset_id === invalidId)).toBe(false);

    const accepted = await putFile('glb-triangle-budget-repaired.glb', valid);
    expect(accepted.ok()).toBe(true);
    expect(await accepted.json()).toMatchObject({ asset: { asset_id: assetId } });
    await expect(error).toHaveCount(0);
    await expect(dialog.getByText('glb-triangle-budget-repaired.glb', { exact: true })).toBeVisible();
    await expect(place).toBeEnabled();
  } finally {
    if ((await list()).some((row) => row.asset_id === assetId)) {
      expect(await wsCall({ type: 'houseplan/assets/delete', asset_id: assetId })).toMatchObject({ ok: true, removed: true });
    }
  }
});
