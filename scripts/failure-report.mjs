// Which scenarios failed, for the nightly task (scripts/nightly-issue.mjs).
// The file is rewritten after every final failure, not only at the end: a job
// killed by its time limit must still say what it had found by then.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

const text = (value) => stripVTControlCharacters(String(value ?? '')).trim().slice(0, 1500);

export default class FailureReport {
  constructor({ file = process.env.E2E_FAILURES_FILE, job = process.env.E2E_JOB } = {}) {
    this.file = file;
    this.job = job;
    this.failed = new Map();
    this.errors = [];
  }

  onTestEnd(test, result) {
    // a failure with a retry still ahead is not the verdict yet
    if (test.outcome() !== 'unexpected' || result.retry < test.retries) return;
    const [, project, , ...title] = test.titlePath();
    this.failed.set(test.id, {
      file: relative(process.cwd(), test.location.file).replaceAll('\\', '/'), line: test.location.line,
      project, title: title.join(' › '), error: text(result.error?.message ?? `Статус: ${result.status}`),
    });
    this.write();
  }

  // a broken config or import: no test has run at all
  onError(error) {
    this.errors.push(text(error.message ?? error.value));
    this.write();
  }

  write() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify({ job: this.job, tests: [...this.failed.values()], errors: this.errors }, null, 2));
  }
}
