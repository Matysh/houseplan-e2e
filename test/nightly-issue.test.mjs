import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import FailureReport from '../scripts/failure-report.mjs';
import { api, collectFailures, deliver, newIssue, publish, readReports } from '../scripts/nightly-issue.mjs';

const matrix = { include: [
  { suite: 'actions', ref: 'latest', ha: 'stable', install_ref: 'v2.2.0', target_ref: 'v2.2.0', install_version: '2.2.0', target_version: '2.2.0' },
  { suite: 'actions', ref: 'latest', ha: 'beta', install_ref: 'v2.2.0', target_ref: 'v2.2.0', install_version: '2.2.0', target_version: '2.2.0' },
  { suite: 'upgrade', ref: 'v2.1.3', ha: 'stable', install_ref: 'v2.1.3', target_ref: 'v2.2.0', install_version: '2.1.3', target_version: '2.2.0' },
] };
const STABLE = 'actions · HP latest · HA stable';
const BETA = 'actions · HP latest · HA beta';
const job = (name, conclusion = 'failure', step = 'Сценарии: actions') => ({ name, conclusion, html_url: `https://x/${encodeURIComponent(name)}`,
  steps: [{ name: 'checkout', conclusion: 'success' }, { name: step, conclusion }] });
const scenario = (title, error = 'Timeout') => ({ file: 'tests/actions/camera-3d.spec.mjs', line: 138, project: 'actions', title, error });
const failuresOf = (...titles) => collectFailures({ jobs: [job(STABLE)], reports: [{ job: STABLE, tests: titles.map((title) => scenario(title)), errors: [] }], matrix });
const night = (failures, runId = 1) => ({ failures, runId, date: '2026-12-25', runUrl: `https://x/runs/${runId}` });

/** A repository in memory, spoken to through the real client. */
function repository(repo, { status = 200, issues = [] } = {}) {
  const comments = new Map();
  const fetchImpl = async (url, { method, body }) => {
    if (status !== 200) return { ok: false, status };
    const { pathname, searchParams } = new URL(url);
    const path = pathname.replace(`/repos/${repo}/`, '');
    const number = Number(path.split('/')[1]);
    const page = (rows) => rows.slice((searchParams.get('page') - 1) * 100, searchParams.get('page') * 100);
    let answer;
    if (method === 'GET') answer = page(path === 'issues' ? issues : comments.get(number) ?? []);
    else if (path === 'issues') {
      answer = { number: issues.length + 1, state: 'open', user: { type: 'Bot' }, ...JSON.parse(body) };
      issues.push(answer);
    } else { answer = JSON.parse(body); comments.set(number, [...comments.get(number) ?? [], answer]); }
    return { ok: true, json: async () => answer };
  };
  return { ...api({ repo, token: 't', fetchImpl }), issues, comments };
}
const card = (options) => repository('Matysh/houseplan-card', options);

test('one scenario failing on two Home Assistants is one failure', () => {
  const failures = collectFailures({ matrix, jobs: [job(STABLE), job(BETA), job('journeys · HP latest · HA stable', 'success')],
    reports: [STABLE, BETA].map((name) => ({ job: name, tests: [scenario('camera 3d · reload')], errors: [] })) });
  assert.equal(failures.length, 1);
  assert.deepEqual(failures[0].where.map((where) => [where.job, where.version]), [[STABLE, '2.2.0'], [BETA, '2.2.0']]);
});

test('a job that broke before the scenarios is named by its step, whatever version it installed', () => {
  const at = (version) => collectFailures({ matrix, jobs: [job('upgrade · HP v2.1.3 · HA stable', 'failure', `House Plan ${version} в конфиг (как ставит HACS)`)] })[0];
  assert.match(at('v2.1.3').title, /^upgrade: сбой на шаге «House Plan … в конфиг/);
  assert.equal(at('v2.1.3').where[0].version, '2.1.3 → 2.2.0');
  assert.equal(at('v2.1.3').key, at('v2.2.1-beta.1').key);
  assert.equal(at('v2.1.3').key, at('a'.repeat(40)).key);
});

test('a job cut by the time limit reports what it found and that it was cut', () => {
  const failures = collectFailures({ matrix, jobs: [job(STABLE, 'cancelled')], reports: [{ job: STABLE, tests: [scenario('a')], errors: [] }] });
  assert.deepEqual(failures.map(({ title }) => title), ['a', 'actions: прервано на шаге «Сценарии: actions»']);
});

test('the task names the scenarios, the errors and how to repeat them', () => {
  const issue = newIssue({ ...night(failuresOf('camera 3d · reload', '#1279 split')), repo: 'Matysh/houseplan-card' });
  assert.equal(issue.title, '[e2e] отказ ночного прогона: 2026-12-25 — camera 3d · reload и ещё 1');
  assert.deepEqual(issue.labels, ['infra', 'process', 'tests']);
  assert.match(issue.body, /Что упало \(2\)/);
  assert.match(issue.body, /npx playwright test tests\/actions\/camera-3d\.spec\.mjs:138 --project=actions/);
  assert.match(issue.body, /````text\nTimeout\n````/);
  assert.match(issue.body, /`#1279 split`/);
});

test('a night with every scenario red still fits into one issue', () => {
  const issue = newIssue({ ...night(failuresOf(...Array.from({ length: 221 }, (_, i) => `scenario ${i} ${'x'.repeat(60)}`))), repo: 'Matysh/houseplan-card' });
  assert.ok(issue.body.length < 65000, `${issue.body.length}`);
  assert.match(issue.body, /Ещё 206/);
  assert.match(issue.body, /## Что делать/);
});

test('a repeated failure goes to its open task, only the new one opens another', async () => {
  const github = card();
  await publish({ ...night(failuresOf('a', 'b'), 1), github });
  const second = await publish({ ...night(failuresOf('b', 'c'), 2), github });
  assert.deepEqual(second, { repo: 'Matysh/houseplan-card', commented: [1], created: 2 });
  assert.match(github.comments.get(1)[0].body, /`b`/);
  assert.doesNotMatch(github.comments.get(1)[0].body, /`c`/);
  assert.match(github.issues[1].title, /— c$/);
  const third = await publish({ ...night(failuresOf('a', 'c'), 3), github });
  assert.deepEqual([third.commented, third.created], [[1, 2], null]);
});

test('delivering the same run twice changes nothing', async () => {
  const github = card();
  await publish({ ...night(failuresOf('a'), 1), github });
  for (let i = 0; i < 2; i++) await publish({ ...night(failuresOf('a', 'b'), 2), github });
  assert.equal(github.issues.length, 2);
  assert.equal(github.comments.get(1).length, 1);
  assert.equal(github.comments.get(2), undefined);
});

test('a finished task is not revived', async () => {
  for (const finish of [{ state: 'closed' }, { labels: [{ name: 'S8-merged' }] }]) {
    const github = card();
    await publish({ ...night(failuresOf('a'), 1), github });
    Object.assign(github.issues[0], finish);
    assert.equal((await publish({ ...night(failuresOf('a'), 2), github })).created, 2);
    assert.equal(github.comments.size, 0);
  }
});

test('somebody else\'s issue with a copied marker does not swallow a failure', async () => {
  const copied = newIssue({ ...night(failuresOf('a')), repo: 'x/y' }).body;
  const github = card({ issues: [{ number: 1, state: 'open', body: copied, user: { type: 'User' }, author_association: 'NONE' }] });
  assert.equal((await publish({ ...night(failuresOf('a'), 2), github })).created, 2);
});

test('without access to houseplan-card the task is filed here and says why', async () => {
  for (const [token, reason] of [[null, /HP_ISSUES_TOKEN не задан/], [card({ status: 401 }), /HTTP 401/]]) {
    const fallback = repository('Matysh/houseplan-e2e');
    const warnings = [];
    const result = await deliver({ ...night(failuresOf('a')), token, fallback, warn: (text) => warnings.push(text) });
    assert.equal(result.repo, 'Matysh/houseplan-e2e');
    assert.match(fallback.issues[0].body, reason);
    assert.deepEqual(fallback.issues[0].assignees, ['Matysh']);
    assert.match(warnings[0], reason);
  }
  const fallback = repository('Matysh/houseplan-e2e');
  assert.equal((await deliver({ ...night(failuresOf('a')), token: card(), fallback })).repo, 'Matysh/houseplan-card');
  assert.equal(fallback.issues.length, 0);
});

test('the reporter keeps only final failures and writes them at once', () => {
  const dir = mkdtempSync(join(tmpdir(), 'failures-'));
  const reporter = new FailureReport({ file: join(dir, 'a', 'failures.json'), job: STABLE });
  const row = (outcome, retries = 1) => ({ id: outcome, retries, outcome: () => outcome,
    titlePath: () => ['', 'actions', 'camera.spec.mjs', 'group', outcome], location: { file: resolve('tests/actions/camera.spec.mjs'), line: 7 } });
  reporter.onTestEnd(row('unexpected'), { retry: 0, status: 'failed' });
  assert.deepEqual(readReports(dir), []);
  reporter.onTestEnd(row('unexpected'), { retry: 1, status: 'failed', error: { message: '\u001b[31mTimeout\u001b[39m' } });
  reporter.onTestEnd(row('flaky'), { retry: 1, status: 'passed' });
  assert.deepEqual(readReports(dir), [{ job: STABLE, errors: [], tests: [
    { file: 'tests/actions/camera.spec.mjs', line: 7, project: 'actions', title: 'group › unexpected', error: 'Timeout' }] }]);
  writeFileSync(join(dir, 'broken.json'), '{');
  assert.equal(readReports(dir).length, 1);
});

test('the workflow hands over the job name, the report and the token', () => {
  const workflow = readFileSync(new URL('../.github/workflows/e2e.yml', import.meta.url), 'utf8');
  const name = '${{ matrix.suite }} · HP ${{ matrix.ref }} · HA ${{ matrix.ha }}';
  assert.ok(workflow.includes(`name: "${name}"`) && workflow.includes(`E2E_JOB: "${name}"`));
  assert.match(workflow, /HP_ISSUES_TOKEN: \$\{\{ secrets\.HP_ISSUES_TOKEN \}\}/);
  assert.match(workflow, /run: node scripts\/nightly-issue\.mjs/);
});
