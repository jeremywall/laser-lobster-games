# Bonk Golf

Wild, chaotic mini golf in 3D where **everyone plays at once**. All the players tee off together
on the same hole, their balls ricochet off each other, and the course fights back: windmills
swat, cannons fire, the green tilts and crabs wander through. A round is 9 holes, each wilder
than the last, and the fewest strokes at the end wins.

It's an original game, in the "Bonk" family by name and tone (Bonk Royale, Bonk City), not a copy
of any existing golf game. 1 to 8 people, with bots if the host adds them. In the game browser
it's tagged Sports and Party, with a ⛳ (`src/manifest.ts`). It came from issue #276. Its version
is in `package.json`, read by `src/manifest.ts`.

## Players

- **Everyone plays every hole at the same time** on the same course. There are no turns and no
  waiting: you can putt again as soon as your own ball has stopped.
- **Balls** are each player's lobby colour, with a little flag of their name above them
  (`createLabel` in `src/models.ts`).
- **People, not lobsters:** each player has a cartoon golfer in their lobby colour holding a putter
  (`createPerson` in `src/models.ts`, Bonk Golf's own copy of Bonk Royale's person: googly eyes and
  a silly hat picked by their place in the lobby, a polo shirt in their colour).
  - **Getting to the ball:** when your ball stops, your person jogs over (6 units a second,
    `JOG_SPEED`) to stand beside it, side-on to the aim line. If the ball is more than 14 units
    away (`JOG_REACH`) or up or down a level, they pop there in a puff instead. While the ball
    rolls they follow a little way behind.
  - **Swinging:** they draw the putter back as the power meter fills, and swing through when you
    let go. Other players' people draw back too while they're charging.
  - **Reactions** (2.4 s, `REACT_SECONDS`): a fist-pump on holing out, a little dance for a hole
    in one, a facepalm on a splash or a pick-up, and a stumble when someone else's ball bonks yours.
  - **Collisions:** people are drawn only in the browser, so they never block balls, and pass
    through each other and the obstacles. Only balls collide.
- **Winners:** the fewest total strokes after the last hole. Ties share the win (`winnerIds`).

## A round

A round is a course of 9 holes, played in order, everyone on the same hole at the same time
(`src/match.ts`).

| Phase | How long | What happens |
|---|---|---|
| `flyover` | 4 s per hole (`FLYOVER_SECONDS`) | The camera sweeps the hole from tee to cup along its path, with the hole's name and par: "Hole 3: Kraken Cove, par 3". |
| `play` | Until everyone's in (plus 1.5 s to see the last ball drop, `ALL_IN_SECONDS`), at most 75 s (`PLAY_SECONDS`) | Everyone putts at once. |
| `scores` | 4 s per hole (`SCORES_SECONDS`) | That hole's score for everyone, the running totals, and who was first in. Then the next hole's flyover. |
| `done` | 8 s (`DONE_SECONDS`) | The final card (every hole and the totals), the winner, and awards. Then back to the lobby. |

**Awards** (`awardsFor` in `src/match.ts`), each left out if nobody earned it: fewest strokes,
most hole-in-ones, most bonks, and Wettest (most times in the water, the lava or off the edge).
Ties share an award.

## Rules

- **Teeing off:** everyone starts on the tee, spread 0.8 units apart across it (`TEE_GAP`), so
  nobody starts on top of anyone.
- **Putting:** only when your ball is at rest, during `play`, and you're not done. A putt's speed
  is the power (0 to 1) times 24 units a second (`MAX_SPEED`). Every putt is a stroke.
- **Balls collide** with real knock-back: momentum is shared between the two, and they bounce
  apart, keeping 92% of their closing speed (`BALL_BOUNCE`). Knock someone off a ledge or away
  from the cup; it doesn't cost them a stroke, and a ball you knock into the cup counts as theirs.
  A bonk at 2 units a second or harder (`BONK_COUNTS`) counts towards the Most bonks award, for
  the faster ball.
- **Hazards:** water, lava or the void (rolling off an edge, or out of bounds 4 units past the
  floor) sinks your ball for 1.2 s (`SPLASH_SECONDS`), then puts it back where your last shot
  started, plus 1 stroke. Being knocked in counts the same.
- **Picked up:** once your ball stops with 8 strokes (`MAX_STROKES`) and you're not in, you're
  picked up and score 10 (`PICKED_UP_SCORE`) for the hole, and watch the others.
- **Time's up:** anyone not in when the timer runs out scores their strokes plus 2
  (`TIME_UP_PENALTY`), at most 10.
- **First in:** the first ball in the cup on each hole takes 1 stroke off (`FIRST_IN_BONUS`), so
  being fast matters as well as careful. A first-in hole in one scores 0.
- **The cup** catches a ball whose middle comes within 0.42 (`CUP_RADIUS`) going slower than 7
  units a second (`CUP_SPEED`); faster, it skips over. Coming to rest within 1.2 of the cup without
  dropping gets a crowd "ooh" (`OOH_REACH`).
- **Long rolls:** a shot still rolling after 15 s (`MAX_ROLL`) is stopped where it is, so nobody
  waits forever. A ball pinned against a rail by a conveyor belt counts as resting.

### Power-ups

**Power-up boxes** (the spinning "?" boxes) sit on most holes. Roll over one (within 0.8,
`BOX_REACH`) with nothing already held and you get a random one for your **next** shot; the box
comes back 8 s later (`BOX_BACK`). The HUD says what you're holding. It lasts that one shot, until
the ball comes to rest.

- **Big Ball:** twice the size, and four times the weight in a bonk, so it bonks harder.
- **Sticky:** stops dead on its first bounce (off a rail, a bumper, a flipper or a ball).
- **Magnet:** within 6 units of the cup (`MAGNET_RANGE`), pulled towards it at 6 units a second²
  (`MAGNET_PULL`).
- **Ghost:** passes through other balls and the moving obstacles (crabs, flippers, the windmill,
  the turntable's bar and the kraken) for one shot. Rails, bumpers and the cannon still count.

## The course (`src/holes.ts`)

The holes are data: floor pads (flat, sloped, or seesawing), rails, water and lava, moving
obstacles (`movers`), power-up boxes, the cup, and a path from the tee to the cup for the bots and
the flyover camera. More courses can be added as more lists. Where each moving obstacle is at a
moment comes from the hole's clock alone (`src/obstacles.ts`), so the server and every browser
agree. +z runs from the tee towards the cup.

1. **Warm-Up Lagoon, par 2:** a dogleg right with two bumper crabs walking back and forth across
   it, to learn the controls. One box at the corner.
2. **The Windmill of Doom, par 3:** up a ramp to a windmill whose tunnel is shut by its blades
   for 35% of each blade's turn (`WINDMILL_SHUT`; a turn takes 6 s, 4 blades). A shut blade swats
   balls back at 9 units a second (`SWAT`), back down the ramp. The ramp is too steep to rest on.
3. **Kraken Cove, par 3:** a causeway over the water, with gaps in its rails. Every 3.5 s a kraken
   arm rises beside one of four spots (picked by the clock, the same on every computer), a red ring
   warning where, and slams down 1.6 s in (`KRAKEN_SLAM`), throwing balls within 2.4 up (7 units
   a second, `SLAM_UP`) and out (5, `SLAM_OUT`), over the rails if they're unlucky.
4. **The Tilt-a-Green, par 3:** the green seesaws side to side every 7 s, up to 0.15 rise per
   unit, so the cup goes up and down and balls roll downhill at the top of each tilt.
5. **Cannon Alley, par 4:** roll into the cannon's barrel and after 0.6 s (`CANNON_HOLD`) it
   fires you across the chasm at 19 units a second (and 9 up), wherever its aim points: it sweeps
   0.6 radians either way every 5 s. Miss the green and you're in the void. Missing the barrel
   means the long way round, down a safe lane on the right.
6. **Conveyor Chaos, par 3:** two full-width belts going opposite ways (5 units a second) and a
   spinning turntable with a bar across it in front of the cup.
7. **Pinball Palace, par 4:** five springy bumpers that fire balls away at 13–14 units a second,
   and two flippers that flick up every 2.5 s, taking turns.
8. **Loop-de-Loop, par 3:** a funnel into a vertical loop. Enter it at 9 units a second or more
   (`minSpeed`) and you go round and out the far side at three quarters of the speed; slower, and
   you roll part way up and back down.
9. **The Volcano, par 5:** a long climb up a rocky slope (gentle enough to rest on) with a lava
   stream sliding from side to side, then a jump pad that throws you (11 up, at least 7 forward)
   onto the upper ledge, and the cup in a crater that erupts for the last 2 s of every 7, popping
   out any ball within 3.2 (`ERUPT_UP`, `ERUPT_OUT`) and refusing to catch any. Be in it when
   it's calm.

## Controls

See the Bonk Golf section of `docs/CONTROLS.md` for the table. In short: aim with the mouse, A/D,
the arrows or the left stick; hold Space, the left mouse button, ✕ or R2 to fill a swinging power
meter and let go to putt; on touch, drag back from your ball like a slingshot. Right mouse, the
right stick or two fingers look around; C, △ or the Map button show the whole hole from above.

- **Aiming** (`src/controls.ts`, `src/gamepad.ts`): a mouse pixel turns the aim 0.0045 radians
  (`MOUSE_TURN`); the keys turn it 1.4 radians a second (`KEY_TURN`); the stick up to 1.8
  (`PAD_TURN`), curved so small pushes aim finely, with a 0.15 deadzone. Only the stick's left and
  right count.
- **The power meter** (`meterAt` in `src/shared.ts`) goes from empty to full and back down every
  1.6 s (`METER_SECONDS`), over and over, while held. It starts the moment the button goes down,
  so a quick tap is a gentle putt.
- **The slingshot:** the aim is the opposite of the drag, as seen from the camera when the drag
  began; 170 pixels is full power (`SLING_FULL`), and under 14 pixels (`SLING_CANCEL`) is let go
  without putting. A second finger turns it into looking around.
- **The aim line:** a dotted line from your ball along the aim, longer the more power, shown
  while you can putt.
- **The camera:** behind your ball looking along the aim. Looking around orbits it; it eases back
  1.5 s after you stop. Once you're in, it follows the nearest ball still out there. The scores
  and the final card show the whole hole from above, turning slowly.
- **The help line** at the bottom says the controls for the last thing used (keyboard and mouse,
  controller or touch), during the flyover and before your first putt of the round.

## Graphics quality (`src/quality.ts`)

Low, Medium, High and Auto, the same way Bonk Royale does it (see its "Quality levels"). Gameplay
never changes with quality: the physics run on the server.

### The ladder

| Step | What it adds | Level |
|---|---|---|
| `sharp` | up to 1.75 pixels per screen pixel, not 1 | Medium |
| `shadows` | the sun casts shadows: 2048×2048 over 90 units round your ball (`SHADOW_SIZE`, `SHADOW_REACH` in `world.ts`) | Medium |
| `water` | animated water and lava: waves in the surface and a drifting ripple pattern, not flat colour | Medium |
| `clouds` | 18 clouds drifting round the sky | Medium |
| `grass` | grass detail on the greens: fine blades painted into the mown stripes | High |
| `sharpest` | up to 2 pixels per screen pixel | High |
| `bigTextures` | surfaces painted at 512 pixels, not 256 | High |
| `smooth` | edge smoothing: drawn into a 4-sample high-range picture with tone mapping, a gentle grade and a vignette (`src/finish.ts`) | High |
| `bloom` | glow: power-up boxes, lava, the jump pad, the bumpers' rings, the cup's flag and the volcano's crater glow. Needs `smooth`. | High |

- **Low** (a school Chromebook, a phone): 1 pixel per screen pixel, no edge smoothing, no
  shadows, flat water, no clouds, plain greens.
- **Medium:** the screen's own edge smoothing, 1.75 pixels, shadows, animated water and clouds.
- **High:** everything.

### Picking the level

The same rules and numbers as Bonk Royale's:

- **Auto** is the default. It starts at Low on Chromebooks, phone graphics chips, phones and
  tablets and 2-core devices, and High elsewhere (`startingLevel`).
- **Stepping down:** on Auto, 6 s after a hole is built (`SETTLE_MS`), each frame slower than
  1/38 s adds its length to a count and each faster one takes its away (`addSlowness`; frames over
  0.2 s, `HITCH`, don't count). At 3 s (`SLOW_FOR`), the step at the top of what's still on is
  switched off. `bigTextures` goes along with the step under it (`stepDown`). Below Low it draws
  0.75 as many pixels across each time, down to 0.6 per screen pixel.
- **Remembering it:** where Auto settled is saved in `localStorage` (`bonk-golf-settled`) when it
  steps down and when the round ends. After 3 calm rounds (`CALM_ROUNDS`) it tries one step higher.
- **The Quality button**, top left, steps through Auto, Low, Medium and High (by mouse, touch, or
  Share on a controller), saying where Auto stands, such as "Quality: Auto (Medium)". The device
  remembers the choice (`bonk-golf-quality`). Picking by hand starts there and stays.
- **Mid-hole:** shadows, water, clouds, edge smoothing, glow and the pixel count switch straight
  away. Grass detail, bigger textures and glow are built into the hole, so changing them builds
  the hole again on the spot (`buildCourse` in `client.ts`). The screen's own edge smoothing is
  chosen when the game starts (on unless it starts at Low).
- **The beta's frame counter** gets a line with the level, the rung and the pixels, such as
  "Auto (High) · step 9/9 · 2.00× px".

## Bots (`src/bot.ts`)

- **Aiming:** at the furthest point along the hole's path they can see clearly (`aimAlong`,
  `clearLine`: floor all the way, no rails, lava, bumpers, flippers or cliffs in between), never
  skipping a gate (the windmill's tunnel, the cannon, the loop, the jump pad).
- **Power:** by distance, worked out from the friction (`speedFor` in `physics.ts`), plus uphill
  or downhill, to stop at the point, to get through a gate fast enough, or to reach the cup at
  2.2 units a second (`CUP_ARRIVE`). If a shot would splash with nothing else on the hole, they
  try it softer. Then each bot's own error: 0.025–0.085 radians of aim and 4–14% of power.
- **Obstacles:** a bot is patient 40–90% of the time, and then times its shot so the ball reaches
  the windmill's tunnel while it's open, the cannon when it will fire at the green, or the crater
  while it's calm. It gives up waiting after up to 6 s (`MOST_WAIT`) and charges in.
- **Bonking:** 12% of the time (`BONK_CHANCE`) a bot goes for a bonk on a resting ball within 8
  units it can see, instead.
- **Finishing:** they think for 0.7–1.8 s and always putt in the end, so they finish or get
  picked up. A bot that never misses (`PERFECT`) holes every hole within par plus one; the tests
  check it.

## Sounds (`src/sounds.ts`)

All made in code with `@lobster/game-sdk/synth`, played from the server's events (each event is
kept for 1.5 s with a number, so every browser plays it once). Other players' sounds are quieter
the further away they are.

- The putter tap; a soft rumble while your ball rolls, louder and brighter the faster; a clack when
  balls bonk; a tap off the rails.
- A "plop" and a little fanfare for holing out, and a bigger fanfare with sparkle for a hole in
  one.
- A splash for water, a sizzle for lava and a falling whistle for the void.
- A cannon boom, the windmill's whoosh when it swats, bumper boings, the kraken's slam, a jump
  pad's spring, a "whee" for the loop, the volcano's rumble when it erupts, and a chime for a box.
- A crowd "ooh" when a ball stops just short of the cup.
- A tick for each of the last 5 seconds, a "go" when play starts, and a win or done tune.

## Test options (beta only)

In the manifest's `testOptions`, read by `testPicks` in `match.ts`:

- **Start at hole:** 1–9, to test a hole without playing the ones before it.
- **Holes:** all of them from there, or just that one.
- **Hole timer:** 75 s, or 20 s.
- **Power-ups:** normal (random), or always Big Ball, Sticky, Magnet or Ghost.

## Tuning

| File | Name | Value |
|---|---|---|
| `shared.ts` | `FLYOVER_SECONDS` / `PLAY_SECONDS` / `SHORT_PLAY_SECONDS` / `SCORES_SECONDS` / `DONE_SECONDS` | 4 / 75 / 20 / 4 / 8 |
| `shared.ts` | `ALL_IN_SECONDS` | 1.5 |
| `shared.ts` | `MAX_STROKES` / `PICKED_UP_SCORE` / `TIME_UP_PENALTY` / `FIRST_IN_BONUS` | 8 / 10 / 2 / 1 |
| `shared.ts` | `BALL_RADIUS` / `MAX_SPEED` / `METER_SECONDS` | 0.22 / 24 / 1.6 |
| `physics.ts` | `FRICTION` / `DRAG` | 3 a second² / 0.35 of the speed a second |
| `physics.ts` | `SLOPE_PULL` / `GRIP` / `STEEP_FRICTION` / `REST_SPEED` | 10 / 1.2 / 0.4 / 0.12 |
| `physics.ts` | `GRAVITY` / `LANDING_KEEP` | 18 / 0.5 |
| `physics.ts` | `WALL_BOUNCE` / `BALL_BOUNCE` / `WALL_HEIGHT` / `STEP_UP` | 0.75 / 0.92 / 0.5 / 0.6 |
| `physics.ts` | `CUP_RADIUS` / `CUP_SPEED` | 0.42 / 7 |
| `physics.ts` | `SWAT` / `SLAM_UP` / `SLAM_OUT` / `ERUPT_UP` / `ERUPT_OUT` | 9 / 7 / 5 / 10 / 6 |
| `physics.ts` | `MAGNET_PULL` / `MAGNET_RANGE` | 6 / 6 |
| `physics.ts` | `STEP` | 0.01 s: 5 physics steps a tick |
| `obstacles.ts` | `WINDMILL_SHUT` / `BLADES` | 0.35 / 4 |
| `obstacles.ts` | `KRAKEN_SLAM` / `KRAKEN_LIES` / `KRAKEN_GONE` | 1.6 / 2.4 / 3.0 s into each slam |
| `obstacles.ts` | `CANNON_HOLD` / `MUZZLE` / `MUZZLE_HEIGHT` | 0.6 s / 1 / 0.6 |
| `match.ts` | `SPLASH_SECONDS` / `MAX_ROLL` / `TEE_GAP` | 1.2 / 15 / 0.8 |
| `match.ts` | `BOX_BACK` / `BOX_REACH` / `OOH_REACH` / `BONK_COUNTS` | 8 s / 0.8 / 1.2 / 2 |
| `holes.ts` | each hole's movers, pads, hazards and boxes | see "The course" |
| `bot.ts` | `THINK` / `MOST_WAIT` / `CUP_ARRIVE` / `GATE_MARGIN` | 0.7–1.8 s / 6 s / 2.2 / 1.5 |
| `bot.ts` | `BONK_CHANCE` / `BONK_REACH` | 0.12 / 8 |
| `controls.ts` | `MOUSE_TURN` / `KEY_TURN` / `SLING_FULL` / `SLING_CANCEL` | 0.0045 / 1.4 / 170 px / 14 px |
| `gamepad.ts` | `DEADZONE` / `TRIGGER` / `PAD_TURN` | 0.15 / 0.3 / 1.8 |
| `client.ts` | `JOG_SPEED` / `JOG_REACH` / `STANCE` / `REACT_SECONDS` | 6 / 14 / 0.75 / 2.4 |
| `client.ts` | `DELAY_MS` / `AIM_EVERY_MS` / `PREDICT_MS` | 100 / 120 / 1200 |
| `course.ts` | `GLOW` | lava 3.5 × as bright as white with the glow on (boxes 0.7 of that, the jump pad 0.6) |
| `quality.ts` | `LEVELS` | Low 0 steps / Medium 4 / High all 9 |
| `quality.ts` | `SLOW_FRAME` / `SLOW_FOR` / `HITCH` / `SETTLE_MS` / `CALM_ROUNDS` | 1/38 s / 3 s / 0.2 s / 6000 ms / 3 |
| `finish.ts` | `EDGE_SAMPLES` / `BLOOM_THRESHOLD` / `BLOOM_STRENGTH` / `BLOOM_RADIUS` | 4 / 2.2 / 0.55 / 0.45 |

## How it's built

### Server

- `server.ts` runs the match with `Pace` from `@lobster/game-sdk/pace` at 50 ms ticks
  (`TICK_MS`), stamping each state with when its tick was due (`at`), and sends every tick. Bots
  think before each tick.
- `match.ts` holds the round: the phases, strokes, splashes, pick-ups, the timer, the first-in
  bonus, boxes, cards and awards. Each tick runs the physics in 5 steps of 10 ms (`STEP`), each
  ball then every pair of balls, so fast balls don't pass through rails.
- `physics.ts` is the ball physics: friction and drag relative to the floor (so belts and the
  turntable carry balls), the pull of slopes, flying and landing, rails (segments), steps too high
  to roll up, the cup, hazards, and every moving obstacle, which pushes balls by its own speed at
  the point they touch. It also has the bots' helpers (`speedFor`, `rollTime`, `simulate`).
- `obstacles.ts` says where every moving thing is at a given hole time: the windmill's blades,
  the kraken's arm, the cannon's aim, flippers, crabs, the turntable, the seesaw, lava streams and
  the crater. The kraken's spots are picked by an integer hash of the slam's number, so they're
  the same on every computer.
- The state sent to browsers (`State` in `shared.ts`) has each ball (position, speed, mode,
  strokes, power-ups, aim and charging, cards and award counts), the hole's time `t`, the boxes
  and the recent events.

### Browser

- `client.ts` keeps the recent states by their `at` and draws everything 100 ms in the past
  (`DELAY_MS`), gliding between states, and the moving obstacles at the same moment's hole time,
  so balls and obstacles always line up.
- **Your own putt leaves at once:** the browser rolls your ball itself with the same physics until
  the server's states show the shot (at most 1.2 s, `PREDICT_MS`), then glides from where it drew
  it to where the server says.
- `course.ts` builds each hole from its data in three.js: pads whose tops follow their slopes,
  rails in pieces that follow the floor, water and lava, the cup and flag, the boxes, scenery (palm
  trees on sandy islands, or rocks and a volcano), and each moving obstacle, posed from
  `obstacles.ts` every frame. The seesaw green and everything on it turn as one group.
- `world.ts` is the sky, the sun (with shadows) and the clouds; `models.ts` the people, balls,
  flags, crabs, palms and boxes; `finish.ts` the High edge smoothing and glow; `sounds.ts` the
  sounds; `controls.ts` and `gamepad.ts` the input; `style.css` the HUD.
- The HUD: the Quality and Map buttons top left, the hole's number, name and par with the clock
  top middle, everyone's strokes on this hole and total top right (a ✓ when in, a ✗ when picked
  up, a crown for the leader), the power meter on the right while charging, what power-up you're
  holding, toasts for what just happened, the help line at the bottom, and the score card between
  holes and at the end.

## Known issues

- The person stands to the same side of every ball; there are no left-handed golfers yet.
- The loop-de-loop is drawn with the ball going round it, but on the server the ball simply waits
  at the entrance for the time it takes, then comes out. Another ball can't bonk it mid-loop.
- Balls in a cannon or a loop are out of play for bonks until they come out.
- There's one course of 9 holes; there's no way to pick another course yet.
- No accessibility option for the power meter, such as a slower meter.
