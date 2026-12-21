# Bonk City Hide & Seek

Hide and seek in Bonk City. One seeker counts while everyone else runs and hides, and anyone
the seeker tags joins the hunt. Hiders still free when time runs out win.

It's a separate game in its own folder, made from a copy of [Bonk City](../bonk-city/DESIGN.md):
the same 3D city, people, motorcycles, traffic, controls and camera, with different rules.
(Games can't import from each other, so changes to the shared parts of Bonk City need making
here too.) 1 to 8 players, with bots. In the game browser it's tagged Action and Racing
(`src/manifest.ts`).

**Archived:** it's only on the beta site. The manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A game

| Phase | How long | What happens |
|---|---|---|
| `ready` | 12 s | One seeker, picked at random, is frozen and can't see anyone else. Everyone else runs and hides. |
| `play` | 150 s | The seekers hunt. The clock ticks through the last 5 seconds. |
| `done` | 7 s | Who won, then back to the lobby. |

- **Seekers** wear a red spinning arrow over their heads and a red chip at the top.
- **Tagging:** a seeker's bonk (a boxing glove, as in Bonk City) tags any hider it hits. The
  hider flies off, as in Bonk City, and joins the seekers when they get up. A seeker riding
  a motorcycle into a hider at speed tags them too.
- **Who wins:** hiders still free when the clock runs out win, and they win together. If every
  hider is tagged the round ends at once and all the seekers win.
- **Playing alone:** there's no seeker (no one to seek), so you just run around until the clock
  runs out, and win.
- **If the only seeker leaves,** a random other player becomes the seeker.

## What you can see

`Match.view(playerId)` decides it (`match.ts`):

- **During the countdown,** the seeker's state leaves out every other player, so the seeker
  can't watch where people run. The seeker's chips show 🙈 for them.
- **After that** everyone sees everyone, as in the 3D city. Hiding is behind buildings, so
  it's by sight, not by the state.
- **The little map** shows motorcycles, and everyone's dots except that seekers can't see
  hiders on it (that's the browser, `client.ts`, not the state).

## The city

Exactly as in Bonk City, except there are no coins, and nothing happens at the statue.

- **Streets:** a 6 × 6 grid, 50 units apart, with 14-unit roads, and 5 × 5 blocks of buildings
  with parks in three of them. Everyone starts around the gold statue in the middle park.
- **Motorcycles:** 14 are parked, 8 around the middle park and 6 further out. Hiders can ride
  during the countdown. One left lying around goes home after 20 seconds.
- **Traffic:** 20 cars keep to the right and never stop for people.

## Rules

### Getting around, and getting knocked over

As in Bonk City: walking 8.5 units a second, jumping, riding up to 25, and hopping on any
motorcycle within 3.2 units. A car hitting you, or a motorcycle ridden into you, sends you
flying, then dizzy for 1 second, then up inside a 2-second bubble that nothing can knock you
over or tag you through.

- **Cars don't tag.** A hider hit by a car is just knocked about, not caught.
- **Only seekers swing,** and only hiders get hit. Hiders and other seekers can't be tagged.
  The glove reaches 3 units (3.8 riding), hits anyone not behind you, and anyone within 1 unit.
- **Flying, dizzy, or in a bubble:** you can't be tagged.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

Same as Bonk City. Only seekers have anything to bonk with: hiders don't see the Bonk (Tag!)
button, and with easy controls their action key only hops on a motorcycle. Hiders can already
move and ride during the countdown; seekers can only look around.

### Normal

- **Keyboard:** arrow keys or WASD move, relative to the camera. E rides or hops off, F bonks,
  and Space jumps. Enter, the easy-controls action key, works here too: it rides
  or bonks, whichever makes sense.
- **Mouse:** drag to look around, and click to bonk.
- **Touch:** drag on the left half for a joystick that appears under your thumb, and drag
  anywhere else to look. Ride, Tag! (seekers only) and Jump buttons are on screen.
- **Camera:** it swings round behind you on its own, gently while walking and firmly while
  riding, unless you've just looked around.

### Game controller

Laid out like Bonk Royale's, so there's one layout to learn (`src/gamepad.ts`). It works with
PlayStation, Xbox and Switch Pro controllers in Chrome, read by the browser's "standard" layout.

- **Left stick** moves, relative to the camera, and the speed follows how far you push. On a
  motorcycle it steers, as the move keys do.
- **D-pad** moves at full speed, in eight directions.
- **Right stick** looks around, like dragging: up looks up, never inverted. Small pushes turn
  slowly, with a little speed-up toward the edge.
- **✕ (A)** jumps. **R2 (RT)** or **R1 (RB)** tags, for seekers; for hiders they do nothing.
  **□ (X)** rides a motorcycle or hops off. **△ (Y)** switches 1st and 3rd person.
- **Easy controls** aren't on the controller: they're a touch setting. With them on, the left
  stick turns you as the arrow keys do.
- **Once per press:** each button acts once when it goes down, however long it's held.
- **Deadzone:** 0.15 on both sticks, so a worn stick doesn't drift.
- **Joining inputs:** controller pushes add to the keys and the thumb joystick, capped at full
  speed. With more than one controller plugged in, any of them can drive and press, and their
  pushes add up the same way.
- **Phases:** the controller does what the keyboard does in each phase, no more.
- **Help text:** once a controller is used, the hints name its buttons, until a key is pressed.
- **Only on secure pages:** browsers only offer controllers on https or localhost. On a
  plain-http LAN address there are none, and the game carries on without them. While the tab is
  in the background the controller is ignored.

### Easy controls

These are for younger players on laptops, where dragging on a touchpad is hard. Switch them on
with the button in the bottom-left corner.

- **Turning:** left and right turn you and the camera together, so the camera is always behind
  you. Up walks straight ahead.
- **One action key, Enter:**
  - It hops on when a motorcycle is in reach, and bonks otherwise.
  - While riding, it bonks if anyone is close, and hops off only when nobody is. You're drawn
    slightly ahead of where the server thinks you are, so the two can disagree about who's in
    reach. Missing a bonk is better than landing in the street by mistake.
- **Buttons:** just one action button and Jump. Clicks don't bonk, because touchpads click by
  accident.

### 1st or 3rd person

- **Switching:** use the button in the bottom-left corner, or press V.
- **In first person** you see through your own eyes with a wider view, and your own body is
  hidden.
- **Looking up and down** is separate from the 3rd-person camera, with the same range both ways.
- **On a motorcycle** you look where it's going.
- **Tumbling and dizzy:** the camera goes back behind you for these.

Each device remembers both switches, in `localStorage`.

## Bots

Bots play both sides, built to be fun rather than mean:

- **Hiders** pick a street corner (a crossing, if they're riding) not too far away that's as far
  from the seekers as possible, and go there. They choose again every 3–6 seconds, or every 1.5 s
  if a seeker is within 18 units. They run during the countdown and hop on motorcycles now and then.
- **Seekers** chase the nearest free hider, re-aiming every 0.75 s. They wait the countdown out
  and then 1–3 seconds more before the first swing, rest 1–2.5 seconds between swings, and a
  walking one stops to look around for 0.5–1.5 seconds on 12 % of those re-aims.
- **Crossing roads:** a quarter of the time they don't look first.

## Sounds

`cues.ts` compares one state with the next to work out what happened. It covers:

- swings, and someone getting tagged (a low two-note sound for anyone, anywhere)
- getting knocked flying, including friends within 40 units
- landing, and hopping on and off
- the countdown, and the end (a happy tune if you won, a flatter one if not)

Some sounds come from elsewhere:

- **Jumps** play the moment you press the key.
- **The engine** follows your speed.
- **A car honks** if it's coming straight at you, at most once every 3 seconds.

## Tuning

| Where | Setting | Value |
|---|---|---|
| `match.ts` / `shared.ts` | `READY_SECONDS` / `GAME_SECONDS` | 12 / 150 s |
| `match.ts` | `DONE_SECONDS` | 7 s |
| `bot.ts` | `ROUND_START` | 12 s, must match `READY_SECONDS` |
| `match.ts` | `CARS` | 20 |
| `match.ts` | `DIZZY_SECONDS` / `SAFE_SECONDS` | 1 / 2 s |
| `match.ts` | `BONK_WAIT` | 0.6 s |
| `match.ts` | `RAM_SPEED` | 10 |
| `match.ts` | `BIKE_HOME_AFTER` | 20 s |
| `physics.ts` | `WALK_SPEED` / `BIKE_SPEED` | 8.5 / 25 |
| `physics.ts` | `JUMP` / `GRAVITY` | 9.5 / 24 |
| `shared.ts` | `MOUNT_REACH` / `BONK_REACH` | 3.2 / 3 |
| `bot.ts` | `FIRST_BONK` / `BONK_REST` / `HIDE_EVERY` | 1–3 s / 1–2.5 s / 3–6 s |
| `client.ts` | `EASY_TURN` | 2.2 radians a second (×1.3 when standing still) |
| `gamepad.ts` | `DEADZONE` / `TRIGGER` | 0.15 of a stick's travel / 0.3 of a trigger's |
| `gamepad.ts` | `PAD_TURN` / `PAD_TILT` | 3.2 / 1.8 radians a second at full push |
| `gamepad.ts` | `LOOK_CURVE` | 1.5 (right stick push raised to this power) |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The server passes each player's id to `view()`.
- **Ticks:** the server runs one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from
  the game SDK (`packages/game-sdk/src/pace.ts`). It checks every 10 ms and runs each tick
  when it's due, because `setInterval(50)` fires about every 62 ms on Windows and never
  catches up. After a long stall it skips ahead instead of racing through the missed ticks.
- **Updates:** each tick is sent to everyone, stamped with `at`, the time it was due.

### Controls

- **`controls.ts`** reads keys, mouse, touch and controllers into one stick and a list of
  presses. `poll(mayBonk)` reads the controllers once a frame; R2 and R1 only tag for seekers.
- **Shared with Bonk City:** Bonk City has the same `controls.ts` and `gamepad.ts`. Games can't
  import from each other, so copy any change to them across.
- **`gamepad.ts`** turns controllers into plain numbers (moves, looks and new presses), so the
  tests (`test/gamepad.test.ts`) run it without a browser. `controls.ts` polls it once a frame.

### Your own player

- **Prediction:** your own player moves at once in your browser (`self.ts`), before the
  server hears about it.
- **Corrections:** the server's answer is compared with where you were back then, and any
  difference is blended in gently (`slack` in `client.ts`).

### Everything else

- **Spacing updates:** the browser spaces updates by their `at` stamps, not by when they
  arrive. Arrivals bunch up on slow laptops, which used to make cars judder.
- **Other players** are drawn 100 ms in the past, gliding between updates. If one is late,
  they keep going in a straight line for up to one tick, but not across a sudden jump like
  hopping on or getting launched.
- **Cars** are drawn in the present, where you see yourself, so they can't hit you early.
  That means guessing ahead by up to 300 ms. Turning is only guessed half a tick ahead, so
  cars don't swing past straight at the end of a turn.

### Drawing

- **The city** is a handful of merged meshes (`world.ts`).
- **Each car** is welded into a single mesh (`models.ts`), so 20 cars are 20 draws, not 240.
- **Slow laptops:** Chromebooks and 2-core devices start with fewer pixels and no edge
  smoothing. Any device that can't keep up lowers its own pixel count as it goes.

## Known issues

- **Cars braking hard** can slide a little past the stop line for a moment, from guessing
  ahead.
- **After a dropped connection comes back**, other players glide across the gap for a split
  second.
- **Hiders are visible** to seekers once the countdown ends, even from across the city, since
  the browser draws everyone it's told about. Hiding is behind buildings in the 3D view only.
- **Not play-tested yet:** the countdown length, the round length and the bots' speed are first
  guesses.
