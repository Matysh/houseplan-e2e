#!/usr/bin/env node
/**
 * A red night becomes a task, the way the nightly mutation part does it in
 * houseplan-card (process-next/lib/background.mjs).
 *
 * Every failed scenario belongs to one open task. Those that already have one
 * add a comment there; the rest of the night share one new task. A task that is
 * closed or carries S8-merged is finished: the same failure after it is news.
 *
 * Tasks go to houseplan-card, where work is taken from. This repository's own
 * token cannot write there, hence the secret HP_ISSUES_TOKEN. Without it, or
 * when it has expired, the task is filed here: a red night is never lost.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MARKER = '<!-- houseplan-e2e-nightly -->';
const HOME = 'Matysh/houseplan-card';
const DETAILS = 15;
const LISTED = 60; // an issue holds 65536 characters
const RED = ['failure', 'cancelled', 'timed_out'];
const TRUSTED = ['OWNER', 'MEMBER', 'COLLABORATOR'];
const runMarker = (runId) => `<!-- run:${runId} -->`;
const failureMarker = (key) => `<!-- e2e-failure:${createHash('sha256').update(key).digest('hex').slice(0, 16)} -->`;
const code = (value) => `\`${String(value).replace(/[`\r\n]/g, ' ')}\``;
const fenced = (value) => `\`\`\`\`text\n${String(value).replaceAll('````', "'''")}\n\`\`\`\``;

/** What failed: scenarios, and jobs that broke without naming a scenario. */
export function collectFailures({ jobs, reports = [], matrix = { include: [] } }) {
  const failures = new Map();
  const add = (key, failure, where) => {
    if (!failures.has(key)) failures.set(key, { key, ...failure, where: [] });
    failures.get(key).where.push(where);
  };
  for (const job of jobs.filter((row) => RED.includes(row.conclusion))) {
    const suite = job.name.split(' · ')[0];
    const planned = matrix.include.find((row) => job.name === `${row.suite} · HP ${row.ref} · HA ${row.ha}`);
    const report = reports.find((row) => row.job === job.name);
    const where = { job: job.name, url: job.html_url, version: planned
      && (planned.install_ref === planned.target_ref ? planned.target_version : `${planned.install_version} → ${planned.target_version}`) };
    for (const test of report?.tests ?? []) {
      add(`test:${test.file}:${test.title}`, { title: test.title, file: test.file, line: test.line, project: test.project },
        { ...where, error: test.error });
    }
    const cut = job.conclusion !== 'failure';
    if (report?.tests?.length && !cut) continue;
    const step = job.steps?.find((row) => RED.includes(row.conclusion))?.name ?? 'подготовка';
    // the step names the installed version; the next beta is not another failure
    const stable = step.replace(/\bv?\d+\.\d+\S*|\b[0-9a-f]{40}\b/g, '…');
    add(`job:${suite}:${stable}:${cut}`, { title: `${suite}: ${cut ? 'прервано на шаге' : 'сбой на шаге'} «${stable}»` },
      { ...where, error: report?.errors?.join('\n\n') });
  }
  return [...failures.values()];
}

const place = ({ job, url, version }) => `[${job}](${url})${version ? ` (House Plan ${version})` : ''}`;
const line = (failure) => `- ${code(failure.title)}${failure.file ? ` — ${code(`${failure.file}:${failure.line}`)}` : ''}\n`
  + failure.where.map((where) => `  - ${place(where)}`).join('\n');
const list = (failures) => failures.slice(0, LISTED).map(line).join('\n')
  + (failures.length > LISTED ? `\n- и ещё ${failures.length - LISTED}: полный список в прогоне` : '');

export function newIssue({ failures, date, runId, runUrl, repo, note = '' }) {
  const name = failures[0].title.length > 90 ? `${failures[0].title.slice(0, 89)}…` : failures[0].title;
  const detailed = failures.slice(0, DETAILS);
  const body = [
    [MARKER, runMarker(runId), ...failures.map(({ key }) => failureMarker(key))].join('\n'),
    note && `> ${note}`,
    '## Ночной E2E — найдена проблема',
    `${date}. [Прогон и сводка](${runUrl}). Здесь только отказы, для которых ещё не было открытой задачи.`,
    `## Что упало (${failures.length})`,
    list(failures),
    '## Ошибки',
    ...detailed.map((failure) => {
      const { error } = failure.where.find((where) => where.error) ?? {};
      return `**${code(failure.title)}**\n\n${error ? fenced(error) : 'Текста ошибки нет: смотрите журнал job по ссылке выше.'}`
        + (failure.file ? `\n\nПовторить: ${code(`npx playwright test ${failure.file}:${failure.line} --project=${failure.project}`)}` : '');
    }),
    failures.length > DETAILS && `Ещё ${failures.length - DETAILS}: ошибки в отчёте прогона.`,
    '## Что делать',
    'Стенд для повтора описан в [README houseplan-e2e](https://github.com/Matysh/houseplan-e2e#readme); трейсы, видео и кадры — в артефактах прогона (14 дней).',
    '- **Ошибка продукта** — исправить в `houseplan-card`. Пока исправление не выпущено, обернуть проверку в `known(…)`, иначе следующая ночь на старой версии заведёт новую задачу.\n'
      + '- **Устарела или нестабильна проверка** — исправить в `houseplan-e2e`. Не менять ожидания просто ради зелёного.',
    'Если то же самое упадёт снова, пока задача открыта, здесь появится комментарий. Статусы продуктовых задач и выпусков от этого не меняются.',
  ].filter(Boolean).join('\n\n');
  return { title: `[e2e] отказ ночного прогона: ${date} — ${name}${failures.length > 1 ? ` и ещё ${failures.length - 1}` : ''}`,
    body: body.slice(0, 65000), ...(repo === HOME ? { labels: ['infra', 'process', 'tests'] } : { assignees: [repo.split('/')[0]] }) };
}

export function api({ repo, token, fetchImpl = fetch }) {
  const request = async (method, path, body) => {
    const response = await fetchImpl(`https://api.github.com/repos/${repo}/${path}`, { method,
      headers: { 'User-Agent': 'houseplan-e2e', Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!response.ok) throw new Error(`${repo}: HTTP ${response.status} на ${method} ${path.split('?')[0]}`);
    return response.json();
  };
  const all = async (path, pick = (page) => page) => {
    const rows = [];
    for (let page = 1; page <= 100; page++) {
      const batch = pick(await request('GET', `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`));
      rows.push(...batch);
      if (batch.length < 100) return rows;
    }
    throw new Error(`${repo}: слишком длинный список ${path}`);
  };
  return { repo, request, all };
}

/** Repeating the delivery of the same run changes nothing. */
export async function publish({ failures, date, runId, runUrl, github, note }) {
  // anyone may open an issue in a public repository; only ours are ours
  const ours = (await github.all('issues?state=all')).filter((issue) => !issue.pull_request && issue.body?.startsWith(MARKER)
    && (issue.user?.type === 'Bot' || TRUSTED.includes(issue.author_association)));
  const result = { repo: github.repo, commented: [], created: null };
  const created = ours.find((issue) => issue.body.includes(runMarker(runId)));
  const open = ours.filter((issue) => issue !== created && issue.state === 'open'
    && !issue.labels?.some((label) => (label.name ?? label) === 'S8-merged'));
  let left = failures;
  for (const issue of open) {
    const repeated = left.filter(({ key }) => issue.body.includes(failureMarker(key)));
    if (!repeated.length) continue;
    left = left.filter((failure) => !repeated.includes(failure));
    const comments = await github.all(`issues/${issue.number}/comments`);
    if (comments.some((comment) => comment.body?.includes(runMarker(runId)))) continue;
    await github.request('POST', `issues/${issue.number}/comments`, {
      body: `${runMarker(runId)}\nПовторилось ${date}. [Прогон и сводка](${runUrl}).\n\n${list(repeated)}`.slice(0, 65000) });
    result.commented.push(issue.number);
  }
  if (created) return { ...result, created: created.number, reused: true };
  if (left.length) {
    const issue = await github.request('POST', 'issues', newIssue({ failures: left, date, runId, runUrl, repo: github.repo, note }));
    result.created = issue.number;
  }
  return result;
}

/** houseplan-card first; this repository when that is impossible. */
export async function deliver({ token, fallback, warn = console.warn, ...night }) {
  let reason = 'секрет HP_ISSUES_TOKEN не задан';
  if (token) {
    try { return await publish({ ...night, github: token }); }
    catch (error) { reason = error.message; }
  }
  warn(`::warning::Задача заведена не в ${HOME}: ${reason}`);
  return publish({ ...night, github: fallback, note: `Эта задача должна была появиться в ${HOME}, но не получилось: ${reason}.` });
}

export function readReports(dir) {
  let names;
  try { names = readdirSync(dir, { recursive: true }); } catch { return []; }
  return names.filter((name) => String(name).endsWith('.json')).flatMap((name) => {
    try { return [JSON.parse(readFileSync(join(dir, String(name)), 'utf8'))]; }
    catch (error) { console.warn(`::warning::${name}: ${error.message}`); return []; }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: runId, GITHUB_TOKEN, HP_ISSUES_TOKEN, MATRIX } = process.env;
  const here = api({ repo, token: GITHUB_TOKEN });
  const jobs = await here.all(`actions/runs/${runId}/jobs?filter=latest`, (page) => page.jobs);
  const failures = collectFailures({ jobs, reports: readReports('failures'), matrix: MATRIX ? JSON.parse(MATRIX) : undefined });
  if (!failures.length) throw new Error('Прогон красный, но упавших job не найдено');
  const night = { failures, runId, date: new Date().toISOString().slice(0, 10),
    runUrl: `https://github.com/${repo}/actions/runs/${runId}` };
  if (process.argv.includes('--dry-run')) console.log(newIssue({ ...night, repo: HOME }));
  else console.log(JSON.stringify(await deliver({ ...night, fallback: here,
    token: HP_ISSUES_TOKEN ? api({ repo: HOME, token: HP_ISSUES_TOKEN }) : null })));
}
