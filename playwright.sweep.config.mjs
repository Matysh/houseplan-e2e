// The one-time sweep of the camera (houseplan-card#2052): not a part of any regular suite.
import base from './playwright.config.mjs';
export default { ...base, testDir: './tests/sweep', testIgnore: [], retries: 0, timeout: 200_000, workers: 1, reporter: 'list',
  projects: [{ ...base.projects.find((p) => p.name === 'setup'), testDir: './tests' }, { ...base.projects.find((p) => p.name === 'actions'), testDir: './tests/sweep', name: 'sweep', timeout: 200_000 }] };
