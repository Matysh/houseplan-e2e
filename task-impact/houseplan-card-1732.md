# Houseplan #1732 — stock furniture physical shadows

Source: https://github.com/Matysh/houseplan-card/issues/1732

HA E2E changes: not required. This is a read-only WebGL shadow geometry correction. HA APIs, device control, permissions, persistence and configuration schema are unchanged.

Main-repository coverage: `test/stock-shadow-geometry.test.mjs` verifies meaningful empty/solid regions, shared asset ownership, material ranges, rotation/reflections, resizing/elevation and bounded proxy complexity. `demo/smoke_stock_physical_shadows.mjs` compares real GPU point-light and sunlight frames against the previous bounding box for a bed, table, chair and solid cabinet, plus texture cutouts and BLEND glass; it verifies retained floor shadows and depth atlas reuse on camera motion. These remain in the native S6/product release routes.
