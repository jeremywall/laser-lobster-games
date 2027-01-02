# Dogfight Club

Puppies in goggles fly chubby little planes round sunny islands.

The plan is issue #622, in 8 stages:

1. **Stage 1 (#623), built:** the engine, and flying round.
2. Guns, takedowns, parachutes and a whole game.
3. Rubber duck missiles, and dodging them.
4. Bots.
5. The full look.
6. Sounds and music.
7. Neon Aces, on the same engine, and then (8) its sounds and music.

1 to 8 players, tagged Action. It's 3D, drawn with three.js, with the camera behind your plane. Its version is in `package.json`, read by
`src/manifest.ts`.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on
(see the README).

**Most of it is in the engine,** [`packages/dogfight`](../../packages/dogfight/README.md), which Neon Aces will share: flying, the round, online
play, the camera, the controls, what's on the screen, and all their numbers. This folder has the world and how things look. The two
games never import each other.

## A game

4 s of flying in while it counts down, 4 minutes of free flying, and 6 s of "Time's up!", then back to the lobby. There's no score
yet, so the lobby says nobody won.

## Flying

The engine's README has the rules and numbers. In short: point where you want to go, and your plane banks by itself and levels out when you let
go. Boost from a meter, brake to turn tighter, roll to the side, or loop over. Touching the ground, the sea or an obstacle skims you off,
slower. The edge of the world and the ceiling turn you gently back.

## The world (`src/world.ts`)

1120 across, with the ceiling at 190. The sea is at 0.

- **Ten islands,** each a beach with one or two round hills, up to about 60 high.
- **Five rock arches** to fly through, with about 20 units clear on each side of the middle.
- **Ten sea stacks,** up to 64 high, some of them in pairs.
- **Six hot-air balloons,** 90 to 135 up, which stay where they are. Their baskets are solid too.
- **Clouds** are only to look at: you fly right through them.
- **Everyone starts** in a ring 400 from the middle, 78 up, facing in. A test checks that nobody hits anything before they can steer.

Obstacles are drawn exactly as big as they are to fly into. Bushes aren't obstacles, but they're low enough to skim over.

## Controls

The engine's, listed in [`docs/CONTROLS.md`](../../docs/CONTROLS.md) and in `controls` in `src/manifest.ts`. Keep the two the same.

| Action | Keyboard | Controller | Touch |
|---|---|---|---|
| Fly | WASD or arrow keys | Left stick | Thumb joystick, on the left |
| Boost (hold) | Shift | ✕ (A) | Boost button |
| Brake, to turn tighter (hold) | C | L2 (LT) | Brake button |
| Roll | Q and E | □ (X) and ○ (B) | Roll button, the way you're steering |
| Loop | R | △ (Y) | Loop button |
| Turn up and down round | I | Share (View) | "Up climbs" button, top left |

## Bots and sounds

None yet. The lobby leaves bots out, and there's no mute button as there's nothing to hear.

## How it looks

- **One plane for now** (`planeShape` in `src/models.ts`): round and chubby, in the player's color with cream wings, and a puppy in goggles, a
  red cap and a yellow scarf. Dark outlines, thicker far off, keep planes easy to see against the scenery.
- **Cartoon sun** (`src/paint.ts`): no lights or shadows, just three flat tones worked out in the shader. Far things fade into the sky.
- **The island meshes** are made from the same `groundAt` that planes skim over, and sand, grass and darker grass are picked by height.
- **Puffs** (`src/look.ts`) trail from a boosting plane and splash up where one skims. They shrink near the camera, so they never hide what's ahead.
- **Nothing flashes.** The propellers turn about one and a half times a second, so they don't flicker.

## How fast it runs

Measured with 8 planes at 1280 x 720: 8 or 9 draws, 74,000 to 88,000 triangles, and 0.9 to 2 ms a frame of the game's own work (moving
everything and handing it to the graphics chip). That was on a computer with no graphics chip, so it says nothing about frames a second.
Every island is one draw, and so are all the planes, all the outlines, all the propellers, all the clouds and all the puffs. Chromebooks, and computers with 2
cores or fewer, draw fewer pixels with no edge smoothing. They and phones get half as many puffs.

## Files

| File | What's in it |
|---|---|
| `src/manifest.ts` | The name, the words in the game browser, and the controls |
| `src/world.ts` | The islands and obstacles, for the server and the browser |
| `src/look.ts` | What the engine calls to draw planes and events, and where the clouds are |
| `src/models.ts`, `src/shapes.ts` | Every shape, and the tools for building them |
| `src/paint.ts` | The shaders: the cartoon colors, outlines, sea and sky |
| `src/server.ts`, `src/client.ts` | One line each, putting it on the engine |
| `test/world.test.ts` | Starts are clear, hills can be skimmed, arches can be flown through, and nowhere gets a plane stuck |

## Known issues

- Planes are small past about 150 units, so you find people by their names, the arrows and the radar. The world or the planes' size may
  need tuning once there's shooting.
- Planes fly through each other. The plan doesn't say they should crash.
