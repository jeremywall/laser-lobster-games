# Boo Patrol

A co-op game: everyone against the ghosts. The crew are kids with homemade ghost-catching gear, called
to the haunted Creaky Pines Hotel. Follow the scanner to the ghosts hiding in the furniture, hold
them with your beams, drag them over a lunchbox trap and carry them out to the van, before the hotel
gets too scary. The crew wins or loses together.

The plan is issue #383, built in four stages. This is **stage 1** (#384): the core game on one floor,
with the basic ghost. Bots, overheating beams, breakable things, pay and upgrades (stage 2, #385), four
more ghosts and a second floor (stage 3, #386), and the third floor, boss and awards (stage 4, #387)
aren't here yet.

1 to 4 people, no bots. In the game browser it's tagged Adventure and Spooky (`src/manifest.ts`). It's
3D and third person, with its camera, server loop, `controls.ts`, `gamepad.ts` and `self.ts` copied
from [Statue Sneak](../statue-sneak/DESIGN.md) and the pointer lock from Bonk Royale (games can't
import from each other).

**Our own design:** nothing is copied from existing films or games. No names, logos, uniforms,
vehicles, music, catchphrases or ghost designs; no vacuum cleaners, and no round white ghosts that
cover their faces. Keep it that way when adding to it.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the
server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's
details panel, and it's beside the game's name at the top while playing.

## A game

| Phase | How long | What happens |
|---|---|---|
| `ready` | 6 s | The crew stands by the van. "Boo Patrol! 4 ghosts are hiding in the hotel. Catch them all!" Nobody can move yet. |
| `play` | about 3 minutes | Until every ghost is in the van, or the fright meter is full. |
| `lost` | 7 s | "Too scary!" after losing the first try. Then `ready` again: the crew's one retry starts by itself. |
| `over` | 10 s | The result, then everyone goes back to the lobby. |

- **Winning:** put every ghost in the van.
- **Losing:** the fright meter fills up. The crew gets one more try at the floor, with the ghosts
  hidden somewhere new and the meter back to nothing. A second loss ends the game.
- **The result** is shared: everyone wins, or nobody does. The manifest's `coop` makes the lobby say
  "Sam and Pip won Boo Patrol together!"

### How many ghosts

More for bigger crews, and fewer on Easy. **Difficulty** is a lobby option (`options`): Normal is the
default. A retry counts the crew again, so it's easier if someone has left.

| Crew | 1 | 2 | 3 | 4 | Fright meter |
|---|---|---|---|---|---|
| **Normal** | 4 | 7 | 8 | 9 | +0.55 a second |
| **Easy** | 3 | 5 | 6 | 7 | +0.38 a second, and ghosts warn for longer before they swoop (1.6 s, not 1.2) |

### The fright meter

It rises steadily, from 0 to 100, while any ghost is loose, whether hiding or out. A ghost in a trap
isn't loose, so with every last one trapped the meter stops. Banking a ghost takes some off: 45 shared
between all the floor's ghosts, never below 0. With nothing banked, it fills in about 3 minutes on
Normal and 4½ on Easy.

### The basic ghost

`src/ghosts.ts`. Every ghost starts hidden in its own piece of furniture, spread over the rooms.

- **Hiding:** it stays 14 to 28 s, then comes out by itself. You can't see it: only the scanner
  gives it away.
- **Floating:** it drifts about for 9 to 16 s, then goes to hide somewhere else. Loose ghosts float
  through walls and over furniture.
- **Flushed out:** shine a beam at its furniture for 0.7 s (less with two) from within 8 m. The
  furniture shakes, and the ghost darts out.
- **Swooping:** 4 to 9 s after coming out, a floating ghost picks the nearest person within 8 m in
  plain sight. It puffs up, turns red, shows a "!" and moans for 1.2 s. Then it swoops for 1.1 s,
  bending only a little, so running sideways dodges it. Beaming it stops it.
- **Fleeing:** when it gets free it runs, through walls, toward whichever of a few spots is furthest from the crew.

### Beams

- **Locking on:** hold the beam and point within about 22° of a ghost that's within 10 m, with no wall
  between (furniture doesn't matter). The beam sticks to it.
- **One beam** slows a fresh ghost to a crawl, but it still pulls away. It wriggles free after 2.2 to
  6 s, then can't be locked on to for 1 s.
- **Tired:** one beam wears a ghost out in 4 s, and two in 2 s. A bar over its head fills up; when it's full it turns
  green and the ghost droops and gets a 💤. A tired ghost can't wriggle, and **one person can drag it**, slowly. Let go and
  it's fresh again after 9 s, so tiredness carries over if you catch it again quickly.
- **Two or more beams** can drag a ghost at once, tired or not, about twice as fast.
- **Dragging:** the ghost is reeled in to 2.6 to 4 m in front of you, wherever you point. With several
  people it goes to the middle of where they all point. It can't be pulled through a wall.
- **Losing it:** the beam lets go if you do, past 13 m, or after 0.7 s pointing more than about 70° away or with
  a wall between.
- **At furniture:** a beam that isn't on a ghost catches on the furniture you point at.
- You walk at 65% speed while your beam is on.

### Crossed beams

Two beams that cross spark and crackle, more and more wildly. After 1 s there's a blast: both people are
knocked back, their ghosts get free (from everyone), and their beams are off for 3 s. Uncross them
in time and the sparks die down. Beams on the same ghost, or shining at the same furniture, meet there and don't count as
crossing.

### Lunchbox traps

The crew shares two, a red one and a blue one, which start beside the van.

- **Pick one up** (within 2 m), and carry it at 88% speed. You can't use your beam while carrying.
- **Slide it** along the floor the way you're looking: about 4 m, less if it hits something.
- **Open it.** Light shines out of it. A ghost held by any beam within 1.2 m of it, the ring on the floor, is
  caught, and the lid snaps shut. A loose ghost just floats over. One ghost fits in each.
- **Bank it:** carry a full one to within 2 m of the van. The empty trap goes back to its place.
- An open trap can be picked up again, which shuts it. A shut, empty one on the floor has to be opened first.
- **Breakouts:** a full trap left on the floor for 10 s tempts the nearest loose ghost. It comes over
  (a warning, a rattle, and ⚠️ on the trap's badge) and fiddles with the catch for 3 s, then the ghost inside is loose. Pick the trap
  up, or beam the ghost, to stop it. With no other ghost loose, it's safe.

### Slime

A swoop that hits covers you in goo. You can't use your beam, but can still walk, carry traps and help others.
It wears off after 8 s, or a teammate within 2.4 m presses Use to blow it off with a hair dryer. You can't be slimed again
for 4 s after. You keep hold of a trap you were carrying.

### The scanner

It beeps by itself, faster and higher the closer you are to the nearest **hidden** ghost, from 13 m
(1.3 s apart) to 2 m (0.11 s). A wall between weakens it to 45%, so it's strongest in the right
room. On screen it's eight bars at the bottom left, which shakes and says "So close!" when a ghost is right
there. It ignores ghosts you can see.

### People leaving

- **While carrying a trap:** it drops where they were, full or empty.
- **While holding a ghost:** their beam lets go.
- The number of ghosts stays the same until a retry. When the last person leaves, the lobby ends the game.

## The hotel

`src/hotel.ts`. One floor, 44 m by 32 m, with a driveway out front where the van is parked.

- **The lobby** is inside the front door, with **the lounge** to the west and **the library** to the east.
- **The hallway** runs right across the middle.
- **The game room, the music room and the laundry** are along the back.

Every room has at least two ways in, a sign over each doorway naming the room beyond, and its own floor and wall
colors. There are 24 hiding places, at least three in every room: desks, a grandfather clock, luggage,
plants, a sofa, an armchair, cabinets, bookcases, a globe, wardrobes, a ping-pong table, an arcade machine, a
toy box, a piano, a drum, washing machines, a hamper and a laundry table.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Moving:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad (full
  speed, eight directions) or a thumb joystick that appears where you touch the left half of the
  screen. Moving is relative to the camera.
- **Looking:** the mouse, the right stick (up looks up, never inverted), or a drag anywhere on a touch
  screen outside the joystick. Clicking the game locks the mouse pointer and Esc lets go. If the browser won't
  lock it, dragging looks. The camera swings gently behind you as you walk, unless you've just looked around.
- **Beam:** hold the left mouse button, F, R2, or the Beam button. Dragging on the Beam button looks
  around, so one thumb can beam and aim. It points where you look.
- **The camera helps:** while your beam holds a ghost you can't drag yet, and you aren't looking around, it
  turns to keep the ghost in front. Once you can drag, it stays put, and where you point is where the ghost goes.
- **Use:** E, □ (X), or the Use button. It does one thing at a time, in this order (`use.ts`, shared by the
  server and the browser), and the button says which:
  1. Carrying: bank a full trap at the van, or else slide it.
  2. Beside a slimed teammate: clean them.
  3. Beside a trap: open it if it's shut, empty and on the floor; otherwise pick it up, but not while your beam holds a ghost.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone on both sticks and a 0.3 trigger point. Use acts once per
  press. Controller pushes add to the keys and the thumb joystick, capped at full speed, and several controllers add
  up the same way. Browsers only offer controllers on https or localhost.
- **M and T** are left free for voice chat.

## On screen

- **Top:** everyone's name, with what they're up to (🔦 beaming, 🧰 or 👻 carrying a trap, 🤢 slimed, 💥 blasted) and 🗣️
  while they talk in voice chat; the fright meter, with a face that gets more worried; and how many ghosts are in the van.
- **Badges** point to the traps nobody's carrying (🧰, 👻 when full, ⚠️ when a ghost is after it) and, while you carry a full
  one, to the van (🚐). They sit at the edge of the screen when the thing is out of view, and hide within 3.5 m.
- **Bottom:** the scanner, one line of help saying what to do next, and the Use and Beam buttons.
- **The edges** turn green while you're slimed, and purple as the fright meter passes 55.

## Sounds

All made by `@lobster/game-sdk/synth` in `sounds.ts`. `cues.ts` compares one state with the next to work out what happened.

- **The beam's hum:** quiet for teammates' beams, louder for yours, and rising as your ghost tires.
- **The scanner's beeps**, and **crackling** while beams cross.
- **Beams:** a zip when one locks on, a rubbery boing when a ghost wriggles free, and a boom for the blast.
- **Ghosts:** a "woo!" when flushed out, and a rising moan before a swoop.
- **Slime:** a splat, and the hair dryer.
- **Traps:** picking up, sliding, opening, snapping shut, rattling (a ghost is after it) and a breakout.
- **Jingles** for banking a ghost, winning, losing, and starting the retry. Ticks count down the start.
- **Footsteps:** only your own. There's no music yet.

## Tuning

Everything that sets how it plays is in `src/tuning.ts`, each with a comment. The main ones:

| Setting | Value |
|---|---|
| `GHOSTS` | How many, by difficulty and crew (see above) |
| `FRIGHT_RATE` / `BANK_RELIEF` | 0.55 (Easy 0.38) a second / 45 in all |
| `READY_SECONDS` / `LOST_SECONDS` / `OVER_SECONDS` / `TRIES` | 6 / 7 / 10 s / 2 |
| `WALK_SPEED` / `BEAMING_SLOW` / `CARRY_SLOW` | 5.5 m a second / 0.65 / 0.88 |
| `BEAM_RANGE` / `SNAP_RANGE` / `LOCK_ANGLE` / `SNAP_ANGLE` | 10 / 13 m / 0.38 / 1.2 radians each side |
| `WRIGGLE` / `WRIGGLE_EXTRA` / `SLIPPERY` | 2.2 to 6 s / 5 s more for each beam that joins in / 1 s |
| `TIRE_SECONDS` / `REST_SECONDS` | 4 / 9 s |
| `PULL_SPEED` / `DRAG_SPEED` / `TIRED_DRAG_SPEED` | 1.3 / 3.6 / 1.9 m a second |
| `FLOAT_SPEED` / `FLEE_SPEED` / `SWOOP_SPEED` / `RAID_SPEED` | 1.8 / 4.6 / 8.5 / 3.4 m a second |
| `HIDDEN_FOR` / `OUT_FOR` / `SWOOP_AFTER` | 14 to 28 / 9 to 16 / 4 to 9 s |
| `FLUSH_SECONDS` / `FLUSH_RANGE` / `SHINE_ANGLE` | 0.7 s / 8 m / 0.26 radians |
| `SWOOP_WARNING` / `SLIME_SECONDS` / `SLIME_SAFE` / `CLEAN_REACH` | 1.2 s (Easy 1.6) / 8 / 4 s / 2.4 m |
| `CROSS_SECONDS` / `SHUT_SECONDS` / `BLAST_SPEED` | 1 / 3 s / 10 m a second |
| `TRAP_REACH` / `VAN_REACH` / `CATCH_REACH` | 2 / 2 / 1.2 m |
| `SLIDE_SPEED` / `SLIDE_DRAG` | 9 m a second, slowing by 2.4 a second |
| `BREAKOUT_SECONDS` / `RAID_SECONDS` | 10 / 3 s |
| `SCAN_RANGE` / `SCAN_CLOSE` / `SCAN_WALL` | 13 / 2 m / 0.45 |

How it looks and handles is tuned where it's used: the camera and badges at the top of `client.ts`, the beeps
in `sounds.ts`, stick and trigger feel in `gamepad.ts`, and room colors and lamps in `world.ts`.

**How the length was set:** a scripted crew (`Kid` in `test/helpers.ts`) plays whole games through the same `steer` and `use` as a
browser. With a guess at people's pace (14 s to find each hidden ghost, 2 s between presses), a floor on Normal averages 154 s
alone, 128 s for two or three, and 171 s for four, with the odd lost try. Playing perfectly, knowing where every ghost is, takes 65 to 91 s.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly, with the ghosts' behavior in `ghosts.ts`.
- **The hotel** (`hotel.ts`) is shared by the server and the browser: walls, furniture, pushing people out of solid things,
  whether a wall is in the way, where a beam ends (`shine`) and where two cross (`crossing`).
- **What each player is sent:** `view(id)` leaves hidden ghosts out altogether, so they can't be found by peeking. Each player
  gets one number for their own scanner instead.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every 10 ms. Each
  tick is sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], aim, beam, n }` says which way to walk, where the camera looks and whether the beam is held.
  `{ press: 'use', aim }` is the Use button; the server works out what it does. If a browser goes quiet for 1.5 s, its player stands still and
  lets go of the beam.

### Browser

- **Your own player** moves at once (`self.ts`), before the server hears about it, and the server's answer is blended in gently. Your beam
  comes on at once too, but only the server locks it on to a ghost.
- **Everything else** is drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive.
- **Drawing:** three.js. The hotel (`world.ts`) is one merged mesh with the lamplight worked out once and painted into its colors, so
  there are no real shadows to slow it down. Each hiding place is its own mesh, so it can shake. The tops of doorways
  and hanging lamps hide when they'd come between the camera and you. The kids, ghosts, lunchboxes, beams and sparks are in `models.ts`.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any device that can't
  keep up lowers its pixel count as it goes.

### Tests

- `test/match.test.ts`: the rules, whole games played by the scripted crew, and the server's half.
- `test/hotel.test.ts`: everywhere can be walked to, every room has two ways in, and nothing blocks a doorway.
- `test/gamepad.test.ts`: the controller.

## Known issues

- **Not play-tested yet:** every number is a first guess from the scripted crew. Look first at how long a floor takes, how often ghosts
  wriggle free, how easy swoops are to dodge, and whether sliding and opening a trap feels natural.
- **Someone leaving mid-floor** makes it harder for the rest, since the number of ghosts doesn't drop until a retry.
- **A blast's knockback** isn't shown on your own screen until the server says so, so it's blended in a moment late.
- **Ghosts float through furniture**, so one can be half inside a tall bookcase.
