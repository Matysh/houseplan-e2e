# Отличия кадров E2E

Собирается разбором кадров ([houseplan-card#1923](https://github.com/Matysh/houseplan-card/issues/1923)), вручную не правится.

## Ждут решения владельца

### 1. Настройки пространства: раздел «Plan and scale» стал «Plan», поле «Scale (grid cell size)» исчезло. Похоже на #1843 (единые координаты).

С v2.2.0-beta.6, кадров: 11. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/selective-invalidation/save-real-ack-reloaded.png` | ![](../accepted/admin/selective-invalidation/save-real-ack-reloaded.png) | ![](frames/admin/selective-invalidation/save-real-ack-reloaded.png) | ![](diff/admin/selective-invalidation/save-real-ack-reloaded.png) |

<details><summary>Остальные кадры: 10</summary>

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/settings/space-renamed.png` | ![](../accepted/admin/settings/space-renamed.png) | ![](frames/admin/settings/space-renamed.png) | ![](diff/admin/settings/space-renamed.png) |
| `admin/space-copy-lifecycle/copy-cancel-returned-settings.png` | ![](../accepted/admin/space-copy-lifecycle/copy-cancel-returned-settings.png) | ![](frames/admin/space-copy-lifecycle/copy-cancel-returned-settings.png) | ![](diff/admin/space-copy-lifecycle/copy-cancel-returned-settings.png) |
| `admin/spaces/space-add-dialog.png` | ![](../accepted/admin/spaces/space-add-dialog.png) | ![](frames/admin/spaces/space-add-dialog.png) | ![](diff/admin/spaces/space-add-dialog.png) |
| `first-run-admin/first-space/empty-admin.png` | ![](../accepted/first-run-admin/first-space/empty-admin.png) | ![](frames/first-run-admin/first-space/empty-admin.png) | ![](diff/first-run-admin/first-space/empty-admin.png) |
| `first-run-admin/first-space/first-space-dialog.png` | ![](../accepted/first-run-admin/first-space/first-space-dialog.png) | ![](frames/first-run-admin/first-space/first-space-dialog.png) | ![](diff/first-run-admin/first-space/first-space-dialog.png) |
| `admin/settings/settings-focus-dark.png` | ![](../accepted/admin/settings/settings-focus-dark.png) | ![](frames/admin/settings/settings-focus-dark.png) | ![](diff/admin/settings/settings-focus-dark.png) |
| `admin/settings/settings-focus-light.png` | ![](../accepted/admin/settings/settings-focus-light.png) | ![](frames/admin/settings/settings-focus-light.png) | ![](diff/admin/settings/settings-focus-light.png) |
| `admin/selective-invalidation/save-real-ack-held.png` | ![](../accepted/admin/selective-invalidation/save-real-ack-held.png) | ![](frames/admin/selective-invalidation/save-real-ack-held.png) | ![](diff/admin/selective-invalidation/save-real-ack-held.png) |
| `admin/selective-invalidation/save-real-refusal.png` | ![](../accepted/admin/selective-invalidation/save-real-refusal.png) | ![](frames/admin/selective-invalidation/save-real-refusal.png) | ![](diff/admin/selective-invalidation/save-real-refusal.png) |
| `admin/spaces/space-delete-confirm.png` | ![](../accepted/admin/spaces/space-delete-confirm.png) | ![](frames/admin/spaces/space-delete-confirm.png) | ![](diff/admin/spaces/space-delete-confirm.png) |

</details>

### 2. Сетка редакторов: точки чаще или реже в зависимости от масштаба, шаг больше не равен клетке 5 см; объекты, поставленные тестом, встают на новую сетку. Похоже на #1844 (шаг привязки и адаптивная сетка).

С v2.2.0-beta.6, кадров: 16. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/spaces/space-added.png` | ![](../accepted/admin/spaces/space-added.png) | ![](frames/admin/spaces/space-added.png) | ![](diff/admin/spaces/space-added.png) |

<details><summary>Остальные кадры: 15</summary>

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/editor-plan/room-deleted.png` | ![](../accepted/admin/editor-plan/room-deleted.png) | ![](frames/admin/editor-plan/room-deleted.png) | ![](diff/admin/editor-plan/room-deleted.png) |
| `admin/opening-features/independent-leaves-saved.png` | ![](../accepted/admin/opening-features/independent-leaves-saved.png) | ![](frames/admin/opening-features/independent-leaves-saved.png) | ![](diff/admin/opening-features/independent-leaves-saved.png) |
| `admin/editor-plan/room-delete-before.png` | ![](../accepted/admin/editor-plan/room-delete-before.png) | ![](frames/admin/editor-plan/room-delete-before.png) | ![](diff/admin/editor-plan/room-delete-before.png) |
| `admin/editor-plan/beta5-room-label-delete-history.png` | ![](../accepted/admin/editor-plan/beta5-room-label-delete-history.png) | ![](frames/admin/editor-plan/beta5-room-label-delete-history.png) | ![](diff/admin/editor-plan/beta5-room-label-delete-history.png) |
| `admin/editor-plan/walls-inside-free-contour-undone.png` | ![](../accepted/admin/editor-plan/walls-inside-free-contour-undone.png) | ![](frames/admin/editor-plan/walls-inside-free-contour-undone.png) | ![](diff/admin/editor-plan/walls-inside-free-contour-undone.png) |
| `admin/editor-plan/node-after.png` | ![](../accepted/admin/editor-plan/node-after.png) | ![](frames/admin/editor-plan/node-after.png) | ![](diff/admin/editor-plan/node-after.png) |
| `admin/editor-plan/node-before.png` | ![](../accepted/admin/editor-plan/node-before.png) | ![](frames/admin/editor-plan/node-before.png) | ![](diff/admin/editor-plan/node-before.png) |
| `admin/editor-plan/resize-before.png` | ![](../accepted/admin/editor-plan/resize-before.png) | ![](frames/admin/editor-plan/resize-before.png) | ![](diff/admin/editor-plan/resize-before.png) |
| `admin/editor-plan/walls-room-saved.png` | ![](../accepted/admin/editor-plan/walls-room-saved.png) | ![](frames/admin/editor-plan/walls-room-saved.png) | ![](diff/admin/editor-plan/walls-room-saved.png) |
| `admin/regressions-beta4-extra/promotion-real-refusal.png` | ![](../accepted/admin/regressions-beta4-extra/promotion-real-refusal.png) | ![](frames/admin/regressions-beta4-extra/promotion-real-refusal.png) | ![](diff/admin/regressions-beta4-extra/promotion-real-refusal.png) |
| `admin/editor-plan/node-after-reload.png` | ![](../accepted/admin/editor-plan/node-after-reload.png) | ![](frames/admin/editor-plan/node-after-reload.png) | ![](diff/admin/editor-plan/node-after-reload.png) |
| `admin/editor-plan/resize-after.png` | ![](../accepted/admin/editor-plan/resize-after.png) | ![](frames/admin/editor-plan/resize-after.png) | ![](diff/admin/editor-plan/resize-after.png) |
| `admin/room-face-spurs/open-perimeter-no-room.png` | ![](../accepted/admin/room-face-spurs/open-perimeter-no-room.png) | ![](frames/admin/room-face-spurs/open-perimeter-no-room.png) | ![](diff/admin/room-face-spurs/open-perimeter-no-room.png) |
| `admin/room-face-spurs/dangling-wall-room-hover.png` | ![](../accepted/admin/room-face-spurs/dangling-wall-room-hover.png) | ![](frames/admin/room-face-spurs/dangling-wall-room-hover.png) | ![](diff/admin/room-face-spurs/dangling-wall-room-hover.png) |
| `admin/regressions-beta4/resize-held-before-up.png` | ![](../accepted/admin/regressions-beta4/resize-held-before-up.png) | ![](frames/admin/regressions-beta4/resize-held-before-up.png) | ![](diff/admin/regressions-beta4/resize-held-before-up.png) |

</details>

### 3. Панель свойств и быстрые действия: ненужные поля скрыты, вверху корзина, внизу Cancel и Save, в шапке выбор шага, нет кнопки Thickness, карточка мебели на узком экране стала строкой кнопок. Похоже на #1924.

С v2.2.0-beta.6, кадров: 25. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/mixed-opening-sections/mixed-opening-draft.png` | ![](../accepted/admin/mixed-opening-sections/mixed-opening-draft.png) | ![](frames/admin/mixed-opening-sections/mixed-opening-draft.png) | ![](diff/admin/mixed-opening-sections/mixed-opening-draft.png) |

<details><summary>Остальные кадры: 24</summary>

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/opening-features/sliding-manual-door-after-reload.png` | ![](../accepted/admin/opening-features/sliding-manual-door-after-reload.png) | ![](frames/admin/opening-features/sliding-manual-door-after-reload.png) | ![](diff/admin/opening-features/sliding-manual-door-after-reload.png) |
| `admin/mixed-opening-sections/mixed-door-after-reload.png` | ![](../accepted/admin/mixed-opening-sections/mixed-door-after-reload.png) | ![](frames/admin/mixed-opening-sections/mixed-door-after-reload.png) | ![](diff/admin/mixed-opening-sections/mixed-door-after-reload.png) |
| `first-run-admin/house-journey/10-furniture.png` | ![](../accepted/first-run-admin/house-journey/10-furniture.png) | ![](frames/first-run-admin/house-journey/10-furniture.png) | ![](diff/first-run-admin/house-journey/10-furniture.png) |
| `first-run-admin/house-journey/11-furniture-moved.png` | ![](../accepted/first-run-admin/house-journey/11-furniture-moved.png) | ![](frames/first-run-admin/house-journey/11-furniture-moved.png) | ![](diff/first-run-admin/house-journey/11-furniture-moved.png) |
| `first-run-admin/house-journey/12-furniture-rotated.png` | ![](../accepted/first-run-admin/house-journey/12-furniture-rotated.png) | ![](frames/first-run-admin/house-journey/12-furniture-rotated.png) | ![](diff/first-run-admin/house-journey/12-furniture-rotated.png) |
| `admin/settings/marker-after-reload.png` | ![](../accepted/admin/settings/marker-after-reload.png) | ![](frames/admin/settings/marker-after-reload.png) | ![](diff/admin/settings/marker-after-reload.png) |
| `admin/settings/marker-display-changed.png` | ![](../accepted/admin/settings/marker-display-changed.png) | ![](frames/admin/settings/marker-display-changed.png) | ![](diff/admin/settings/marker-display-changed.png) |
| `admin/editor-devices/device-settings.png` | ![](../accepted/admin/editor-devices/device-settings.png) | ![](frames/admin/editor-devices/device-settings.png) | ![](diff/admin/editor-devices/device-settings.png) |
| `admin/editor-plan/walls-room-dialog.png` | ![](../accepted/admin/editor-plan/walls-room-dialog.png) | ![](frames/admin/editor-plan/walls-room-dialog.png) | ![](diff/admin/editor-plan/walls-room-dialog.png) |
| `admin/settings/room-renamed.png` | ![](../accepted/admin/settings/room-renamed.png) | ![](frames/admin/settings/room-renamed.png) | ![](diff/admin/settings/room-renamed.png) |
| `first-run-admin/first-space/beta5-native-diagonal-saved.png` | ![](../accepted/first-run-admin/first-space/beta5-native-diagonal-saved.png) | ![](frames/first-run-admin/first-space/beta5-native-diagonal-saved.png) | ![](diff/first-run-admin/first-space/beta5-native-diagonal-saved.png) |
| `first-run-admin/first-space/first-space-created.png` | ![](../accepted/first-run-admin/first-space/first-space-created.png) | ![](frames/first-run-admin/first-space/first-space-created.png) | ![](diff/first-run-admin/first-space/first-space-created.png) |
| `first-run-admin/first-space/exact-first-space-moved.png` | ![](../accepted/first-run-admin/first-space/exact-first-space-moved.png) | ![](frames/first-run-admin/first-space/exact-first-space-moved.png) | ![](diff/first-run-admin/first-space/exact-first-space-moved.png) |
| `first-run-admin/first-space/single-space-narrow-header.png` | ![](../accepted/first-run-admin/first-space/single-space-narrow-header.png) | ![](frames/first-run-admin/first-space/single-space-narrow-header.png) | ![](diff/first-run-admin/first-space/single-space-narrow-header.png) |
| `admin/device-settings-scroll/device-scroll-1280.png` | ![](../accepted/admin/device-settings-scroll/device-scroll-1280.png) | ![](frames/admin/device-settings-scroll/device-scroll-1280.png) | ![](diff/admin/device-settings-scroll/device-scroll-1280.png) |
| `admin/editor-devices/properties-card-1023.png` | ![](../accepted/admin/editor-devices/properties-card-1023.png) | ![](frames/admin/editor-devices/properties-card-1023.png) | ![](diff/admin/editor-devices/properties-card-1023.png) |
| `admin/device-settings-scroll/device-scroll-1000.png` | ![](../accepted/admin/device-settings-scroll/device-scroll-1000.png) | ![](frames/admin/device-settings-scroll/device-scroll-1000.png) | ![](diff/admin/device-settings-scroll/device-scroll-1000.png) |
| `admin/editor-devices/properties-size.png` | ![](../accepted/admin/editor-devices/properties-size.png) | ![](frames/admin/editor-devices/properties-size.png) | ![](diff/admin/editor-devices/properties-size.png) |
| `admin/isometric-product/card-editor-is-flat.png` | ![](../accepted/admin/isometric-product/card-editor-is-flat.png) | ![](frames/admin/isometric-product/card-editor-is-flat.png) | — |
| `admin/isometric-product/desk-corner-detached.png` | ![](../accepted/admin/isometric-product/desk-corner-detached.png) | ![](frames/admin/isometric-product/desk-corner-detached.png) | — |
| `admin/isometric-product/desk-corner-detachment-undone.png` | ![](../accepted/admin/isometric-product/desk-corner-detachment-undone.png) | ![](frames/admin/isometric-product/desk-corner-detachment-undone.png) | — |
| `admin/isometric-product/desk-detached.png` | ![](../accepted/admin/isometric-product/desk-detached.png) | ![](frames/admin/isometric-product/desk-detached.png) | — |
| `admin/isometric-product/desk-detachment-undone.png` | ![](../accepted/admin/isometric-product/desk-detachment-undone.png) | ![](frames/admin/isometric-product/desk-detachment-undone.png) | — |
| `admin/isometric-product/panel-editor-is-flat.png` | ![](../accepted/admin/isometric-product/panel-editor-is-flat.png) | ![](frames/admin/isometric-product/panel-editor-is-flat.png) | — |

</details>

### 4. Выделение: стена подсвечена синим с точками A и B и размерами вместо оранжевой заливки, у двери и окна появилась синяя рамка. Похоже на #1924.

С v2.2.0-beta.6, кадров: 3. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `first-run-admin/house-journey/05-thickness.png` | ![](../accepted/first-run-admin/house-journey/05-thickness.png) | ![](frames/first-run-admin/house-journey/05-thickness.png) | ![](diff/first-run-admin/house-journey/05-thickness.png) |

<details><summary>Остальные кадры: 2</summary>

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `first-run-admin/house-journey/08-door-moved.png` | ![](../accepted/first-run-admin/house-journey/08-door-moved.png) | ![](frames/first-run-admin/house-journey/08-door-moved.png) | ![](diff/first-run-admin/house-journey/08-door-moved.png) |
| `admin/regressions-beta4/held-centre-shoulders-and-tick.png` | ![](../accepted/admin/regressions-beta4/held-centre-shoulders-and-tick.png) | ![](frames/admin/regressions-beta4/held-centre-shoulders-and-tick.png) | ![](diff/admin/regressions-beta4/held-centre-shoulders-and-tick.png) |

</details>

### 5. Редактор оформления с подложкой: над подсказкой появилась кнопка Set distance, план чуть меньше (128 % вместо 130 %).

С v2.2.0-beta.6, кадров: 6. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/editor-decor/backdrop-before.png` | ![](../accepted/admin/editor-decor/backdrop-before.png) | ![](frames/admin/editor-decor/backdrop-before.png) | — |

<details><summary>Остальные кадры: 5</summary>

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/editor-decor/backdrop-moved.png` | ![](../accepted/admin/editor-decor/backdrop-moved.png) | ![](frames/admin/editor-decor/backdrop-moved.png) | — |
| `admin/editor-decor/furniture-placed.png` | ![](../accepted/admin/editor-decor/furniture-placed.png) | ![](frames/admin/editor-decor/furniture-placed.png) | — |
| `admin/editor-decor/image-placed.png` | ![](../accepted/admin/editor-decor/image-placed.png) | ![](frames/admin/editor-decor/image-placed.png) | — |
| `admin/editor-decor/shapes-before.png` | ![](../accepted/admin/editor-decor/shapes-before.png) | ![](frames/admin/editor-decor/shapes-before.png) | — |
| `admin/editor-decor/shapes-drawn.png` | ![](../accepted/admin/editor-decor/shapes-drawn.png) | ![](frames/admin/editor-decor/shapes-drawn.png) | — |

</details>

### 6. Объекты после перетаскивания и копирования стоят в другом месте: тот же жест теста теперь даёт другое число сантиметров, потому что клетка стала фиксированной.

С v2.2.0-beta.6, кадров: 17. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/editor-devices/device-moved.png` | ![](../accepted/admin/editor-devices/device-moved.png) | ![](frames/admin/editor-devices/device-moved.png) | ![](diff/admin/editor-devices/device-moved.png) |

<details><summary>Остальные кадры: 16</summary>

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/editor-devices/device-copied.png` | ![](../accepted/admin/editor-devices/device-copied.png) | ![](frames/admin/editor-devices/device-copied.png) | ![](diff/admin/editor-devices/device-copied.png) |
| `admin/editor-devices/beta5-device-delete-history.png` | ![](../accepted/admin/editor-devices/beta5-device-delete-history.png) | ![](frames/admin/editor-devices/beta5-device-delete-history.png) | ![](diff/admin/editor-devices/beta5-device-delete-history.png) |
| `admin/space-copy-lifecycle/copy-composition-11-after-reload.png` | ![](../accepted/admin/space-copy-lifecycle/copy-composition-11-after-reload.png) | ![](frames/admin/space-copy-lifecycle/copy-composition-11-after-reload.png) | ![](diff/admin/space-copy-lifecycle/copy-composition-11-after-reload.png) |
| `admin/space-copy-lifecycle/copy-composition-01-after-reload.png` | ![](../accepted/admin/space-copy-lifecycle/copy-composition-01-after-reload.png) | ![](frames/admin/space-copy-lifecycle/copy-composition-01-after-reload.png) | ![](diff/admin/space-copy-lifecycle/copy-composition-01-after-reload.png) |
| `admin/editor-plan/resize-after-reload.png` | ![](../accepted/admin/editor-plan/resize-after-reload.png) | ![](frames/admin/editor-plan/resize-after-reload.png) | ![](diff/admin/editor-plan/resize-after-reload.png) |
| `admin/editor-decor/backdrop-after-reload.png` | ![](../accepted/admin/editor-decor/backdrop-after-reload.png) | ![](frames/admin/editor-decor/backdrop-after-reload.png) | ![](diff/admin/editor-decor/backdrop-after-reload.png) |
| `admin/editor-plan/walls-after-reload.png` | ![](../accepted/admin/editor-plan/walls-after-reload.png) | ![](frames/admin/editor-plan/walls-after-reload.png) | ![](diff/admin/editor-plan/walls-after-reload.png) |
| `admin/editor-decor/shapes-after-reload.png` | ![](../accepted/admin/editor-decor/shapes-after-reload.png) | ![](frames/admin/editor-decor/shapes-after-reload.png) | ![](diff/admin/editor-decor/shapes-after-reload.png) |
| `admin/editor-decor/furniture-after-reload.png` | ![](../accepted/admin/editor-decor/furniture-after-reload.png) | ![](frames/admin/editor-decor/furniture-after-reload.png) | ![](diff/admin/editor-decor/furniture-after-reload.png) |
| `admin/editor-decor/image-after-reload.png` | ![](../accepted/admin/editor-decor/image-after-reload.png) | ![](frames/admin/editor-decor/image-after-reload.png) | ![](diff/admin/editor-decor/image-after-reload.png) |
| `admin/device-height-132/selected-copy-of-raised-led.png` | ![](../accepted/admin/device-height-132/selected-copy-of-raised-led.png) | ![](frames/admin/device-height-132/selected-copy-of-raised-led.png) | ![](diff/admin/device-height-132/selected-copy-of-raised-led.png) |
| `admin/editor-devices/device-after-reload.png` | ![](../accepted/admin/editor-devices/device-after-reload.png) | ![](frames/admin/editor-devices/device-after-reload.png) | ![](diff/admin/editor-devices/device-after-reload.png) |
| `admin/selective-invalidation/copy-after-refused-save.png` | ![](../accepted/admin/selective-invalidation/copy-after-refused-save.png) | ![](frames/admin/selective-invalidation/copy-after-refused-save.png) | ![](diff/admin/selective-invalidation/copy-after-refused-save.png) |
| `admin/static-sync/real-connection-handoff-lower-revision.png` | ![](../accepted/admin/static-sync/real-connection-handoff-lower-revision.png) | ![](frames/admin/static-sync/real-connection-handoff-lower-revision.png) | ![](diff/admin/static-sync/real-connection-handoff-lower-revision.png) |
| `admin/static-sync/config-and-legacy-refreshed.png` | ![](../accepted/admin/static-sync/config-and-legacy-refreshed.png) | ![](frames/admin/static-sync/config-and-legacy-refreshed.png) | ![](diff/admin/static-sync/config-and-legacy-refreshed.png) |
| `admin/static-sync/virtual-light-after-layout.png` | ![](../accepted/admin/static-sync/virtual-light-after-layout.png) | ![](frames/admin/static-sync/virtual-light-after-layout.png) | ![](diff/admin/static-sync/virtual-light-after-layout.png) |

</details>

### 7. Подписи комнат и отдельные значки сдвинуты на 1–4 пикселя после перехода на сантиметры, стены на месте.

С v2.2.0-beta.6, кадров: 8. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/regressions-beta4/promotion-after-reload.png` | ![](../accepted/admin/regressions-beta4/promotion-after-reload.png) | ![](frames/admin/regressions-beta4/promotion-after-reload.png) | ![](diff/admin/regressions-beta4/promotion-after-reload.png) |

<details><summary>Остальные кадры: 7</summary>

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/regressions-beta4/promotion-residual-after-reload.png` | ![](../accepted/admin/regressions-beta4/promotion-residual-after-reload.png) | ![](frames/admin/regressions-beta4/promotion-residual-after-reload.png) | ![](diff/admin/regressions-beta4/promotion-residual-after-reload.png) |
| `admin/regressions-beta4-extra/composite-after-reload.png` | ![](../accepted/admin/regressions-beta4-extra/composite-after-reload.png) | ![](frames/admin/regressions-beta4-extra/composite-after-reload.png) | ![](diff/admin/regressions-beta4-extra/composite-after-reload.png) |
| `admin/room-face-spurs/dangling-wall-after-real-reload.png` | ![](../accepted/admin/room-face-spurs/dangling-wall-after-real-reload.png) | ![](frames/admin/room-face-spurs/dangling-wall-after-real-reload.png) | ![](diff/admin/room-face-spurs/dangling-wall-after-real-reload.png) |
| `admin/regressions-beta4-extra/dependent-corner-after-reload.png` | ![](../accepted/admin/regressions-beta4-extra/dependent-corner-after-reload.png) | ![](frames/admin/regressions-beta4-extra/dependent-corner-after-reload.png) | ![](diff/admin/regressions-beta4-extra/dependent-corner-after-reload.png) |
| `admin/regressions-beta4/incident-resize-after-reload.png` | ![](../accepted/admin/regressions-beta4/incident-resize-after-reload.png) | ![](frames/admin/regressions-beta4/incident-resize-after-reload.png) | ![](diff/admin/regressions-beta4/incident-resize-after-reload.png) |
| `admin/editor-plan/room-recreated-after-reload.png` | ![](../accepted/admin/editor-plan/room-recreated-after-reload.png) | ![](frames/admin/editor-plan/room-recreated-after-reload.png) | ![](diff/admin/editor-plan/room-recreated-after-reload.png) |
| `admin/regressions-beta4/contact-history-after-reload.png` | ![](../accepted/admin/regressions-beta4/contact-history-after-reload.png) | ![](frames/admin/regressions-beta4/contact-history-after-reload.png) | ![](diff/admin/regressions-beta4/contact-history-after-reload.png) |

</details>

### 8. Новая надпись получает размер 4,8 см вместо 135,8 см. На просторном этаже её не видно: на кадре после перезагрузки «Outside 16.3 °C» пропала.

С v2.2.0-beta.6, кадров: 2. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/editor-decor/text-after-reload.png` | ![](../accepted/admin/editor-decor/text-after-reload.png) | ![](frames/admin/editor-decor/text-after-reload.png) | ![](diff/admin/editor-decor/text-after-reload.png) |

<details><summary>Остальные кадры: 1</summary>

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/editor-decor/text-dialog.png` | ![](../accepted/admin/editor-decor/text-dialog.png) | ![](frames/admin/editor-decor/text-dialog.png) | ![](diff/admin/editor-decor/text-dialog.png) |

</details>

### 9. Разделение комнаты: новая комната «Right child» теперь справа, раньше была слева. Толщина 10 см задана одной стене, а не всей комнате: сценарий идёт через «Свойства», прежнего инструмента нет.

С v2.2.0-beta.6, кадров: 1. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/regressions-beta4/split-thickness-after-reload.png` | ![](../accepted/admin/regressions-beta4/split-thickness-after-reload.png) | ![](frames/admin/regressions-beta4/split-thickness-after-reload.png) | ![](diff/admin/regressions-beta4/split-thickness-after-reload.png) |

### 10. На этаже один диван, и он занимает весь экран. Раньше вокруг оставалось место.

С v2.2.0-beta.6, кадров: 1. [Прогон](https://github.com/Matysh/houseplan-e2e/actions/runs/51328182559).

| Кадр | Было | Стало | Разница |
| --- | --- | --- | --- |
| `admin/space-copy-lifecycle/copy-composition-10-after-reload.png` | ![](../accepted/admin/space-copy-lifecycle/copy-composition-10-after-reload.png) | ![](frames/admin/space-copy-lifecycle/copy-composition-10-after-reload.png) | ![](diff/admin/space-copy-lifecycle/copy-composition-10-after-reload.png) |

## Ошибки

- [#1949](https://github.com/Matysh/houseplan-card/issues/1949): План открыт не вписанным, часть этажа за краем экрана. С v2.2.0-beta.6: `admin/panel-profiles/profile-url-local-precedence.png`, `admin/spaces/space-deleted.png`, `mobile/panel-kiosk/native-mobile-kiosk.png`.

## Шум съёмки, причину нужно убрать

- В кадре напечатан размер архива, а он растёт вместе с планом. Сценарий теперь режет архив до постоянного размера и снимает кадр под другим именем. С v2.2.0-beta.6: `admin/transfer-import/import-refused-damaged-zip.png`.
