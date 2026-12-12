# Portal Punch project guidance

This file is the project's instructions for coding assistants. Read the
[README](README.md) for the player experience and
[CONTRIBUTING.md](CONTRIBUTING.md) for shared development commands.

## Where to work

- [iwsdk.config.json](iwsdk.config.json) selects the scene, assets, components,
  and XR settings. The entry point passes the generated project options to
  `World.create()`.
- [docs/architecture.md](docs/architecture.md) maps gameplay, input, and UI to
  the source files. Keep its diagrams aligned with changes to the game flow.
- Use Node.js 24 and the npm lockfile. Keep changes focused, and leave original
  art exports, captures, certificates, and other local files out of Git.

## IWSDK conventions

- Import Three.js through `@iwsdk/core`. Assets must work in both the editor
  and the runtime. Register them in `src/assets.ts`, and reference manifest IDs
  from the scene JSON in `public/scenes/`.
- Define authorable state in `src/components.ts`. Use entity queries and reuse
  temporary objects inside the frame loop. Create and dispose scene entities
  through the SDK.
- Keep the HUD in `public/ui/`. UIKitML uses centimeters for numeric sizes.
  Menu controls must remain usable with controllers and tracked hands.
- Keep **Enter VR** available to compatible browsers. When a person tests on
  Quest, use a normal session so their headset and controllers stay in control.
  Leave the desktop showcase and the production build free of emulator tools.
- Consult the pinned IWSDK reference for unfamiliar APIs. Use the local SDK
  skills when installed. They are SDK references, while this file holds the
  project-specific rules.

## Verify and maintain

- Run formatting checks, typecheck, unit tests, and the production build before
  handing off code changes. Check XR behavior in an active immersive session.
  A desktop preview confirms rendering only.
- Update this file in the same change when project conventions or verification
  commands change. Review it when upgrading IWSDK.
- This file is maintained in Git by the project. IWSDK may report outdated
  SDK guidance, but development startup is configured to warn only.
