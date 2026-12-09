# houseplan-card #1729 — room label height

Source issue: https://github.com/Matysh/houseplan-card/issues/1729
Source implementation: 180d2a39b02be85428f6c0ac2c487d65bcb9bc66

HA E2E scenario change: not required. The feature adds one typed per-space display setting, room_label_height_cm (0–600 cm; unset means 30 cm), through the existing configuration save/reload and import/export paths. No HA endpoint, storage protocol, permissions, service call, or device binding changes.

The addressed scene-height browser witness covers preview, save, reopen, clear-to-default, displayed readings, and independent spaces. Backend scene-height tests cover accepted/rejected values and plan-only export. The fixed beta HA journeys, first-run and upgrade groups remain required; they validate the installed package and the existing shared configuration/permission boundaries. This note does not claim that a new real-HA feature-specific scenario has been executed.
