# Paint Party

Paint the floor your colour. Most floor when time runs out wins!

A top-down arena where everyone runs around painting floor tiles their own colour, and can
paint right over everyone else's. 1 to 8 players, with bots. In the game browser it's tagged
Party and Action (`src/manifest.ts`).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

The idea came from issue #7: one action button (a short dash), a 90-second timer, and a small
game that feels fine even on a laggy connection.

## A round

| Phase | How long | What happens |
|---|---|---|
| `ready` | 3 s | Everyone stands spread around a ring, facing out. "Brushes ready… 3, 2, 1" with a tick each second. Nobody moves yet. |
| `paint` | 90 s | Run around and paint. The clock ticks through the last 5 seconds and turns red for the last 10. |
| `done` | 6 s | The winner is shown, then everyone goes back to the lobby. |

There is one round per game.

## Rules

### The floor

- It's 24 × 16 tiles (384 in all), each 5 units across, so 120 × 80 units. Screens scale it
  to fit.
- Painters are round, radius 2.5, and run at 22 units a second.
- Walls stop you at the edge. Painters pass through each other; there's no bumping.

### Painting

- The tile under the middle of your painter is painted your colour, every tick, along the
  whole path you took that tick, so nothing is skipped even when moving fast.
- Painting over someone else's tile makes it yours.
- At the start, everyone gets the tile they stand on.

### Dash

- The one action: a burst of speed, 64 units a second for 0.25 s (about 3 tiles).
- It goes the way you're running, or the way you face if you're standing still.
- It paints every tile it crosses, like running does.
- You can dash again 1.5 s after the last one started. The Dash! button greys out until then.

### Winning

- Most tiles when the clock runs out wins, and ties share the win. If nobody painted
  anything, nobody wins.
- Scores show as a percentage of the whole floor.
- A player who leaves has all their paint wiped back to bare floor, and drops out of the
  results. Everyone keeps their colour.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** arrow keys or WASD to run, Space or Enter to dash. No mouse or touchpad needed.
- **Touch or mouse:** drag anywhere. A joystick appears under your finger or pointer. Tap the
  Dash! button to dash.
- **Game controller** (PlayStation, Xbox or Switch Pro, on any page the browser offers
  controllers to: https or localhost):
  - Left stick: runs the way you push it, up the screen for up. Speed follows how far you
    push (unlike the drag joystick, which goes full speed past a small wobble).
  - D-pad: runs in eight directions at full speed, like the arrow keys. Diagonals are as fast
    as straight.
  - ✕ / A, R1 / RB or R2 / RT: dash, once per press.
  - The stick ignores pushes under 0.15 (`DEADZONE` in `gamepad.ts`), so a worn stick doesn't
    drift. With several controllers plugged in, any can drive, and their pushes add up,
    capped at full speed. While the tab is in the background the controller is ignored.
  - Once a controller has been used, the help text says how to run and dash with it.
- **Together:** the controller's push adds to the keys' or the drag's, capped at full speed.
  Nobody moves during `ready`, whichever you use.
- **Lost connection:** if a player's browser goes quiet for 1.5 s, their painter stops.

## Bots

Bots see the same floor everyone does (`src/bot.ts`):

- Every 0.3 s, once they've painted where they were heading, they look at 10 random tiles that
  aren't theirs and head for the closest. Other players' paint counts as 6 units closer than bare
  floor, so bots like painting over people.
- When their target is more than 15 units away, they dash 25% of the times they could.
- In 90 seconds alone a bot paints about 300 of the 384 tiles; with 3 bots each ends near 100.
  That keeps the pressure on, but a person who heads for big empty patches can beat them.

## Sounds

| Cue | When |
|---|---|
| `tick`, `go` | The countdown, the start, and the last 5 seconds. |
| `dash` | You dashed: a wet swoosh. |
| `friendDash` | Someone else did. Quieter. |
| `win`, `finish` | The end: a fanfare if you won, a shorter tune if not. |

`cues.ts` works out which cues to play by comparing one state with the next.

## Tuning

Phase times are at the top of `src/match.ts`. Sizes and speeds are in `src/shared.ts`, and
bot skill is in `src/bot.ts`.

| Setting | Value |
|---|---|
| `READY` / `PAINT` / `DONE` | 3 s / 90 s / 6 s |
| `COLS` × `ROWS`, `TILE` | 24 × 16 tiles, 5 units each |
| `SPEED` | 22 units a second |
| `DASH_SPEED`, `DASH_TIME` | 64 units a second for 0.25 s |
| `DASH_COOLDOWN` | 1.5 s |
| `INPUT_TIMEOUT` | 1.5 s |
| Bot `THINK_EVERY`, `LOOKS`, `DASH_CHANCE` | 0.3 s, 10 tiles, 25% |
| `OWN_PAINT_MS` (in `client.ts`) | 0.6 s |
| `DEADZONE` (in `gamepad.ts`) | 0.15 of the stick |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK. It
  checks every 10 ms and runs each tick when it's due.
- **Updates:** each tick is sent to everyone, stamped with `at`, the time it was due.
- **The floor** is sent as a string of one character per tile: `.` for bare floor, or the
  painter's slot digit (`0`–`7`). `slots` lists player ids in slot order and never changes,
  so colours stay put when someone leaves. That keeps each update small.
- **`view()`** is the same for everyone: nothing on the floor is secret.

### Browser

- **Spacing updates:** the browser spaces updates by their `at` stamps, not by when they
  arrive.
- **Your own painter** moves at once, dashes included, then drifts back to the server's answer.
- **Your own paint** shows at once too: tiles you cross are drawn in your colour for 0.6 s
  while the server catches up, so painting feels instant on a laggy connection.
- **Other painters** are drawn 100 ms in the past, gliding between updates.
- **Drawing** is on a canvas (`draw.ts`). Controls (`controls.ts`) are Laser Dodge's, with
  Enter added for the dash. Game controllers are read once a frame with
  `navigator.getGamepads()` (guarded, since plain-http pages don't have it) and turned into a
  direction and dashes by `gamepad.ts`, which works on plain numbers so the tests can run it
  without a browser.
- **Dashes** are always full speed in the direction you're heading, even from a part-pushed
  stick, on the server and in your browser alike.

## Known issues

- On a very laggy connection, a tile you just painted can briefly show your colour after a
  friend painted over it, for up to 0.6 s.
