# Bonk City

Ride motorcycles, grab coins, bonk your friends, and watch out for cars!

A 3D city (three.js) where people run around collecting coins, hop on motorcycles, and knock
each other over. 1 to 8 players, with bots.
In the game browser it's tagged Racing and Action (`src/manifest.ts`).

**Archived:** it's only on the beta site. The manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A game

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | "Get ready… 4, 3, 2, 1". You can already look around and turn. |
| `play` | 180 s | Grab coins. The clock ticks through the last 5 seconds. |
| `done` | 7 s | The winner, then back to the lobby. |

Most coins at the end wins, and ties share the win. If nobody has a coin, nobody wins.

## The city

- **Streets:** a 6 × 6 grid, 50 units apart, with 14-unit roads. That leaves 5 × 5 blocks of
  buildings, with parks in three of them.
- **Statue:** a gold statue stands in the middle park, and everyone starts around it.
- **Coins:** each block has one on its sidewalk and one out in the road, where it's risky.
  A coin you grab comes back 9 seconds later.
- **Motorcycles:** 14 are parked: 8 around the middle park and 6 scattered further out. One
  left lying around goes home after 20 seconds.
- **Traffic:** 20 cars keep to the right, queue at busy crossings, and choose a turn at random.
  They never stop for people.

## Rules

### Getting around

- **Walking:** 8.5 units a second.
- **Jumping:** high enough to clear a car, which passes underneath anyone above 1.6 units.
- **Riding:** up to 25 units a second. Up is gas, down is brake and reverse, and left and
  right steer.
- **Getting on:** hop on any motorcycle within 3.2 units. Hopping off leaves it where it is.

### Getting knocked over

Any of these sends you **flying**:

- **A car hits you.** You fly off with the car's speed and a big lift. A car that's nearly
  stopped just pushes you out of the way.
- **Someone rides into you** faster than 10 units a second while you're walking.
- **Someone bonks you.**

When you're knocked over:

- You **drop 3 coins** (or all you have, if fewer). They scatter around you, can be picked up
  by anyone after 0.7 seconds, and vanish after 12 seconds.
- You fly, land, sit **dizzy** for 1 second, then get up inside a **bubble**. For 2 seconds,
  nothing can knock you over.

### Bonking

- **Swinging:** you swing a boxing glove at most once every 0.6 s.
- **Reach:** 3 units, or 3.8 while riding.
- **Facing:** it hits anyone not behind you, and anyone within 1 unit, so it's easy to land.
- **Who:** people inside a bubble, flying or dizzy can't be bonked.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

### Normal

- **Keyboard:** arrow keys or WASD move, relative to the camera. E rides or hops off, F bonks,
  and Space jumps. Enter, the easy-controls action key, works here too: it rides
  or bonks, whichever makes sense.
- **Mouse:** drag to look around, and click to bonk.
- **Touch:** drag on the left half for a joystick that appears under your thumb, and drag
  anywhere else to look. Ride, Bonk! and Jump buttons are on screen.
- **Camera:** it swings round behind you on its own, gently while walking and firmly while
  riding, unless you've just looked around.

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

Bots wander after coins, hop on motorcycles, and bonk, but they're built to be fun rather than
mean:

- **First swing:** they wait 18–28 seconds before bonking anyone, so everyone can find the
  controls.
- **Between swings:** they rest 3–7 seconds.
- **After a coin:** a walking bot stops 0.5–2.5 seconds to look around, so people can keep up.
- **Crossing roads:** a quarter of the time they don't look first.

## Sounds

`cues.ts` compares one state with the next to work out what happened. It covers:

- coins and swings
- getting knocked flying, including friends within 40 units
- landing, and hopping on and off
- the countdown and the end

Some sounds come from elsewhere:

- **Jumps** play the moment you press the key.
- **The engine** follows your speed.
- **A car honks** if it's coming straight at you, at most once every 3 seconds.

## Tuning

| Where | Setting | Value |
|---|---|---|
| `match.ts` | `READY_SECONDS` / `GAME_SECONDS` / `DONE_SECONDS` | 4 / 180 / 7 s |
| `match.ts` | `CARS` | 20 |
| `match.ts` | `COIN_BACK_AFTER` | 9 s |
| `match.ts` | `COINS_LOST` | 3 |
| `match.ts` | `DROPPED_LASTS` / `DROPPED_WAIT` | 12 s / 0.7 s |
| `match.ts` | `DIZZY_SECONDS` / `SAFE_SECONDS` | 1 / 2 s |
| `match.ts` | `BONK_WAIT` | 0.6 s |
| `match.ts` | `RAM_SPEED` | 10 |
| `match.ts` | `BIKE_HOME_AFTER` | 20 s |
| `physics.ts` | `WALK_SPEED` / `BIKE_SPEED` | 8.5 / 25 |
| `physics.ts` | `JUMP` / `GRAVITY` | 9.5 / 24 |
| `shared.ts` | `MOUNT_REACH` / `BONK_REACH` | 3.2 / 3 |
| `bot.ts` | `FIRST_BONK` / `BONK_REST` | 18–28 s / 3–7 s |
| `client.ts` | `EASY_TURN` | 2.2 radians a second (×1.3 when standing still) |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly.
- **Ticks:** the server runs one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from
  the game SDK (`packages/game-sdk/src/pace.ts`). It checks every 10 ms and runs each tick
  when it's due, because `setInterval(50)` fires about every 62 ms on Windows and never
  catches up. After a long stall it skips ahead instead of racing through the missed ticks.
- **Updates:** each tick is sent to everyone, stamped with `at`, the time it was due.

### Controls

- **`controls.ts`** reads keys, mouse and touch. Bonk City Hide & Seek started with the same
  file, but its copy now also reads game controllers, through its own `gamepad.ts`. A Bonk City
  controller change can copy both back from `games/bonk-hide-seek/src/`.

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
