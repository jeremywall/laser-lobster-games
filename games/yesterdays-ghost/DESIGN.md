# Yesterday's Ghost

A 30-second treasure grab in a haunted house, played three or five times in one night. Each time the clock resets,
everyone's earlier runs come back as **ghosts** that do exactly what they did before. Rivals' ghosts knock you down,
so every run scores points now and gets in everyone's way later.

The plan is issue #374, in three stages. This is the first two: the core game in one house (#380), and the vault,
traps, secret passages and bots (#381). More houses, music and polish come in stage 3.

2 to 8 players, and bots can fill in, so one person can play. In the game browser it's tagged Party and Action (`src/manifest.ts`). It's 3D, seen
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

- **Gold coins are worth 1, big green gems 3, and the crowns in the vault 5.** Walk over a piece (within 0.8 m) to pick it up. If two people get
  there together, the nearer one gets it.
- **Carry up to three.** Each one takes away 12% of your speed, so with three you go at 64%.
- **Take it to your own door to score.** Everyone's door is in their color, with a mat inside it, and it's the same door
  every round. Reaching the mat scores everything you're carrying.
- **The last round is worth double.**
- **Anything still carried when the clock strikes is lost.**
- **New pieces are put out each round:** 4 coins, and 4 more for each player, and 1 gem, and 1 more for each player. So
  15 pieces with 2 players, and 45 with 8. The vault has 1 crown, and 1 more for every two players (rounded up): 2 with 2
  players, and 5 with 8. None appear during a round.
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
- **Ghosts work the house:** they set off every lever, rope, bookcase and switch again at the same moment as in their own run,
  and hold down any plate they stood on. Traps never do anything to them.
- **Ghosts don't pick up treasure or score.**
- **With more than 4 players, only each player's last three ghosts stay.** So in round 5 everyone's first one is gone. The
  scores before it say so ("Your oldest ghost is fading away!"), and it floats up from its door and fades. This goes by how many
  people started the game.

### People leaving

Their points go with them, and anything they were carrying drops. Their ghosts stay to the end, including the run they left in the
middle of, which vanishes where they left. When only one player is left, the game ends and they win.

### The vault

It's in the middle of the grand hall. Its gates are open only while **both floor plates are held down**, one in the dining
room and one in the kitchen. They're about 14 m apart on foot, so nobody can hold both.

- **Anyone standing on a plate holds it** (within 0.75 m of its middle): living players, rivals and ghosts, up or lying down. So you can open it
  with a friend, with your ghost from an earlier round, or walk in while two ghosts do it for you.
- **Anyone can go in** while it's open.
- **It shuts the moment a plate is let go.** Anyone inside can still walk out through the gates, but not back in.
- **The gold line** from each plate to the vault turns green while it's held, and so do its lamps on the vault.

### Things to use

One button uses whatever you're next to (within 1.3 m, and never through a wall). A label over it says what it does, and
the button changes its name. There are two of each, on opposite sides of the house:

| | Where | What it does |
|---|---|---|
| **Lever** | Grand hall | A trapdoor beside the vault creaks for 0.3 s, then is open until 4 s after the pull. A living player who steps in leaves their treasure at the edge, and pops out 0.6 s later on the round hatch of the same color: the orange one in the bathroom, and the blue one in the greenhouse. It isn't a knockdown, so they can run straight off. |
| **Rope** | Music room, bedroom | The chandelier rattles for 1 s, over a flashing red circle, then lands. Living players within 1.5 m are knocked down, like by a ghost. It's back up 4 s after the pull. It can't hurt anyone who's safe or falling. |
| **Bookcase** | Between the library and the music room, and the bedroom and the playroom | Swings open for 5 s, from either side. It won't shut while someone's in the way. |
| **Light switch** | Bathroom, greenhouse | That room goes dark for 6 s: the floor, the treasure and the living. Ghosts, their trails, flashlights and names stay bright. |

- **While something's going off, using it again does nothing,** and that press isn't in your run, so your ghost won't try it either.
- **They work on whoever's there,** including the person who set them off.
- **You can't use anything** while you're knocked down or falling.
- **Everything's back as it was** at the start of each round.
- **If a ghost and a living player use the same thing in the same tick,** the ghost goes first.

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
- **Furniture** is solid, and it stops flashlights. So do the vault's walls and gates, and the bookcases in the walls (even when they're open).
- **Treasure** never starts on a trapdoor, a hatch or a plate.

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
- **At the bottom:** what you're carrying and what it'll score (doubled in the last round), the Use button, and the Dash button, where the wait drains away.
  On a wide screen the two buttons are one above the other, to stay off the house's doors.
- **Falling:** they drop out of sight through the hole, spinning. A ghost of someone who fell sinks through the floor there too, even if the
  trapdoor's shut this time, and its trail stops at the edge.
- **When a ghost sets something off,** a ring in its color puffs out from the handle.
- **"Vault"** is written over it before each round.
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
- **Use:** E, □ (X), or the Use button. It works what you're next to: see "Things to use". Holding it doesn't use it again.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the
  thumb joystick, capped at full speed, and several controllers add up the same way. Browsers only offer
  controllers on https or localhost.
- **Help text** at the bottom says what to do for the first 9 s of the first two rounds, naming the controller's buttons once
  one is used. In round 3 it's about the vault. It comes back when your hands are full, when a ghost or a chandelier gets you, when you fall, and
  when you're on a plate.
- **M and T** are left free for voice chat.

## Bots

One bot plays for each bot in the lobby (`bot.ts`), with the same controls as people. It looks again about every 0.15 s:

- **Treasure:** it goes for the piece that's worth most for the walk, less keen if a rival is nearer. It takes it home when its hands are full, when
  home is near, or when time's running out. It goes into the vault when that's open.
- **Ghosts and traps:** it looks 0.6 s ahead, which is less than the trails show, and steers round rivals' ghosts, open trapdoors and rattling chandeliers.
- **Dashing:** at rivals within reach who are carrying something, about 3 looks in 10, and now and then to get home quicker.
- **Traps:** by a lever or rope with a rival about to be caught, it often goes for it. In 7 rounds in 10 it also means to go and set something off for fun,
  and when there's no treasure left it wanders round doing nothing else.
- **Planning:** 1 bot in 4 stands on one plate in round 1 and the other in round 2, for 9 s at the same time, so its ghosts open the vault from round 3 on. Anyone can use it.
- **Ghosts:** its runs come back like anyone's.

It's meant to be beaten:

- It walks at 66 to 86% of a person's speed (each bot has its own).
- It dawdles for up to 1 s after half the pieces it picks up or scores.
- It sees living rivals 0.15 to 0.3 s late.
- For about a third of the time it forgets to look out for ghosts and traps.
- It sometimes leaves going home too late.
- In a dark room it only notices treasure within 3 m.

## Sounds

`cues.ts` compares one state with the next to work out what happened. The sounds are made by `@lobster/game-sdk/synth` in
`sounds.ts`. There's no music yet.

- **The clock:** three slow dongs at the end of every round.
- **The rewind:** a tape whirring up, with a tick-tock that gets faster.
- **Treasure:** two bright notes to pick up, four rising ones to score, and quiet versions for everyone else's.
- **Knocked down:** a spooky swoop, a thud and falling coins. A shorter, quieter drop for anyone else.
- **Dash:** a whoosh. A piece knocked loose is a knock and a ting.
- **The house:** a clunk and a creak for a lever, a long falling whistle and a pop for falling, chains rattling faster and faster and then a crash for the chandelier, a
  wooden groan for a bookcase, and a click and a hum running down for the lights. The vault opens with rising notes and shuts with a clang, and a plate thuds.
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
| `SMALL_WORTH` / `BIG_WORTH` / `VAULT_WORTH` | 1 / 3 / 5 points |
| `SMALL_PIECES` / `BIG_PIECES` | 4 and 4 more for each player / 1 and 1 more for each player |
| `VAULT_PIECES` | 1, and 0.5 more for each player, rounded up |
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
| `USE_REACH` / `USE_SLACK` | 1.3 m / 0.7 m more on the server, since your screen is a little ahead of it |
| `PLATE_REACH` | 0.75 m |
| `TRAP_CREAKS` / `TRAP_SECONDS` / `FALL_SECONDS` | 0.3 / 4 / 0.6 s |
| `TRAP_EDGE` | Dropped treasure lands 1.2 m from the middle of the hole |
| `CHANDELIER_WARNS` / `CHANDELIER_SECONDS` / `CHANDELIER_REACH` | 1 s / 4 s / 1.5 m |
| `PASSAGE_SECONDS` / `LIGHTS_SECONDS` | 5 / 6 s |

How treasure is chosen (`TRIES`, `BIG_AMONG` and `HARDEST`) is at the top of `treasure.ts`. The rooms, doorways, furniture and
front doors are in `house.ts`, with the vault and the secret passages. The levers, ropes, switches, trapdoors and plates are in `things.ts`. The bots' numbers are at the top of `bot.ts`. How things look is beside the code that draws them: ghosts and trails in `models.ts` and
`client.ts`, the house in `world.ts`, the vault and everything you can use in `thingModels.ts`, the dark in `dark.ts`, and the camera's tilt in `view.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests (`test/match.test.ts`) drive directly.
- **Runs** (`ghosts.ts`): every tick of play, each player's place (in whole centimeters), facing and state (up, dashing or
  down or falling) is added to their run, and so is anything they set off. A ghost is just a finished run read back at the same tick, so it can't drift. Moving and
  dashing are never played again from button presses. The server works out hits from the same numbers the browsers draw.
- **Hits** go by the closest two people get during a tick, not just where they end it, so a dash can't skip over anyone.
- **The house** (`things.ts`): `Match.house` says whether the vault is open, which plates are held, and how many ticks ago each thing was set off. It's in every
  state, so browsers draw from the same numbers. What's open goes into `slide` as `Openings`, so walking into a shut gate or bookcase is the same on both sides.
- **The order in a tick:** move, set things off (ghosts first), traps, plates, pick up, score, dashes, ghosts, record. So treasure that reaches the door on the same tick as a
  ghost is safe.
- **Walks** are measured over a grid of 0.5 m squares (`walkFrom`), for placing treasure. `test/house.test.ts` checks that
  every spot can be reached, that every room has two ways out, that a dash can't go through a wall or into the shut vault and that the treasure is fair. Bots find their way over the same grid,
  with what's open just then.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every
  10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Sending ghosts:** a round's runs go to each browser once, as the round ends, so they're there for the rewind and well before the
  next round (`RunPost`). They're packed as changes from tick to tick, about 6 KB each. Every state says the newest run there is
  (`runs`), and a browser that doesn't have it, such as after a reload, asks with `{ have: n }`.
- **Actions:** `{ move: [x, z], n }` says which way to walk, `{ dash: [x, z], at }` dashes, `{ use: i }` sets off thing number `i` in `things`, and `{ have: n }` asks for runs.
- **Dashes and lag:** your screen shows rivals a moment in the past, so a dash says which moment (`at`) it was showing. The
  server judges it by where rivals were that much earlier, up to 0.3 s.

### Browser

- **Your own player** moves and dashes at once (`self.ts`, `client.ts`), before the server hears about it, and
  the server's answer is blended in gently. Treasure, points, knockdowns, traps and the vault always wait for the server.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not
  by when they arrive.
- **Ghosts** are drawn from their paths, a little ahead of the newest state: as far through the round as the server will be when
  your move reaches it. So a ghost that touches you on your screen touches you on the server too.
- **Drawing:** three.js, with simple shapes. Everything in the house that never moves is joined into one shape (`Heap` in `world.ts`),
  so it's quick to draw. In a dark room the paint itself is darkened (`dark.ts`), so nothing spills into the next room and ghosts aren't touched.
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers). `test/gamepad.test.ts`
  checks the controller. `test/things.test.ts` checks the vault, everything you can use, and the bots.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any
  device that can't keep up lowers its pixel count as it goes.

## Known issues

- **Not play-tested yet** by people: every number here is a first guess, and nobody has listened to the sounds.
- **The treasure may run out early:** in test games between bots, everything outside the vault was home after 15 to 30 seconds. After that there's only the vault,
  and rivals to bother. `SMALL_PIECES` and `BIG_PIECES` put out more.
- **The vault opens by itself in big games:** with 8 players and four rounds of ghosts, some of them are often on both plates.
- **A chandelier hides a bit of the room behind it,** and the levers and ropes by the near walls are partly behind them.
- **Being knocked down may cost little:** if no rival is near, you pick your treasure up again as you get up.
- **Doors with someone's ghosts on them get crowded:** ghosts stand on their own mats a lot, and a solid one can hide the kid behind it.
- **Being knocked loose can feel late** on a slow connection: the dasher's screen decides, so you may have just got away on yours.
