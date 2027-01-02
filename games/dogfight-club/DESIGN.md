# Dogfight Club

Puppies in goggles fly chubby little planes round sunny islands, shooting dog bones and launching rubber ducks. Most takedowns in 4 minutes wins.

The plan is issue #622, in 8 stages:

1. **Stage 1 (#623), built:** the engine, and flying round.
2. **Stage 2 (#624), built:** guns, takedowns, parachutes and a whole game.
3. **Stage 3 (#625), built:** rubber duck missiles, and dodging them.
4. **Stage 4 (#626), built:** bots.
5. **Stage 5 (#627), built:** the full look: puppies, planes and islands.
6. **Stage 6 (#628), built:** sounds and music.
7. Neon Aces, on the same engine, and then (8) its sounds and music.

1 to 8 players, with bots, tagged Action. It's 3D, drawn with three.js, with the camera behind your plane. Its version is in `package.json`, read by
`src/manifest.ts`.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on
(see the README).

**Most of it is in the engine,** [`packages/dogfight`](../../packages/dogfight/README.md), which Neon Aces will share: flying, the guns, the missiles, the bots, health, takedowns, the round, online
play, the camera, the controls, what's on the screen, and all their numbers. This folder has the world, how things look and sound, the music, and who gets which puppy. The two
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
- **They bark** when they get a takedown: two woofs, with their head back and "Woof!" beside the plane for about a second. Each breed barks higher or lower: the poodle highest, and the husky lowest.
- **The server deals them** and sends who has which (`pups`) with each state, so everyone sees the same ones. The engine doesn't know about them: `src/server.ts` and `src/client.ts` add them to what it sends.

## Controls

The engine's, and a button for the music (`src/speakers.ts`), listed in [`docs/CONTROLS.md`](../../docs/CONTROLS.md) and in `controls` in `src/manifest.ts`. Keep the two the same.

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
| Music: normal, low or off | N | Click the right stick (R3) | "Music" button, top left |

**The music setting** is remembered on the device (`dogfight-club-music`). It's only the music: the site's mute button turns everything off.

## Bots

The lobby's bots play, and they're the engine's. Its README has how they think, their numbers, and how they do against people. In short:

- **They chase, shoot bones in bursts, and launch ducks** once they're locked on. They roll or turn away from ducks, loop or turn when they're chased, fly off when they're hurt, and go round the islands, arches,
  stacks and balloons.
- **They fly by the same rules as you** and only know what's on your screen. They see things a moment late, and two shots in three miss.
- **Some are better than others.** In a game of 8 the clumsiest gets about 2 takedowns and the sharpest about 4 or 5.
- **They don't gang up.** They look for somebody nobody's after, go more for whoever's doing well, and leave you be for a while once you've been shot down.

## Sounds

Everything is made live from simple waves and hiss with the browser's Web Audio, through the site's mute button. There are no sound files. What there is to hear is worked out in
`src/hearing.ts`, and made in `src/sounds.ts`. The engine only says what happened: it knows nothing about sound.

- **Closer is louder, and sounds come from their side.** You listen from the camera. Within 22 units is full volume, every 42 further is half as loud, and past 260 is silent. What's about you is always heard in full.
- **Engines** putter, higher and brighter the faster they go, and more with boost. You hear yours and the closest three, and the wind past you as you speed up.
- **Tricks:** a roll swishes, and a loop is a slide whistle up and over. Boosting whooshes, and skimming off something sounds as hard as it was.
- **Bones** pop out, and bonk on planes like a knock on a coconut. A quick high tick says one of yours hit, and getting hit goes bonk and boing.
- **Locking on** ticks higher and higher, then rings twice. Two soft notes say somebody's started to lock on to you, and three louder ones that they have, each at most every 2.5 s.
- **Ducks** leave with a cork's pop and a quack. One that's after you quacks every 0.85 s, from where it is, and a warning beeps from its side: every 0.55 s or so when it's 2 s off, up to about 7 times a second
  as it arrives. It squeaks once when it loses you. They pop with a plop, or a big squeaky splat if they hit.
- **Shot down:** the confetti pops, and then the parachute opens with a fwump. If it's you, a whistle slides down too. A new plane pops in with a few rising notes.
- **Woof woof!** when anybody near gets a takedown, or you do, as their puppy's mouth opens.
- **The clock:** 3, 2, 1 and GO, a hand bell for the last 30 s, a tick for each of the last 5, and a whistle with a pea in it at the end.

**Limits:** 36 waves and hisses at once, with only 22 of them for what isn't about you, so yours always fit. Past that, and for anything too faint to matter, nothing's made. The same sound twice within 0.045 s plays once. Each is let go of
as it ends. **In the background** everything fades out in a moment, as browsers stop the game's frames there, and nothing that happened meanwhile plays when you're back.

## Music

A marching band of puppies: a tuba going oom-pah with the horns, whistling, reeds humming underneath, bells, a snare drum, a bass drum and cymbals. It's all our own, made up from a random number that the
server picks each game (`tune` in the state), so everyone hears the same tune at the same time.

### The tune (`src/tune.ts`)

- **Always a major key,** any of the 12, at 100 to 112 beats a minute. Two tunes in three skip along (`bounce`), and the rest are straight.
- **Two strains of 8 bars,** the tune and a second one that sits higher, in one of five orders. In each, four bars of melody come round again with a different ending, first left in the air and then home. Notes on strong
  beats belong to the chord. It never jumps more than 9 half tones, or by 6, and any that hardly move or go all over the place are thrown away and written again.
- **It's laid out round the last 30 s,** so that's always on a bar line. The snare rolls for the two bars before it.

### Following the fight (`src/mood.ts`)

| | When | Who plays |
|---|---|---|
| **Stroll** | Nobody's within 180 units | Tuba and soft horns, with the whistling every other strain |
| **Company** | Somebody's within 180 | And the snare and bass drum, and whistling all the time |
| **Fight** | Somebody's within 80, a duck's after you, somebody's locked on to you, or a bone hit you or one of yours hit in the last 5 s | And the reeds and cymbals |
| **The last 30 s** | Always | Everybody, at 128 beats a minute, with the bells and a second whistle below the first |
| **The ending** | As the game ends | A fanfare and two woofs if you won or tied for it, and a slower, softer goodnight if you didn't |

It only changes on a bar line. It gets fuller at the next one, but takes two calmer bars in a row to drop a step, and somebody has to get 40 units further off than it took to start.

### Playing it (`src/music.ts`)

- **Notes are handed to the browser 0.4 s early,** so a slow frame leaves no gap, and it leans toward the game's clock by at most 2 ms a sixteenth. More than 0.15 s off, or back from the background, it picks up at the right place.
- **Up to 24 notes and drums at once.** The fullest bars need 17. Drums are worked out once as short recordings (`src/drums.ts`).
- **It sits under the other sounds** (`MIX`, 0.26, and 0.45 times that on low). On off, nothing's made at all.

### What the sounds and music cost

Measured on the build machine, in Chrome, in a whole game of 8 bots: 0.14 ms a frame in the middle, and under 0.21 ms for nine frames in ten. Making the sound itself happens off to the side, and takes about 1% of one processor core for the music,
and 1% for engines and wind, or 2% with three planes right beside you. There were at most 15 notes and 20 other waves at once.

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
| `src/hearing.ts` | What there is to hear: what, where, how loud and which side |
| `src/sounds.ts` | Making every sound but the music |
| `src/tune.ts`, `src/mood.ts` | Making up the tune from a seed, and picking who plays |
| `src/music.ts`, `src/drums.ts` | Playing it, and the drums as short recordings |
| `src/speakers.ts` | Putting the sounds and the music on the engine, and the music button |
| `src/server.ts`, `src/client.ts` | Putting it all on the engine, with the puppies and the tune's seed |
| `test/world.test.ts` | Starts are clear, hills can be skimmed, arches can be flown through, palms have room round them, nothing solid is in a cloud, and nowhere gets a plane stuck |
| `test/bots.test.ts` | Whole games of bots round the islands: they play to the end, with nobody stuck or ganged up on |
| `test/look.test.ts` | Puppies are dealt fairly and everyone sees the same ones, how many triangles there are, and the colors |
| `test/tune.test.ts` | The same seed gives the same tune, every note's in its key and can be hummed, and parts come in and go out with the fight |
| `test/music.test.ts` | It keeps time, changes on bar lines, stays in its limit, and comes back right from the background |
| `test/sounds.test.ts` | What's heard when, the limit on sounds, cleaning up, and nothing that clicks |

## Known issues

- **Nobody has listened to the sounds or the music yet.** The tests check the notes, and the volumes were balanced by measuring them in a browser, not by ear. Worth a listen on beta: whether the tunes are any good, whether the band sounds like
  one, whether it's too loud or too quiet under the engines, whether your own engine gets tiring, and whether the duck warnings help or annoy.
- The music button goes in the engine's box for the radar (`.df-left`), and looks like its "Up climbs" button (`.df-flip`), as the engine has no place for a game's own buttons. Renaming those in the engine would move it.
- Clouds hide a plane but not its name, and bots see through them. The engine would have to know about clouds to change that.
- Planes are small past about 150 units, so you find people by their names, the arrows and the radar. Shots reach 200.
  The world or the planes' size may need tuning after playing it.
- How strong the ducks are was set with pretend players. It may need tuning after playing it: the numbers are `MISSILES`, `LOCK`, `MISSILE` and `SHAKE` in the engine's `src/tuning.ts`.
- The bots were set against pretend players. They may be too easy or too hard for real ones: the numbers are `BOT` in the engine's `src/tuning.ts`. Somebody who only flies about, and never dodges, is shot down about 5 times a game.
- Planes fly through each other. The plan doesn't say they should crash.
