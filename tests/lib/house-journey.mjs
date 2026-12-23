/**
 * The long journey's plan in centimetres (houseplan-card#1921): what the
 * integration stores, reduced to numbers a person can read in a failure, and
 * mouse gestures aimed at a whole centimetre.
 */
import { stage, settle, toClient, toFloor } from './plan.mjs';

/** A floor unit of the stage is stored geometry × 1000; the lattice is 240 cm wide. */
export const UNITS_PER_CM = 1000 / 240;
/** Stored coordinate → centimetres, to 0.01 cm. */
export const cm = (value) => Math.round(value * 24000) / 100 + 0;
const point = (p) => p.map(cm).join(',');
const turn = (angle) => (((angle ?? 0) % 360) + 360) % 360;
/** A wall is the same wall in either direction. */
export const wallKey = (a, b) => [a, b].sort((p, q) => p[0] - q[0] || p[1] - q[1]).map((p) => p.join(',')).join(' – ');
/** An outline without its starting corner or direction. */
const outline = (poly) => poly.map(point).sort();

const COLLECTIONS = ['rooms', 'wall_segments', 'walls', 'plan_graph', 'partitions', 'openings', 'stairs', 'decor'];
const walls = (list) => Object.fromEntries((list ?? []).map((w) => [wallKey(w.a.map(cm), w.b.map(cm)), w.cm]));

/** Everything the journey can change, and `other` for all it must not touch. */
export function facts({ config, layout }, spaceId) {
  const space = config.spaces.find((s) => s.id === spaceId);
  const own = config.markers.filter((m) => m.space === spaceId);
  const ownIds = new Set(own.map((m) => m.id));
  return {
    rooms: Object.fromEntries(space.rooms.map((r) => [r.name, outline(r.poly)])),
    walls: walls(space.wall_segments),
    partitions: walls(space.partitions),
    openings: Object.fromEntries((space.openings ?? []).map((o) => [o.type, { x: cm(o.x), y: cm(o.y), length: cm(o.length), angle: turn(o.angle) % 180 }])),
    stairs: (space.stairs ?? []).map((s) => ({ kind: s.kind, x: cm(s.x), y: cm(s.y), length: cm(s.length), width: cm(s.width), angle: turn(s.angle), direction: s.direction })),
    furniture: (space.decor ?? []).map((d) => ({ symbol: d.symbol, x: cm(d.x + d.w / 2), y: cm(d.y + d.h / 2), w: cm(d.w), h: cm(d.h), angle: turn(d.angle) })),
    devices: own.map((m) => ({ name: m.name, binding: m.binding, room: space.rooms.find((r) => r.id === m.room_id)?.name ?? null,
      ...(layout[m.id] ? { x: cm(layout[m.id].x), y: cm(layout[m.id].y) } : {}) })),
    other: {
      space: Object.fromEntries(Object.entries(space).filter(([key]) => !COLLECTIONS.includes(key))),
      config: { ...config, spaces: config.spaces.filter((s) => s.id !== spaceId), markers: config.markers.filter((m) => !ownIds.has(m.id)) },
      layout: Object.fromEntries(Object.entries(layout).filter(([id]) => !ownIds.has(id))),
    },
  };
}

/** Identities of the space's objects: an edit keeps every object it did not remove. */
export function identities({ config }, spaceId) {
  const space = config.spaces.find((s) => s.id === spaceId);
  return ['rooms', 'wall_segments', 'openings', 'stairs', 'decor'].flatMap((key) => (space[key] ?? []).map((item) => `${key} ${item.id}`))
    .concat(config.markers.filter((m) => m.space === spaceId).map((m) => `markers ${m.id}`));
}

/** Client pixel nearest to a floor point in cm. Browsers report whole pixels to
 * the editor, so aiming between two pixels would land up to a pixel away. */
export async function pixel(host, [x, y]) {
  const p = await toClient(host, x * UNITS_PER_CM, y * UNITS_PER_CM);
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

export async function clickCm(page, host, at) {
  const p = await pixel(host, at);
  await page.mouse.click(p.x, p.y);
}

/** Zoom out with the wheel until the whole rectangle [x1,y1,x2,y2] in cm is on the stage. */
export async function showArea(page, host, [x1, y1, x2, y2]) {
  const svg = stage(host);
  for (let turnOfWheel = 0; turnOfWheel < 12; turnOfWheel++) {
    const box = await svg.boundingBox();
    const [a, b] = [await toFloor(host, box.x, box.y), await toFloor(host, box.x + box.width, box.y + box.height)];
    if (a.x <= x1 * UNITS_PER_CM && a.y <= y1 * UNITS_PER_CM && b.x >= x2 * UNITS_PER_CM && b.y >= y2 * UNITS_PER_CM) return;
    const centre = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
    const at = await pixel(host, [centre.x, centre.y]);
    // the wheel keeps the point under the pointer; the far side of the stage
    // from the area brings the area towards the middle
    await page.mouse.move(Math.min(box.x + box.width - 40, Math.max(box.x + 40, at.x)), Math.min(box.y + box.height - 40, Math.max(box.y + 40, at.y)));
    await page.mouse.wheel(0, 120);
    await settle(host);
  }
  throw new Error(`the stage does not show the area ${[x1, y1, x2, y2].join(', ')} cm`);
}
