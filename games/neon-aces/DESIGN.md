# Neon Aces

Sleek dark jets with glowing edges dogfight over a neon grid, under a big striped sun. Most takedowns in 4 minutes wins.

The plan is issue #622. This is stage 7 of it (#629): the whole game, without sound. Stage 8 (#630) adds its sounds and music.

1 to 8 players, with bots, tagged Action. It's 3D, drawn with three.js, with the camera behind your jet. Its version is in `package.json`, read by
`src/manifest.ts`.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on
(see the README).

**Most of it is in the engine,** [`packages/dogfight`](../../packages/dogfight/README.md), which it shares with Dogfight Club: flying, the guns, the missiles, the
bots, health, takedowns, the round, online play, the camera, the controls, what's on the screen, and all their numbers. This folder has the world and how
things look. The two games never import each other, and the rules are the same in both.

It's meant to look like a partner to [Neon Wreckers](../neon-wreckers/DESIGN.md), but shares nothing with it.

## A game

4 s of flying in while it counts down, a 4-minute fight, and 8 s of results, then back to the lobby. Everyone's for themselves. Most takedowns
wins, and a tie for first shares it, even at 0.

## Shooting and being shot down

The engine's README has the rules and numbers. In short:

- **Hold to shoot bolts of light** in your color, straight ahead. They take a moment to arrive, so aim at the ring in front of a jet. It turns yellow when a bolt would hit.
- **The guns overheat** after 3.5 s of holding, and take about 3 s to cool.
- **Health** is 100 and a bolt takes 8. It comes back slowly once nobody's hit you for 6 s. Running into something hard takes a little, never the last of it.
- **A hurt jet** loses up to 38% of its glow. Under 60 health it also dims and brightens, once every 3.2 s.
- **Shot down,** your jet breaks into its nose, body, wings and tail, which glow as they tumble away and fade while the camera goes slowly round them. There's no pilot and no
  parachute. After 3 s you're in a new jet with 2 missiles, away from the others.
- **A shield** of glowing triangles round a new jet means nothing can hurt it, for 2 s or until it shoots or launches.

## Missiles

- **You carry 2,** and get one back every 12 s.
- **Keep somebody in front of you for 1 s** to lock on. Corners close in on them and turn into a yellow diamond. Then launch.
- **A missile takes half of somebody's health.** It chases them for up to 5 s, but turns less sharply than a jet.
- **Getting away:** roll when the screen says "Roll!", turn hard once it's within 2 s, or put a tower or a gateway in between. It dims, tumbles on for a moment and pops.
- **You're warned** when somebody locks on, and then which side the missile's on and how many seconds off it is, with an arrow toward it.

## Flying

The engine's README has the rules and numbers. In short: point where you want to go, and your jet banks by itself and levels out when you let
go. Boost from a meter, brake to turn tighter, roll to the side, or loop over. Touching the ground or an obstacle skims you off,
slower. The edge of the world and the ceiling turn you gently back.

## The world (`src/world.ts`)

As big as Dogfight Club's: 1120 across, with the ceiling at 190. The ground is flat, at 0.

- **43 towers** to weave between, at least 25 apart. 13 are in the middle of town, up to 132 high. The rest are in three small districts, in pairs and by themselves, and are 40 to 66 high.
- **Seven gateways** to fly through: three like a tent, two square, and two diamonds that float 112 up. There's about 20 clear on each side of the middle.
- **Mountains** all the way round (`src/places.ts`) are only to look at. They begin past 650, and a test checks that nobody can get that far.
- **Everyone starts** in a ring 400 from the middle, 78 up, facing in. A test checks that nobody hits anything before they can steer.

To the engine a tower is a post with a round top. It's drawn with eight sides and two steps in at the top, which comes to the same size.

## Controls

The engine's, listed in [`docs/CONTROLS.md`](../../docs/CONTROLS.md) and in `controls` in `src/manifest.ts`. Keep the two the same.

| Action | Keyboard | Controller | Touch |
|---|---|---|---|
| Fly | WASD or arrow keys | Left stick | Thumb joystick, on the left |
| Shoot (hold) | Space | R2 (RT) | Shoot button, which fills as the guns heat up |
| Launch a missile, once you're locked on | F or Enter | R1 (RB) | Missile button, which shows how many you have and turns yellow when you're locked on |
| Boost (hold) | Shift | ✕ (A) | Boost button |
| Brake, to turn tighter (hold) | C | L2 (LT) | Brake button |
| Roll | Q and E | □ (X) and ○ (B) | Roll button, the way you're steering |
| Loop | R | △ (Y) | Loop button |
| Turn up and down round | I | Share (View) | "Up climbs" button, top left |

## Bots

The lobby's bots play, and they're the engine's. Its README has how they think and their numbers. They do much the same here as round Dogfight Club's islands: 21 to 26
takedowns a game between 8 of them, a third by missile, 31% of shots hitting, and about 2 bumps a game between them.

## Sounds

None yet (stage 8). There's no mute button, as there's nothing to hear.

## How it looks

- **No lights, shadows or blurring.** Everything glows because its shader draws it bright, with a soft edge (`src/paint.ts`). So it looks just as neon on a Chromebook.
- **Glowing lines:** every face knows how far each of its corners is from its edges (`src/shapes.ts`), so the shader draws lines along them. They're always at least about a
  pixel wide, so a jet far off is still drawn in its color. Nothing extra is drawn for them.
- **The jet** (`jetShape` in `src/models.ts`) is 5.9 across: dark, with lines, a bar of light on each wing, two flames and two wingtip trails in the player's color. The flames get longer as it boosts.
- **Bolts** are white in the middle, then the player's color, then dark. They're up to about twice as fat far off. That's only for show, as every shot is the same size to the engine.
- **Missiles** are arrowheads about 4 long that turn slowly, with a ribbon of light behind them for 1.1 s. They're bigger far off, and small right by the camera. They burst into a ring of sparks that faces you, a bigger one if they hit.
- **Ribbons, and bolts and sparks** (`src/lights.ts`), are one draw each, however many there are.
- **The sky** has stars that don't twinkle and a sun with stripes across its lower half. It's all worked out in one shader, and so is the grid.
- **Windows** stay as they are. Far off they blur into an even light, so they never shimmer.
- **The screen** is the engine's, with this game's colors and its own stylesheet (`src/style.css`): dark glass, glowing edges and slanted meters.
- **Phones, Chromebooks and computers with 2 cores or fewer** leave out the soft glow round jets and missiles, and get fewer sparks. Everybody else gets both. That's what "High quality" means here, as the engine has no quality setting.

### Easy to see

- **Players keep their colors from the lobby,** pink and violet too. It's the sky that stays clear of them: its pinks and purples are all dark (`src/colors.ts`). Every player's color is at least 3 to 1 brighter than the sky, ground and city.
- **In front of the sun,** a dark edge round jets, bolts, missiles and their ribbons stands out from it by at least 4.5 to 1. It's thicker far off.
- **For color blindness:** because it's all light on dark, it doesn't depend on telling colors apart. `test/colors.test.ts` checks both numbers for everyone, and for people who can't see red, green or blue. Names, arrows and the radar say who's who.
- **Nothing flashes.** The only thing that comes and goes by itself is a hurt jet's glow, every 3.2 s, and a test checks it.

## How fast it runs

Measured with 8 jets fighting at 1280 x 720, over 35 s: 7 to 14 draws (mostly 9), 8,100 to 9,100 triangles, and 1.2 to 3 ms a frame of the game's own work, mostly 1.6 (moving everything and handing it to
the graphics chip). That was on a computer with no graphics chip, so it says nothing about frames a second. The most seen in whole games was 15 draws.

The sky, the ground, the city with its mountains, the jets, their dark edges, the ribbons, and the bolts and sparks are a draw each. So are the missiles and their edges, the shields, and each of the five kinds of piece, while there are any.

## Files

| File | What's in it |
|---|---|
| `src/manifest.ts` | The name, the words in the game browser, and the controls |
| `src/world.ts` | The towers and gateways, for the server and the browser |
| `src/places.ts` | Where the mountains are |
| `src/look.ts` | What the engine calls to draw jets, shots, missiles and events |
| `src/models.ts`, `src/shapes.ts` | Every shape, and the tools for building them |
| `src/lights.ts` | Ribbons, bolts, sparks and glows |
| `src/paint.ts` | The shaders |
| `src/colors.ts` | The world's colors |
| `src/glow.ts` | How bright a jet is, and how long its flames are |
| `src/style.css` | The screen in neon |
| `src/server.ts`, `src/client.ts` | One line each, putting it on the engine |
| `test/world.test.ts` | Starts are clear, towers have room between them, gateways can be flown through, nowhere gets a jet stuck, and nobody reaches the mountains |
| `test/colors.test.ts` | Everything's easy to see, however you see colors, and nothing flashes |
| `test/bots.test.ts` | Whole games of bots round the city: they play to the end, with nobody stuck or ganged up on |

## Known issues

- The looks have only been checked in pictures from a computer with no graphics chip. It's worth trying on a Chromebook and a phone.
- Jets are small past about 150 units, so you find people by their names, the arrows and the radar. That's the same in Dogfight Club.
- The engine's words say "plane", not "jet".
- On an upright phone, the help at the start of a game covers the warning that somebody's locking on. That's the engine's, and the same in Dogfight Club.
- Jets fly through each other. The plan doesn't say they should crash.
