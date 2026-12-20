# Dodgeball

Fast, silly team dodgeball in 3D, in a bright school gym.

Two teams, Red and Blue, face off across a center line with soft red rubber balls everywhere. Hit
an opponent with a thrown ball before it bounces and they're out. Catch one thrown at you and the
thrower is out instead, and your teammate who went out first comes back in. Duck, dive and dodge.
Knock out the whole other team to win the round; the first team to win 3 rounds wins the match
(or 2, or a single round, as the host picks).
It's easy to pick up, full of near misses, and a last-player-standing comeback is the best moment
in the game. It's an original game, not based on any existing dodgeball game or film.
"Dodgeball" is a working name.

1 to 8 people, with bots. In the game browser it's tagged Sports and Party, with a 🔴
(`src/manifest.ts`). It came from issue #299. Its version is in `package.json`, read by
`src/manifest.ts`.

## Players and teams

- **Team size** is a game option (`options` in the manifest, like Basketball's): 2v2 (4 in the
  gym), 3v3 (6) or 4v4 (8). The host picks it in the game's details panel on every site; everyone
  else sees the choices read-only. It starts on 2v2, unless more than 4 people are in the lobby:
  then the smallest size that fits.
- **Too many people for the size picked:** Play is off with a hint like "6 people: pick 3v3 or
  4v4", and the server won't start it. There are **no spectators**: everyone in the lobby plays.
- **Center line** is a game option too (issue #309), next to Team size, on every site:
  **🧱 Wall: can't cross it (kid-friendly)**, the default, or **❌ Out: crossing it puts you out
  (classic)**. See "The center line" below. The server reads `ctx.options.line` with `lineRule`
  (`src/shared.ts`): anything but `out` (missing or unknown) is Wall.
- **Rounds** and **Round timer** are game options too (issue #310; they were test options
  before), next to Center line, on every site:
  - **Rounds:** **Best of 5** (first to 3), the default; **Best of 3** (first to 2); or
    **1 round**. Values `5`, `3`, `1`; the server reads `ctx.options.rounds` with
    `roundsToWinFor` (`src/shared.ts`), giving `roundsToWin` 3, 2 or 1.
  - **Round timer:** **90 seconds**, the default, or **3 minutes**. Values `90`, `180`; the server
    reads `ctx.options.timer` with `playSecondsFor`, giving `playSeconds` 90 or 180.
  - Missing or unknown values mean the default, so a match is best of 5 with 90 s rounds unless
    the host picks otherwise. Sudden death, the countdown and the round-end pause don't change.
- **Teams** (`makeTeams` in `src/teams.ts`): people are spread across Red and Blue as evenly as
  can be, in lobby order (the first person is Red, the second Blue, and so on). Then the lobby's
  bots, then bots the game makes (Zippy, Bounce, Ace…), until both teams are full.
- **Looks:** every player is a cartoon person like Bonk Royale's (googly eyes, a big grin, one of
  six silly hats and six skin tones, picked by their place in the roster), in gym kit: a T-shirt in
  Red or Blue and dark shorts. Their own lobby colour is the trim, so you can tell people apart:
  the hat, a stripe across the shirt, wristbands and sock stripes. Names float over everyone but
  you; you have a pulsing yellow ring at your feet.
- **Winners** are the people on the team that wins the match (`winnerIds`).

## A match

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (`READY_SECONDS`) | Teams line up at their back walls, six balls sit on the center line, and the banner says "Round 1", then 3, 2, 1, "DODGEBALL!". Under the scoreboard, a note gives the line rule: "🧱 The center line is a wall" or "❌ Cross the center line and you're out". Nobody can move. In round 1 the camera sweeps down from high over the gym. |
| `play` | Until one team is all out, at most 90 s (`PLAY_SECONDS`), or 3 minutes (`LONG_PLAY_SECONDS`) if the host picks that | The round: everyone sprints for the balls. On Wall the center line is a wall all round; on Out it's a wall for the opening rush (see below). |
| `roundEnd` | 3 s (`ROUND_END_SECONDS`) | "Red wins round 2!": the winners still in jump and pump their fists, the losers slump, and the bench cheers. Then everyone resets for the next round. |
| `done` | 8 s (`DONE_SECONDS`) | The match winner, and awards, and the match length and line rule it was played with ("Best of 3, first to 2 · 🧱 played with the center line as a wall"). Then back to the lobby. |

- **Best of 5:** the first team to win 3 rounds (`ROUNDS_TO_WIN`) wins the match. The host can
  pick Best of 3 (first to 2) or 1 round instead (see "Players and teams"). Every round starts with everyone back in and the balls back on the line.
- **Awards** (`makeAwards` in `src/match.ts`), for the whole match. An award with nobody to give it
  to is left out:
  - **Cannon:** most knock-outs (hits that put someone out; catches don't count).
  - **Butterfingers-proof:** most catches.
  - **Matrix:** most dodges: a live ball from the other team passing within 0.5 of you
    (`NEAR_MISS`, edge to edge) without hitting you.
  - **Comeback Kid:** most rounds won as the last player standing on the winning team.

## Rules (`src/match.ts`)

The court is 13 wide and 20 long (`HALF_WIDTH` 6.5, `BACK` 10): Red's half is z < 0, Blue's
z > 0, and the center line is z = 0. Low padded rails run round it (with nets above the side ones),
and the balls bounce off them as walls.

- **Your half:** you can't leave the gym (you stop at the rails). What the center line does is
  the host's **Center line** option:
- **🧱 Wall (the default):** the center line is a wall for the whole match, from the countdown to
  the end. Everyone (people and bots) is stopped with their middle 0.2 from it (`RUSH_WALL`, the
  opening rush's wall), sliding along it; dodge rolls stop there too. **Nobody is ever out for the
  line**, and there's no opening rush: no rush note, no "Line's live!", no push-back. Balls fly
  over it as normal, and balls on or just over the line can be picked up from your own side. The
  low glowing fence (see the opening rush) stands along the line all match, and the red "too
  close" glow never shows. Sudden death still closes in from the back walls.
- **❌ Out (classic):** after the opening rush nothing stops you at the center line. **Touching it
  or crossing it puts you out** (your middle within 0.15 of it, `LINE_MARGIN`). As you get within
  1.2 of it the line glows red to warn you (`LINE_WARN`).
- **The opening rush (Out only):** so the sprint for the balls doesn't put people out for overrunning the
  line, at the start of every round's play on Out the **center line is a wall, not an out**. Everyone
  (people and bots) is stopped with their middle 0.2 from it (`RUSH_WALL`, just short of
  `LINE_MARGIN`), sliding along it like a wall; dodge rolls stop there too. Nobody is ever put out
  for the line during the rush, and balls on the line can still be picked up from your own side.
  - **It lasts** until every ball that began on the line has been picked up or has rolled more
    than 0.3 off it (`RUSH_OFF`), or 8 s (`RUSH_SECONDS`), whichever comes first. A ball taken
    and dropped back on the line doesn't count again.
  - **When it ends,** a whistle blows and the banner says "Line's live!". The wall then eases back
    to 0.5 from the line (`RUSH_CLEAR`) over 0.5 s (`RUSH_PUSH_SECONDS`), gently pushing back
    anyone standing against it, and only then does the line put people out again, so nobody is
    out just because the rush ended.
  - **You can see it:** a low see-through glowing yellow fence stands along the center line, with
    a small "🚧 No crossing during the rush" note under the scoreboard; the fence fades when the
    rush ends. The red "too close" glow is off while the line is a wall.
  - **Every round** has one, after a reset too. Sudden death doesn't re-rack the balls, so it
    has none. A round where no balls start on the line (the "start holding" test option with
    enough players) has none either.
  - **The test option** "Opening rush: Off" brings back the old rule on Out: the line counts from
    the first moment. It does nothing on Wall.
- **Picking up:** walk over a dead ball: within 0.65 (`PICKUP_RANGE`, along the floor) and lower
  than 0.8 (`PICKUP_HEIGHT`). One ball at a time. Balls on the center line can be reached from
  either side without touching it.
- **Hits:** a thrown ball is **live** until it touches the floor, a wall or anyone. A live ball
  hitting an opponent puts them out.
  - **Dead balls:** once a ball bounces it's dead until someone picks it up. Touching a teammate
    (or the thrower's own team) kills it too, without putting anyone out.
  - **Head-height hits:** a hit above the shoulders (78% of the way up, `SHOULDER`) doesn't count:
    "Too high!". Ducking lowers your shoulders too.
  - **The thrower** can't be hit by their own ball for its first 0.25 s (`OWN_BALL_SECONDS`).
- **Catches:** a live ball arriving within 0.35 s (`CATCH_WINDOW`) after you press catch is
  caught, whatever its height. **The thrower is out**, and **your teammate who went out first
  comes back in**, at your back wall. Holding a ball already, the window is half as long, and the
  ball you held drops at your feet.
  - **Mistiming it:** pressed too early, the window closes and your arms flail ("fumble"): you
    can't try again for 0.5 s more (`CATCH_COOLDOWN`), and you're open.
  - **Lag:** a press that reaches the server up to 80 ms after the ball hit you still catches it
    (`CATCH_GRACE`): a ball that hits you sticks to you that long before it counts as a hit.
- **Deflecting:** the ball you're holding blocks a throw that touches it: in your right hand low at
  your side, or cocked behind your head while charging (`heldBall` in `src/shared.ts`). Your ball
  is knocked away (dead), but you're safe. A throw straight at your chest misses it.
- **Out players** go to their team's bench along the +x side, in the order they went out, and
  cheer. They can't do anything.
- **Time's up:** at the round timer (90 s or 3 minutes) the team with more players still in wins the round. **If it's tied,
  sudden death:** glowing walls close in from both back walls over 10 s (`SUDDEN_SECONDS`) to 3
  from the center line (`SUDDEN_DEPTH`) and stay there, pushing players and resting balls in with
  them, and the first team to lose a player loses the round (a catch puts the thrower's team out).
  - **Nobody out at all** after 30 s of sudden death (`SUDDEN_MAX`; only if nobody throws, say with
    the "never throw" test option): the team with more knock-outs that round wins it, else a coin
    toss. The issue didn't say; this is so a round can't go on for ever.
- **Stalling:** each team has its own shot clock. A team holding balls for 8 s (`STALL_WARN`)
  without throwing hears a double whistle (their team box flashes, "Throw it! 2 seconds!") and must
  throw within 2 more seconds (`STALL_GRACE`) or every ball they hold drops, and those players
  can't pick up for 1 s (`STALL_NO_GRAB`). Any throw by the team starts its clock again; so does
  holding no balls.
- **After a round** (`roundEnd`) balls still in the air can't put anyone out.

### Throwing (`src/aim.ts`)

- **Quick or charged:** tap throw for a quick throw (13 units/s along the floor, `QUICK_SPEED`),
  or hold it to charge: full at 0.6 s (`CHARGE_SECONDS`) for a fastball at 23 units/s
  (`FAST_SPEED`), in between in between. A hold under 0.12 s (`QUICK_HOLD`) is a quick throw.
  While charging you move at 45% speed (`CHARGE_SLOW`). Holding 3 s (`MAX_HOLD`) lets go by itself.
- **The browser times the hold** (so lag doesn't spoil it) and sends it, but the server never
  counts more than it has seen, plus 0.25 s.
- **Aim and soft lock:** aiming (the mouse on the floor, or the right stick) within 0.32 radians
  (`AIM_LOCK`) of an opponent throws at their chest, leading a running target by 60% of how far
  they'd go before it arrives (`LEAD`). Aiming elsewhere throws that way, at a point 9 away and 1
  high. With no aim (touch, or the right stick at rest) it **auto-aims** at the nearest opponent in
  front of you (within 1.2 radians either side of straight across, `AUTO_CONE`). A red diamond
  under an opponent shows who your throw would lock onto.
- **The flight:** the ball leaves the hand 0.45 in front and 1.55 up, and flies a parabola that
  reaches the target point at the throw's speed. Fastballs glow and whoosh.

### Moving and dodging (`src/physics.ts`)

- Top speed 5.6 units/s (`RUN_SPEED`), quick to change (32 units/s², `ACCEL`). Ducking is 40% speed
  (`DUCK_SLOW`), just after throwing or catching 60% (`THROW_SLOW`).
- **Dodge:** a dive sideways along the court's width at 8.5 units/s (`DODGE_SPEED`) for 0.4 s
  (`DODGE_SECONDS`), then 1.1 s before the next (`DODGE_COOLDOWN`). It goes the way you're moving;
  standing still, the other way from your last dodge. While diving you're only 0.75 tall
  (`DIVE_HEIGHT`). No invulnerability: the dive gets you out of the way, or doesn't.
- **Duck:** while held you're 1.15 tall (`DUCK_HEIGHT`) instead of 1.8 (`STAND_HEIGHT`), so a
  throw aimed at a standing chest sails over.
- Players bump each other apart (radius 0.35, `BODY_RADIUS`); for hits a player is a capsule of
  radius 0.3 up their middle (`HIT_RADIUS`).

### Balls (`src/ball.ts`)

Simple 3D physics, worked out on the server: gravity (13 units/s², a bit floaty, `GRAVITY`),
bounces off the floor (keeping 62% of the speed into it and 86% along it) and the rails round the
court (60%), and rolling friction (2.4 units/s², `ROLL_FRICTION`) until they stop. A bounce slower
than 1.3 units/s turns into a roll (`MIN_HOP`). Ball radius 0.17.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

Every control works on keyboard, controller and touch. Moves are on screen: up is away from the
camera.

| Action | Keyboard and mouse | Controller | Touch |
|---|---|---|---|
| Move | WASD / arrows | Left stick, or d-pad | Drag on the left half (a joystick appears there) |
| Aim | Mouse (soft lock onto the opponent nearest your aim) | Right stick (soft lock); at rest, auto-aim | Auto-aims at the nearest opponent in front of you |
| Pick up | Walk over a ball | (automatic) | (automatic) |
| Throw: tap for a quick throw, hold for a fastball | Left click or Space | R2 (RT) | Throw button |
| Catch | Right click or E | L2 (LT) | Catch button |
| Dodge | Shift | ○ (B) | Swipe sideways on the right half (50 px within 0.2 s) |
| Duck (hold) | C or Ctrl | ✕ (A) | Duck button |
| Glance back at your own half (hold) | Q | R3 (click the right stick) | "Behind" button |
| Quality | — | Share (View) | "Quality" button |

- **The charge meter** fills beside your player while you hold throw, and turns red when it's a
  full fastball.
- **Catching:** a green ring shows at your chest while the catch window is open; the Catch button
  dims during the cooldown.
- **The touch buttons** show once you touch the screen (and hide when a key or controller is
  used). The Throw button turns red while you hold a ball. Out on the bench, they fade.
- **Help text** during round 1's countdown and first seconds shows the controls for what you're
  using, then the line rule ("The center line is a wall: you can't cross it." or "Don't touch the
  center line: you'd be out."), then the match length ("First to 2 rounds wins." or "One round
  decides it.").
- Controllers: sticks ignore the middle 0.18 (`DEADZONE`), the right stick aims once pushed past
  0.35 (`AIM_PUSH`), triggers count past 0.3 (`TRIGGER`). Several pads on one device count as one.
- Right click's menu is turned off over the game.

## Bots (`src/bot.ts`)

Every player has a bot, which plays whenever nobody steers it: bots from the start, and a person's
player after they leave. Each bot gets its own mix of: throwing accuracy (typically 0.04–0.16
radians off line), reaction (notices a ball coming 0.22–0.5 s before it arrives), nimbleness (gets
out of the way 25–70% of the time), catching (tries 12–40% of the time), how often it charges a
fastball (20–80%), and patience (how long it holds a ball before throwing).

- **Fetching:** the nearest bot on a team (people count too) races for each free ball on its own
  half or on the center line, reaching for line balls from 0.42 back on Out, and from right at the
  wall on Wall.
- **Throwing:** it steps up to 2–4 from the line, sidling side to side, and throws after 0.3–3 s
  (sooner when its team's stall clock is running down; and at once if stalling would drop it). Its
  target is close, busy (running, charging or throwing) or empty-handed opponents, with a dash of
  chance. Quick throws or charged ones, with its own aim error.
- **Defending:** once per throw coming at it, when it notices: sometimes a catch, pressed around
  when the ball arrives, sometimes too early and sometimes too late; sometimes a duck (for balls
  coming in high) or a dive away from where the ball will pass (and away from the rails); and
  sometimes nothing.
- **Staying in bounds:** on Out it never goes closer than 0.9 to the center line (0.42 to reach a
  ball), so it never crosses it. It gets the same wall in the opening rush, and never stands nearer
  the line than the wall while it pushes people back. On Wall it uses the line freely, going right
  up to the wall.
- **Never stuck:** with nothing to fetch it wanders its half, picking a new spot every 1–3 s.
- **The "never throw" test option** turns throwing off; they still fetch, hold, dodge and catch.
- In simulated matches (`test/match.test.ts`, `test/rush.test.ts`, `test/line.test.ts`) bots finish every size of
  match, on both line rules, with no line outs
  and nobody standing still for 6 s; a 2v2 takes about 3 minutes with a handful of knock-outs and
  catches.

## Sounds (`src/sounds.ts`, chosen in `src/cues.ts`)

All made in code with the SDK's synth:

- **Balls:** a rubbery boing on every bounce (louder for faster bounces; quieter for rolls), a
  swish for quick throws and a rising whoosh for fastballs, a big rubbery smack on hits, a
  satisfying thwump on catches, and a thunk for deflections and head-height hits.
- **The referee:** a long whistle to start each round and end it, a whistle for line outs,
  stall drops and the end of the opening rush ("Line's live!"), a double whistle for the stall warning and sudden death, and a buzzer at time's up.
- **The crowd:** an "oooh" on near misses (a live ball that passed close to someone and didn't
  hit anyone), and a roar on catches and comebacks (the last player standing winning a round).
- **Your team:** a "you're back!" cheer (a happy rising tune and a little cheer) when one of your
  teammates comes back in.
- Countdown ticks, and win and lose tunes.
- Sounds play when things are drawn (after the drawing delay), not when the news arrives. Bounces
  are heard when the browser draws them.

## Test options (beta only)

| Option | Choices |
|---|---|
| Bots | Normal, Never throw (for practicing catches) |
| Opening rush | Normal, Off (on Out, the line counts from the start) |
| Start holding a ball | No, Every player starts holding one (with at least 6 balls in all; extras on the line) |

## Graphics and quality levels (`src/quality.ts`)

Three.js, all built from shapes and canvas pictures (`src/world.ts`, `src/models.ts`):

- **The gym:** a shiny wooden floor with painted court lines (the sidelines and back lines, dashed
  attack lines 3 from the middle, a center circle, RED and BLUE in each half, and a thick red
  center line), low blue padded rails round the court with nets above the side ones, a bench for
  each team, wooden bleachers of cheering cardboard cut-out fans that bounce when the crowd roars,
  banners ("GO RED!", "DUCK · DIVE · DODGE", "NO HEADSHOTS"…), and rows of bright ceiling lights.
- **The balls:** bouncy red rubber, squashing and wobbling on every bounce, glowing when live (more
  for a fastball), with a dark spot under each. A cartoon "POW!" star pops on hits and deflections.
- **Sudden death:** glowing yellow walls slide in from the back lines.
- **The center line's fence:** a low see-through glowing yellow fence along the center line, all
  match on Wall, and on Out during the opening rush, fading out when it ends.

Quality is Bonk Royale's and Bonk Golf's way (Dodgeball's own copy): a ladder of steps, Low, Medium,
High and Auto (the default). A "Quality" button (or Share on a controller) goes round them; the
choice is saved on the device (`localStorage` `dodgeball-quality`). **Gameplay never changes with
quality.** The steps, from the bottom (dropped last) to the top (dropped first):

| Step | What it does | Level |
|---|---|---|
| `sharp` | Up to 1.75 pixels per screen pixel, not 1 | Medium |
| `shadows` | The ceiling light casts shadows | Medium |
| `crowd` | 30 cardboard fans in the bleachers, not 6 | Medium |
| `reflections` | The shiny floor reflects everything (a half-size mirror under a see-through floor) | High |
| `sharpest` | Up to 2 pixels per screen pixel | High |
| `bigTextures` | The floor, rails and banners painted at twice the pixels | High |
| `smooth` | Edge smoothing: drawn through a 4-sample picture with tone mapping and a gentle grade (`src/finish.ts`) | High |
| `bloom` | The ceiling lights, POW stars and fastballs glow (needs `smooth`) | High |

- **Auto** starts at Low on Chromebooks, phones and tablets, phone graphics chips and 2-core
  machines, and at High elsewhere. While playing, after the first 6 s (`SETTLE_MS`), if frames run
  slower than 38 a second for about 3 s overall (`SLOW_FRAME`, `SLOW_FOR`; one-off hitches over
  0.2 s don't count), it drops the top step still on, then below Low draws fewer pixels (each step
  75%, down to 60%). Where it settles is saved (`dodgeball-settled`) and the next match starts
  there; after 3 calm matches it tries a step higher (`CALM_ROUNDS`).
- **Low** is meant to run smoothly on a school Chromebook and a phone: one pixel per screen pixel,
  no shadows, reflections or glow, a handful of fans.
- The beta's frame counter shows the level, the step and the pixels.

## Tuning

| Setting | Value | File |
|---|---|---|
| `READY_SECONDS` / `PLAY_SECONDS` / `LONG_PLAY_SECONDS` / `ROUND_END_SECONDS` / `DONE_SECONDS` | 4 / 90 / 180 / 3 / 8 s | `src/shared.ts` |
| `ROUNDS_TO_WIN` (the default; the Rounds option can make it 2 or 1) | 3 | `src/shared.ts` |
| `SUDDEN_SECONDS` / `SUDDEN_DEPTH` / `SUDDEN_MAX` | 10 s / 3 / 30 s | `src/shared.ts` |
| `STALL_WARN` / `STALL_GRACE` | 8 / 2 s | `src/shared.ts` |
| Opening rush: `RUSH_SECONDS` / `RUSH_WALL` (also the Wall rule's wall) / `RUSH_OFF` / `RUSH_CLEAR` / `RUSH_PUSH_SECONDS` | 8 s / 0.2 / 0.3 / 0.5 / 0.5 s | `src/shared.ts` |
| Court: `HALF_WIDTH` / `BACK` / `LINE_MARGIN` / `BENCH_X` / `BALL_COUNT` | 6.5 / 10 / 0.15 / 7.8 / 6 | `src/shared.ts` |
| Bodies: `BODY_RADIUS` / `HIT_RADIUS` / `STAND_HEIGHT` / `DUCK_HEIGHT` / `DIVE_HEIGHT` / `SHOULDER` | 0.35 / 0.3 / 1.8 / 1.15 / 0.75 / 0.78 | `src/shared.ts` |
| Balls: `BALL_RADIUS` / `GRAVITY` / `FLOOR_BOUNCE` / `FLOOR_GRIP` / `WALL_BOUNCE` / `MIN_HOP` / `ROLL_FRICTION` / `MIN_ROLL` | 0.17 / 13 / 0.62 / 0.86 / 0.6 / 1.3 / 2.4 / 0.08 | `src/ball.ts` |
| `QUICK_SPEED` / `FAST_SPEED` / `CHARGE_SECONDS` / `QUICK_HOLD` | 13 / 23 units/s / 0.6 / 0.12 s | `src/aim.ts` |
| `AIM_LOCK` / `AUTO_CONE` / `LEAD` / `FREE_RANGE` / `FREE_HEIGHT` / `HAND_AHEAD` / `HAND_HEIGHT` | 0.32 / 1.2 rad / 0.6 / 9 / 1 / 0.45 / 1.55 | `src/aim.ts` |
| `RUN_SPEED` / `ACCEL` / `TURN_RATE` / `CHARGE_SLOW` / `DUCK_SLOW` / `THROW_SLOW` | 5.6 / 32 / 14 / 0.45 / 0.4 / 0.6 | `src/physics.ts` |
| `DODGE_SPEED` / `DODGE_SECONDS` / `DODGE_COOLDOWN` | 8.5 units/s / 0.4 / 1.1 s | `src/physics.ts` |
| `CATCH_WINDOW` / `CATCH_COOLDOWN` / `CATCH_GRACE` | 0.35 / 0.5 / 0.08 s | `src/match.ts` |
| `ACT_SECONDS` (throw, caught, dodge) | 0.3, 0.35, 0.4 s | `src/match.ts` |
| `DEFLECT_REACH` / `NEAR_MISS` / `PICKUP_RANGE` / `PICKUP_HEIGHT` | 0.02 / 0.5 / 0.65 / 0.8 | `src/match.ts` |
| `OWN_BALL_SECONDS` / `STALL_NO_GRAB` / `MAX_HOLD` | 0.25 / 1 / 3 s | `src/match.ts` |
| Bot mixes (accuracy, reaction, nimbleness, catching, hold time, line gaps 0.9 / 0.42) | see the top of the file | `src/bot.ts` |
| Your throw: `CATCH_UP` / `SLACK_FADE` / `GIVE_UP` | 0.65 / 6 a second / 1.2 s | `src/own.ts` |
| `DEADZONE` / `AIM_PUSH` / `TRIGGER` | 0.18 / 0.35 / 0.3 | `src/gamepad.ts` |
| `STICK_PX` / `SWIPE_PX` / `SWIPE_MS` | 56 / 50 px / 200 ms | `src/controls.ts` |
| `DELAY_MS` / `MAX_DELAY_MS` | 100 / 350 ms | `src/client.ts` |
| Own player: `PULL` / `SNAP` / `LEAD_S` | 5 a second / 2.5 units / 0.08 s | `src/client.ts` |
| Camera: `CAM_BACK` / `CAM_UP` / `CAM_FOLLOW` / `CAM_LOOK` / fov; tall screens `TALL_UP` / `TALL_BACK` / fov; `GLANCE_UP` | 4.5 / 5.5 / 0.45 / 0 / 58°; 8 / 4.5 / 74°; 7 | `src/client.ts` |
| `LINE_WARN` | 1.2 | `src/client.ts` |
| Fans: `FEW_FANS` / `MANY_FANS` | 6 / 30 | `src/world.ts` |
| Quality: `SLOW_FRAME` / `SLOW_FOR` / `HITCH` / `SETTLE_MS` / `CALM_ROUNDS` / `LEAST_SHARPNESS` / `SHARPNESS_STEP` | 1/38 s / 3 s / 0.2 s / 6 s / 3 / 0.6 / 0.75 | `src/quality.ts` |
| Glow and grade: `EDGE_SAMPLES` / `BLOOM_THRESHOLD` / `BLOOM_STRENGTH` / `BLOOM_RADIUS` / `VIGNETTE` / `SATURATION` / `CONTRAST` / `WARMTH` | 4 / 2.2 / 0.55 / 0.45 / 0.28 / 1.12 / 1.06 / 0.025 | `src/finish.ts` |

## How it's built

### Server

- **The rules** live in `Match` (`src/match.ts`), which the tests drive directly. Ball physics
  (`src/ball.ts`), aiming (`src/aim.ts`), movement (`src/physics.ts`) and the teams
  (`src/teams.ts`) are separate and plain, so the tests and the browser can use them.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK; each state is stamped
  with `at`, when its tick was due, and carries the match time `time`.
- **The server is authoritative:** it decides every hit, catch, deflection and dodge. Ball
  collisions are checked 6 times a tick (`SUBSTEPS`), so a fastball can't skip past anyone.
- **Ball flights** are sent as segments (`Seg` in `src/shared.ts`): a start point, a velocity, a
  match time and whether it's flying, rolling or resting. Between bounces a flight is a parabola
  and a roll slows steadily, so where a ball is at any moment is a sum (`posAt`), and the next
  bounce is solved exactly (`nextEvent`). The server starts a new segment at each bounce and hit,
  rounded, and uses the rounded one itself, so a browser that works a bounce out for itself
  (`advance`) gets exactly the server's answer.
- **Catch timing** uses the server's tick time for when the press arrived, with the 80 ms grace for
  lag (a hit ball sticks to the player that long before it counts).
- **The line rule and the opening rush** are in the state (`line`, `rush`, and `wall`: how close
  to the line players may go, 0 when nothing stops them; always `RUSH_WALL` on Wall), so your
  browser stops you at the wall with the same `stepMove` the server uses, and draws the fence.
  On Wall the line-out check never runs (`Match.line`).
- **Events** (`events`, the last 16, counted by `n`) tell browsers what happened, for sounds,
  words and POW stars: throws, hits, catches, comebacks, line outs, stalling and so on.
- **Browsers send** where they want to go and where they aim (`{ move: [x, z], aim }`, in court
  units and a yaw, or null), and presses: `throw` (down), `{ release: seconds, aim }`, `catch`,
  `{ press: 'dodge', dir }` (along x) and `{ duck: true/false }`.
- **Game options:** `ctx.options.teamSize`, `ctx.options.line`, `ctx.options.rounds` and
  `ctx.options.timer`, checked by the lobby server
  against the manifest.

### Browser

- **Spacing updates:** states are spaced by their `at` stamps and drawn 100 ms in the past (growing
  to 350 ms on a bumpy connection), gliding between them, including the match time balls are drawn
  at. Jumps (to the bench, back in, a new round) aren't glided.
- **Balls** are drawn from their segments at that time (`pathOf` in `src/own.ts`): the newest state
  from before then says who holds a ball, and the newest flight that had begun says where it is,
  with bounces the browser hasn't heard of yet worked out itself. Held balls are drawn at the
  holder's hand (`heldBall`, the same spot the server blocks throws with).
- **Your own throw leaves your hand at once and never jumps back** (`OwnThrow` in `src/own.ts`): the
  browser works out the same aim as the server and flies the ball on its own clock the moment you
  let go. When the server's state has the throw, it carries on along the server's flight exactly as
  far along as it had got (the ball says when it was thrown, `thrownAt`), with any gap fading away
  (6 a second). While it's ahead of everyone else its clock runs at 65% until they're level, and it
  only ever runs forwards. If the server never takes the throw it hands back after 1.2 s. Tested
  (`test/own.test.ts`) with a real match and a pretend network (10 ms, 150 ms and 300 ms each way,
  and states arriving 300 ms late all at once): the ball must leave the hand on the first frame and
  never move back toward it. Without `OwnThrow` the test fails.
- **Your own player** moves straight away with the same `stepMove` as the server (dodges too), and
  is pulled toward where the server has it (a little ahead, for the round trip), or snapped there
  if it's more than 2.5 off.
- **Camera:** behind and above your own back line, looking across the center line, so you can see
  the whole other team, sliding a little across with you. On a tall (portrait) screen it goes
  higher and wider. Moves are worked out from where it looks, so up is always away from it.
  Glancing back swings it up over the center line to look at your own half. During round 1's
  countdown it sweeps down from high over the gym.
- **People** (`createPerson` in `src/models.ts`) are Dodgeball's own copy of Bonk Royale's cartoon
  person (and its six silly hats: a sweatband and backwards cap, a propeller beanie, a party hat, a
  viking helmet, a cowboy hat and a chef's hat), about 1.8 tall, with legs that bend at the hips,
  knees and ankles and arms that turn at the shoulders and bend at the elbows. Poses, set every
  frame from what they're doing:
  - **Running:** legs striding, arms pumping opposite. Carrying a ball, the right arm holds it low
    at the side.
  - **Charging:** the ball cocked back behind the head, the other arm pointing the way, leaning
    back. **Throwing:** the arm whips over and down with a big step.
  - **Catching:** both hands out in front, crouched; **fumbling:** arms flung wide, wobbling;
    **caught:** hugging the ball to the chest.
  - **Dodging:** a dive, tipped over sideways the way they go. **Ducking:** squatting low with the
    hands over the head.
  - **On the bench:** sitting, swinging their arms; cheering (when their team catches, hits or
    gets someone back, and when their team wins a round) with both arms waving overhead.
  - **After a round:** the winners still in bounce with fists pumping; the losers bend over, hands
    on knees.
  - Googly eyes rattle more when running, diving and fumbling.
- `world.ts` builds the gym; `models.ts` the people, ball, labels and POW star; `finish.ts` the
  High edge smoothing and glow; `cues.ts` and `sounds.ts` the sounds; `controls.ts` and
  `gamepad.ts` the input; `style.css` the HUD.
- **The HUD:** a scoreboard with each team's players (● in, ○ out) and rounds won (★ won, ☆ still
  to win), the round and the match length ("Round 2 · first to 2", or "One round") and its clock ("Sudden death" then), banners for big moments (yours: "You're out!", "You got
  Zippy!", "Caught it!"…) and smaller toasts for everyone else's.

## Known issues

- **Not play-tested by a person yet.** It was built without one: check how throws feel (the
  speeds, the soft lock, the charge), the catch window, how good bots are, how often deflections
  happen, the camera on a phone, and whether sudden death and stalling read clearly.
- **Checked in a headless browser only,** with software graphics: a 2v2 and a 4v4 against bots,
  a thrown hit ("You got Zippy!" and its POW star), a line out, the bench, the end of a one-round
  match with its awards, a portrait screen, and Low, Medium and High. Not with a real mouse,
  controller or touch screen, nor on a Chromebook or a phone, so the frame rates there are unknown.
  The glance back, ducking and the touch swipe to dodge are untested by hand.
- **The poses** were looked at only in a few screenshots: look at each from the game's camera.
- **The browser times the charge,** so a tampered browser could always send a full fastball. The
  server never counts more than it has seen.
- **No spectators:** with more people than the size picked holds, the game doesn't start.
- **Balls bounce off the air above the back rails,** where the camera looks through: there's no
  net drawn there, so a high throw that sails past the back line bounces back off nothing.
- **Sudden death that nobody ends** (see above) is settled by knock-outs or a coin toss after 30 s;
  the issue didn't say what should happen.
- **The opening rush's fence and note** haven't been seen in a browser yet: check that the fence
  reads as "you can't cross" without hiding the balls on the line, and that the push-back as the
  rush ends feels gentle.
- **The Wall rule** hasn't been seen in a browser yet either: check the countdown's line note,
  the fence standing all match, and the line rule on the end screen.
