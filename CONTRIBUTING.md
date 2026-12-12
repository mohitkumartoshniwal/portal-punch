# Contributing to Portal Punch

Start with the [README](README.md#run-locally) to run the game. See the
[architecture guide](docs/architecture.md) to find the code you want to change.

## Before opening a pull request

```sh
npm run format:check
npm run typecheck
npm test
npm run build
```

Use `npm run format` to apply the repository's formatting. GitHub Actions
runs the same checks on pushes and pull requests.

When a change affects gameplay, try it in VR if you can. In a pull request,
describe what the player will notice and whether you tested with a headset or
the desktop emulator.

## Try a punch on desktop

With the development server running, click **Enter VR**. In the right controller
controls, set `X` to `0.04`, `Y` to `-0.20`, and `Z` to `-0.20`. Paste
`-0.50` into the Z field in one edit and press Enter to simulate the punch.
Bring Z back to `-0.20` before punching again.

## Try the production build

```sh
npm run build
npm run preview -- --host 0.0.0.0 --port 43179 --strictPort
```

Open the printed network URL in Quest Browser while on the same Wi-Fi.
The preview shows the arena showcase when opened on a desktop without
immersive VR support.

### Optional end-to-end checks

- **Browser**. With the production preview running, run `npm run test:preview`
  in a second terminal. If the browser is missing, run
  `npx playwright install chromium`.
- **VR emulator**. Run `npx iwsdk dev up --ai-mode agent`, then check
  `npm run dev:status` until `browserCommandReady` is true. Run
  `npm run test:xr` to exercise the practice round, scoring, tracking
  recovery, and results screen.

## Deploy to Vercel

Import the GitHub repository and select the repository root. [vercel.json](vercel.json)
uses the Vite preset, installs with `npm ci`, builds with `npm run build`, and
serves `dist/`. Use Node.js 24. The game needs no environment variables.
After deploying, open the HTTPS URL in Quest Browser to check that **Enter VR**
works.
