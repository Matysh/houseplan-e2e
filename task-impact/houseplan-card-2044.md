# House Plan #2044 — retire the manual workstation command

Source: https://github.com/Matysh/houseplan-card/issues/2044

HA E2E changes: required. The straight and corner desk journeys keep testing
the historical detach action on published versions that advertise it. On new
versions they check the saved pair, absence of the action on both widths,
the painted scene after a reload and absence of plan writes. Furniture and
GLB support height and editable elevation are covered by
`demo/smoke_scene_heights.mjs` and `test/scene-heights.test.mjs` in the
product repo.
