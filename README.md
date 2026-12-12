# Portal Punch

A WebXR reaction game for Meta Quest 3 and 3S. Punch green orbs, dodge red
mines, and beat your personal best. Play with either controller, both
controllers, or both tracked hands.

## Quick start

Install Node.js 24 and run these commands from the project root.

```sh
npm ci
npm run dev
```

- **Quest**. Connect the headset and PC to the same Wi-Fi. Open the network
  HTTPS address printed by the dev server in Quest Browser, accept the local
  development certificate if prompted, and select **Enter VR**.
- **Desktop**. Open [https://localhost:8081/](https://localhost:8081/) in
  Chrome or Edge. **Enter VR** starts an emulated headset session through IWER,
  IWSDK's desktop WebXR emulator.

If the IWSDK launcher cannot start, the built-in HTTPS production preview can
serve a physical headset on the same Wi-Fi.

```sh
npm run build
npm run preview -- --host 0.0.0.0 --port 43179 --strictPort
```

Use the printed **Network** address in Quest Browser. The desktop production
preview shows the arena showcase.

## Play

1. Clear arm space, then sit or stand facing the center of your play area.
2. Punch the green calibration orb, then try one practice punch and one
   practice dodge. Both are unscored. The countdown starts the run.
3. Punch incoming green orbs to score and reset your miss streak. Five
   consecutive misses end the run.
4. Dodge mines with your head and shoulders. A glove can pass through them.
5. On the results screen, point and use the controller trigger or a hand pinch
   to choose **Play Again**, **Recenter**, or **Exit VR**.

To punch in the desktop emulator, set **Controller [R]** to
`X = 0.04`, `Y = -0.20`, and `Z = -0.20`. Then paste `-0.50` into Z
in one edit and press Enter. Pull Z back before the next punch.

## Code map

| File | Responsibility |
| --- | --- |
| [src/index.ts](src/index.ts) | Starts the SDK world and connects the **Enter VR** button. |
| [src/game/system.ts](src/game/system.ts) | Runs calibration, gameplay, target scheduling, feedback, and results. |
| [src/game/rules.ts](src/game/rules.ts) | Holds gameplay settings and pure functions for scoring, collision, and launch planning. |
| [src/game/flight.ts](src/game/flight.ts) | Moves targets and checks mine contact against the player. |
| [src/input.ts](src/input.ts) and [src/game/tracking.ts](src/game/tracking.ts) | Read controller and hand poses and send controller haptics. |
| [src/arena.ts](src/arena.ts) and [src/scene-assets](src/scene-assets/) | Position and render the five portals, gloves, and targets. |
| [src/panel.ts](src/panel.ts) and [public/ui](public/ui/) | Render the countdown, score, and results in VR. |
| [src/audio.ts](src/audio.ts) | Synthesizes sound effects with Web Audio. |

Start in [src/game/rules.ts](src/game/rules.ts) to tune portal placement,
orb speed, strike reach, or difficulty. Positions and radii use meters.
Flight and cooldown durations use seconds. Controller pulse durations use
milliseconds.

The optimized GLBs in [public/models](public/models/) are ready to use.
The normal run and build commands require no model generation step.

## Checks

```sh
npm run format:check
npm run typecheck
npm test
npm run build
```

Run `npm run format` to apply the shared formatter. GitHub Actions runs
the checks above on pushes and pull requests.

For browser smoke tests, start the production preview as described above
and run `npm run test:preview` in another terminal. Install the browser with
`npx playwright install chromium` if needed. For immersive smoke tests,
run `npx iwsdk dev up --ai-mode agent`, wait for `npx iwsdk dev status`
to report `browserCommandReady`, then run `npm run test:xr`.

Captured screenshots, test logs, original art exports, and local certificates
are ignored by Git.

## Build output

`npm run build` creates the static site in `dist/`. Serve it over HTTPS for
Quest Browser. The build includes notices for its bundled fonts and SDK.

## Deploy to Vercel

Import the GitHub repository into Vercel and use the repository root as the
project root. [vercel.json](vercel.json) selects Vite, installs from the lockfile
with `npm ci`, runs `npm run build`, and serves `dist/`. Use Node.js 24.x.
The game requires no environment variables.

## License

Portal Punch is released under the [MIT License](LICENSE). Third-party
dependencies and fonts retain their own licenses. The production build
includes their notices in `dist/`.
