/** What decides glyph shapes in a frame: browser build, platform and the fonts
 * the generic families resolve to (houseplan-card#1920). */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const FAMILIES = ['sans-serif', 'serif', 'monospace', 'system-ui', 'Arial', 'Helvetica', 'Roboto', 'Segoe UI'];

export function fontIdentity(run = (args) => execFileSync('fc-match', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) {
  try {
    const resolved = FAMILIES.map((family) => `${family}=${run(['-f', '%{family}|%{style}|%{fontversion}', family])}`);
    return createHash('sha256').update(resolved.join('\n')).digest('hex').slice(0, 16);
  } catch { return 'unknown'; }
}

export const captureEnvironment = (chromium) => ({
  chromium: chromium || 'unknown', platform: process.platform, arch: process.arch, fonts: fontIdentity(),
});

/** Unknown never proves equality. */
export const sameEnvironment = (a, b) => ['chromium', 'platform', 'arch', 'fonts']
  .every((key) => a?.[key] && a[key] !== 'unknown' && a[key] === b?.[key]);
