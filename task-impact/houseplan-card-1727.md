# Houseplan #1727 — 3D wall-contact outline height

Source: https://github.com/Matysh/houseplan-card/issues/1727

HA E2E changes: not required. This is a read-only 3D presentation correction using existing saved wall/device heights; no HA API, permissions, service, persistence or device control contract changes.

The main repository owns `test/plan-3d-wall-contact.test.mjs` for whole-body overlap, local finite material heights and a narrow taller junction owner, plus `demo/smoke_plan_3d_wall_contact_height.mjs` for actual native outlines at above/partial/ordinary-wall positions. The browser case adopts updated configuration through the normal paired server-read path and verifies both device-height and wall-height changes, unchanged planar layout/contact and no writes. Keep these in their S6/product release routes.
