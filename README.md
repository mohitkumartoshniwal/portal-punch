# Portal Punch

**Punch green orbs. Dodge red mines. Beat your best.**

Portal Punch is a browser-based VR reaction game for Meta Quest 3 and 3S.
Five moving portals fire targets into the arena. Orbs speed up as you score,
and mines make you move your head and shoulders between punches. Play with
one controller, both controllers, or both tracked hands.

![Portal Punch arena with five glowing portals, a green orb, a red mine, and a pair of boxing gloves](docs/images/portal-punch.png)

## Play

Clear some space around your arms, then open the game in Quest Browser and
select **Enter VR**. You can play seated or standing. Punch the calibration orb
to set your reach, then try one unscored punch and one unscored dodge.

```mermaid
flowchart TD
    Enter["Enter VR"] --> Calibrate["Punch the calibration orb"]
    Calibrate --> Practice["Practice one punch and one dodge"]
    Practice --> Countdown["3–2–1"]
    Countdown --> Run["Scored round"]
    Run -->|"Five consecutive misses or a mine hits you"| Results["Results and personal best"]
    Results -->|"Play Again"| Calibrate
    Results -->|"Exit VR"| Enter
```

- A green orb hit scores one point and resets your miss streak.
- A red mine ends the run if it hits your head or upper body. Lean aside to dodge it.
- Your best score is saved in the current browser.

## Run locally

Use **Node.js 24** and npm. From the repository root, run the following commands.

```sh
npm ci
npm run dev
```

| Where             | How to open it                                                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Quest Browser** | Connect your headset and computer to the same Wi-Fi. Open the network HTTPS URL printed by the server, accept its local development certificate if prompted, and select **Enter VR**. |
| **Desktop**       | Open [https://localhost:8081/](https://localhost:8081/) in Chrome or Edge and select **Enter VR** to use the headset emulator.                                                        |

If the development server fails to start, use the [production preview](CONTRIBUTING.md#try-the-production-build) to play locally on Quest.

## Explore the project

Portal Punch uses [Immersive Web SDK](https://iwsdk.dev/), TypeScript, and Vite.
The arena, scoring, controller input, and presentation are separate so you can
find the part you want to change.

- [How the game works](docs/architecture.md) maps the code and shows what happens in a frame.
- [Contributing](CONTRIBUTING.md) covers development, testing, and deployment.
- [AGENTS.md](AGENTS.md) contains the project instructions for coding assistants.

## License

Portal Punch is released under the [MIT License](LICENSE). Third-party
dependencies and fonts retain their own licenses. The production build
includes their notices in `dist/`.
