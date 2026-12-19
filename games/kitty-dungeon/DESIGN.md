# Itty Bitty Kitty Dungeon

Find the way out of a dark maze. Watch out for the monsters… they're kittens!

A first-person 3D maze (three.js) in low light. Around corners and in dead ends, kittens jump
out with a monster roar: a jump scare that turns out adorable. Everyone explores the same maze
and can see each other's lanterns. The first one out wins. 1 to 8 players, with bots.
In the game browser it's tagged Adventure and Spooky (`src/manifest.ts`).

The idea came from issue #16.

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A game

There is one maze per game.

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | "Find the way out… 4, 3, 2, 1". You can turn to look around, but not walk. |
| `explore` | Until someone gets out, at most 240 s | Walk the maze. The clock in the corner counts down. |
| `done` | 7 s | Who got out, and a map of the whole maze, then back to the lobby. |

- **Getting out:** the first to step into the way out wins. People who get there on the same
  tick share the win.
- **Time's up:** whoever is the fewest steps from the way out wins, with ties sharing the win.
- **Alone:** you only win by getting out.

## The maze

- **Size:** 9 × 9 rooms, which makes a grid of 19 × 19 blocks. A block is 3 units across, and
  the walls are 3 units tall.
- **Building it:** it's carved as a tree from the middle room, then 10% of the walls left
  between rooms are knocked out, so there's more than one way round.
- **Start:** everyone starts together in the middle room, facing the different ways out of it.
- **The way out:** a gap in the outer wall, next to whichever edge room is the longest walk
  from the start. Daylight shows through it, and it lights up the corridor in front of it.
- **Same maze everywhere:** the server sends only a seed. The server and every browser build
  the same maze from it (`maze.ts`).

## Rules

### Walking

- **Speed:** 4.5 units a second forward, and 2.5 backing up.
- **Turning:** 2.4 radians a second.
- **Walls:** you slide along them, and people walk through each other.
- **Lost connection:** if a player's browser goes quiet for 1.5 s, they stop walking.

### Kittens

- **How many:** 9 hide in each maze.
- **Where:** dead ends first, then corners, never within 6 blocks' walk of the start or next to
  the way out, and at least 3.5 blocks apart.
- **Pouncing:** come within 1.7 units of a hiding kitten and it pounces. That's about as you
  step into its room.
- **What it does:** you're frozen for 1.6 s while a kitten fills the screen roaring, then it
  turns out to be adorable and mews.
- **Each kitten pounces on each player once.** After that, it sits where it was, and only you
  can see it. Kittens still hiding are never sent to anyone, so they can't be found by peeking.

### Glow

- Space, Enter, or the Glow! button makes your lantern blaze for 4 s, so you can see much
  further.
- It recharges for 14 s from when you light it.
- Friends see your lantern blaze too.

### The hint

- After 120 s, a compass appears at the top, pointing at the way out as the crow flies.
- It doesn't follow the corridors, so it's a nudge, not a map.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** up and down (or W and S) walk forward and back, and left and right (or A and
  D) turn. Space or Enter makes your lantern glow. No mouse or touchpad needed.
- **Touch or mouse:** drag anywhere. A joystick appears under your finger: up and down walk,
  left and right turn, and turning is gentle near the middle so you can line up with a
  corridor. Tap Glow! for the lantern.
- **Game controller** (PlayStation, Xbox or Switch Pro, on any page the browser offers
  controllers to: https or localhost):
  - Left stick: up and down walk forward and back. Any push past the deadzone walks at full
    speed (backing up is slower, as always). Left and right turn, gentle near the middle and
    full at the edge, like the drag stick.
  - Right stick, left and right: also turns.
  - D-pad: up and down walk, left and right turn at full speed, like the arrow keys.
  - ✕ / A: makes your lantern glow, once per press.
  - Sticks ignore pushes under 0.15 (`DEADZONE` in `gamepad.ts`), so a worn stick doesn't
    drift. With several controllers plugged in, any can drive, and their stick pushes add up,
    capped at 1. While the tab is in the background the controller is ignored.
  - Once a controller has been used, the help text during `ready` says so.
- **Together:** on each axis, whichever of the keys, the drag and the controller is pushed
  furthest wins. During `ready` you can turn but not walk, whichever you use.

## What you see

- **Light:** things fade into the dark between 6 and 9 units away (about 2 to 3 blocks), and
  your lantern lights the walls near you. Glowing pushes that out to about 20 units.
- **Friends:** little explorers in hoods with kitty ears, carrying lanterns. Each lantern
  lights the walls around it, and its glow shows down a corridor, so you can spot friends in
  the dark. Names float above them, and a "!" pops up when a kitten gets them.
- **Paw prints:** your own footsteps leave faintly glowing paw prints, so you can tell where
  you've already been. Nobody else sees them, and the oldest fade after 700.
- **End map:** when it's over, a map of the whole maze shows where everyone was and where the
  way out was.

## Bots

Bots explore like a person rather than knowing the way:

- **Memory:** they remember where they've been, take a fresh turn at each fork, and walk back
  from dead ends.
- **Seeing the exit:** they head for the way out once it's in a straight line down a corridor,
  6 blocks or less.
- **The hint:** once the compass appears, they take the turn pointing nearest the way out 60%
  of the time.
- **Speed:** each walks at 60–85% of full speed.
- **Forks:** they stop to look around at 35% of forks, for 0.3–1.2 s, and light their lantern
  at a quarter of them.
- **Kittens:** they don't know where kittens hide, and get frozen like anyone else.

In tests, one bot alone takes about 2.5 minutes to get out, and the first of 4–8 bots about
1.5 minutes.

## Sounds

`cues.ts` compares one state with the next to work out what happened:

| Cue | When |
|---|---|
| `tick`, `go` | The countdown and the start. |
| `scare` | A kitten pounces on you: a monster roar, then a mew. |
| `friendScare` | One pounces on a friend within 12 units: a quieter growl and mew. Not when you're being pounced on yourself. |
| `glow` | Your lantern blazes. |
| `hint` | The compass appears. |
| `win`, `finish` | The end: a fanfare if you won, a shorter tune if not. |

Some sounds come from elsewhere: footsteps play every 1.05 units you walk, and water drips
somewhere in the dark every 3–9 s.

## Tuning

| Where | Setting | Value |
|---|---|---|
| `match.ts` | `READY` / `DONE` | 4 / 7 s |
| `match.ts` | `MAX_EXPLORE` / `HINT_AT` | 240 / 120 s |
| `match.ts` | `KITTENS` | 9 |
| `match.ts` | `KITTEN_CLEARANCE` / `KITTEN_SPACING` | 6 / 3.5 blocks |
| `match.ts` | `POUNCE_REACH` / `STARTLE` | 1.7 units / 1.6 s |
| `maze.ts` | `BLOCK` / `WALL_HEIGHT` | 3 / 3 units |
| `maze.ts` | `WALK_SPEED` / `BACK_SPEED` | 4.5 / 2.5 |
| `maze.ts` | `LOOPS` | 10% |
| `shared.ts` | `MAZE_SIZE` | 9 rooms |
| `shared.ts` | `TURN_SPEED` | 2.4 radians a second |
| `shared.ts` | `GLOW_LASTS` / `GLOW_RECHARGE` | 4 / 14 s |
| `client.ts` | `FOG` / `GLOW_FOG` | 0.17 / 0.075 |
| `client.ts` | `ROAR_MS` / `SCARE_MS` | 900 / 1550 ms |
| `bot.ts` | `SLOWEST` / `FASTEST` | 60% / 85% |
| `bot.ts` | `SEES_EXIT` / `FOLLOWS_HINT` | 6 blocks / 60% |
| `gamepad.ts` | `DEADZONE` | 0.15 of the stick |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly.
- **Ticks:** the server runs one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the
  game SDK. It checks every 10 ms and runs each tick when it's due.
- **Updates:** each tick is sent to everyone, stamped with `at`, the time it was due.
- **Each player's view is different:** it includes only the kittens that have pounced on
  them, and their own scare, lantern recharge and last move heard (`seen`).
- **Moves:** browsers send which way they face (`yaw`) and whether they're walking (`move`).
  The server walks them through the maze with the same `walk()` the browser uses.

### Browser

- **Your own explorer** turns and walks at once in your browser. The server's answer is
  compared with where you were back then (`lag`, timed from `seen`), and 20% of any difference
  is blended in. More than 2 units out, it jumps straight there.
- **Turning is yours:** the server takes the way you face as given, so looking around never
  waits for the network.
- **Spacing updates:** updates are spaced by their `at` stamps, not by when they arrive.
- **Friends** are drawn 100 ms in the past, gliding between updates.
- **Drawing:** the maze is a single mesh of only the wall faces you could see, plus a floor
  and ceiling (`scene.ts`). Kittens are drawn on canvases (`kitten.ts`), so there are no
  pictures to download.
- **Controls** (`controls.ts`): keys and the drag stick. Game controllers are read once a
  frame with `navigator.getGamepads()` (guarded, since plain-http pages don't have it) and
  turned into a turn and a walk by `gamepad.ts`, which works on plain numbers so the tests can
  run it without a browser.
- **Lights:** one per friend is made up front, so the shaders compile only once.
- **Slow laptops:** Chromebooks and 2-core devices start with fewer pixels and no edge
  smoothing. Any device that can't keep up lowers its own pixel count as it goes.

## Known issues

- **Walking into a kitten:** your browser walks you on for a moment before it hears about the
  pounce, then pulls you back a little.
- **Bots** turn smoothly but snap to the middle of each corridor, which can look a little
  robotic up close.
