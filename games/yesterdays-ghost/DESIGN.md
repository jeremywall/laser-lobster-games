# Yesterday's Ghost

A 30-second treasure grab in a haunted house, played three or five times in one night. Each time the clock resets,
everyone's earlier runs come back as **ghosts** that do exactly what they did before. Rivals' ghosts knock you down,
so every run scores points now and gets in everyone's way later.

The plan is issue #374, in three stages. This is the first: the core game in one house (#380). Bots, the vault, traps
and secret passages come in stage 2, and more houses, music and polish in stage 3.

2 to 8 people, with no bots yet. In the game browser it's tagged Party and Action (`src/manifest.ts`). It's 3D, seen
from above. Its controls, `gamepad.ts`, camera, server loop and the way it hides lag are copied from
[Shadow Tag](../shadow-tag/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server
won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's
details panel, and it's beside the game's name at the top while playing.

## A game

The host picks **5 rounds** (the default) or **3** in the game's details panel. Every round is in the same house:

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (9 s before the first round) | Everyone is at their own door, and the new treasure is out, so you can plan. The last 3 seconds count down in big numbers. |
| `play` | 30 s | The treasure grab. The last 5 seconds tick. |
| `rewind` | 3 s | The clock strikes, and the whole round runs backward on screen, ghosts and all, back to the doors. |
| `scores` | 5 s | "The clock strikes!", with everyone's points and this round's in green. |

After the last round there's no rewind: `over` (9 s) shows the winner and the final scores, then everyone goes back to
the lobby. The most points wins, and **a tie is a shared win**.

### Treasure

- **Gold coins are worth 1 and big green gems 3.** Walk over a piece (within 0.8 m) to pick it up. If two people get
  there together, the nearer one gets it.
- **Carry up to three.** Each one takes away 12% of your speed, so with three you go at 64%.
- **Take it to your own door to score.** Everyone's door is in their color, with a mat inside it, and it's the same door
  every round. Reaching the mat scores everything you're carrying.
- **The last round is worth double.**
- **Anything still carried when the clock strikes is lost.**
- **New pieces are put out each round:** 4 coins, and 4 more for each player, and 1 gem, and 1 more for each player. So
  15 pieces with 2 players, and 45 with 8. None appear during a round.
- **Harder places as the rounds go on:** the first round uses the half of the house nearest the doors in use. The last leaves out
  the 40% nearest them. The rounds between are in between. Gems are among the furthest pieces of each round.
- **Fair spots:** the server makes 300 random layouts and uses the one that's most even between the doors, going by how
  far each piece is to walk (`treasure.ts`).

### Dashing

- A dash is 0.2 s at 12 m a second, so 2.4 m, whatever you're carrying. You can start another 3 s after starting the last. A
  press up to 0.15 s too early still counts, as soon as it can.
- **Dashing into a living rival knocks one piece loose:** the last one they picked up. It lands 1.5 m away, in a random
  direction, and nobody can pick it up for 0.4 s. They keep running. One dash can hit each rival once.
- Otherwise living players pass through each other.

### Ghosts

- **Every player's earlier runs replay at the same time,** from the same moment in the round: where they went, which way they
  faced, their dashes and their falls. Nothing stops or changes a ghost.
- **Touching a rival's moving ghost knocks you down** for 1 second, and all your treasure falls round you. It can be
  picked up again after 0.4 s, by you too once you're up. Then ghosts and dashes can't touch you for 2 seconds.
- **Your own ghosts pass through you.**
- **A ghost that's standing still (under 0.6 m a second) or lying down can't knock anyone down.**
- **Ghosts can't knock anyone down in the first 2 seconds of a round,** while everyone's by their doors.
- **Ghosts don't pick up treasure or score.**
- **With more than 4 players, only each player's last three ghosts stay.** So in round 5 everyone's first one is gone. The
  scores before it say so ("Your oldest ghost is fading away!"), and it floats up from its door and fades. This goes by how many
  people started the game.

### People leaving

Their points go with them, and anything they were carrying drops. Their ghosts stay to the end, including the run they left in the
middle of, which vanishes where they left. When only one player is left, the game ends and they win.

## The house

25 m by 17 m: eight rooms round a grand hall, all on one screen, with no roof (`house.ts`). Every room but the hall has a front
door in its outside wall. Every room has at least two ways out.

| | | |
|---|---|---|
| Library | Dining room | Bathroom |
| Music room | **Grand hall** | Bedroom |
| Greenhouse | Kitchen | Playroom |

- **Doorways** are off to one side between most rooms, so there's no straight run across the house. The walls and doors are the
  same turned halfway round.
- **Doors in use** are spread out: opposite ones for 2 players, the corners for 4, and all eight for 8. The others are dark.
- **Furniture** is solid, and it stops flashlights.

## What you can see

Everyone sees everything (`Match.view()`): there are no secrets.

- **The camera** (`view.ts`) is high above, tilted, and never moves during play. It's placed to fit the whole
  house between the scores and the controls. **On a tall screen**, such as a phone held upright, it looks from the
  right-hand side instead, so the long way runs up the screen and everyone is drawn bigger. Moving is
  always as you see it on your own screen.
- **Walls** are cut down low, except the outside one furthest from the camera.
- **Players** are kids in pajamas and nightcaps in their color, with slippers, a flashlight and their name over their head. What they're
  carrying is piled up on their head.
- **Ghosts** are kids under a bedsheet in their player's color, with no name. Yours are see-through and rivals' are solid. Rivals'
  are paler for the first 2 seconds, while they're harmless. A ghost that could knock someone down has its eyes wide open and its
  arms up; one that couldn't has its eyes shut.
- **The faint trail** on the floor shows where each ghost will be in the next second.
- **Knocked down:** you lie there with stars going round, and "Knocked down!" and a bar over your own head. Then "Safe!", a
  bubble and a white ring, which blink for the last 0.6 s.
- **Your door** says "Home", and lights up while you're carrying something.
- **At the bottom:** what you're carrying and what it'll score (doubled in the last round), and the Dash button, where the wait drains away.
- **The top:** a chip for each player with their score (the best is ringed in gold, with 🗣️ while they talk in voice
  chat), the time left and the round.
- **Rings** puff out for a dash (white), a score (gold, with "+4") and a knockdown (purple).

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Moving:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad (full
  speed, eight directions) or a thumb joystick that appears where you touch the left half of the screen.
  Up is up the screen. Letting go stops you dead.
- **Dash:** Space, a mouse click anywhere, ✕ (A) or R2 (RT), or the Dash button. It goes the way you're moving, or the way
  you face if you're standing still. Each press is one dash, however long it's held.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the
  thumb joystick, capped at full speed, and several controllers add up the same way. Browsers only offer
  controllers on https or localhost.
- **Help text** at the bottom says what to do for the first 9 s of the first two rounds, naming the controller's buttons once
  one is used. It comes back when your hands are full and when a ghost gets you.
- **M and T** are left free for voice chat.

## Sounds

`cues.ts` compares one state with the next to work out what happened. The sounds are made by `@lobster/game-sdk/synth` in
`sounds.ts`. There's no music yet.

- **The clock:** three slow dongs at the end of every round.
- **The rewind:** a tape whirring up, with a tick-tock that gets faster.
- **Treasure:** two bright notes to pick up, four rising ones to score, and quiet versions for everyone else's.
- **Knocked down:** a spooky swoop, a thud and falling coins. A shorter, quieter drop for anyone else.
- **Dash:** a whoosh. A piece knocked loose is a knock and a ting.
- **The end:** a win jingle if you win, and a flatter tune otherwise, once the clock has finished striking.
- **The countdown:** ticks through the last 3 seconds of `ready` and 5 of `play`, and a longer note to start.

## Tuning

The rules' numbers are all in `src/tuning.ts`:

| Setting | Value |
|---|---|
| `ROUND_SECONDS` | 30 s |
| `READY_SECONDS` / `FIRST_READY_SECONDS` / `REWIND_SECONDS` / `SCORES_SECONDS` / `OVER_SECONDS` | 4 / 9 / 3 / 5 / 9 s |
| `LAST_ROUND_WORTH` | 2 times |
| `WALK_SPEED` / `PLAYER_RADIUS` | 5.2 m a second / 0.4 m |
| `INPUT_LASTS` | 1.5 s before someone whose browser goes quiet stands still |
| `SMALL_WORTH` / `BIG_WORTH` | 1 / 3 points |
| `SMALL_PIECES` / `BIG_PIECES` | 4 and 4 more for each player / 1 and 1 more for each player |
| `CARRY_MOST` / `CARRY_SLOWS` | 3 pieces / 0.12 of your speed each |
| `PICK_REACH` / `DOOR_REACH` | 0.8 / 1.1 m |
| `DROP_WAIT` | 0.4 s before a dropped piece can be picked up |
| `SCATTER` / `LOOSE_FLIES` | 0.6 m when knocked down / 1.5 m when knocked loose by a dash |
| `PIECE_GAP` / `PIECE_FROM_DOOR` | At least 1.6 m apart, if there's room / 2.6 m from any door's mat |
| `DASH_SPEED` / `DASH_SECONDS` / `DASH_WAIT` / `EARLY_PRESS` | 12 m a second / 0.2 / 3 / 0.15 s |
| `DASH_REACH` / `GHOST_REACH` | 0.95 / 0.75 m, middle to middle. Keep both under 1.1 m, or people get hit through walls |
| `MAX_REWIND` | 0.3 s (see "Dashes and lag") |
| `STILL_SPEED` | 0.6 m a second. Slower ghosts count as standing still |
| `HARMLESS_SECONDS` | 2 s |
| `DOWN_SECONDS` / `SAFE_SECONDS` | 1 / 2 s |
| `CROWD` / `CROWD_GHOSTS` | More than 4 players / 3 ghosts each |
| `TRAIL_SECONDS` | 1 s |

How treasure is chosen (`TRIES`, `BIG_AMONG` and `HARDEST`) is at the top of `treasure.ts`. The rooms, doorways, furniture and
front doors are in `house.ts`. How things look is beside the code that draws them: ghosts and trails in `models.ts` and
`client.ts`, the house in `world.ts`, and the camera's tilt in `view.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests (`test/match.test.ts`) drive directly.
- **Runs** (`ghosts.ts`): every tick of play, each player's place (in whole centimeters), facing and state (up, dashing or
  down) is added to their run. A ghost is just a finished run read back at the same tick, so it can't drift. Button presses are
  never replayed. The server works out hits from the same numbers the browsers draw.
- **Hits** go by the closest two people get during a tick, not just where they end it, so a dash can't skip over anyone.
- **The order in a tick:** move, pick up, score, dashes, ghosts, record. So treasure that reaches the door on the same tick as a
  ghost is safe.
- **Walks** are measured over a grid of 0.5 m squares (`walkFrom`), for placing treasure. `test/house.test.ts` checks that
  every spot can be reached, that every room has two ways out, that a dash can't go through a wall and that the treasure is fair.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every
  10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Sending ghosts:** a round's runs go to each browser once, as the round ends, so they're there for the rewind and well before the
  next round (`RunPost`). They're packed as changes from tick to tick, about 6 KB each. Every state says the newest run there is
  (`runs`), and a browser that doesn't have it, such as after a reload, asks with `{ have: n }`.
- **Actions:** `{ move: [x, z], n }` says which way to walk, `{ dash: [x, z], at }` dashes, and `{ have: n }` asks for runs.
- **Dashes and lag:** your screen shows rivals a moment in the past, so a dash says which moment (`at`) it was showing. The
  server judges it by where rivals were that much earlier, up to 0.3 s.

### Browser

- **Your own player** moves and dashes at once (`self.ts`, `client.ts`), before the server hears about it, and
  the server's answer is blended in gently. Treasure, points and knockdowns always wait for the server.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not
  by when they arrive.
- **Ghosts** are drawn from their paths, a little ahead of the newest state: as far through the round as the server will be when
  your move reaches it. So a ghost that touches you on your screen touches you on the server too.
- **Drawing:** three.js, with simple shapes. Everything in the house that never moves is joined into one shape (`Heap` in `world.ts`),
  so it's quick to draw.
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers). `test/gamepad.test.ts`
  checks the controller.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any
  device that can't keep up lowers its pixel count as it goes.

## Known issues

- **Not play-tested yet** by people: every number here is a first guess, and nobody has listened to the sounds.
- **The treasure may run out early:** in test games, scripted players who took the shortest way every time had nearly everything in
  about 10 seconds with 8 players. People will be slower. `SMALL_PIECES` and `BIG_PIECES` put out more.
- **Being knocked down may cost little:** if no rival is near, you pick your treasure up again as you get up.
- **Doors with someone's ghosts on them get crowded:** ghosts stand on their own mats a lot, and a solid one can hide the kid behind it.
- **Being knocked loose can feel late** on a slow connection: the dasher's screen decides, so you may have just got away on yours.
