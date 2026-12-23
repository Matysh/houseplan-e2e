import { appendFileSync } from 'node:fs';

export default class FlakySummary {
  onBegin(_config, suite) {
    this.suite = suite;
  }

  onEnd() {
    const summary = process.env.GITHUB_STEP_SUMMARY;
    if (!summary) return;

    const flaky = this.suite.allTests().filter(test => test.outcome() === 'flaky');
    const heading = `\n### Сценарии, прошедшие после повтора (${flaky.length})\n\n`;
    const rows = flaky.map(test => {
      const title = test.titlePath().filter(Boolean).join(' › ').replace(/[\r\n`]/g, ' ');
      const passed = test.results.find(result => result.status === test.expectedStatus);
      return `- \`${title}\` — попытка ${(passed?.retry ?? 0) + 1}`;
    });
    appendFileSync(summary, heading + (rows.length ? rows.join('\n') : 'Нет.') + '\n');
  }
}
