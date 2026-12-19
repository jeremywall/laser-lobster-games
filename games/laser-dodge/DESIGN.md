# Laser Dodge

Dodge the lasers and grab power-ups. Get zapped and you haunt everyone else!

A top-down arena where lobsters swim around dodging lasers. 1 to 8 players, with bots.
In the game browser it's tagged Party and Action (`src/manifest.ts`).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A game

- **With friends:** 3 rounds.
- **Alone:** 1 round, scored by how long you last.

| Phase | How long | What happens |
|---|---|---|
| `ready` | 5 s before the first round, 3 s before the others | Everyone is placed around a ring, facing out, and can already swim. The banner reads "Round N…" with friends, "Final round…" before the last round, and "Get ready…" solo, followed by the countdown. |
| `dodge` | Until the round ends, at most 90 s | Lasers and power-ups appear. The clock counts up. |
| `roundOver` | 3 s | Who survived. |
| `done` | 6 s | The winner, then back to the lobby. |

A round ends when one lobster is left (or none, when playing alone), or after 90 seconds. Then
everyone left shares the glory.

## Rules

### The arena

- It's 100 × 80 units, and screens scale it to fit.
- Lobsters have radius 4, or 2 in Shrimp Mode.
- They swim at 30 units a second, or 46 with Turbo.

### Lasers

- **Every laser warns before it turns on.** It's harmless while it warns.
  - In the last 0.35 s of the warning it **charges up**: a flickering neon flash that grows
    brighter, then the beam fires. Looks only, and nothing about hits changes.
  - Live lasers glow neon: a soft halo, the colored beam and a white-hot core.
- **Line lasers** cross the whole arena at a random angle, stay on for 0.45 s, then go.
  - Half of them go through a random living lobster, so standing still never works for long.
  - The warning shrinks from 1.7 s at the start to 0.75 s at 45 seconds in.
- **New lasers** come every 2.2 s at the start, speeding up to every 0.4 s at 45 seconds in.
- **Sweeps** can start after 10 seconds, with a 30% chance per laser and only one at a time.
  - A wall crosses the arena from one side at 26 units a second.
  - It has a gap to swim through, 26 units wide, placed at random.
  - It warns for 1.6 s first.
- **Close calls count as dodges.** A lobster is hit only if it overlaps a laser by more than
  0.8 units.

### Getting hit

- Everyone starts each round with a **Shield**: one free mistake, so nobody is out in the
  first few seconds.
- A shield that breaks leaves you safe for 1 second.
- Get hit without a shield and you're out: you become a **ghost**.

### Ghosts

- Ghosts keep swimming, and can **fire** their own line laser along the way they face.
- A ghost's laser warns for 1.5 s.
- A ghost can fire once every 5 s, and must wait 1 s after being zapped before the first shot.

### Power-ups

- A new one appears every 4 s, with at most 3 out at once.
- Each lasts 12 s if nobody grabs it. Swim into one to take it.

| Power | Does | Lasts |
|---|---|---|
| 🛡️ Shield | Blocks one zap | Until used |
| ⚡ Turbo | Swim faster (46 instead of 30) | 6 s |
| 🥊 Boxing Claw | Touching a friend knocks them away | 8 s |
| 🦐 Shrimp Mode | Half size, so easier to dodge | 8 s |

A knock sends a lobster flying at 95 units a second, fading quickly. They can't be knocked
again until it has mostly worn off.

### Scoring

- **With friends:** at the end of each round, you score 1 point for every player zapped
  before you. Surviving beats everyone who was zapped.
- **Alone:** you score the whole seconds you lasted.
- Most points after the last round wins, and ties share the win. If nobody scored, nobody wins.
- The game ends early if fewer than 2 players are left.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** arrow keys or WASD to swim. Space fires when you're a ghost.
- **Mouse or touch:** drag anywhere. A joystick appears under your finger or pointer.
  There's a Zap! button for ghosts.
- **Game controller** (PlayStation, Xbox or Switch Pro, on any page the browser offers
  controllers to: https or localhost):
  - Left stick: swims the way you push it, up the screen for up. Speed follows how far you
    push (unlike the drag joystick, which goes full speed past a small wobble).
  - D-pad: swims in eight directions at full speed, like the arrow keys. Diagonals are as
    fast as straight.
  - ✕ / A, R1 / RB or R2 / RT: zaps when you're a ghost, once per press, like Space. When
    you're not a ghost they do nothing.
  - The stick ignores pushes under 0.15 (`DEADZONE` in `gamepad.ts`), so a worn stick doesn't
    drift. With several controllers plugged in, any can drive, and their pushes add up,
    capped at full speed. While the tab is in the background the controller is ignored.
  - Once a controller has been used, the help text says how to swim and zap with it.
- **Together:** the controller's push adds to the keys' or the drag's, capped at full speed.
- **Aiming:** your lobster faces the way it swims, so ghosts aim by swimming.
- **Lost connection:** if a player's browser goes quiet for 1.5 s, their lobster stops.

## Bots

Bots see only what a person would see, and each gets its own mix of skill:

- **Reactions:** each bot notices lasers 0.4–0.75 s late.
- **Mistakes:** each bot misses 7–20% of lasers completely.
- **Thinking:** each bot thinks every 0.15 s.
- **As ghosts:** they wait an extra 5 s between shots, so one kid doesn't face a firing squad.

## Tuning

Most settings are at the top of `src/match.ts`. Sizes and speeds are in `src/shared.ts`, and
bot skill is in `src/bot.ts`.

| Setting | Value |
|---|---|
| `ROUNDS` | 3 (1 alone) |
| `MAX_ROUND` | 90 s |
| `LONGEST_WARNING` → `SHORTEST_WARNING` | 1.7 s → 0.75 s |
| `SLOWEST` → `FASTEST` | A new laser every 2.2 s → 0.4 s |
| `HARDEST_AT` | 45 s |
| `FIRST_SWEEP` | 10 s |
| `FORGIVENESS` | 0.8 units |
| `FIRE_COOLDOWN` | 5 s |
| `DEADZONE` (in `gamepad.ts`) | 0.15 of the stick |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly.
- **Ticks:** the server runs one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from
  the game SDK (`packages/game-sdk/src/pace.ts`). It checks every 10 ms and runs each tick
  when it's due. `setInterval(50)` fires about every 62 ms on Windows and never catches up,
  which used to run the game at 80% speed.
- **Updates:** each tick is sent to everyone, stamped with `at`, the time it was due.

### Browser

- **Spacing updates:** the browser spaces updates by their `at` stamps, not by when they
  arrive, which bunches up on slow laptops.
- **Your own lobster** moves at once, then drifts back to the server's answer, faster after
  a knock.
- **Other lobsters** are drawn 100 ms in the past, gliding between updates. If an update is
  late, they keep swimming in a straight line for up to one tick, but not after a knock or
  across a new round.
- **Sweeping lasers** keep gliding for up to 0.15 s past the newest update.
- **Drawing** is on a canvas (`draw.ts`). Laser glow and the charge-up flash use canvas
  `shadowBlur`; `CHARGE_SECONDS` there sets the flash length.
- **Controls** (`controls.ts`) turn keys and drags into a direction. Game controllers are read
  once a frame with `navigator.getGamepads()` (guarded, since plain-http pages don't have it)
  and turned into a direction and zaps by `gamepad.ts`, which works on plain numbers so the
  tests can run it without a browser.
