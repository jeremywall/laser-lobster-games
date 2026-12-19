# Basketball

Fast, bouncy half-court hoops for two teams of cartoon people, on an outdoor court by the beach.

An arcade basketball game in 3D, Red against Blue. The host picks **2v2, 3v3 or 4v4**, and bots
fill every spot people don't. It isn't a sim: no fouls, no free throws, a 12-second shot clock, a
timing meter for every shot, dunks, steals, blocks, spin moves, and three makes in a row sets you
on fire. It's an original game, with no real teams, players or leagues. "Basketball" is a
working name, to be renamed later.

1 to 8 people, with bots. In the game browser it's tagged Sports and Action, with a 🏀
(`src/manifest.ts`). It came from issue #274. Its version is in `package.json`, read by
`src/manifest.ts`.

## Players and teams

- **Team size** is a game option (`options` in the manifest, the platform's first one): 2v2
  (4 on the court), 3v3 (6) or 4v4 (8). The host picks it in the game's details panel on every
  site; everyone else sees the choices read-only. It starts on 2v2, unless more than 4 people are
  in the lobby: then the smallest size that fits.
- **Too many people for the size picked:** Play is off with a hint like "6 people: pick 3v3 or
  4v4", and the server won't start it. There are **no spectators**: everyone in the lobby plays.
- **Teams** (`makeTeams` in `src/teams.ts`): people are spread across Red and Blue as evenly as
  can be, in lobby order (the first person is Red, the second Blue, and so on). Then the lobby's
  bots, then bots the game makes (Swish, Buckets, Ace…), until both teams are full. The host
  can't hand-pick teams yet.
- **Looks:** every player is a cartoon person like Bonk Royale's (googly eyes, a big grin, one of
  five hairdos and six skin tones, picked by their place in the roster), in their team's kit: a
  sleeveless jersey and baggy shorts in Red or Blue. Their own lobby colour is the trim, so you
  can tell people apart: the jersey's collar, chest stripe and number, the shorts' side stripes,
  a headband, wristbands and the stripes on their sneakers. Names float over everyone but you;
  you have a pulsing yellow ring at your feet.
- **Winners** are the people on the winning team (`winnerIds`).

## A game

| Phase | How long | What happens |
|---|---|---|
| `ready` | 3 s (`READY_SECONDS`) | The teams line up facing each other across half court, the camera sweeps down from high over the court, and the banner counts 3, 2, 1, "Tip-off!" |
| `play` | 3 minutes of game clock (`PLAY_SECONDS`; 30 s as a test option) | Half-court basketball. The tip-off is a ball tossed up at the centre for anyone to grab (jumping gets it sooner). |
| `overtime` | 1 minute (`OVERTIME_SECONDS`), only if tied | The teams line up again for 2 s (`OVERTIME_LINEUP_SECONDS`), then another tip-off. Still tied at the end: **sudden death**, with no clock ("Next basket wins"), and the next basket ends it. |
| `done` | 7 s (`DONE_SECONDS`) | The final score, the winning team, and awards, then back to the lobby. |

- The game clock runs all through `play`, dead balls included. A shot already in the air at the
  buzzer still counts.
- **Awards** (`makeAwards` in `src/match.ts`): top scorer, most assists, most steals and best
  dunk (the dunk timed closest to the meter's top). An award with nobody to give it to (no
  assists, say) is left out.

## Rules (`src/match.ts`)

The court is half a full court: the live hoop at one end, the half-court line 14 units out, and
the sidelines 7.5 either side. The far half and its hoop are scenery. Players can't leave the
court (they stop at the lines, and a little past half court).

- **Points:** 2 inside the arc, 3 beyond it (where your feet are when you let go), and 2 for a
  dunk. The arc is 6.2 units round the hoop (`ARC`).
- **After a score** the ball drops through the net and is dead for 1.3 s (`INBOUND_DELAY`), then
  waits at the top of the key for the other team. Only they can pick it up; if nobody does within
  3 s (`RESERVE_GIVE`), it's handed to their nearest player.
- **Clearing:** after a defensive rebound, a steal, or a ball out of bounds that changes
  possession, the new team must take the ball past the arc before it can score. A yellow ring
  lights up over the arc until they do. Shooting before then just says "Clear it past the arc!".
  Offensive rebounds don't need clearing.
- **Shot clock:** 12 s (`SHOT_CLOCK`). It runs while the offense holds or passes the ball, and
  starts again on every shot and every change of possession. Running out gives the ball to the
  other team at the top of the key.
- **No fouls or free throws.** Players bump each other apart (radius 0.45), so shoving is part
  of it.
- **Out of bounds:** a loose ball that lands outside the lines goes to the team that didn't touch
  it last, waiting just inside the line where it went out.
- **On fire:** 3 makes in a row by one player (`FIRE_MAKES`) gives them flaming hands for 20 s
  (`FIRE_SECONDS`) or until the other team scores. A miss or a block resets the run. On fire,
  shots fall more easily (`FIRE_HELP`) and the ball trails sparks.

### Shooting (`src/shot.ts`)

Hold shoot and a meter fills beside your player: full at 0.6 s (`METER_PEAK`), then back down to
empty at 1.2 s. Let go at the top. Holding 1.5 s (`MAX_HOLD`) lets go by itself. While winding
up you face the hoop and move at a quarter of your speed.

- **Who decides:** the browser times how long you held (so lag doesn't spoil your timing) and
  sends it; the server rolls whether it goes in, once, when it's let go, and draws the arc to
  match. A miss clanks off the rim on your side and comes off toward the court, further for
  threes; a make drops through the net.
- **The odds** (`makeChance`): a base by distance — a dunk 92%, a layup (inside 2.4) 78%, a
  mid-range shot 62% falling 3.5% a unit out to the arc, a three 46% at the arc falling 6% a unit
  beyond. Then:
  - **Timing:** a perfect release (within 0.06 s of the peak, `PERFECT_WINDOW`) adds 30%. Otherwise
    the odds are scaled from 100% at the peak down to 15% (`TIMING_FLOOR`) at 0.42 s off
    (`METER_SPAN`) or more.
  - **A defender** within 2.2 units (`CONTEST_RANGE`) takes off up to half the odds, the closer the
    more.
  - **On fire** takes away 55% of the chance of missing.
  - The result is kept between 2% and 97%.
- **Dunks:** pressing shoot within 2.6 units of the hoop (`DUNK_RANGE`) while moving toward it at
  1.2 units/s or more (`DUNK_SPEED`) winds up a dunk. It still uses the meter, with a wider sweet
  spot (0.8 s span, perfect within 0.15 s). Let go and the player leaps to the rim, 1.6 up
  (`DUNK_HEIGHT`), and slams it (or clanks it).
- **Blocks:** a defender in the air (feet at least 0.45 up, `BLOCK_HEIGHT`) within 1.0 of the ball
  (`BLOCK_REACH`), with hands reaching it (2.3 above their feet, `HAND_REACH`), swats it in the
  first 0.3 s of a shot (`BLOCK_WINDOW`), or any time during a dunk. A jump lasts 0.7 s and peaks
  at 1.0, so it has to be timed to the release; standing still never blocks. A blocked ball flies
  loose 2.5–4.5 units away.

### Passing, stealing and spinning

- **Pass** goes to the teammate you're facing (within about 60°), or else the nearest one — never
  to an empty spot. It flies to them wherever they run, taking 0.15 s plus 0.05 s a unit.
- **Interceptions:** a pass flying within 0.55 of a defender (`INTERCEPT_REACH`), low enough to
  reach, is theirs — but only out in the lane: not in its first or last 15%, nor within 1.4 of the
  passer (`INTERCEPT_CLEAR`). It counts as a steal.
- **Steal:** a swipe of the hand (0.3 s, then 0.9 s before the next, `STEAL_COOLDOWN`). On someone
  with the ball within 1.4 (`STEAL_RANGE`), it knocks the ball loose 25% of the time
  (`STEAL_CHANCE`), or 50% if they're winding up a shot. The steal counts if your team then picks
  it up. Whoever lost it can't grab it back for 0.5 s.
- **Spin move:** with the ball, a 0.5 s spin at 1.35× speed that can't be stolen from, then 1.6 s
  before the next.
- **Switch:** on defence, a person can take over the bot teammate nearest the ball (a bot then
  plays their old player). Only bots' players can be switched to.
- **Loose balls** are picked up within 0.8, or caught in the air as they come down (from 45%
  through the flight) by anyone whose hands reach.

### Moving (`src/physics.ts`)

- Top speed 5.4 units/s, 4.9 with the ball. Speeds change quickly (28 units/s²), so it feels snappy.
- **Sprint:** 1.45× speed while the bar lasts. A full bar lasts about 1.7 s (drains 0.6 a second)
  and refills at 0.28 a second after a 0.5 s rest. The bar shows under your player when it isn't
  full.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

Every control works on keyboard, controller and touch (the table of all games is in
`docs/CONTROLS.md`). Moves are on screen: up is away from the camera.

| Action | Keyboard | Controller | Touch |
|---|---|---|---|
| Move | WASD / arrows | Left stick, or d-pad | Drag on the left half (a joystick appears there) |
| Sprint | Shift (hold) | L2 (LT) (hold), or click L3 (on until you stop moving) | Tap the joystick twice and hold |
| With the ball: shoot (hold, let go at the top) | Space or J | ✕ (A) or R2 (RT) | Shoot button |
| With the ball: pass | K or E | ○ (B) or R1 (RB) | Pass button |
| With the ball: spin | L | □ (X) | Quick flick on the joystick (60 px within 0.13 s) |
| On defence: steal | K or E | ○ (B) or R1 (RB) | Steal button |
| On defence: jump and block | Space or J | ✕ (A) | Jump button |
| On defence: switch | Q | L1 (LB) | — |
| Look around a bit | Mouse position over the game | Right stick | — |

- R2 only shoots: without the ball it does nothing.
- The touch buttons show once you touch the screen (and hide when a key or controller is used);
  they read Shoot / Pass with the ball and Jump / Steal without.
- After letting go, the meter says **Perfect!**, **Early** or **Late**.
- Help text during the countdown shows the controls for what you're using.
- Controllers: sticks ignore the middle 0.18 (`DEADZONE`), triggers count past 0.3 (`TRIGGER`).
  Several pads on one device count as one.

## Bots (`src/bot.ts`)

Every player on the court has a bot, which plays whenever nobody steers it: bots from the start,
a person's player after they leave, and a teammate's after a switch. Each bot gets its own mix of
sloppiness (its release is typically 0.06–0.2 s off the peak), reaction (0.15–0.45 s), steal
eagerness (0.3–0.9 swipes a second on the ball), how keen it is to shoot threes, and how often it
jumps at shooters (15–45%).

- **With the ball:** clears it past the arc first if it must (spinning if pressed). Then it drives
  at the hoop when the lane's open (now and then even when it isn't, spinning first) and dunks or
  lays it up at the end; shoots when open by 1.2 or more (threes by its own keenness); passes to
  the most open teammate, or to a **person on its team who's open** (no defender within 2.5);
  and shoots anyway when it's held the ball a while or the shot clock is under 2.2 s.
- **Off the ball on offence:** spots up round the arc (alternating with mid-range spots in 3v3
  and 4v4), and now and then cuts to the rim.
- **On defence:** man-to-man (each guards the opponent in the same place in their team). On the
  ball: 1.3 in front, between them and the hoop, swiping now and then, and jumping to meet a
  shooter's release (a bit early or late). Off the ball: 1.5 off their player toward the hoop,
  shading to the ball. When a pass goes up, 20% of the time they step into its lane.
- **Loose balls:** the nearest on each team chases it (jumping for rebounds). During shots and
  after scores everyone crashes toward the rim.

## Sounds (`src/sounds.ts`, chosen in `src/cues.ts`)

All made in code with the SDK's synth: countdown ticks; a whistle for tip-offs, out of bounds and
overtime; ball bounces (dribbling, quieter for others, and loose balls landing) and sneaker
squeaks (your player turning sharply, jumps and spins); a swish for clean makes (a timing over
60% or perfect) and a softer one off the rim; a clank on misses; a big rim rattle for dunks; a
crowd roar on every score; a whoosh for catching fire; block and steal hits, a swipe for missed
swipes, passes and catches; a buzzer at the end of the clock and the shot clock; and win and lose
tunes. Sounds play when the ball is drawn there (after the drawing delay), not when the news
arrives.

## Test options (beta only)

| Option | Choices |
|---|---|
| Game length | 3 min (normal), 30 s |
| On fire | Normal, Keep the first person on fire (the whole game, whatever happens) |
| Shots | Normal, Always make, Always miss |

## Tuning

| Setting | Value | File |
|---|---|---|
| `READY_SECONDS` / `PLAY_SECONDS` / `SHORT_PLAY_SECONDS` / `OVERTIME_SECONDS` / `OVERTIME_LINEUP_SECONDS` / `DONE_SECONDS` | 3 / 180 / 30 / 60 / 2 / 7 s | `src/shared.ts` |
| `SHOT_CLOCK` | 12 s | `src/shared.ts` |
| Court: `HALF_WIDTH` / `HALF_LENGTH` / `HOOP` / `RIM_Y` / `RIM_RADIUS` / `ARC` | 7.5 / 14 / (0, 1.6) / 3.05 / 0.3 / 6.2 | `src/shared.ts` |
| `TOP_OF_KEY` / `CENTRE` / `LINEUP_Z` | (0, 9) / (0, 11) / 12.4 | `src/shared.ts` |
| `BALL_RADIUS` / `BODY_RADIUS` | 0.2 / 0.45 | `src/shared.ts` |
| `METER_PEAK` / `MAX_HOLD` / `METER_SPAN` / `DUNK_METER_SPAN` / `PERFECT_WINDOW` / `DUNK_PERFECT_WINDOW` | 0.6 / 1.5 / 0.42 / 0.8 / 0.06 / 0.15 s | `src/shared.ts` |
| Shot odds: `DUNK_ODDS` / `LAYUP_ODDS` (`LAYUP_RANGE` 2.4) / `MID_ODDS` − `MID_DROP` / `THREE_ODDS` − `DEEP_DROP` | 0.92 / 0.78 / 0.62 − 0.035 a unit / 0.46 − 0.06 a unit | `src/shot.ts` |
| `PERFECT_BONUS` / `TIMING_FLOOR` / `CONTEST_RANGE` / `CONTEST_MOST` / `FIRE_HELP` | 0.3 / 0.15 / 2.2 / 0.5 / 0.55 | `src/shot.ts` |
| `DUNK_RANGE` / `DUNK_SPEED` / `DUNK_HEIGHT` / `JUMP_HEIGHT` | 2.6 / 1.2 units/s / 1.6 / 1.0 | `src/match.ts` |
| `ACT_SECONDS` (shoot, dunk, pass, steal, spin, jump) | 0.4, 0.6, 0.3, 0.3, 0.5, 0.7 s | `src/match.ts` |
| `FIRE_MAKES` / `FIRE_SECONDS` | 3 / 20 s | `src/match.ts` |
| `STEAL_RANGE` / `STEAL_CHANCE` / `STEAL_WINDUP_CHANCE` / `STEAL_COOLDOWN` | 1.4 / 0.25 / 0.5 / 0.9 s | `src/match.ts` |
| `SPIN_COOLDOWN` / `JUMP_COOLDOWN` / `FUMBLE_SECONDS` | 1.6 / 0.2 / 0.5 s | `src/match.ts` |
| `INTERCEPT_REACH` / `INTERCEPT_CLEAR` | 0.55 / 1.4 | `src/match.ts` |
| `BLOCK_WINDOW` / `BLOCK_REACH` / `BLOCK_HEIGHT` / `HAND_REACH` | 0.3 s / 1.0 / 0.45 / 2.3 | `src/match.ts` |
| `PICKUP_RANGE` / `INBOUND_DELAY` / `RESERVE_GIVE` / `ASSIST_SECONDS` | 0.8 / 1.3 s / 3 s / 5 s | `src/match.ts` |
| `RUN_SPEED` / `BALL_SPEED` / `SPRINT_BOOST` / `SPIN_BOOST` / `WINDUP_SLOW` / `ACCEL` | 5.4 / 4.9 / 1.45 / 1.35 / 0.25 / 28 | `src/physics.ts` |
| `SPRINT_DRAIN` / `SPRINT_FILL` / `SPRINT_REST` | 0.6 / 0.28 a second / 0.5 s | `src/physics.ts` |
| Bot mixes (sloppiness, reaction, steals, lane chance 0.2, lane room 1.3) | see the top of the file | `src/bot.ts` |
| `DEADZONE` / `TRIGGER` | 0.18 / 0.3 | `src/gamepad.ts` |
| `DOUBLE_TAP_MS` / `STICK_PX` / `SWIPE_PX` / `SWIPE_MS` | 350 ms / 56 / 60 px / 130 ms | `src/controls.ts` |
| `DELAY_MS` / `MAX_DELAY_MS` | 100 / 350 ms | `src/client.ts` |
| Own player: `PULL` / `SNAP` / `LEAD_S` | 4 a second / 2.5 units / 0.08 s | `src/client.ts` |
| Camera: `CAM_BACK` / `CAM_UP` / `CAM_FOLLOW` / fov; tall screens `TALL_UP` / `TALL_BACK` / `TALL_LOOK` / fov | 12 / 7 / 0.4 / 42°; 10.5 / 24 / 5 / 55° | `src/client.ts` |
| Quality levels (pixels, shadows, palms, net strings, sparks) | Low 1×, none, 4, 8, 8; Medium 1.5×, 1024, 8, 12, 16; High 2×, 2048, 12, 16, 28 | `src/quality.ts` |
| Auto steps down when frames average over `SLOW_FRAME_MS` across `CHECK_SECONDS` | 26 ms / 2.5 s | `src/quality.ts` |

## How it's built

### Server

- **The rules** live in `Match` (`src/match.ts`), which the tests drive directly. Movement
  (`src/physics.ts`), the shot odds (`src/shot.ts`) and the teams (`src/teams.ts`) are separate
  and plain, so tests and the browser can use them.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK; each state is
  stamped with `at`, when its tick was due, and carries the match time `time`.
- **The server owns the ball.** It's held, flying, or resting on the floor. A flight (`Flight`
  in `src/shared.ts`) is a start, an end, a start time, a length and a peak height, so every
  browser draws the same arc smoothly without physics. A pass flies to its catcher wherever they
  go. A shot's make or miss is decided when it's let go, and its flight ends in the rim's middle
  (make) or on its edge (miss, then a loose bounce to a rebound spot near the rim).
- **Events** (`events`, the last 12, counted by `n`) tell browsers what happened for sounds and
  words: scores, clanks, blocks, steals, fire, buzzers and so on.
- **Browsers send** where they want to go (`{ move: [x, z], sprint }`, in court units), and
  presses: `primary` (shoot or jump), `{ release: seconds }`, `secondary` (pass or steal), `spin`,
  `switch`.
- **Game options:** `ctx.options.teamSize`, checked by the lobby server against the manifest.

### Browser

- **Three.js.** The court, hoops, people, ball and beach are all built from shapes and canvas
  pictures (`src/world.ts`, `src/models.ts`): a wooden floor with its lines, two hoops (the far
  one scenery) with string nets that swing on a make and rims that rattle on dunks and clanks,
  sand, a sea, palms and beach umbrellas.
- **People** (`createPerson` in `src/models.ts`) are the basketball game's own copy of Bonk
  Royale's cartoon person (from issue #279; the game began with lobsters), about 1.8 tall, built
  from shapes, with legs that bend at the hips, knees and ankles and arms that turn at the
  shoulders and bend at the elbows. The held ball sits at a point (`hands`) that moves with the
  pose. Poses, set every frame from what they're doing:
  - **Running:** legs striding with the knees bending, arms pumping opposite; **sprinting** leans
    in harder and pumps the arms higher.
  - **Dribbling:** crouched, the right hand low at the side following the ball up and down, the
    other arm out to guard it.
  - **Shooting:** while the meter fills they sink into their knees with the ball up over the
    forehead; on release they spring up, arms reaching high, with a little hop and a flick.
  - **Pass:** a chest pass, both hands punched forward with a step into it.
  - **Jump (block):** both arms straight up and wide, knees tucked.
  - **Steal:** a low lunge, the right hand swiping across from the side.
  - **Spin move:** a full turn on one foot with the ball tucked at the chest.
  - **Dunk:** rising with the ball high and one knee driving, then slamming it down.
  - **On fire:** flames on both hands, always pointing up.
  - **Game over** (behind the awards): the winners bounce with fists pumping in the air; the
    losers bend over, hands on knees.
  - Googly eyes rattle more when running, jumping and spinning.
- **Quality** (`src/quality.ts`), like Bonk Royale's but simpler: Auto, Low, Medium, High on a
  button. Auto starts Low on Chromebooks and 2-core machines, Medium on phones and tablets, and
  High elsewhere, and steps down a level when frames are slow. The choice is saved on the device.
  The beta's frame counter shows the level.
- **Spacing updates:** states are spaced by their `at` stamps and drawn 100 ms in the past
  (growing to 350 ms on a bumpy connection), gliding between them, including the match time that
  flights are drawn at.
- **Your own player** moves straight away with the same `stepMove` as the server, and is pulled
  toward where the server has it (a little ahead, for the round trip), or snapped there if it's
  more than 2.5 off.
- **Camera:** a broadcast view from the near sideline, up and back, sliding a little along the
  court with the ball, never orbiting. On a tall (portrait) screen the side doesn't fit, so it
  looks down the court from behind half court instead. Moves are worked out from where the
  camera looks, so up is always away from it. The mouse or right stick nudges it a little. During
  `ready` it sweeps down from high over the court.

## Known issues

- **The people's poses** were checked by typecheck only: look at each one from the game's camera
  (dribbling hand and ball, the shot's crouch and release, the dunk, the steal swipe).
- **Not play-tested by a person yet.** It was built without one: check the shooting meter's
  feel (`METER_PEAK`, the windows), how often shots fall, how good bots are (they score about 10–20
  points a minute between them in a simulated game), how often steals and blocks work, and the
  camera on a phone.
- **Checked in a headless browser only:** the game ran in a 2v2 and a 3v3 with the meter, a
  made three and the portrait view, but not with a real controller, a real touch screen or on a
  Chromebook. Touch controls (the joystick, double-tap sprint, the flick to spin) are untested.
- **The browser times the meter**, so a tampered browser could always send a perfect release.
  The server still rolls the odds; it's a family game.
- **No spectators:** with more people than the size picked holds, the game doesn't start.
- **Others don't see the host's picks** of the team size before Play; they see the choices
  read-only.
- The far half of the court and its hoop are scenery: games are half-court.
