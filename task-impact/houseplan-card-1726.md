# Houseplan #1726 — 3D low-wall light

Source: https://github.com/Matysh/houseplan-card/issues/1726

HA E2E changes: not required. The change reads the existing canonical wall height and live light state; it adds no HA protocol, authorization, write, service or persistence behavior.

The main repository owns an actual Chromium/WebGL regression in `demo/smoke_plan_3d_low_wall_light.mjs`: same scene with low/full-height walls, rays over/through the body, live upper-face lighting, point lamp and elevated LED, on/off states, and no writes. Keep it in S6 and the browser release catalog. Existing real HA startup/control cases remain unchanged.
