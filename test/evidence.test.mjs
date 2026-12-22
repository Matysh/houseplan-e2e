// Evidence frames, their diff and explicit acceptance (houseplan-card#1010, #1920).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { comparePng, diffEvidence, DIFF_COLOR, gallery, passedTests, readAccepted, sha256, summaryMarkdown } from '../scripts/evidence-diff.mjs';
import { acceptEvidence } from '../scripts/evidence-accept.mjs';
import { captureEnvironment, fontIdentity, sameEnvironment } from '../scripts/evidence-environment.mjs';
import { compareTags } from '../scripts/tags.mjs';

/** A solid PNG with optional single-pixel overrides `{ x, y, rgb }`. */
function png(width, height, rgb = [200, 200, 200], dots = []) {
  const image = new PNG({ width, height });
  for (let i = 0; i < width * height; i++) image.data.set([...rgb, 255], i * 4);
  for (const { x, y, rgb: c } of dots) image.data.set([...c, 255], (y * width + x) * 4);
  return PNG.sync.write(image);
}
const write = (root, rel, buffer) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), buffer);
};
const pixel = (buffer, x, y) => {
  const image = PNG.sync.read(buffer);
  return [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 3)];
};

test('versions order like releases: beta < rc < stable, numerically', () => {
  const tags = ['v1.83.0', 'v1.82.0', 'v1.83.0-beta.2', 'v1.10.0', 'v1.83.0-rc.1', 'v1.83.0-beta.10'];
  assert.deepEqual([...tags].sort(compareTags),
    ['v1.10.0', 'v1.82.0', 'v1.83.0-beta.2', 'v1.83.0-beta.10', 'v1.83.0-rc.1', 'v1.83.0']);
});

test('identical frames have no differing pixels; a changed pixel is pink on grey', () => {
  const same = comparePng(png(8, 6), png(8, 6));
  assert.equal(same.diffPixels, 0);
  const changed = comparePng(png(8, 6), png(8, 6, [200, 200, 200], [{ x: 3, y: 2, rgb: [0, 0, 0] }]));
  assert.equal(changed.diffPixels, 1);
  assert.deepEqual(pixel(changed.diff, 3, 2), DIFF_COLOR);
  const [r, g, b] = pixel(changed.diff, 0, 0);
  assert.ok(r === g && g === b && r > 200, `background is light grey, got ${[r, g, b]}`);
});

test('a frame of another size is reported, not compared', () => {
  const result = comparePng(png(8, 6), png(9, 6));
  assert.equal(result.sizeMismatch, true);
  assert.equal(result.acceptedWidth, 8);
  assert.equal(result.width, 9);
});

const ENV = { chromium: '151', platform: 'linux', arch: 'x64', fonts: 'abc' };
const shot = (root, frame, body, meta = {}) => {
  write(root, frame, body);
  write(root, frame.replace(/\.png$/, '.json'), JSON.stringify({ test: 'the plan test', view: 'plan', settled: true, ...meta }));
};
function lab() {
  const root = mkdtempSync(join(tmpdir(), 'evidence-'));
  const dirs = { from: join(root, 'first'), current: join(root, 'current'), accepted: join(root, 'accepted'), out: join(root, 'out') };
  for (const dir of [dirs.from, dirs.current]) write(dir, 'environment.json', JSON.stringify(ENV));
  return dirs;
}
const accept = (dirs, frames, extra = {}) => acceptEvidence({ from: dirs.from, root: dirs.accepted, frames, version: 'v2.1.3', decision: 'review 1', execute: true, excluded: {}, ...extra });

test('a run is compared with the accepted frames; 3D and excluded frames are shown with a reason only', () => {
  const dirs = lab();
  for (const name of ['same', 'changed', 'gone', 'resized', 'dated']) shot(dirs.from, `admin/plan/${name}.png`, png(4, 4));
  shot(dirs.from, 'upgrade/upgrade/other.png', png(4, 4), { test: 'another suite' });
  accept(dirs, ['same', 'changed', 'gone', 'resized', 'dated'].map((n) => `admin/plan/${n}.png`).concat('upgrade/upgrade/other.png'));
  shot(dirs.current, 'admin/plan/same.png', png(4, 4));
  shot(dirs.current, 'admin/plan/changed.png', png(4, 4, [200, 200, 200], [{ x: 1, y: 1, rgb: [10, 10, 10] }]));
  shot(dirs.current, 'admin/plan/resized.png', png(5, 4));
  shot(dirs.current, 'admin/plan/fresh.png', png(4, 4));
  shot(dirs.current, 'admin/plan/dated.png', png(4, 4, [0, 0, 0]));
  shot(dirs.current, 'admin/plan/volume.png', png(4, 4), { viewOnly: 'gpu' });
  const report = diffEvidence({ ...dirs, excluded: { 'admin/plan/dated.png': 'prints a date' } });
  assert.deepEqual(report.frames.map((f) => `${f.status}:${f.frame}`), ['size:admin/plan/resized.png', 'changed:admin/plan/changed.png',
    'missing:admin/plan/gone.png', 'new:admin/plan/fresh.png', 'view-only:admin/plan/volume.png', 'excluded:admin/plan/dated.png', 'same:admin/plan/same.png']);
  assert.equal(report.schema, 2); assert.equal(report.environment.matches, true);
  const changed = report.frames[1];
  assert.equal(changed.ratio, 1 / 16); assert.equal(changed.sha256, sha256(readFileSync(join(dirs.current, changed.frame))));
  for (const rel of [changed.diff, changed.accepted, changed.current, 'diff.json', 'index.html']) assert.ok(existsSync(join(dirs.out, rel)), `${rel} written`);
  assert.match(gallery(report), /prints a date/);
  assert.match(summaryMarkdown(report, 'journeys'), /`admin\/plan\/changed\.png` \| changed \| 6\.25 %/);
  assert.doesNotMatch(summaryMarkdown(report, 'journeys'), /volume|dated/);
});

test('a frame is missing only when its test passed; a failed or unselected test loses nothing', () => {
  const dirs = lab();
  shot(dirs.from, 'admin/plan/gone.png', png(4, 4), { test: 'group › draws' }); accept(dirs, ['admin/plan/gone.png']);
  const results = (status) => ({ suites: [{ title: 'plan.admin.spec.mjs', suites: [{ title: 'group', specs: [{ title: 'draws', tests: [{ projectName: 'admin', results: [{ status }] }] }] }] }] });
  assert.deepEqual([...passedTests(results('passed'))], ['admin\0group › draws']);
  assert.equal(diffEvidence({ ...dirs, results: results('passed') }).counts.missing, 1);
  assert.equal(diffEvidence({ ...dirs, results: results('failed') }).counts.missing, 0);
  assert.equal(diffEvidence({ ...dirs, results: { suites: [] } }).counts.missing, 0);
});

test('another capture environment is reported; unknown fonts never count as equal', () => {
  const dirs = lab(); shot(dirs.from, 'admin/plan/a.png', png(4, 4)); accept(dirs, ['admin/plan/a.png']);
  shot(dirs.current, 'admin/plan/a.png', png(4, 4));
  write(dirs.current, 'environment.json', JSON.stringify({ ...ENV, fonts: 'other' }));
  const report = diffEvidence(dirs);
  assert.equal(report.environment.matches, false); assert.match(gallery(report), /another environment/);
  assert.equal(sameEnvironment({ ...ENV, fonts: 'unknown' }, { ...ENV, fonts: 'unknown' }), false);
  assert.equal(fontIdentity(() => { throw new Error('no fontconfig'); }), 'unknown');
  assert.notEqual(fontIdentity(([, , f]) => f), fontIdentity(() => 'Roboto'));
});

test('a damaged accepted frame or index stops the comparison instead of reporting equality', () => {
  const dirs = lab(); shot(dirs.from, 'admin/plan/a.png', png(4, 4)); accept(dirs, ['admin/plan/a.png']);
  shot(dirs.current, 'admin/plan/a.png', png(4, 4));
  write(dirs.accepted, 'admin/plan/a.png', png(4, 4, [1, 1, 1]));
  assert.throws(() => diffEvidence(dirs), /differs from its index/); assert.equal(existsSync(join(dirs.out, 'diff.json')), false);
  write(dirs.accepted, 'index.json', '{"schema":9}'); assert.throws(() => diffEvidence(dirs), /unknown schema/);
});

test('acceptance changes only the named frames, records the decision and checks everything before writing', () => {
  const dirs = lab();
  for (const name of ['a', 'b']) shot(dirs.from, `admin/plan/${name}.png`, png(4, 4));
  shot(dirs.from, 'admin/plan/moving.png', png(4, 4), { settled: false });
  shot(dirs.from, 'admin/plan/volume.png', png(4, 4), { viewOnly: 'gpu' });
  assert.equal(accept(dirs, ['admin/plan/a.png'], { execute: false }).execute, false); assert.equal(existsSync(dirs.accepted), false);
  accept(dirs, ['admin/plan/a.png']);
  assert.deepEqual(Object.keys(readAccepted(dirs.accepted).frames), ['admin/plan/a.png']);
  assert.equal(readAccepted(dirs.accepted).frames['admin/plan/a.png'].decision, 'review 1');
  assert.throws(() => accept(dirs, ['admin/plan/b.png', 'admin/plan/moving.png']), /kept changing/);
  assert.throws(() => accept(dirs, ['admin/plan/volume.png']), /not compared/);
  assert.throws(() => accept(dirs, ['admin/plan/b.png'], { excluded: { 'admin/plan/b.png': 'dated' } }), /not compared: dated/);
  for (const [frames, extra, error] of [[[], {}, /no "all"/], [['*'], {}, /not a frame name/], [['../x/y.png'], {}, /not a frame name/],
    [['admin/plan/b.png'], { decision: ' ' }, /decision/], [['admin/plan/b.png'], { version: 'latest' }, /version/], [[], { remove: ['admin/plan/z.png'] }, /nothing to remove/]])
    assert.throws(() => accept(dirs, frames, extra), error);
  assert.deepEqual(Object.keys(readAccepted(dirs.accepted).frames), ['admin/plan/a.png'], 'refusals wrote nothing');
  accept(dirs, ['admin/plan/b.png'], { remove: ['admin/plan/a.png'] });
  assert.deepEqual(Object.keys(readAccepted(dirs.accepted).frames), ['admin/plan/b.png']); assert.equal(existsSync(join(dirs.accepted, 'admin/plan/a.png')), false);
});

test('the committed accepted index matches its files', () => {
  const root = new URL('../evidence/accepted/', import.meta.url).pathname;
  for (const [frame, row] of Object.entries(readAccepted(root).frames)) assert.equal(sha256(readFileSync(join(root, frame))), row.sha256, frame);
});

test('capture waits for a script-driven camera, takes the plan surface and keeps the screen for dialogs', async (t) => {
  const out = mkdtempSync(join(tmpdir(), 'capture-')); process.env.E2E_EVIDENCE_DIR = out;
  const { evidence } = await import('../tests/lib/ha-page.mjs');
  const browser = await chromium.launch({ args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text'] }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.setContent(`<body style="margin:0"><houseplan-card style="display:block"><header style="height:40px">bar</header>
    <svg data-hp="stage" width="300" height="200" style="display:block"><rect id="r" width="50" height="50"/></svg>
    <canvas data-hp-plan-3d hidden></canvas></houseplan-card><div data-hp="dialog" hidden>dialog</div>
    <script>let x=0;const go=()=>{if(x<120){x++;document.getElementById('r').setAttribute('x',x);requestAnimationFrame(go)}};window.move=()=>{x=0;go()}</script>`);
  const info = (spec) => ({ file: `/t/${spec}.admin.spec.mjs`, project: { name: 'admin', use: {} }, titlePath: [`${spec}.admin.spec.mjs`, 'group', 'case'], attach: async () => {} });
  const read = (spec, name) => ({ image: PNG.sync.read(readFileSync(join(out, `admin/${spec}/${name}.png`))), meta: JSON.parse(readFileSync(join(out, `admin/${spec}/${name}.json`), 'utf8')) });
  await page.evaluate(() => window.move());
  await evidence(info('editor-plan'), page, 'moved');
  const moved = read('editor-plan', 'moved');
  assert.deepEqual([moved.image.width, moved.image.height], [300, 200]);
  assert.deepEqual(moved.meta, { test: 'group › case', view: 'plan', settled: true });
  const at = (x) => moved.image.data[(10 * 300 + x) * 4 + 3] && moved.image.data[(10 * 300 + x) * 4];
  assert.equal(at(165), 0, 'the final camera position is captured'); assert.equal(at(100), 255);
  await evidence(info('panel-header'), page, 'whole'); assert.deepEqual([read('panel-header', 'whole').image.width, read('panel-header', 'whole').meta.view], [400, 'page']);
  await page.evaluate(() => { document.querySelector('[data-hp=dialog]').hidden = false; });
  await evidence(info('editor-plan'), page, 'dialog'); assert.equal(read('editor-plan', 'dialog').image.width, 400);
  await page.evaluate(() => { document.querySelector('[data-hp=dialog]').hidden = true; document.querySelector('canvas').hidden = false; });
  await evidence(info('editor-plan'), page, 'volume'); assert.match(read('editor-plan', 'volume').meta.viewOnly, /3D/);
  assert.equal(JSON.parse(readFileSync(join(out, 'environment.json'), 'utf8')).chromium, captureEnvironment(browser.version()).chromium);
});
