# Bonk Billiards

Pool turned into a brawl. Each player **is** a ball, their own coloured ball on a big pool table.
There's no cue ball and no turns: **everyone shoots their own ball whenever it's ready**, trying to
smash other players' balls into the pockets while keeping out of them. Knock someone in and you
score; get knocked in and you lose a point and respawn. Most points when the clock runs out wins.

It's an original game, in the "Bonk" family by name and tone (Bonk Royale, Bonk Golf), not a copy
of any existing pool game. 1 to 8 people, with bots if the host adds them (Easy, Normal or Hard:
see "Bots"). In the game browser
it's tagged Sports and Party, with a 🎱 (`src/manifest.ts`). It came from issue #292. Its version
is in `package.json`, read by `src/manifest.ts`.

## Players

- **Your ball** is your lobby colour with your number (your place in the lobby, 1 to 8) in white
  circles on two sides, like a pool ball: players 1–4 are solid, 5–8 are white with a wide band of
  their colour, like stripes (`paintBall` in `src/models.ts`). The number turns as it rolls.
- **Names:** each ball has a label with the player's name in a pill of their colour floating above
  it (`createLabel`), always the same size on screen.
- **Your own ball** has a soft, gently throbbing glow on the felt under it, so you can find it at a
  glance, and your countdown is drawn a little bigger and brighter than others'.
- **Winners:** most points at the end. Ties go to whoever was pocketed least; still tied, they
  share the win (`winnersOf` in `src/match.ts`, sent as `GameResult.winnerIds`).

## A round

| Phase | How long | What happens |
|---|---|---|
| `ready` | 3 s (`READY_SECONDS`) | The balls start in a loose ring in the middle of the table (2.4 across the middle, `RACK_RADIUS`, each a little off). "Rack 'em…", then "2…", "1…" with ticks. Nobody can shoot yet. |
| `play` | 2 minutes (`PLAY_SECONDS`) | "Break!", and everyone shoots at once. The clock ticks through the last 10 s (`TICK_SECONDS`) and turns red. |
| `done` | 7 s (`DONE_SECONDS`) | A buzzer, the final scores (points, knock-ins, times pocketed), the winner and the awards. Then back to the lobby. |

**Awards** (`awardsFor` in `src/match.ts`), each left out if nobody earned it; ties share:

- **🎯 Sharpshooter:** most knock-ins.
- **🛡️ Survivor:** pocketed fewest times (only with 2 or more players).
- **🌀 Trick Shot:** most knock-ins off two or more cushions.
- **🙈 Own Goal:** most own goals.

## Rules

### Shooting

- **When you can shoot** (`canShoot`): during `play`, with your ball on the table, at least 1.5 s
  (`COOLDOWN`) after your last shot, and with your ball nearly stopped: slower than 0.6 units a
  second (`SHOOT_SPEED`). Other balls keep moving while you aim.
- **A shot's speed** is the power (0 to 1) times 18 units a second (`MAX_SPEED`). Under 0.3 units a
  second is ignored.
- **A shot that arrives a moment early** (`shoot` in `src/match.ts`): if your ball is nearly ready
  when the server gets it (`nearlyReady`: the cooldown within 0.15 s of over, `READY_MARGIN`, and
  slower than 1.5× `SHOOT_SPEED`, `READY_SPEED_MARGIN`), the server holds it and takes it on the
  first tick your ball is ready, along the aim and at the power it was sent with. A held shot
  whose ball still isn't ready after 1 s (`HOLD_SHOT_MOST`) is dropped. It's dropped too if the
  ball's pocketed or the round ends.
- **A shot that can't be taken** (not nearly ready, or dropped after waiting) sends a `missed`
  event; that player's browser says "Missed: your ball wasn't ready" and glides its ball back to
  where the server has it.
- **The countdown, on every ball:** the server sends each ball's ready time (`readyAt`, on the
  match clock `t`), and every browser draws it from that, so all screens agree.
  - **Counting down:** a ring round the ball, in its colour, drains as the cooldown runs out, with
    the seconds left on top of the ball facing the camera, rounded up to the half second: 1.5,
    1.0, 0.5 (`countdownText` in `src/shared.ts`).
  - **Waiting to stop:** cooldown over but still rolling too fast, the ring is whole and grey.
  - **Ready:** the ring and the countdown go, and the ball gives a quick bright pulse in its colour
    (0.45 s, `PULSE_SECONDS`). Your own ball also blips.
  - **Your own** ring is a little bigger and brighter, and your countdown 1.35× the size
    (`MINE_BIGGER`).

### Scoring

- **Knock-ins:** knock another ball into a pocket for **+1**. The credit goes to whoever last hit
  that ball, directly or through a chain, within the last 4 s (`CREDIT_SECONDS`). If nobody hit it
  in that time, nobody scores.
  - **How credit passes on** (`physics` in `src/match.ts`): every ball remembers who's responsible
    for its last hit, and when. Shooting makes you responsible for your own ball. When two balls
    hit, the faster one is the striker: the struck ball's credit becomes the striker's credit, if
    that's still within 4 s, or else the striker's owner. So if you hit Sam, and Sam hits Jo into
    a pocket, Jo's knock-in is yours.
- **Getting pocketed** costs **−1**, whoever did it. Scores can go below 0.
- **Own goals:** a ball pocketed with nobody else's recent credit (its own shot, or nobody's hit
  within 4 s) is an own goal: −1, and nobody scores. A sad trombone plays.
- **Trick shots:** a knock-in whose chain went off 2 or more cushions (`TRICK_CUSHIONS`): the
  cushions the striking ball bounced off since its shot or hit, plus the knocked ball's own.

### Respawns

- **Back after 2 s** (`RESPAWN_SECONDS`), at a free spot in the "head string" quarter of the table
  (x below -5), as far as it can from other balls (at least 1.6, `RESPAWN_CLEAR`, wherever there's
  room) and well clear of the pockets, with a little chance in it (`respawnSpot`). A cheerful pop.
- **Ghostly for 1.5 s** (`GHOST_SECONDS`): see-through and flickering, it can't hit or be hit, so
  you can't be farmed. Cushions and pockets still count. You can shoot again once it's solid
  (its ready time is set to the end of the ghost time, so the countdown shows).
- **A power-up you were holding** stays held.

### Power-ups

A power-up token (a glowing ring with a picture over it) appears on the felt every 10 s
(`POWER_EVERY`, the first 6 s into play, `FIRST_POWER`) while there are fewer than 2
(`MOST_POWERS`), at a random spot away from balls, other tokens and the cushions. Roll over one
(middle within 0.8, `POWER_REACH`) with nothing held, and it's yours for your **next** shot. The
HUD says what you hold. It lasts that shot, until the ball is nearly stopped again.

- **🪨 Heavy:** your ball weighs twice as much (`HEAVY_MASS`), so it bulldozes others and is barely
  moved itself.
- **🏀 Bouncy:** extra-springy cushions: your ball keeps 105% of its speed off them
  (`BOUNCY_BOUNCE`), not 80%.
- **🧲 Magnet:** for 1.5 s after the shot (`MAGNET_SECONDS`), every other solid ball within 5
  (`MAGNET_RANGE`) is pulled towards yours at 9 units a second² (`MAGNET_PULL`).

### Sudden Pockets

For the last 30 s (`SUDDEN_SECONDS`), every pocket's mouth and its gap in the cushions grow 25%
(`SUDDEN_SCALE`). "Sudden Pockets!" throbs under the clock, with an alarm and a toast.

## The table (`src/physics.ts`)

2D on the felt: x runs along the table, z across it, the middle is 0, 0. The felt inside the
cushions is 20 by 10 (`TABLE_W`, `TABLE_H`), the balls 0.4 in radius (`BALL_RADIUS`).

- **Rolling:** each second a ball loses 2.2 units a second (`FRICTION`) and 25% of its speed
  (`DRAG`); under 0.05 (`REST_SPEED`) it stops. A full-power shot rolls about 33 units on open
  felt (`rollDistance`).
- **Balls hit** elastically by weight (1, or 2 when Heavy), keeping 95% of their closing speed
  (`BALL_BOUNCE`). A head-on hit passes the speed across; a glancing one sends the struck ball
  along the line between their middles and the striker off at nearly a right angle.
- **Cushions** turn round the speed into them, keeping 80% (`CUSHION_BOUNCE`). The cushions have
  gaps at the pockets: 1.3 along each rail from a corner (`CORNER_GAP`) and 0.9 either side of the
  middle pockets (`SIDE_GAP`). The cushions' ends (the noses) are points balls bounce off too, and
  the backs of the pockets, 0.3 past the cushions, stop anything from leaving the table.
- **Six pockets** (`pockets`): four corners and two in the middle of the long rails. A ball whose
  middle comes within 0.9 of a corner pocket's middle (`CORNER_POCKET`) or 0.8 of a side one
  (`SIDE_POCKET`) drops, unless it's faster than 9 (`RATTLE_SPEED`) and not heading straight in
  (less than 0.9, the cosine, `STRAIGHT_IN`): then it rattles out off the jaws, keeping 45%
  (`JAW_KEEP`).
- **Nothing tunnels:** the physics is stepped every 5 ms (`STEP`, 10 steps a 50 ms tick), so even
  a ball at the top speed of 30 (`TOP_SPEED`) moves 0.15 a step, well under a ball's width, and
  cushions are checked every step.
- **A step** (`step`): the magnets pull, then each ball moves (friction, cushions, noses,
  pockets), then every pair of balls is checked.

## Controls

See the Bonk Billiards section of `docs/CONTROLS.md` for the table. In short: aim with the mouse
(pointing at the felt), A/D or the arrows (Shift for fine), or the left stick; hold Space, the left
mouse button, ✕ or R2 to fill the power meter (hold longer to hit harder) and let go to shoot;
Escape, a right click or ○ cancels it; on touch, drag back like a slingshot. C, △ or the Camera
button switches the camera.

- **Aiming** (`src/controls.ts`, `src/gamepad.ts`):
  - **Whole-table camera:** your aim points at the spot on the felt under the mouse (when it
    moves), or the way the left stick is pushed as seen on screen (needs a push of 0.5,
    `POINT_PUSH`, so letting go doesn't swing it).
  - **Behind your ball:** a mouse pixel turns the aim 0.0045 radians (`MOUSE_TURN`); the stick up to
    1.8 radians a second (`PAD_TURN`), curved so small pushes aim finely, with a 0.15 deadzone.
  - **Keys** turn it 1.6 radians a second (`KEY_TURN`), a fifth of that with Shift (`FINE`).
- **The power meter** (`meterAt` in `src/shared.ts`) fills from empty to full at a steady speed in
  1.2 s (`METER_FILL`) while held, then **stays full** for as long as you hold: hold longer to hit
  harder, never weaker. `holdFor` is how long a power takes to reach (power × 1.2 s).
- **You shoot at what you saw** (`Meter` in `src/aim.ts`): letting go shoots with the power drawn
  on the last frame (`draw`), not a fresh reading after it, so a slow frame rate or a controller
  read once a frame doesn't add power you never saw.
- **R2 lets go quickly** (`TriggerWatch` in `src/gamepad.ts`): it counts as let go as soon as it has
  come up 0.25 (`RELEASE_DROP`) from the deepest it went this press, or is under 0.3 (`TRIGGER`),
  whichever comes first. To count as pressed again it must go 0.25 deeper than the shallowest it
  got since (and past 0.3), so a release that stops part way up doesn't start a new charge.
- **Charging early:** you can start holding during the cooldown and while your ball is still
  rolling. The meter fills from the moment you press, dimmed while your ball isn't ready.
- **Letting go early queues the shot:** let go before your ball is ready and the shot waits, at the
  power shown, and goes **the moment your ball is ready**, along your aim as it is then (you can
  keep aiming). While it waits, the meter stays up with a green edge and your ball's countdown has
  a tick: "1.0 ✓", or just "✓" while it's waiting to stop.
  - **Cancel it** (or a charge you're holding) with Escape, a right click or ○ (B): "Shot
    cancelled". Pressing the shot button again drops it and starts a new charge.
  - It's dropped if your ball is pocketed or the round ends.
- **Aim assist** (`assistAim` in `src/aim.ts`): when the guide line just misses another ball (by up
  to 0.3, `ASSIST_MISS`) or only grazes it (up to 0.4 inside touching, `ASSIST_GRAZE`), the shot
  is turned a little towards a cleaner hit: the ball's middle is brought up to 0.2 nearer the line
  (`ASSIST_PULL`), most at just touching and fading to nothing either side, so it never jumps. Only
  the first such ball within 14 (`ASSIST_REACH`) counts. A fuller hit or a clear miss isn't touched.
  The guide line, the shot and what others see all use the nudged aim. Not on the touch slingshot,
  which shoots just where it's drawn.
- **The slingshot:** drag from anywhere; the aim is from where your finger is now back through
  where it started, both measured on the felt. No timing: the drag's length is the power. Full
  power is 170 pixels (`SLING_FULL`), or 38% of the screen's shorter side if that's less
  (`SLING_SHARE`, `slingFull`), so it's an easy reach for a small hand on a phone (about 140
  pixels on a phone on its side). Under 14 pixels (`SLING_CANCEL`) is let go without shooting. A
  second finger cancels it.
- **The guide line:** dots from your ball along the aim to the first ball or cushion it meets (at
  most 14, `GUIDE_REACH`), a ring where your ball would touch, and a short yellow preview: where
  the ball you'd hit goes and where yours glances off, or your bounce off the cushion. It's longer
  the more power. Bright when you can shoot, faint while you wait. It ignores pocket gaps.
- **The power preview:** while you hold the meter (or draw the slingshot), if your ball would stop
  before the first ball or cushion at that power (`rollDistance`), the guide line ends where it
  would stop, with a yellow ring there, so you can see you're not hitting hard enough before you
  let go.
- **The camera:** by default the whole table from above at an angle (on a tall screen, from the
  end, so the table runs up the screen). Switched, it's close behind your ball looking along your
  aim (while your ball is on the table).
- **The help line** at the bottom says the controls for the last thing used (keyboard and mouse,
  controller or touch) until your first shot.

## Graphics (`src/hall.ts`, `src/models.ts`)

A cosy pool hall in three.js: a big green felt table with wooden rails and pearl sights, brass rims
round the pockets, a long green glass lamp on chains over the table casting a warm pool of light
(a spotlight, plus a dim fill), and a dim room round it with a few framed pictures in the gloom.

- **The lamp** hangs high (11.5, `LAMP_HEIGHT`) and is hidden while the camera is above it, so it
  never covers the table.
- **Balls** are glossy, with their stripe or number turning as they roll.
- **Effects:** a puff of chalk dust on hits of 5 units a second or harder (`DUST_SPEED`); a pocketed
  ball sinks into the pocket over 0.35 s (`DROP_SECONDS`) with a dark puff; a white puff on a
  respawn; power-up tokens bob and spin.
- **The pockets grow** in Sudden Pockets: the mouths, rims and cushion gaps are built again at the
  bigger size.

## Graphics quality (`src/quality.ts`)

Low, Medium, High and Auto, the same way Bonk Royale and Bonk Golf do it (see Bonk Royale's
"Quality levels"). Gameplay never changes with quality: the physics runs on the server.

### The ladder

| Step | What it adds | Level |
|---|---|---|
| `sharp` | up to 1.75 pixels per screen pixel, not 1 | Medium |
| `shadows` | the lamp casts shadows (2048×2048, `SHADOW_SIZE` in `hall.ts`) | Medium |
| `felt` | felt texture detail: a fine woven nap, smudges of chalk and darker edges, not flat green | Medium |
| `reflections` | reflections on the balls: the room's lights mirrored in them (an environment map) | Medium |
| `sharpest` | up to 2 pixels per screen pixel | High |
| `bigTextures` | the felt at 1024 pixels, not 512, and the balls at 512, not 256 | High |
| `smooth` | edge smoothing: drawn into a 4-sample high-range picture with tone mapping, a gentle grade and a vignette (`src/finish.ts`) | High |
| `bloom` | glow: the lamp's bulbs (drawn 6× white, `BULB_GLOW`) and the power-ups. Needs `smooth`. | High |

- **Low** (a school Chromebook, a phone): 1 pixel per screen pixel, no edge smoothing, no
  shadows, flat felt, no reflections, small textures.
- **Medium:** the screen's own edge smoothing, 1.75 pixels, shadows, felt detail and reflections.
- **High:** everything.

### Picking the level

The same rules and numbers as Bonk Golf's:

- **Auto** is the default. It starts at Low on Chromebooks, phone graphics chips, phones and
  tablets and 2-core devices, and High elsewhere (`startingLevel`).
- **Stepping down:** on Auto, 6 s after the game starts or the quality changes (`SETTLE_MS`), each
  frame slower than 1/38 s adds its length to a count and each faster one takes its away
  (`addSlowness`; frames over 0.2 s, `HITCH`, don't count). At 3 s (`SLOW_FOR`), the step at the
  top of what's still on is switched off (`stepDown`), and it waits 2 s before counting again.
  Below Low it draws 0.75 as many pixels across each time, down to 0.6 per screen pixel.
- **Remembering it:** where Auto settled is saved in `localStorage` (`bonk-billiards-settled`) when
  it steps down and when the round ends. After 3 calm rounds (`CALM_ROUNDS`) it tries one step
  higher.
- **The Quality button**, top left, steps through Auto, Low, Medium and High (by mouse, touch, or
  Share on a controller), saying where Auto stands, such as "Quality: Auto (Medium)". The device
  remembers the choice (`bonk-billiards-quality`). Picking by hand starts there and stays.
- **Every step switches straight away**, textures included (they're painted again). The screen's
  own edge smoothing is chosen when the game starts (on unless it starts at Low).
- **The beta's frame counter** gets a line with the level, the rung and the pixels, such as
  "Auto (High) · step 8/8 · 2.00× px".

## Bots (`src/bot.ts`)

- **Picking a shot:** each time their ball is ready, they look at every other solid ball and every
  pocket: where their ball must touch the target to send it at the pocket (the "ghost ball"), the
  cut angle (at most 1.2 radians, `WORST_CUT`), and whether anything's in the way. They score each
  by how straight and short it is, and pick a power from the friction (`speedFor`) to get the
  target there with a third to spare (`PUSH`).
- **Trying it first:** the best 5 (`TRY`) are run on a copy of the table for 2.5 s (`LOOK_AHEAD`,
  in 10 ms steps, `LOOK_STEP`). A shot that pockets their own ball is never taken; the first that
  pockets the target is.
- **A person's clock:** once their ball is ready, a bot takes a while to react and aim (its think
  time), then holds the power meter for as long as a person would need to reach its power
  (`holdFor`: power × 1.2 s), showing it charging to everyone, before it shoots. Knocked so
  it isn't ready any more, it lets go and starts over. So a bot never shoots sooner after becoming
  ready than its think time plus that charge time (tested).
- **Difficulty:** the host's **Bots** option in the details panel (`options` in the manifest, read
  by `levelOf` in `src/bot.ts` from `ctx.options.bots`): Easy (the default), Normal or Hard. Each bot
  picks its own numbers from its level's ranges (`LEVELS`):

  | Level | Aim off by (radians) | Power off by | Think: aggressive / the rest | Waits for a better shot |
  |---|---|---|---|---|
  | Easy | 0.05–0.1 | 12–22% | 1.4–2 s / 1.6–2.4 s | up to 0–1 s more |
  | Normal | 0.012–0.057 | 5–15% | 0.8–1.3 s / 1–2 s | up to 0.5–2 s more |
  | Hard | 0.004–0.015 | 2–6% | 0.5–0.8 s / 0.6–1 s | up to 0.5–1.5 s more |

  Half are aggressive and take the best shot there is once they've thought; the rest wait for a
  shot that pockets someone, thinking again every 0.35 s (`RETHINK`), before taking what there is.
  In a test match, Easy bots shoot about 2.7 s after their ball is ready on average, Normal 2.1 s
  and Hard 1.5 s; a person who aims during the cooldown and holds the meter early can shoot well
  inside that.
- **Never stuck:** with no good shot, they take a safe one anyway, or nudge gently towards the
  middle of the table, away from the pockets, tried out first to be safe. The tests run a whole
  match of 8 bots and check nobody sits ready for 5 s without shooting.

## Sounds (`src/sounds.ts`)

All made in code with `@lobster/game-sdk/synth`, played from the server's events (each is kept
1.5 s with a number, so every browser plays it once). Others' sounds are quieter the further away.

- A soft knock for each shot; the clack of balls hitting, louder the harder; a dull thud off a
  cushion, louder the harder; a double tap when a ball rattles in the jaws.
- The rumble and drop into a pocket.
- A cheerful pop when a ball respawns, and a tiny blip when your own ball is ready again.
- A little cheer for a knock-in, and a sad trombone for an own goal.
- A chime for a power-up, an alarm for Sudden Pockets, a bright "break" when play starts.
- Ticks through the countdown to the break and the last 10 s, and a final buzzer.

## Test options (beta only)

In the manifest's `testOptions`, read by `testPicks` in `match.ts`:

- **Match length:** 2 minutes, or 30 s (`SHORT_PLAY_SECONDS`).
- **Power-ups:** normal (random), off, or always Heavy, Bouncy or Magnet.
- **Sudden Pockets:** normal (the last 30 s), or on from the start.

## Tuning

| File | Name | Value |
|---|---|---|
| `shared.ts` | `READY_SECONDS` / `PLAY_SECONDS` / `SHORT_PLAY_SECONDS` / `DONE_SECONDS` | 3 / 120 / 30 / 7 |
| `shared.ts` | `SUDDEN_SECONDS` / `TICK_SECONDS` | 30 / 10 |
| `shared.ts` | `COOLDOWN` / `SHOOT_SPEED` / `MAX_SPEED` / `METER_FILL` | 1.5 s / 0.6 / 18 / 1.2 s |
| `shared.ts` | `READY_MARGIN` / `READY_SPEED_MARGIN` / `HOLD_SHOT_MOST` | 0.15 s / 1.5× `SHOOT_SPEED` / 1 s |
| `shared.ts` | `CREDIT_SECONDS` / `RESPAWN_SECONDS` / `GHOST_SECONDS` / `TRICK_CUSHIONS` | 4 / 2 / 1.5 / 2 |
| `physics.ts` | `TABLE_W` / `TABLE_H` / `BALL_RADIUS` | 20 / 10 / 0.4 |
| `physics.ts` | `FRICTION` / `DRAG` / `REST_SPEED` | 2.2 a second² / 0.25 of the speed a second / 0.05 |
| `physics.ts` | `CUSHION_BOUNCE` / `BOUNCY_BOUNCE` / `BALL_BOUNCE` / `HEAVY_MASS` / `TOP_SPEED` | 0.8 / 1.05 / 0.95 / 2 / 30 |
| `physics.ts` | `CORNER_POCKET` / `SIDE_POCKET` / `CORNER_GAP` / `SIDE_GAP` | 0.9 / 0.8 / 1.3 / 0.9 |
| `physics.ts` | `RATTLE_SPEED` / `STRAIGHT_IN` / `JAW_KEEP` / `SUDDEN_SCALE` | 9 / 0.9 / 0.45 / 1.25 |
| `physics.ts` | `MAGNET_SECONDS` / `MAGNET_RANGE` / `MAGNET_PULL` | 1.5 s / 5 / 9 |
| `physics.ts` | `STEP` | 0.005 s: 10 physics steps a tick |
| `match.ts` | `RACK_RADIUS` / `RESPAWN_CLEAR` / `CLACK_SPEED` | 2.4 / 1.6 / 0.4 |
| `match.ts` | `POWER_EVERY` / `FIRST_POWER` / `MOST_POWERS` / `POWER_REACH` | 10 s / 6 s / 2 / 0.8 |
| `bot.ts` | `WORST_CUT` / `TRY` / `LOOK_AHEAD` / `LOOK_STEP` / `RETHINK` / `PUSH` | 1.2 / 5 / 2.5 s / 0.01 s / 0.35 s / 1.35 |
| `bot.ts` | `LEVELS` | Easy / Normal / Hard: see "Bots" |
| `aim.ts` | `ASSIST_MISS` / `ASSIST_GRAZE` / `ASSIST_PULL` / `ASSIST_REACH` | 0.3 / 0.4 / 0.2 / 14 |
| `own.ts` | `DELAY_MS` / `PREDICT_MS` / `CATCH_UP` / `SLACK_FADE` | 100 / 1500 / 0.35 / 6 a second |
| `controls.ts` | `MOUSE_TURN` / `KEY_TURN` / `FINE` / `SLING_FULL` / `SLING_SHARE` / `SLING_CANCEL` | 0.0045 / 1.6 / 0.2 / 170 px / 0.38 / 14 px |
| `gamepad.ts` | `DEADZONE` / `POINT_PUSH` / `TRIGGER` / `RELEASE_DROP` / `PAD_TURN` | 0.15 / 0.5 / 0.3 / 0.25 / 1.8 |
| `client.ts` | `AIM_EVERY_MS` | 120 |
| `client.ts` | `GUIDE_REACH` / `PREVIEW_REACH` / `DUST_SPEED` / `PULSE_SECONDS` / `DROP_SECONDS` / `MINE_BIGGER` | 14 / 2.6 / 5 / 0.45 s / 0.35 s / 1.35 |
| `hall.ts` | `LAMP_HEIGHT` / `SHADOW_SIZE` / `BULB_GLOW` | 11.5 / 2048 / 6 |
| `quality.ts` | `LEVELS` | Low 0 steps / Medium 4 / High all 8 |
| `quality.ts` | `SLOW_FRAME` / `SLOW_FOR` / `HITCH` / `SETTLE_MS` / `CALM_ROUNDS` | 1/38 s / 3 s / 0.2 s / 6000 ms / 3 |
| `finish.ts` | `EDGE_SAMPLES` / `BLOOM_THRESHOLD` / `BLOOM_STRENGTH` / `BLOOM_RADIUS` / `VIGNETTE` | 4 / 2.2 / 0.55 / 0.45 / 0.35 |

## How it's built

### Server

- `server.ts` runs the match with `Pace` from `@lobster/game-sdk/pace` at 50 ms ticks
  (`TICK_MS`), stamping each state with when its tick was due (`at`), and sends every tick. Bots
  think before each tick, at the level the host picked (`ctx.options.bots`).
- `match.ts` holds the round: the phases, shooting and cooldowns (holding shots that arrive a
  moment early), credit and scoring, respawns and
  ghosts, power-ups, Sudden Pockets and the awards. Each tick runs the physics in 10 steps of 5 ms,
  each at its own moment, so credit times are exact.
- `physics.ts` is the table: rolling, cushions with their gaps and noses, pockets and rattles,
  ball-to-ball hits by weight, and magnets. Bots and the browser use it too.
- The state sent to browsers (`State` in `shared.ts`) has each ball (position, speed, on the table
  or down and for how long, ghost, ready time and whether it's ready, shots and when the last was
  taken, points and award
  counts, power-ups, aim and charging), the match clock `t`, the power-ups on the felt, whether
  it's Sudden Pockets, and the recent events.

### Browser

- `client.ts` keeps the recent states by their `at` and draws everything 100 ms in the past
  (`DELAY_MS`), gliding between states. Respawns aren't glided across. Countdowns are drawn from
  each ball's `readyAt` against the match clock at that same moment.
- **Your own shot leaves at once, and never jumps back** (`src/own.ts`, `OwnBall`):
  - **Straight away** the browser rolls the whole table itself with the same physics, from the
    newest state, your ball fired from where it's drawn.
  - **Once the newest state has the shot,** your ball carries on along the server's path, exactly
    as far along it as the browser had got: each ball's state says when its last shot was taken
    (`shotAt`, on the match clock), so the browser knows how long the server's ball has been
    rolling. Your ball is then drawn that much ahead of everyone else (`lead`), run on from the
    newest state with the physics where that's beyond it. Any gap from the hand-over fades away
    (6 a second, `SLACK_FADE`), however big; it's never dropped.
  - **It catches up** with everyone else gently: while ahead, its clock runs 35% slower
    (`CATCH_UP`), and jumps the rest of the way once it's stopped. Its clock only runs forwards,
    so it's never drawn going back along its path.
  - **Dropped into a pocket while ahead,** it sinks there and stays gone until the server's states
    catch up and bring it back.
  - **A shot the server never takes** (1.5 s, `PREDICT_MS`) glides back to where the server has it.
  - **Tested** (`test/own.test.ts`) with a real match and a pretend network: a fast shot into a
    cushion, a slow one and one straight into another ball, on a good connection, a laggy one
    (150 ms each way) and a laggy one whose states from the shot on arrive 300 ms late all at once.
    Every frame's drawn spot must be on the shot's path at or after the last one.
- `hall.ts` builds the room, the table, the lamp and the lights, and the pockets at their size;
  `models.ts` the balls, labels, rings, countdowns and power-up tokens; `own.ts` where your own ball
  is drawn after a shot; `aim.ts` the power meter and aim assist; `finish.ts` the High edge
  smoothing and glow; `sounds.ts` the sounds; `controls.ts` and `gamepad.ts` the input; `style.css`
  the HUD.
- The HUD: the Quality and Camera buttons top left, the clock top middle (red for the last 10 s,
  with "Sudden Pockets!" under it), everyone's points top right (a crown for the leader), the power
  meter on the right while charging, what power-up you're holding, toasts for what just happened,
  the help line at the bottom, the "Rack 'em… 2… 1… Break!" banner, and the final card.

## Known issues

- A shot let go early waits in the browser until the newest state says your ball is ready, so it
  goes about half a round trip after the server's ready moment, not on it. The server's ready
  margin is there for the opposite case: a shot the browser thought was fine that reaches the
  server a moment before it agrees.
- The power preview's stopping spot uses open-felt friction only: it ignores power-ups (Bouncy,
  Heavy) and anything that moves into the way.
- The guide line's preview is simple geometry: it doesn't know about pocket gaps, moving balls or
  your power-up, so it's a guide, not a promise.
- Your own ball's head start after a shot rolls the other balls from the newest state, but can't
  know what others shoot in the meantime; when that changes things, it glides to where the server
  has it. While it's drawn ahead (up to about a third of a second on a laggy connection), a ball it
  hits starts moving a moment after it touches, and your ball can look a little slow as it catches
  up.
- Bots don't charge the meter early during their cooldown the way a person can: they always react,
  aim and charge after their ball is ready, so a quick person can outpace them.
- The respawn spot can be near others when the head end is very crowded; the ghost time covers it.
- Countdowns and name labels on balls bunched together can overlap.
