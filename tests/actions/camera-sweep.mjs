/**
 * The one-time sweep «from × to × what was before» (houseplan-card#2052): every
 * combination with the camera it must end in, or the reason it is left out.
 * CAMERA-SWEEP.md is made from this file by `npm run actions:table`; the sweep
 * itself is tests/sweep/camera.spec.mjs with a config of its own and is not a
 * part of any regular suite. What it found lives in camera-matrix.mjs.
 */
export const FROM = {
  flat: 'Просмотр 2D', exact: '3D, точный ракурс', free: '3D, свободная камера',
  plan: 'Редактор «План»', decor: 'Редактор «Подложка»', devices: 'Редактор «Устройства»', paint: 'Редактор «Покраска»',
  card: 'Карточка дашборда, 2D', kiosk: 'Киоск',
};
export const TO = {
  floor: 'Другой этаж', created: 'Только что созданный этаж', projection: '2D ↔ 3D',
  'editor-plan': 'Вход в «План»', 'editor-decor': 'Вход в «Подложку»', 'editor-devices': 'Вход в «Устройства»', 'editor-paint': 'Вход в «Покраску»',
  leave: 'Выход из редактора', reload: 'Перезагрузка страницы', cold: 'Холодный запуск', reread: 'План сохранил другой клиент',
};
export const BEFORE = {
  nothing: 'Ничего', moved: 'Менял масштаб и сдвиг', resized: 'Окно меняло размер', rotated: 'Экран поворачивался',
  unfinished: 'Прошлый переход не завершён', during: 'Размер окна сменился во время перехода',
};
/** What a person must see after it. The rules are those of docs/CANVAS.md and docs/ISOMETRIC.md of the product. */
export const ENDS = {
  whole: { sign: 'целиком', text: 'план вписан целиком' },
  kept: { sign: 'как был', text: 'сохранён текущий вид: тот же масштаб и та же точка плана в середине' },
  either: { sign: 'целиком или как был', text: 'план вписан в новое окно целиком или сохранён тот же вид: окно изменилось одновременно с переходом' },
  scale: { sign: 'масштаб', text: 'восстановлен масштаб пользователя, план посередине' },
  view: { sign: 'вид', text: 'восстановлен вид пользователя: и масштаб, и место' },
  pose: { sign: 'целиком, 3D как был', text: 'плоский план вписан целиком, а при возвращении в 3D восстановлена свободная камера' },
  returned: { sign: 'как до «Покраски»', text: 'восстановлен вид, который был до входа в «Покраску»; если окно с тех пор сменило размер, план вписан целиком' },
};
const EDITORS = ['plan', 'decor', 'devices', 'paint'];
const PAGES = ['reload', 'cold'];

/** `{ out }` — left out and why; `{ end }` — a key of ENDS. */
export function combination(from, to, before) {
  const editor = EDITORS.includes(from), enters = to.startsWith('editor-') && to.slice(7);
  if (from === 'kiosk' && (to === 'created' || to === 'projection' || enters || to === 'leave')) return { out: 'в киоске нет этой команды' };
  if (editor && to === 'projection') return { out: 'в редакторе нет кнопки 3D' };
  if (!editor && to === 'leave') return { out: 'это не редактор' };
  if (enters === from) return { out: 'редактор уже открыт' };
  if (before === 'during' && [...PAGES, 'reread'].includes(to)) return { out: 'это не переход внутри страницы: размер до него уже проверен' };
  if (from === 'exact' && before === 'moved') return { out: 'в 3D любой масштаб и сдвиг делают камеру свободной: это её строки' };
  if (to === 'floor' || to === 'created') return { end: 'whole' }; // a floor opens with its own view, whatever the previous one had
  const moved = before === 'moved';
  if (from === 'free') {
    if (enters === 'paint') return { end: 'kept' };
    if (to === 'reread') return { end: before === 'unfinished' ? 'whole' : 'kept' };
    if (to === 'projection' && before === 'unfinished') return { end: 'kept' }; // off and on again: the free camera is still there
    if (PAGES.includes(to)) return { end: 'whole' }; // the free camera of the panel lives in memory only
    return { end: before === 'unfinished' ? 'whole' : 'pose' };
  }
  if (from === 'paint') return { end: to === 'reread' && moved ? 'kept' : to === 'leave' || enters ? 'returned' : 'whole' };
  const flatEditor = enters && enters !== 'paint';
  if (before === 'during' && from !== 'exact' && (flatEditor || to === 'leave')) return { end: 'either' };
  if (editor) { // the working camera of an editor goes along to the next flat place and is not a preference
    if (flatEditor || to === 'leave' || to === 'reread') return { end: 'kept' };
    return { end: moved && !PAGES.includes(to) ? 'kept' : 'whole' };
  }
  // a flat editor opens where the flat plan was, only a change of the projection fits it again
  if (flatEditor && from !== 'exact' && before !== 'unfinished') return { end: 'kept' };
  if (!moved) return { end: 'whole' };
  if (PAGES.includes(to)) return { end: from === 'card' ? 'view' : 'scale' }; // the place is remembered by a card of a dashboard only (#2035)
  return { end: 'kept' };
}
export const COMBINATIONS = Object.keys(FROM).flatMap((from) => Object.keys(TO).flatMap((to) => Object.keys(BEFORE).map((before) => ({ id: `${from} > ${to} > ${before}`, from, to, before, ...combination(from, to, before) }))));
