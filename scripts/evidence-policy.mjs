/** How evidence frames are taken and which of them are compared
 * (houseplan-card#1920). One place, so a frame is never skipped silently. */

/** These scenarios check the interface around the plan: keep the whole screen.
 * Everywhere else only the plan surface is captured, unless a dialog is open. */
export const PAGE_SPECS = new Set([
  'compact-header-polish', 'dashboard', 'device-settings-scroll', 'device-tooltip', 'empty', 'first-space',
  'ha-bootstrap', 'panel', 'panel-header', 'panel-kiosk', 'panel-profiles', 'pdf', 'settings', 'static-sync',
  'summary', 'support', 'upgrade', 'zz-restart',
]);

const VERSION = 'the frame prints the installed House Plan version';
const RANDOM = 'the frame prints a creation time or a random file name';
/** Captured and shown in the gallery, but not compared, each with its reason. */
export const EXCLUDED = {
  'admin/ha-bootstrap/late-bootstrap-cold-dialog.png': VERSION,
  'admin/ha-bootstrap/late-bootstrap-repeated-dialog.png': VERSION,
  'admin/house-transfer/house-import-preview.png': RANDOM,
  'admin/transfer-import/import-dirty-openings.png': RANDOM,
  'admin/transfer-import/import-dirty-preview.png': VERSION,
  'admin/transfer-import/import-space-preview.png': VERSION,
  'upgrade/upgrade/after-restart-same-tab.png': VERSION,
};

/** WebGL depends on the GPU and its driver. */
export const VIEW_ONLY_3D = '3D depends on the graphics card and driver';
