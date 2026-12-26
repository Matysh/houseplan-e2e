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
const SCALE = 'the first scale of a small plan depends on when the layout settles';
const SCROLL = 'the scroll position or half-pixel offset depends on when focus arrives';
const AGO = 'the Repairs list behind the dialog prints how many seconds ago each issue appeared';
const INK = 'icon ink differs by a few pixels between identical runs';
/** Captured and shown in the gallery, but not compared, each with its reason. */
export const EXCLUDED = {
  'admin/00-vacuum-trail/vacuum-after-reload.png': INK,
  'admin/00-vacuum-trail/vacuum-live-trail.png': INK,
  'admin/beta185/185-attach-horizontal.png': SCALE,
  'admin/beta185/185-empty-area-reloaded.png': SCALE,
  'admin/beta185/185-rotation-backdrop.png': SCALE,
  'admin/beta185/185-rotation-ellipse.png': SCALE,
  'admin/beta185/185-rotation-furniture.png': SCALE,
  'admin/beta185/185-rotation-image.png': SCALE,
  'admin/beta185/185-rotation-rect.png': SCALE,
  'admin/beta185/185-rotation-text.png': SCALE,
  'admin/beta185/185-stair-spiral-reloaded.png': SCALE,
  'admin/beta185/185-stair-straight-reloaded.png': SCALE,
  'admin/device-tooltip/live-ha-tooltip-panel.png': INK,
  'admin/ha-bootstrap/late-bootstrap-cold-dialog.png': VERSION,
  'admin/ha-bootstrap/late-bootstrap-repeated-dialog.png': VERSION,
  'admin/house-transfer/house-import-preview.png': RANDOM,
  'admin/opening-features/assigned-source-unavailable.png': SCROLL,
  'admin/panel-header/full-and-static-native-focus.png': SCROLL,
  'admin/panel-header/native-ha-narrow-menu.png': SCROLL,
  'admin/static-sync/burst-and-older-events.png': SCROLL,
  'admin/static-sync/five-native-drags-static-pair.png': SCROLL,
  'admin/support/support-prepared.png': SCROLL,
  'admin/transfer-import/import-dirty-openings.png': RANDOM,
  'admin/transfer-import/import-dirty-preview.png': VERSION,
  'admin/transfer-import/import-space-preview.png': VERSION,
  'upgrade/upgrade.old-plan/old-plan-repairs.png': AGO,
  'upgrade/upgrade/after-restart-same-tab.png': VERSION,
};

/** WebGL depends on the GPU and its driver. */
export const VIEW_ONLY_3D = '3D depends on the graphics card and driver';
