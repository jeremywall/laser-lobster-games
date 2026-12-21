# Statue Sneak

Night at the museum. One player is the **guard**, walking the hall with a flashlight. Everyone
else is a **statue** that comes alive in the dark: they sneak to the treasure in the middle and
try to carry it back to their own pedestal, but a statue caught moving in the flashlight's beam
goes straight back home. Everyone gets a turn as the guard.

Named by our kid designer, and based on the playground game "Red Light, Green Light" (which
belongs to no one), with a flashlight and a museum. The plan is issue #351, built in three
stages: **stage 1** (#357) was the core game in one hall, and **stage 2** (#358) added the
tricks (shoving, switching the flashlight off, the statue wobble and scraping noises) and bot
statues. Stage 3 adds more halls, statue looks, more sounds and music.

2 to 8 players, counting bots. Bots are always statues (`manifest.bots` is on), and only people
take a turn as the guard, so two people and some bots make a good game. In the game browser it's tagged Party and Spooky
(`src/manifest.ts`). It's 3D and third person, with its controls, camera, server loop and
`gamepad.ts` copied from [Bonk City Hide & Seek](../bonk-hide-seek/DESIGN.md) (games can't
import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the
server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A game

One round per person, and every person is the guard once, in a random order. Bots never guard.
Each round:

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | "Round 2 of 4. Sam is the guard!" Statues stand on their pedestals and the guard by the treasure. Nobody can move yet. |
| `play` | 120 s | The guard hunts and the statues sneak. The clock ticks through the last 5 seconds. |
| `scores` | 7 s | How the round ended, how many statues the guard caught, and everyone's points, with this round's in green. |

After the last round, `over` (9 s) shows the winner and the final scores, then everyone goes
back to the lobby.

- **The guard** carries a flashlight. It throws a cone of light you can see, 18 m long and about
  48° wide, pointing wherever the guard looks. Pillars and display cases block it; the
  treasure's low stand doesn't. The guard can't grab the treasure.
- **Flashlight off:** the guard can switch the light off and on at any time (it clicks). While
  it's off there's no beam and nobody can be caught, so statues can't tell where it'll point
  next. It's back on at the start of every round.
- **Statues** move freely in the dark. **A statue that moves while any part of it is in the lit
  beam is caught:** it goes back to its own pedestal at once, drops the treasure where it was if
  it had it, and flickers for 1.5 s while the beam can't catch it again. Standing still in the
  light is safe. Walking and sliding from a shove count as moving (less than 2 cm in a tick is
  standing still); being bumped by someone walking into you doesn't. The server decides every
  catch.
- **The wobble:** a statue that has just stopped wobbles for 0.3 s (you can see it rock). The
  beam still catches it then, so stop before the light reaches you, not as it does.
- **Shoving:** a statue can shove the nearest other statue within 2.2 m (middle to middle),
  sending it sliding about 2 m straight away. After a shove, you can't shove again for 4 s. A
  shove with nobody in reach does nothing and costs nothing. Shoving a statue into the lit beam
  gets it caught, which is the point. The shover doesn't move, and you can't shove the guard. A
  shoved statue keeps the treasure if it has it (unless the beam catches it).
- **The treasure** sits on its stand in the middle at the start of each round. A statue grabs
  it by walking up to it (within 2.3 m) and pressing grab, and carries it held over its head at
  75% of walking speed. Pressing grab again drops it on the floor. Dropped or caught, it stays
  where it fell for anyone to pick up. Nobody can take it from a statue carrying it.
- **Stealing it:** a statue that carries it to within 1.8 m of its own pedestal wins the round,
  and the round ends at once.
- **Pedestals:** one per player, for the whole game, evenly spaced in a ring 19 m from the
  treasure so nobody's is closer. Each is ringed in its player's color. The guard's stays
  empty during their own round.

### Scoring

| What | Points |
|---|---|
| Stealing the treasure | 3, to the statue |
| Catching a statue | 1, to the guard, each time |
| The clock running out with the treasure not stolen | 3, to the guard |

Most points after the last round wins; a tie means everyone tied wins.

### People leaving

- **The guard leaves mid-round:** the round ends ("The guard left."), with no points for the
  treasure, and the next round starts as usual.
- **A statue carrying the treasure leaves:** it drops where they were.
- **Someone who hasn't guarded yet leaves:** their round is skipped, so the round count drops.
- **Only one player left** (counting bots): the game ends, and they win. When the last person
  leaves, the lobby ends the game.

### Bots

`src/bot.ts`. A bot is a statue that plays for itself. It looks around every 0.15 s:

- **Where it goes:** to the treasure (and grabs it), home with it, or after whoever carries it.
  It walks straight there if nothing is in the way, otherwise by one of two rings of waypoints
  in the clear lanes between the pillars, and steps sideways for a moment if it gets stuck.
  Bots walk at 85% of full speed.
- **Freezing:** it freezes when the lit beam is on it, or when the beam is within 0.45 radians
  either side of it or of where it's about to step, and stays frozen for 0.8 to 1.8 s (longer
  while the beam stays near). One look in 16 it doesn't notice the beam coming, so guards catch
  bots too. With the flashlight off, bots don't freeze.
- **Shoving:** when its shove is ready and a statue is in reach, it shoves with a 35% chance
  each look if that statue is in the beam or carrying the treasure, and 3% otherwise.

Not play-tested yet; the numbers above are first guesses.

## What you can see

Everyone is told everything (`Match.view()` in `match.ts`): where every statue and the guard
are, and the treasure. The dark is only in how the browser draws the hall (`world.ts`,
`client.ts`):

- **Statues** see the hall by dim blue moonlight, well enough to sneak around.
- **The guard** sees it much more darkly, with thick dark fog beyond 6 m, so outside the beam
  statues are only shapes. The flashlight lights what it points at, with shadows behind pillars.
- **Name tags:** statues see everyone's. The guard only sees the tags of statues in the beam.
- **A statue in the beam** sees a red glow round the edge of the screen and "You're in the
  light! Freeze!", worked out in the browser with the same `inBeam` the server uses.
- **The flashlight off:** no beam and no light for anyone, so the guard sees only the dark hall
  and their own fog. A statue's "Freeze!" warning only shows while the light is on.
- **The wobble:** a statue that's just stopped rocks quickly side to side while it can still be
  caught (`moving` in the state).
- **The chips** at the top show everyone's points, with 🔦 for the guard, 💎 for whoever carries
  the treasure and 🗿 for the other statues, and 🗣️ while someone talks in voice chat.

## The hall

One museum hall, 52 m by 48 m (`hall.ts`), with paintings on the walls and a checkered floor:

- **The treasure's stand** in the middle: a glowing gem in a gold ring.
- **Eight pillars** in a ring around it, 7 m tall.
- **Display cases:** four small ones close round the treasure, and four long ones near the
  corners. They're 2.4 m tall, wooden with a glass top, and block the beam like the pillars.
- **Eight pedestals** in a ring 19 m out.
- **The guard** starts 2.6 m south of the treasure, facing north.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

Laid out like Hide & Seek's. Nothing can be done during `ready`, `scores` or `over`.

- **Moving:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad
  (full speed, eight directions) or a thumb joystick that appears where you touch the left half
  of the screen. Moving is relative to the camera. Letting go stops you dead, so freezing is easy.
- **Looking:** drag with the mouse, drag anywhere on a touch screen outside the joystick, or the
  right stick (up looks up, never inverted). The camera sits behind you and swings gently
  behind a walking statue unless you've just looked around.
- **The guard's flashlight points where the guard looks.** The guard always faces that way and
  walks sideways or backward without turning.
- **Grab or drop the treasure (statues):** E, □ (X), or the Grab button (it says Drop while you
  carry it, and lights up green when the treasure is in reach).
- **Shove (statues), or the flashlight off and on (the guard):** F, a click (a mouse press that
  doesn't drag), R2 or R1, or one button that says what your role does. For a statue it says
  Shove, lights up green when someone is in reach, and counts down the seconds while it cools
  down. For the guard it says Light off or Light on, and turns dark blue while the light is off.
- **Game controller:** `src/gamepad.ts`, copied from Hide & Seek, with a 0.15 deadzone on both
  sticks. Each button acts once per press. Controller pushes add to the keys and the thumb
  joystick, capped at full speed, and several controllers add up the same way. Browsers only
  offer controllers on https or localhost.
- **Help text** at the bottom says what to do, naming the controller's buttons once one is used.
- **M and T** are left free for voice chat.

## Sounds

`cues.ts` compares one state with the next to work out what happened. All of them are made by
`@lobster/game-sdk/synth` in `sounds.ts`:

- **Footsteps:** a soft scuff as you walk; the guard's are heavier boots. Statues also hear the
  guard's footsteps within 16 m.
- **Scraping:** the guard hears statues moving within 9 m as a faint stone scrape, louder the
  closer they are (a scrape every 1.7 m they move). Statues don't hear each other's.
- **A shove:** a stony thump, for everyone.
- **The flashlight's switch:** a click, for everyone, whenever it goes off or on.
- **A catch:** a flash and a low two-note thud for anyone, and a bigger zap when it's you.
- **The alarm:** a siren whenever someone grabs the treasure.
- **A drop:** a little falling note when the treasure is put down.
- **The win jingle** when you score 3 in a round (stealing it, or guarding it to the end) and
  when you win the game; a flatter tune otherwise.
- **The countdown:** ticks through the last 3 seconds of `ready` and 5 of `play`.

## Tuning

| Where | Setting | Value |
|---|---|---|
| `shared.ts` | `ROUND_SECONDS` | 120 s, the one place to change the round's length |
| `match.ts` | `READY_SECONDS` / `SCORES_SECONDS` / `OVER_SECONDS` | 4 / 7 / 9 s |
| `match.ts` | `SAFE_SECONDS` | 1.5 s after being caught |
| `match.ts` | `STILL` | 0.02 m in a tick counts as standing still |
| `match.ts` | `WOBBLE_SECONDS` | 0.3 s of wobble after stopping |
| `match.ts` | `SHOVE_SPEED` / `SLIDE_DRAG` | 11 m a second, slowing by 5 a second: about 2.2 m |
| `shared.ts` | `SHOVE_REACH` / `SHOVE_COOLDOWN` | 2.2 m / 4 s |
| `bot.ts` | `THINK_EVERY` / `NEAR_ANGLE` / `FREEZE` | 0.15 s / 0.45 radians / 0.8 to 1.8 s |
| `bot.ts` | `CARELESS` / `SHOVE_CHANCE` / `SHOVE_IDLE_CHANCE` / `SNEAK` | 0.06 / 0.35 / 0.03 / 0.85 |
| `shared.ts` | `GRAB_REACH` / `HOME_REACH` | 2.3 / 1.8 m |
| `shared.ts` | `STEAL_POINTS` / `CATCH_POINTS` / `SAFE_POINTS` | 3 / 1 / 3 |
| `hall.ts` | `BEAM_RANGE` / `BEAM_ANGLE` | 18 m / 0.42 radians each side |
| `hall.ts` | `HALL_X` / `HALL_Z` | 26 / 24 m from the middle to the walls |
| `physics.ts` | `WALK_SPEED` / `CARRY_SLOW` | 6 m a second / 0.75 |
| `world.ts` | `SKY_STATUE` / `SKY_GUARD` | 2.2 / 0.5, how bright the night is for each |
| `client.ts` | `TORCH` | 24, how bright the flashlight is |
| `client.ts` | `GUARD_EARSHOT` / `STEP_EVERY` / `SCRAPE_EARSHOT` | 16 m / 1.7 m / 9 m |
| `gamepad.ts` | `DEADZONE` / `PAD_TURN` / `PAD_TILT` | 0.15 / 3.2 / 1.8 radians a second |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests (`test/match.test.ts`) drive
  directly: catches, grabbing, dropping and delivering, the guard turns, scoring and the timer,
  shoving and its cooldown, the flashlight off, the wobble, and bots (freezing, sneaking to the
  treasure and never guarding).
- **Bots** (`bot.ts`) think just before each tick and steer and press through the same `Match`
  methods a person's actions use.
- **The hall and the beam** are in `hall.ts`, shared by the server and the browser: where
  everything stands, pushing people out of solid things, and `inBeam`, which checks the distance,
  the cone's angle (widened by the statue's size) and a line clipped against every pillar and
  case.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked
  every 10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], aim, n }` says which way to walk and where the camera looks
  (only the guard's `aim` matters: it points the flashlight). `{ press: 'grab' }` grabs or drops,
  `{ press: 'shove' }` shoves (statues) and `{ press: 'light' }` switches the flashlight (the
  guard). The browser turns F, a click, R2 and R1 into `shove` or `light` by your role.

### Browser

- **Your own player** moves at once (`self.ts`), before the server hears about it, and the
  server's answer is blended in gently. Being caught or a new round puts you straight where
  the server says.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at`
  stamps, not by when they arrive.
- **Drawing:** three.js. The hall is one merged mesh (`world.ts`). The flashlight is a spotlight
  that casts shadows, plus a faint see-through cone. Statues and the guard are built from simple
  shapes (`models.ts`): a statue is carved stone tinted with its player's color, posing when it
  stands still; the guard wears a uniform and cap and holds the flashlight out.
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers), copied from
  Hide & Seek with the grab press and one `act` press (shove or light). `test/gamepad.test.ts`
  checks the controller.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels, no edge smoothing
  and a smaller shadow map, and any device that can't keep up lowers its pixel count as it goes.

## Known issues

- **The visible cone** passes through pillars, even though the light itself stops at them (the
  shadow shows where it really reaches).
- **Lag:** a statue that stops on its own screen keeps moving on the server for a moment (the
  delay to the server), and then wobbles, so on a slow connection stopping right at the beam's
  edge can still be caught.
- **Being shoved** isn't shown on your own screen until the server says so, so the slide is
  blended in a moment late.
- **Not play-tested yet:** the round length, the beam's size, walking speed, the hall's layout,
  the shove, the wobble and the bots are first guesses. Against a guard who keeps the beam on
  whoever has the treasure, simulated bots stole it in 7 to 80 s.
