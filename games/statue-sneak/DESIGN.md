# Statue Sneak

Night at the museum. One player is the **guard**, walking the halls with a flashlight. Everyone
else is a **statue** that comes alive in the dark: they sneak to the treasure and
try to carry it back to their own pedestal, but a statue caught moving in the flashlight's beam
goes straight back home. Everyone gets a turn as the guard.

Named by our kid designer, and based on the playground game "Red Light, Green Light" (which
belongs to no one), with a flashlight and a museum. The plan is issue #351, built in three
stages: **stage 1** (#357) was the core game in one hall, and **stage 2** (#358) added the
tricks (shoving, switching the flashlight off, the statue wobble and scraping noises) and bot
statues. **Stage 3** (#359) added the three halls, statue looks, creaks and music. The "Your role"
test option and its bot guard came after (#369).

2 to 8 players, counting bots. Bots are always statues (`manifest.bots` is on), and only people
take a turn as the guard, so two people and some bots make a good game. (The one exception is a
[test option](#test-option-your-role).) In the game browser it's tagged Party and Spooky
(`src/manifest.ts`). It's 3D and third person, with its controls, camera, server loop and
`gamepad.ts` copied from [Bonk City Hide & Seek](../bonk-hide-seek/DESIGN.md) (games can't
import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the
server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A game

One round per person, and every person is the guard once, in a random order. Bots never guard
(except with the test option below). Each round:

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (9 s before the first round) | "Round 2 of 4. Sam is the guard! The treasure is in the dinosaur hall." Everyone can pick their statue. Statues stand on their pedestals and the guard by the treasure. Nobody can move yet. |
| `play` | 120 s | The guard hunts and the statues sneak. The clock ticks through the last 5 seconds. |
| `scores` | 7 s | How the round ended, how many statues the guard caught, and everyone's points, with this round's in green. Everyone can pick their statue for the next round. |

After the last round, `over` (9 s) shows the winner and the final scores, then everyone goes
back to the lobby.

- **The guard** carries a flashlight. It throws a cone of light you can see, 18 m long and about
  48° wide, pointing wherever the guard looks. Walls and everything standing in the halls block
  it, except the low treasure stands. It shines through doorways. The guard can't grab the treasure.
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
- **The treasure** starts each round on the stand in one of the three halls. It visits them in a
  random order, all three before any comes round again. A statue grabs
  it by walking up to it (within 2.3 m) and pressing grab, and carries it held over its head at
  75% of walking speed. Pressing grab again drops it on the floor. Dropped or caught, it stays
  where it fell for anyone to pick up. Nobody can take it from a statue carrying it.
- **Stealing it:** a statue that carries it to within 1.8 m of its own pedestal wins the round,
  and the round ends at once.
- **Pedestals:** one per player, and they move with the treasure: each hall has its own eight
  spots, all the same walk from the treasure (22 m, give or take 0.3, going round everything in
  the way), so nobody's is closer. Some are in the next halls. Each is ringed in its player's
  color. The guard has none during their own round.

### Statue looks

Players pick which statue to be: **Classic**, **Knight**, **Dinosaur**, **Mummy** or **Lobster**.
Looks only change how a statue is drawn: they all move, reach and get caught the same.

- **When:** during `ready` and the scores between rounds, in a row of buttons where the Grab and
  Shove buttons go during play. The guard can pick too, for their next turn as a statue.
- **Starting look:** the one you picked last time on this device, or else a different one per seat.
  Bots keep their seat's.
- **To add one:** add it to `LOOKS` in `shared.ts` and carve it in `CARVINGS` in `models.ts`.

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
  It walks the shortest way round everything, through the doorways (`paths.ts`), and steps
  sideways for a moment if it gets stuck.
  Bots walk at 85% of full speed.
- **Freezing:** it freezes when the lit beam is on it, or when the beam is within 0.45 radians
  either side of it or of where it's about to step, and stays frozen for 0.8 to 1.8 s (longer
  while the beam stays near). One look in 16 it doesn't notice the beam coming, so guards catch
  bots too. With the flashlight off, bots don't freeze.
- **Shoving:** when its shove is ready and a statue is in reach, it shoves with a 35% chance
  each look if that statue is in the beam or carrying the treasure, and 3% otherwise.

Not play-tested yet; the numbers above are first guesses.

### Test option: Your role

Where test tools are on (beta), the host can pick **Your role** in the 🧪 Test options panel, to
try one side without playing through the other:

| Choice | What happens |
|---|---|
| **Normal** (default) | As above: each person guards once, and bots are always statues. |
| **Always a statue** | The host is a statue every round. A bot guards every round if there is one (the first bot). With no bots, the other people take turns. |
| **Always the guard** | The host is the guard every round, and everyone else, people and bots, is a statue. |

- With either role, the game lasts **3 rounds**, one in each hall. Scoring and everything else stay
  the same. One person alone needs at least one bot.
- **The host** is whoever started the game (`ctx.hostId` from the game SDK), even if somebody else
  becomes the lobby's host later.
- **The guard leaves mid-round:** the round ends as usual, and still counts as one of the 3. If it
  was a host who always guards, the other people take turns for the rest.

**The bot guard** (`src/guard-bot.ts`) only ever plays with "Always a statue", and is meant to be
beatable:

- **Strolling:** it walks at 55% of full speed to a spot, stops there for 1 to 2.5 s to look round,
  and picks another: beside the treasure half the time (on its stand, or wherever it was dropped),
  and otherwise a hiding spot behind something big, more often in the treasure's hall than the others.
- **The flashlight** sweeps from side to side as it goes, and wider while it stops. It never turns
  faster than 2.4 radians a second. Every 12 to 25 s it switches the light off for 1 to 2 s.
- **Noticing:** it can notice a statue that's moving (or wobbling) within 9 m with nothing solid in
  between, or in the lit beam. It looks every 0.15 s, with a 40% chance of noticing each time, then
  stands and turns to where it noticed it for 1.2 s. It leaves a statue just sent home alone.
- **The alarm:** when somebody grabs the treasure, it hurries (90% of full speed) to where the
  treasure was. It isn't told who has it.

## What you can see

Everyone is told everything (`Match.view()` in `match.ts`): where every statue and the guard
are, and the treasure. The dark is only in how the browser draws the museum (`world.ts`,
`client.ts`):

- **Statues** see the halls by dim blue moonlight, well enough to sneak around.
- **The guard** sees it much more darkly, with thick dark fog beyond 6 m, so outside the beam
  statues are only shapes. The flashlight lights what it points at, with shadows behind pillars.
- **The pointer:** a round 💎 badge over the treasure, or at the edge of the screen on the side it's
  on. While you carry the treasure it's a 🏠 over your own pedestal. It hides within 4 m. The guard
  has it too, but not while a statue is carrying the treasure.
- **Name tags:** statues see everyone's that isn't behind something. The guard only sees the tags of statues in the beam.
- **A statue in the beam** sees a red glow round the edge of the screen and "You're in the
  light! Freeze!", worked out in the browser with the same `inBeam` the server uses.
- **The flashlight off:** no beam and no light for anyone, so the guard sees only the dark hall
  and their own fog. A statue's "Freeze!" warning only shows while the light is on.
- **The beam's faint cone** stops where the light does, so it never shows through a wall.
- **The wobble:** a statue that's just stopped rocks quickly side to side while it can still be
  caught (`moving` in the state).
- **The chips** at the top show everyone's points, with 🔦 for the guard, 💎 for whoever carries
  the treasure and their look's emoji (such as 🦞) for the other statues, and 🗣️ while someone talks in voice chat.

## The museum

Three connected halls, 64 m by 54 m in all (`hall.ts`). Every hall has two doorways to each of
the others, 5 m wide, so there's always another way round. A sign over each doorway names the hall
beyond, and each hall has its own floor and wall colors. All three have a treasure stand; the
empty ones are just in the way.

- **The art gallery** is the whole south half: paintings on the walls, six free-standing walls of
  paintings, pillars, and display cases, four of them close round the stand.
- **The dinosaur hall** (north-west): two skeletons on big rocks, planters of ferns, cases of
  fossils and murals of long ago.
- **The Egyptian room** (north-east): a small pyramid, an obelisk, painted columns, coffins standing
  on end and a band of picture writing.

Everything solid blocks the beam all the way up, whatever its height, apart from the stands.
**The guard** starts 2.6 m south of the round's treasure, facing north.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

Laid out like Hide & Seek's. During `ready` and `scores` you can only pick your statue.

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
- **Pick your statue (between rounds):** Q or △ (Y) for the next one, or tap or click one in the row.
- **M and T** are left free for voice chat.

## Sounds

`cues.ts` compares one state with the next to work out what happened. All of them are made by
`@lobster/game-sdk/synth` in `sounds.ts`:

- **Footsteps:** a soft scuff as you walk; the guard's are heavier boots. Statues also hear the
  guard's footsteps within 16 m.
- **Scraping:** the guard hears statues moving within 9 m as a faint stone scrape, louder the
  closer they are (a scrape every 1.7 m they move). Statues don't hear each other's.
- **Creaking floor:** one footstep in eight that you'd hear (your own, the guard's nearby, or for
  the guard a statue scraping nearby) finds a creaky board. It's quieter further away.
- **Night music** (`music.ts`): slow music-box notes over a low hum, under everything else. For a
  statue it gets tense as the beam comes closer (`tension` in `hall.ts`): it speeds up to twice as
  fast, a heartbeat comes in and the notes turn sour. It tightens quickly and relaxes slowly. With
  something solid between you and the guard it's only ever a little tense. It stays calm for the
  guard, and for everyone while the flashlight is off, so it gives nothing away.
- **Picking a statue:** a tap of the chisel.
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
| `match.ts` | `READY_SECONDS` / `FIRST_READY_SECONDS` / `SCORES_SECONDS` / `OVER_SECONDS` | 4 / 9 / 7 / 9 s |
| `match.ts` | `SAFE_SECONDS` | 1.5 s after being caught |
| `match.ts` | `STILL` | 0.02 m in a tick counts as standing still |
| `match.ts` | `WOBBLE_SECONDS` | 0.3 s of wobble after stopping |
| `match.ts` | `SHOVE_SPEED` / `SLIDE_DRAG` | 11 m a second, slowing by 5 a second: about 2.2 m |
| `shared.ts` | `SHOVE_REACH` / `SHOVE_COOLDOWN` | 2.2 m / 4 s |
| `bot.ts` | `THINK_EVERY` / `NEAR_ANGLE` / `FREEZE` | 0.15 s / 0.45 radians / 0.8 to 1.8 s |
| `bot.ts` | `CARELESS` / `SHOVE_CHANCE` / `SHOVE_IDLE_CHANCE` / `SNEAK` | 0.06 / 0.35 / 0.03 / 0.85 |
| `match.ts` | `TEST_ROUNDS` | 3 rounds with the "Your role" test option, one per hall |
| `guard-bot.ts` | `STROLL` / `HURRY` | 0.55 / 0.9 of full speed |
| `guard-bot.ts` | `SWEEP` / `LOOK_ROUND` / `SWEEP_RATE` / `TURN` | 0.7 / 1.7 radians each side / 1.6 / 2.4 radians a second |
| `guard-bot.ts` | `NOTICE_NEAR` / `NOTICE_CHANCE` / `STARE` | 9 m / 0.4 every 0.15 s / 1.2 s |
| `guard-bot.ts` | `PAUSE` / `LIGHT_ON` / `LIGHT_OFF` | 1 to 2.5 s / 12 to 25 s / 1 to 2 s |
| `guard-bot.ts` | `TREASURE_CHANCE` / `SAME_HALL_CHANCE` | 0.5 / 0.6 |
| `shared.ts` | `GRAB_REACH` / `HOME_REACH` | 2.3 / 1.8 m |
| `shared.ts` | `STEAL_POINTS` / `CATCH_POINTS` / `SAFE_POINTS` | 3 / 1 / 3 |
| `hall.ts` | `BEAM_RANGE` / `BEAM_ANGLE` | 18 m / 0.42 radians each side |
| `hall.ts` | `HALL_X` / `HALL_Z` | 32 / 27 m from the middle to the outside walls |
| `hall.ts` | `WALL` / `DOOR` | Walls between halls 1 m thick, doorways 5 m wide |
| `hall.ts` | `rooms` / `solids` | Each hall's treasure stand and pedestals / everything standing in the halls |
| `physics.ts` | `WALK_SPEED` / `CARRY_SLOW` | 6 m a second / 0.75 |
| `world.ts` | `SKY_STATUE` / `SKY_GUARD` | 2.2 / 0.5, how bright the night is for each |
| `client.ts` | `TORCH` | 24, how bright the flashlight is |
| `client.ts` | `GUARD_EARSHOT` / `STEP_EVERY` / `SCRAPE_EARSHOT` | 16 m / 1.7 m / 9 m |
| `client.ts` | `CREAK_CHANCE` / `POINTER_NEAR` | 1 in 8 / 4 m |
| `music.ts` | `VOLUME` / `CALM` / `TENSE` | 0.5 / 132 / 264 steps a minute |
| `music.ts` | `TIGHTEN` / `RELAX` | 5 / 1.2 a second |
| `gamepad.ts` | `DEADZONE` / `PAD_TURN` / `PAD_TILT` | 0.15 / 3.2 / 1.8 radians a second |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests (`test/match.test.ts`) drive
  directly: catches, grabbing, dropping and delivering, the guard turns, scoring and the timer,
  shoving and its cooldown, the flashlight off, the wobble, looks, and bots (freezing, sneaking to
  the treasure and home in every hall, and never guarding), who guards with each choice of the
  "Your role" test option, and the bot guard (strolling, turning, catching and being beaten). They also check the museum: pedestals
  an equal walk from the treasure, and no gap too narrow to walk through.
- **Bots** (`bot.ts`) think just before each tick and steer and press through the same `Match`
  methods a person's actions use. While a bot is the guard, its `Bot` hands over to its `GuardBot`
  (`guard-bot.ts`).
- **The halls and the beam** are in `hall.ts`, shared by the server and the browser: where
  everything stands, pushing people out of solid things, and `inBeam`, which checks the distance,
  the cone's angle (widened by the statue's size) and a line clipped against everything solid.
- **Finding a way** (`paths.ts`): the shortest way round boxes always turns at their corners, so the
  spots to walk by are just outside every corner. The shortest walks between them all are worked
  out once, when the server starts (about 0.15 s).
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked
  every 10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], aim, n }` says which way to walk and where the camera looks
  (only the guard's `aim` matters: it points the flashlight). `{ press: 'grab' }` grabs or drops,
  `{ press: 'shove' }` shoves (statues) and `{ press: 'light' }` switches the flashlight (the
  guard). `{ look: 'mummy' }` picks a statue. The browser turns F, a click, R2 and R1 into `shove` or `light` by your role.

### Browser

- **Your own player** moves at once (`self.ts`), before the server hears about it, and the
  server's answer is blended in gently. Being caught or a new round puts you straight where
  the server says.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at`
  stamps, not by when they arrive.
- **Drawing:** three.js. The museum is one merged mesh, plus glass and door signs (`world.ts`).
  The flashlight is a spotlight that casts shadows, plus a faint see-through cone, reshaped every
  frame to stop at whatever `lightReach` (`hall.ts`) says is in the way. Statues and the guard are built from simple
  shapes (`models.ts`): a statue is carved stone tinted with its player's color, with its look's
  parts added to one shared body, striking its look's pose when it stands still; the guard wears a uniform and cap and holds the flashlight out.
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers), copied from
  Hide & Seek with the grab press, one `act` press (shove or light) and `look` (the next statue). `test/gamepad.test.ts`
  checks the controller.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels, no edge smoothing
  and a smaller shadow map, and any device that can't keep up lowers its pixel count as it goes.

## Known issues

- **The bot guard is easy to beat**, and not play-tested. Against it, one simulated statue that
  never froze was caught about 6 times a round but still stole the treasure every time, after 18 s
  on average.
- **A guard who sweeps the light round fast** catches bots on nearly every pass: they freeze when the
  beam is near, but a quick sweep arrives before their wobble is over.
- **Lag:** a statue that stops on its own screen keeps moving on the server for a moment (the
  delay to the server), and then wobbles, so on a slow connection stopping right at the beam's
  edge can still be caught.
- **Being shoved** isn't shown on your own screen until the server says so, so the slide is
  blended in a moment late.
- **Not play-tested yet:** the round length, the beam's size, walking speed, the halls' layout,
  the shove, the wobble, the bots, and how loud and tense the music is are first guesses. Against
  a guard who sweeps by the stand and then chases whoever has the treasure, three simulated bots
  stole it in about 6 rounds in 10, after 32 to 88 s.
