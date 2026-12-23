# Tiny Kaiju

You're giant monsters, but only about knee-high to a real person. Smash up the model town in somebody's basement, and
when Dad comes to the door, freeze and look like a toy.

The plan is issue #423, built in three stages. **This is the first** (#424): the village, three monsters that only look
different, smashing, toppling, knocking each other over, and Dad. Still to come are bots, a power for each monster, the
train and the toy army (#425), and then the city, the skyscraper, the cat, music and polish (#426).

2 to 8 players. **No bots yet**, so it needs two people. In the game browser it's tagged Party and Action
(`src/manifest.ts`). It's 3D, drawn with three.js. Its controls, `gamepad.ts`, server loop and the way it hides
lag are copied from [Grandma's Purse](../grandmas-purse/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server
won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's
details panel, and it's beside the game's name at the top while playing.

## A game

Everyone for themselves, for **three rounds**. The most points wins, and **a tie is a shared win**.

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (12 s before the first round) | The new village. Before the first round you pick your monster. Everyone stands still. The last 3 seconds tick. |
| `play` | 90 s, or until the whole town is flat | Smash! |
| `scores` | 7 s | Everyone's points, with this round's in green (or red, if Dad cost you more than you made). |

After the last round, `over` (9 s) shows the winner, then everyone goes back to the lobby. Once the last building is
down, the dust settles for 1.6 s and the round ends early. Starting spots move round one each round.

**People leaving:** their points go with them, and they miss out on their share of anything that comes down later. Something
they'd already set toppling still lands. When only one player is left, the game ends and they win.

## The village

A model village on a big table, 18.6 m by 16.7 m, a different layout each round with a few more buildings: **25, 28 and then
31**. The layouts are maps made of letters in `town.ts`. Each has a barn, a town hall, a church with a steeple and a water
tower (two in the last), among houses, shops, roads and trees.

| Building | Floors | Points | Smashes for each floor |
|---|---|---|---|
| **House** | 1 or 2 | 1 | 3 |
| **Shop** | 2 or 3 | 2 | 4 |
| **Barn** | 2 | 5 | 8 |
| **Town hall** | 4 | 5 | 5 |
| **Church** | 2 | 5 | 8 |
| **Steeple** | One tall piece | 10 | 12 in all |
| **Water tower** | One tall piece | 10 | 12 in all |

- **The steeple and its church** are two buildings, each with its own points.
- **More players, tougher buildings:** those are for two players. Each one after that adds 30%, rounded to a whole smash, so a house
  takes 5 a floor with four players and 8 with eight. It's worked out as each round starts.

### How things break

- **Every building is a stack of chunky floors.** The first hit cracks a floor. Once it's had enough it pops apart, and
  what's above drops down.
- **You hit the floor you're level with:** the bottom one from the ground, a higher one from a hop, and the top one if you're standing on
  the roof. You can hop onto low buildings, and drop as they come down under you.
- **The tall ones topple** the way they were hit (the way you were facing), in 1.1 s. Whatever they land on takes 12 smashes' worth (more
  with more players, as buildings get tougher), which flattens a house or a shop and fells another tall one.
- **Chain reactions count too:** everything a toppling building brings down, and everything that brings down, is to the credit of
  whoever felled the first.

### Sharing the points

Whoever brings a building down gets about two thirds. The rest is shared evenly by everyone else who hurt it. It's always in
whole points that add up to what the building's worth, and odd ones go to whoever hurt it most. With nobody else, it's all theirs.

| Worth | Last blow | Everyone else, between them |
|---|---|---|
| 1 | 1 | 0 |
| 2 | 1 | 1 |
| 5 | 3 | 2 |
| 10 | 7 | 3 |

## Monsters

A **lizard**, a **crab** and a **hamster**: chunky wind-up toys, all our own designs, each with a golden key in its back that turns while
it moves. For now they only look different. You start with one, and can pick another before the first round. Two players can be the
same, so each is mostly its player's color, with a ring under it and a name over it. Yours says "You", with a bigger ring edged in
white. Rings show faintly through buildings.

- **Walk** in any direction, and stop almost at once when you let go. Buildings are walls.
- **Hop** about 1.2 m up, to get onto a house or over a rival. There's no wait.
- **Smash** what's in front of you (within about 63° either side): one building within 1.2 m, and any rivals within 1.75 m. You
  can smash again after 0.6 s.
- A hop or smash pressed up to 0.15 s too early still counts, as soon as it can.

### Knocking each other over

- **A smash knocks a rival over** for 1 s. They skid along and can't do anything.
- **If they fall into a building**, it takes 3 smashes' worth of damage, to the credit of whoever knocked them. Only the first
  building each time counts.
- **After getting up** they can't be knocked over for 2 s, and have a bubble round them.
- **A toppling building** knocks over anyone it lands on, to the credit of whoever felled it.
- **Off the table:** you can be knocked off, or walk off. You climb back up after 3 s, at the nearest free spot, and can't be
  knocked over for 2 s.

## Dad

He comes down to the basement door **two or three times a round**, at random times (`dad.ts`): never in the first or last 10 seconds, with at
least 7 s between one visit and the next.

1. **Footsteps** on the stairs for 2 s, the door rattling, and a creak. "Dad's coming!"
2. Then either:
   - **He looks**, for 3 to 5 s. The door swings open, light falls across the table and everything else goes dim. "FREEZE!"
   - **He only stops at the door**, for 1.5 s, and goes away again. That's about one visit in four, and at least one a round is a real look.
     The footsteps are the same, and browsers aren't told which it is until he's there.

While he looks, **anyone who moves, hops or smashes is caught**:

- **The toy box** for 5 s, and **3 points lost**, but never below zero. Then they're back on the table by the box, and can't be knocked
  over for 2 s.
- **A short grace:** nothing counts for the first 0.3 s, for slow reactions and connections, or for 0.3 s after you get up, climb back or are let out.
- **Only what you press counts,** not whether your monster's moving. Sliding, falling and being knocked over aren't your fault.
- **Nobody can be hit** while he's looking, not even during the grace or by a building that was already toppling. Buildings can.

He's in slippers, striped pajamas and a bathrobe, with a mug, and the wall over the door hides the rest of him. He's never angry, just
puzzled: "Huh."

## The town's people

Little plastic figures on round bases. They stroll about, wave their arms and run from monsters, and jump when something comes down. If you
bump into one it falls over and pops straight back up. Cars get shoved about, and trees squash flat and spring back. They're only for show:
each browser makes up its own, and they don't affect the game (`folk.ts`).

## What you can see

The camera (`view.ts`) looks down at a tilt from the front and never moves. The whole table, the door and the toy box are always on
screen, between the words at the top and the buttons at the bottom. A tall screen looks down more steeply.

- **The top:** a chip for each player with their score (the best is ringed in gold, a 📦 is in the toy box, and 🗣️ shows while they talk in
  voice chat), the time left and the round.
- **Dad's sign** says what he's doing, with a bar that fills as the footsteps get closer. The edge of the screen goes amber for footsteps, red while
  he looks and green for "All clear!" On a wide screen the sign is at the left, so it never covers him.
- **Points** float up from whoever scored, and the 3 you lose from the toy box.
- **What happened to you** comes up big: in the toy box or off the table, with the seconds left.
- **The help line** explains the controls for the first 8 s, naming the controller's buttons once one is used.
- **The wait** for your next smash drains down the Smash button.
- **Knocked over,** monsters lie on their backs kicking, with stars over them.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Move:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad (full
  speed, eight directions) or a thumb joystick that appears where you touch the left half of the screen.
- **Hop:** Space, ✕ (A), or the Hop button.
- **Smash:** F, a mouse click anywhere, R2 (RT) or R1 (RB), or the Smash button.
- **Pick a monster** before the first round: tap or click one, or push left or right on the keys, stick or d-pad.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the
  thumb joystick, capped at full speed, and several controllers add up the same way. Browsers only offer
  controllers on https or localhost.
- **M and T** are left free for voice chat.

## Bots

None yet: they're in the second stage (#425).

## Sounds

`cues.ts` compares one state with the next, and what's changed in the town, to work out what happened. The sounds are made by
`@lobster/game-sdk/synth` in `sounds.ts`. There's no music yet.

- **Smashing:** a thud (fainter for other people's), a crack, and blocks tumbling as a floor pops.
- **Toppling:** a groan as it goes over, with a tiny roar, and a big crash as it lands.
- **Dad:** five footsteps, each louder, and a creak. Then the door and "Huh.", and three notes for the all clear. If he only stops, the
  footsteps go away again.
- **The toy box:** a slide down and the lid. You hear the lid for other people too.
- **A tiny roar** at "go", and at the end if you win.
- **A hop**, being knocked over, falling off, climbing back, two notes for points, ticks for the last seconds, a tune at the end of a round, and
  the **win jingle**.

## Tuning

The rules' numbers are all in `src/tuning.ts`:

| Setting | Value |
|---|---|
| `ROUNDS` / `ROUND_SECONDS` | 3 / 90 s |
| `READY_SECONDS` / `FIRST_READY_SECONDS` / `SCORES_SECONDS` / `OVER_SECONDS` / `FLAT_SECONDS` | 4 / 12 / 7 / 9 / 1.6 s |
| `RADIUS` / `HEIGHT` / `ELBOW_ROOM` | 0.5 / 1.5 / 0.38 m |
| `WALK_SPEED` / `GRIP` / `STOP` / `AIR_GRIP` | 5 m/s / 12 / 14 / 0.4 of the grip in the air |
| `GRAVITY` / `HOP_SPEED` / `STEP_UP` | 20 / 7 m/s / 0.3 m |
| `EARLY_PRESS` / `INPUT_LASTS` / `MAX_REWIND` | 0.15 s / 1 s before someone whose browser goes quiet stops / 0.3 s |
| `SMASH_WAIT` / `SMASH_REACH` / `SMASH_RIVAL_REACH` / `SMASH_ARC` | 0.6 s / 1.2 m to a wall / 1.75 m to a rival / 1.1 radians either side |
| `KNOCK_SPEED` / `KNOCK_LIFT` / `DOWN_STOP` | 8.5 m/s across / 3.2 m/s up / 2.6 |
| `DOWN_SECONDS` / `SAFE_SECONDS` | 1 / 2 s |
| `CRASH_SPEED` / `CRASH_HITS` | At least 2.5 m/s / as much as 3 smashes |
| `OFF_DROP` / `CLIMB_SECONDS` / `CLIMB_LIFT` | 1.2 m / 3 s / 4 m/s |
| `FLOOR_HEIGHT` | 0.75 m |
| `BUILDINGS` | Points and smashes for each kind (see "The village") |
| `TOUGHER_EACH` | 0.3 for each player after the second |
| `LAST_BLOW_SHARE` | Two thirds |
| `TOPPLE_SECONDS` / `TALL` / `TOPPLE_WIDTH` / `TOPPLE_HITS` | 1.1 s / 4.2 m steeple, 3.7 m tower / 0.55 m either side / 12 |
| `VISITS` / `QUIET_SECONDS` / `VISIT_GAP` | 2 or 3 / 10 s / 7 s |
| `STEPS_SECONDS` / `LOOK_SECONDS` / `PAUSE_CHANCE` / `PAUSE_SECONDS` | 2 s / 3 to 5 s / 0.25 / 1.5 s |
| `GRACE_SECONDS` / `STILL` | 0.3 s / a push of less than 0.08 isn't moving |
| `BOX_SECONDS` / `BOX_COST` | 5 s / 3 points |

The layouts, the buildings' sizes and the table's are in `town.ts`. How things look is beside the code that draws them.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which `test/match.test.ts` drives directly: knocking over and the safe time, falling off, crashing into
  buildings, rounds ending on time and early, ties, and people leaving, even from the toy box.
- **The town** (`town.ts`) is shared with the browser. `test/town.test.ts` checks the layouts, cracking, popping, dropping, toppling,
  chain reactions, who gets the credit and sharing points.
- **Dad's visits** are planned as each round starts (`dad.ts`). `test/dad.test.ts` checks when he comes, the grace, who's caught and
  who isn't.
- **Movement** is in `physics.ts`, shared with the browser.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every
  10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Only what's changed in the town is sent.** Every change to a building raises a number, `rev`. Browsers say which one they have
  (`{ have }`), and each is sent only the buildings changed since. A page that's opened again finds it's missed some and asks for them all with
  `{ have: 0 }`. With 8 players a state is about 2 KB, mostly the players.
- **Actions:** `{ move: [x, z], n }`, `{ hop: true }`, `{ smash: at }`, `{ pick: kind }` and `{ have: rev }`.
- **Smashes and lag:** your screen shows rivals a moment in the past, so a smash says which moment (`at`) it was showing.
  The server judges it by where rivals were then, up to 0.3 s back.

### Browser

- **Your own monster** moves, hops and swings at once (`self.ts`), before the server hears about it, and the server's answer
  is blended in gently. `test/self.test.ts` checks the two agree over a slow connection. What a smash does always waits for the server.
- **Letting go** of the controls is sent straight away, without waiting for the next message's turn, since it could be because of Dad.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not
  by when they arrive. **Dad and the buildings** are shown as soon as the news comes.
- **Buildings** (`buildings.ts`): each floor is one mesh with its colors painted on (`Sculpture` in `shapes.ts`), so a whole town is few
  draws. Floors drop by themselves when one below them goes.
- **Flying bits, dust and heaps** (`bits.ts`) are made up by each browser, just for show, and drawn all together. There's a limit on how many there can be: 420 bits
  and 130 puffs, or 110 and 36 on a slow device, which also gets fewer for each floor and half the people.
- **Everything's made ready to draw** as each village is laid out (`renderer.compile`), so the first crack or dust doesn't make the game stutter.
- **The monsters** are in `models.ts`, and the pictures on the buttons that pick them are drawn from the same models when the game opens.
- **The basement** (`basement.ts`): the table with the roads painted on it, the stairs, the door, Dad and the toy box.
- **Sounds:** `test/cues.test.ts` checks what's heard when.
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers). `test/gamepad.test.ts` checks the controller.
- **Slow devices:** Chromebooks and 2-core devices start with no shadows, fewer pixels, no edge smoothing and fewer bits. Any device that can't keep
  up drops its shadows and most of its bits first, and then lowers its pixel count as it goes. The frame counter on the beta site says which it's doing.

## Known issues

- **Not play-tested yet** by people: how tough the buildings are, the smash and its wait, and Dad's timing are first guesses. Scripted players who
  never stop smashing flatten the first village in about 50 to 60 s and the last in 65 to 85 s. Nobody has listened to the sounds.
- **Not tried on a real phone,** only at phone sizes in a browser on a computer without a graphics card.
- **Behind a tall building** you can lose sight of a monster. Its name and a faint ring still show.
- **The house, shop and barn roofs** aren't part of what you stand on: monsters sink into them a little.
