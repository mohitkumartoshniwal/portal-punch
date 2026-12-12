# How Portal Punch works

The app loads a scene and its assets once. During an immersive session, it
reads the player's movement every frame, advances any incoming targets, and
updates the score and feedback.

```mermaid
flowchart TD
    Config["Project configuration, scene, and assets"] --> World["IWSDK world"]
    World --> Game["Game loop"]
    Tracking["Headset and hand or controller tracking"] --> Game
    Game --> Rules["Target planning, collision, and scoring"]
    Rules -->|"Hits, misses, and dodges"| Game
    Game --> Arena["Portals, gloves, and flying targets"]
    Game --> Feedback["Scoreboard, sound, and controller vibration"]
```

## Where to make a change

| To change                                                    | Start here                                                                                      |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| How the app starts or enters VR                              | [`src/index.ts`](../src/index.ts) and [`iwsdk.config.json`](../iwsdk.config.json)               |
| Practice, countdown, scoring flow, and results               | [`src/game/system.ts`](../src/game/system.ts)                                                   |
| Portal positions, target speed, hit detection, or difficulty | [`src/game/rules.ts`](../src/game/rules.ts) and [`src/game/flight.ts`](../src/game/flight.ts)   |
| Hand and controller tracking                                 | [`src/input.ts`](../src/input.ts) and [`src/game/tracking.ts`](../src/game/tracking.ts)         |
| Portal, glove, and target appearance                         | [`src/arena.ts`](../src/arena.ts) and [`src/scene-assets/`](../src/scene-assets/)               |
| Scoreboard or menu text                                      | [`src/panel.ts`](../src/panel.ts) and [`public/ui/board.uikitml`](../public/ui/board.uikitml)   |
| Sound and the floating point marker                          | [`src/audio.ts`](../src/audio.ts) and [`src/game/point-effect.ts`](../src/game/point-effect.ts) |

## How a launch works

A portal drifts until it is chosen to launch a target. The game captures its
position as the launch point, then holds the portal there while the target
charges. The target travels in a straight line. Orbs aim toward the calibrated
punching area. Mines aim toward the player's head or upper body.

Collision checks use the movement of both objects between frames, which helps
catch fast punches. A single game loop resolves each target once. The practice
round uses the same collision checks without adding points or misses.

[Gameplay settings](../src/game/rules.ts) use meters for positions and radii,
seconds for flight and cooldowns, and milliseconds for controller vibration.
The two optimized GLBs in [`public/models/`](../public/models/) are ready to load
as part of the game. The build needs no model generation step.
