# Dogfight Club

Puppies in goggles fly chubby little planes round sunny islands, shooting dog bones and launching rubber ducks. Most takedowns in 4 minutes wins.

The plan is issue #622, in 8 stages:

1. **Stage 1 (#623), built:** the engine, and flying round.
2. **Stage 2 (#624), built:** guns, takedowns, parachutes and a whole game.
3. **Stage 3 (#625), built:** rubber duck missiles, and dodging them.
4. **Stage 4 (#626), built:** bots.
5. **Stage 5 (#627), built:** the full look: puppies, planes and islands.
6. Sounds and music.
7. Neon Aces, on the same engine, and then (8) its sounds and music.

1 to 8 players, with bots, tagged Action. It's 3D, drawn with three.js, with the camera behind your plane. Its version is in `package.json`, read by
`src/manifest.ts`.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on
(see the README).

**Most of it is in the engine,** [`packages/dogfight`](../../packages/dogfight/README.md), which Neon Aces will share: flying, the guns, the missiles, the bots, health, takedowns, the round, online
play, the camera, the controls, what's on the screen, and all their numbers. This folder has the world, how things look, and who gets which puppy. The two
games never import each other.

## A game

4 s of flying in while it counts down, a 4-minute fight, and 8 s of results, then back to the lobby. Everyone's for themselves. Most takedowns
wins, and a tie for first shares it, even at 0.

## Shooting and being shot down

The engine's README has the rules and numbers. In short:

- **Hold to shoot dog bones** straight ahead. They take a moment to arrive, so aim at the ring in front of a plane. It turns yellow when a bone would hit.
- **The guns overheat** after 3.5 s of holding, and take about 3 s to cool.
- **Health** is 100 and a bone takes 8. It comes back slowly once nobody's hit you for 6 s. Running into something hard takes a little, never the last of it.
- **Shot down,** your plane bursts into confetti and your puppy floats down waving, under a stripy parachute in your color, while the camera goes slowly round it. After 3 s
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

| What | Solid? | Numbers |
|---|---|---|
| **Ten islands** | Yes | Each a beach with one or two round hills, up to about 60 high |
| **Five rock arches** | Yes | To fly through, with about 20 clear on each side of the middle. Each is five obstacles in a curve (`ARCH_PARTS`) |
| **Ten sea stacks** | Yes | Up to 64 high, some of them in pairs |
| **A giant fire hydrant** | Yes | On the big island in the middle, 17 across and about 30 high, with a spout on each side (`HYDRANT`) |
| **A lighthouse** | Yes | On a hilltop at the south of the islands, about 34 high (`LIGHTHOUSE`). Its lamp doesn't flash |
| **38 palm trees** | The trunks | Three to five to a beach, leaning out over the water, 11 to 15 high. Leaves are soft (`PALMS`) |
| **Six hot-air balloons** | Yes, and their baskets | 90 to 135 up. They stay where they are |
| **Eight big clouds** | No | To hide in, 84 to 96 up, and about 75 across (`HIDEOUTS`) |
| **Twelve more clouds** | No | Higher up, or out past the edge, only to look at (`CLOUDS` in `src/look.ts`) |
| **Bushes** | No | Low enough to skim over |

- **Everything solid is an obstacle** in the world that the engine gets, so planes skim off it, shots and ducks stop at it, and bots go round it. It's drawn as big as it is to fly into.
- **Hiding in a cloud** only hides the plane. Your name, the arrows and the radar still show where you are, and bots and ducks aren't fooled. Clouds fade away close to the camera,
  from 60 units to 16, so you can always see out. A test checks that nothing solid is inside one.
- **Everyone starts** in a ring 400 from the middle, 78 up, facing in. A test checks that nobody hits anything before they can steer.

## The puppies (`src/breeds.ts`)

Everyone gets a random one each game. All six are out before there are two of any. They're only for looks.

| Breed | What to spot it by, even from behind |
|---|---|
| **Beagle** | Tan, with long floppy brown ears that flap |
| **Corgi** | Orange, with great big pointy ears |
| **Dalmatian** | White, with black spots and short floppy black ears |
| **Husky** | Gray-blue with a white face, and small pointy ears |
| **Poodle** | Pink, with pompoms for ears and on top |
| **Pug** | Fawn with a dark face, and tiny folded ears |

- **All of them** have goggles, a red flying cap and a yellow scarf with two tails that flap.
- **They look about,** and watch the nearest plane within 110. They lean into turns (`src/puppy.ts`).
- **They bark** when they get a takedown: two woofs, with their head back and "Woof!" beside the plane for about a second. The sound comes with stage 6.
- **The server deals them** and sends who has which (`pups`) with each state, so everyone sees the same ones. The engine doesn't know about them: `src/server.ts` and `src/client.ts` add them to what it sends.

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

- **The planes** (`planeShape` in `src/models.ts`) are round, chubby and shiny like toys, in the player's color, with cream wings, a paw print on each, fat little wheels and a yellow propeller. They're all the same size and shape.
- **Parts that move:** the flaps on the wings go with turns and rolls, the ones on the tail with climbs and loops, and the rudder with turns. The engine shakes and puffs, from one side and then the other.
- **Hurt planes,** under 60 health, wobble and trail smoke, and wear a sticking plaster. There's more wobble and smoke the less health is left, and the smoke is darker under 30. The wobble is only for show.
- **Dark outlines,** thicker far off, keep planes, puppies, bones and ducks easy to see against the scenery. See "Colors" below.
- **Cartoon sun** (`src/paint.ts`): no lights or shadows, just three flat tones worked out in the shader, and a spot of shine on planes and ducks. Far things fade into the sky.
- **The island meshes** are made from the same `groundAt` that planes skim over, and sand, grass and darker grass are picked by height. Rock has darker bands.
- **Puffs** (`src/look.ts`) trail from a boosting plane and splash up where one skims. They shrink near the camera, so they never hide what's ahead.
- **Bones** spin end over end, under twice a second. They leave small and are drawn up to twice as big far off, so they can be seen: that's only for show, as
  every shot is the same size to the engine. One that hits a plane or anything else solid bounces off and tumbles away, and can't hurt anybody.
- **Ducks** (`duckShape`) are yellow rubber ducks riding little red rockets, about 4 long, flapping their wings, with bands in the color of whoever launched them, a flame and a trail of puffs. They wag from side to side, and tumble once
  they've lost you. They're up to twice as big far off, for show, and small right by the camera.
- **Ducks pop** into feathers and bubbles that float up, more of them when they hit.
- **Confetti** is the plane's own color and six others, with a streamer for every five bits: about 90 bits a plane, or 36 at low detail. Like the puffs, it's small near the camera.
- **Under its parachute,** which has 12 stripes of the player's color and cream, the puppy holds on with one paw and waves with the other.
- **Nothing flashes.** The propellers turn about one and a half times a second, so they don't flicker.

### Colors

Planes, bones and ducks don't count on color to be seen: each has a dark edge with light colors inside it, so one or the other stands out from whatever's behind. `test/look.test.ts` works it out for most
people's eyes and for the three kinds of color blindness at their strongest. The edges are at least 3.4 to 1 from the sky, sea, sand, grass, rock, leaves and clouds, and at least 4.8 to 1 from bones and ducks, even in the shade.
Planes' colors are at least 2.7 to 1 from their edges (red, with no red seen), and their wings are cream. Who's who is always by name too.

## How fast it runs

Measured over 70 s of real games at 1280 x 720, with 8 planes fighting. The middle value, and the most:

| | Before the full look (1.3.0) | Now |
|---|---|---|
| **Full detail:** draws | 13, at most 18 | 14, at most 21 |
| triangles | 93,000, at most 104,000 | 116,000, at most 136,000 |
| the game's own work a frame | 1.3 ms | 2.0 ms |
| **Low detail:** draws | 13, at most 18 | 14, at most 21 |
| triangles | 92,000, at most 105,000 | 68,000, at most 83,000 |
| the game's own work a frame | 1.4 ms | 1.7 ms |

That was on a computer with no graphics chip, so it says nothing about frames a second, and the milliseconds vary from one run to the next.

- **Low detail** is for Chromebooks, computers with 2 cores or fewer, and phones. The engine picks it (`modest`), and there's no setting. Shapes are less round, bushes and palms are simpler, far fewer puppies have outlines, and there are about half as many puffs,
  feathers and bits of confetti. Chromebooks and computers with 2 cores also draw fewer pixels, with no edge smoothing.
- **One draw each** for every island, everything else that's solid, all the clouds, all the planes, all the puppies, all the propellers, all the puffs, all the bones, all the ducks, all the parachutes, all the confetti and so on, and one more for the outlines of each kind.
- **All six breeds are one shape.** Each puppy's ears and marks are in it, and the shader leaves out the ones a puppy doesn't have (`ONLY` in `src/shapes.ts`). It moves flaps, scarves, ears, paws and wings too (`PARTS`), so nothing's rebuilt as the game goes.
- **Faces nobody can see,** such as the insides of clouds and what's under the ground, are left out when the shapes are made. Only puppies within 130 (60 at low detail) have outlines.

## Files

| File | What's in it |
|---|---|
| `src/manifest.ts` | The name, the words in the game browser, and the controls |
| `src/world.ts` | The islands and obstacles, for the server and the browser |
| `src/breeds.ts` | The six breeds, and dealing them out, for the server and the browser |
| `src/look.ts` | What the engine calls to draw planes, shots and events, and the clouds that are only to look at |
| `src/puppy.ts` | What each puppy's doing, and its plane's flaps |
| `src/models.ts`, `src/scenery.ts` | The shapes of everything that flies, and of everything that stays put |
| `src/shapes.ts` | The tools for building them, and the lists of parts that move or that only some have |
| `src/paint.ts` | The shaders: the cartoon colors, moving parts, outlines, bubbles, words, sea and sky |
| `src/server.ts`, `src/client.ts` | Putting it on the engine, with the puppies |
| `test/world.test.ts` | Starts are clear, hills can be skimmed, arches can be flown through, palms have room round them, nothing solid is in a cloud, and nowhere gets a plane stuck |
| `test/bots.test.ts` | Whole games of bots round the islands: they play to the end, with nobody stuck or ganged up on |
| `test/look.test.ts` | Puppies are dealt fairly and everyone sees the same ones, how many triangles there are, and the colors |

## Known issues

- Puppies only bark to look at until stage 6 adds sounds.
- Clouds hide a plane but not its name, and bots see through them. The engine would have to know about clouds to change that.
- Planes are small past about 150 units, so you find people by their names, the arrows and the radar. Shots reach 200.
  The world or the planes' size may need tuning after playing it.
- How strong the ducks are was set with pretend players. It may need tuning after playing it: the numbers are `MISSILES`, `LOCK`, `MISSILE` and `SHAKE` in the engine's `src/tuning.ts`.
- The bots were set against pretend players. They may be too easy or too hard for real ones: the numbers are `BOT` in the engine's `src/tuning.ts`. Somebody who only flies about, and never dodges, is shot down about 5 times a game.
- Planes fly through each other. The plan doesn't say they should crash.
