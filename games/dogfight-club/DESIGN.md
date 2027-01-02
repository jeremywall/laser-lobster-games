# Dogfight Club

Puppies in goggles fly chubby little planes round sunny islands, shooting dog bones and launching rubber ducks. Most takedowns in 4 minutes wins.

The plan is issue #622, in 8 stages:

1. **Stage 1 (#623), built:** the engine, and flying round.
2. **Stage 2 (#624), built:** guns, takedowns, parachutes and a whole game.
3. **Stage 3 (#625), built:** rubber duck missiles, and dodging them.
4. **Stage 4 (#626), built:** bots.
5. The full look.
6. Sounds and music.
7. Neon Aces, on the same engine, and then (8) its sounds and music.

1 to 8 players, with bots, tagged Action. It's 3D, drawn with three.js, with the camera behind your plane. Its version is in `package.json`, read by
`src/manifest.ts`.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on
(see the README).

**Most of it is in the engine,** [`packages/dogfight`](../../packages/dogfight/README.md), which Neon Aces will share: flying, the guns, the missiles, the bots, health, takedowns, the round, online
play, the camera, the controls, what's on the screen, and all their numbers. This folder has the world and how things look. The two
games never import each other.

## A game

4 s of flying in while it counts down, a 4-minute fight, and 8 s of results, then back to the lobby. Everyone's for themselves. Most takedowns
wins, and a tie for first shares it, even at 0.

## Shooting and being shot down

The engine's README has the rules and numbers. In short:

- **Hold to shoot dog bones** straight ahead. They take a moment to arrive, so aim at the ring in front of a plane. It turns yellow when a bone would hit.
- **The guns overheat** after 3.5 s of holding, and take about 3 s to cool.
- **Health** is 100 and a bone takes 8. It comes back slowly once nobody's hit you for 6 s. Running into something hard takes a little, never the last of it.
- **Shot down,** your plane bursts into confetti and your puppy floats down under a parachute in your color, while the camera goes slowly round it. After 3 s
  the parachute pops and you're in a new plane with 2 ducks, away from the others.
- **A soap bubble** round a new plane means nothing can hurt it, for 2 s or until it shoots or launches.

## Rubber ducks

Missiles, in the engine. Its README has the rules, the numbers and how often they hit. In short:

- **You carry 2,** and get one back every 12 s.
- **Keep somebody in front of you for 1 s** to lock on. Corners close in on them and turn into a yellow diamond. Then launch.
- **A duck takes half of somebody's health.** It chases them for up to 5 s, but turns less sharply than a plane.
- **Getting away:** roll when the screen says "Roll!", turn hard once it's within 2 s, or put a hill, arch, sea stack or balloon in between. It tumbles on for a moment and pops.
- **You're warned** when somebody locks on, and then which side the duck's on and how many seconds off it is, with an arrow toward it.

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
| Shoot (hold) | Space | R2 (RT) | Shoot button, which fills as the guns heat up |
| Launch a duck, once you're locked on | F or Enter | R1 (RB) | Duck button, which shows how many you have and turns yellow when you're locked on |
| Boost (hold) | Shift | ✕ (A) | Boost button |
| Brake, to turn tighter (hold) | C | L2 (LT) | Brake button |
| Roll | Q and E | □ (X) and ○ (B) | Roll button, the way you're steering |
| Loop | R | △ (Y) | Loop button |
| Turn up and down round | I | Share (View) | "Up climbs" button, top left |

## Bots

The lobby's bots play, and they're the engine's. Its README has how they think, their numbers, and how they do against people. In short:

- **They chase, shoot bones in bursts, and launch ducks** once they're locked on. They roll or turn away from ducks, loop or turn when they're chased, fly off when they're hurt, and go round the islands, arches,
  stacks and balloons.
- **They fly by the same rules as you** and only know what's on your screen. They see things a moment late, and two shots in three miss.
- **Some are better than others.** In a game of 8 the clumsiest gets about 2 takedowns and the sharpest about 4 or 5.
- **They don't gang up.** They look for somebody nobody's after, go more for whoever's doing well, and leave you be for a while once you've been shot down.

## Sounds

None yet. There's no mute button, as there's nothing to hear.

## How it looks

- **One plane for now** (`planeShape` in `src/models.ts`): round and chubby, in the player's color with cream wings, and a puppy in goggles, a
  red cap and a yellow scarf. Dark outlines, thicker far off, keep planes easy to see against the scenery.
- **Cartoon sun** (`src/paint.ts`): no lights or shadows, just three flat tones worked out in the shader. Far things fade into the sky.
- **The island meshes** are made from the same `groundAt` that planes skim over, and sand, grass and darker grass are picked by height.
- **Puffs** (`src/look.ts`) trail from a boosting plane and splash up where one skims. They shrink near the camera, so they never hide what's ahead.
- **Bones** spin end over end, under twice a second. They leave small and are drawn up to twice as big far off, so they can be seen: that's only for show, as
  every shot is the same size to the engine.
- **Ducks** (`duckShape`) are yellow rubber ducks riding little red rockets, about 4 long, with bands in the color of whoever launched them, a flame and a trail of puffs. They wag from side to side, and tumble once
  they've lost you. They're up to twice as big far off, for show, and small right by the camera.
- **Ducks pop** into feathers and bubbles that float up, more of them when they hit.
- **Confetti** is the plane's own color and six others, about 50 bits a plane, or 28 on a Chromebook or a phone. Like the puffs, it's small near the camera.
- **The puppy** is the same shape in the plane and under the parachute (`puppy` in `src/models.ts`), with a tummy and paws added.
- **Nothing flashes.** The propellers turn about one and a half times a second, so they don't flicker.

## How fast it runs

Measured with 8 planes fighting at 1280 x 720, before the ducks: 8 to 14 draws, 74,000 to 97,000 triangles, and mostly 1 to 2.5 ms a frame of the game's own work (moving
everything and handing it to the graphics chip). Ducks in the air add 2 draws, and popping ones another 2; with one or two about it was 13 draws and 91,000 to 95,000 triangles. That was on a computer with no graphics chip, so it says nothing about frames a second.
Every island is one draw, and so are all the planes, all the outlines, all the propellers, all the clouds, all the puffs, all the bones, all the ducks, all the feathers, all the bubbles they pop into, all the parachutes, all the bubbles and all the confetti. Chromebooks, and computers with 2
cores or fewer, draw fewer pixels with no edge smoothing. They and phones get half as many puffs.

## Files

| File | What's in it |
|---|---|
| `src/manifest.ts` | The name, the words in the game browser, and the controls |
| `src/world.ts` | The islands and obstacles, for the server and the browser |
| `src/look.ts` | What the engine calls to draw planes, shots and events, and where the clouds are |
| `src/models.ts`, `src/shapes.ts` | Every shape, and the tools for building them |
| `src/paint.ts` | The shaders: the cartoon colors, outlines, bubbles, sea and sky |
| `src/server.ts`, `src/client.ts` | One line each, putting it on the engine |
| `test/world.test.ts` | Starts are clear, hills can be skimmed, arches can be flown through, and nowhere gets a plane stuck |
| `test/bots.test.ts` | Whole games of bots round the islands: they play to the end, with nobody stuck or ganged up on |

## Known issues

- Planes are small past about 150 units, so you find people by their names, the arrows and the radar. Shots reach 200.
  The world or the planes' size may need tuning after playing it.
- How strong the ducks are was set with pretend players. It may need tuning after playing it: the numbers are `MISSILES`, `LOCK`, `MISSILE` and `SHAKE` in the engine's `src/tuning.ts`.
- The bots were set against pretend players. They may be too easy or too hard for real ones: the numbers are `BOT` in the engine's `src/tuning.ts`. Somebody who only flies about, and never dodges, is shot down about 5 times a game.
- Planes fly through each other. The plan doesn't say they should crash.
