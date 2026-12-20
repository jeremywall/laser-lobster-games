# Iceberg Sumo

Slide around a shrinking iceberg and shove everyone else into the sea.

Lobsters slip and slide on an iceberg that slowly melts smaller. Hold the button to charge a
shove, let go to lunge, and bump the others into the water. The last lobster on the ice wins
the round, and the first to win 3 rounds wins the game. 1 to 8 players, with bots.
In the game browser it's tagged Action and Party (`src/manifest.ts`).

**Archived:** it's only on the beta site. The manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

Built from issue #9.

## A game

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s the first time, then 3 s | "Round 2… 3, 2, 1" with a tick each second. Everyone stands in a ring facing the middle. You can turn but not move or charge. The banner says "Match point" when someone is one round from winning. |
| `sumo` | Until one lobster is left | Slide, charge, shove. The iceberg starts shrinking after 6 s. |
| `roundOver` | 3 s | Who won the round. |
| `done` | 6 s | Who won the game, then everyone goes back to the lobby. |

The game ends when someone has won 3 rounds, after 5 rounds, or when fewer than 2 players are
left. Most rounds won wins; ties share the win; if nobody won a round, nobody wins.

**Alone**, it's practice: one 45 s round on your own. Stay on the ice to "win". Add bots for a
real game.

## Rules

### The iceberg

- The sea is a 100 × 100 square with a round iceberg in the middle, 40 across from the center
  to the edge.
- 6 s into a round it starts melting, 0.55 a second, down to a smallest radius of 12 (about
  51 s later).
- It's back to full size each round.

### Sliding

- Steering pushes you along; you don't move at a set speed. Speed fades slowly (drag 1.6 a
  second), so you keep sliding after you let go and need to steer the other way to stop. Top
  speed is about 25 a second.
- You face the way you last steered. Shoves go that way.

### Shoving

- Hold the shove button to charge. It fills in 1 s and then stays full. While charging you can
  only shuffle (35% push), but you can still turn to aim.
- Let go to lunge forward: from 22 a second for a tap to 58 when full, on top of your slide.
- After a shove you wait 0.5 s before you can charge again.
- **Bracing:** while you're charging you plant your feet and count as twice as heavy in a
  bump. Charging when someone lunges at you helps you hold your ground.

### Bumps

- Lobsters are round, 3.5 across from the middle, and bounce off each other like pucks,
  keeping 90% of the speed. A lunge into someone standing still sends them off at about the
  lunge's speed and mostly stops the lunger.
- Lobsters never overlap; the lighter one is pushed aside more.

### Falling in

- Once the middle of your lobster is past the edge of the ice, you fall in with a splash.
- Fallen players bob in the water where they fell and watch until the next round. Their chip
  at the top is crossed out.

### Winning a round

- The last lobster on the ice wins the round and gets 1 point.
- If the last ones fall in on the same tick, nobody wins the round.
- If a round reaches 90 s with more than one lobster left, nobody wins it.
- If someone leaves and only one lobster is left on the ice, that one wins the round.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** arrow keys or WASD to slide. Hold Space or Enter to charge; let go to shove.
- **Touch or mouse:** drag anywhere to slide, with a joystick under your finger. Hold the big
  **Shove!** button to charge and let go to shove. It works alongside a drag, with two fingers.
- Switching away from the window lets go of everything, which shoves if you were charging.
- The browser repeats your direction every 0.5 s while you hold it. If the server hears
  nothing for 1.5 s, your lobster stops pushing (it still slides).

## Bots

Each bot thinks every 0.14–0.26 s (`bot.ts`):

- If it would be within 9 of the edge in 0.6 s at its current slide, it lets go of any charge
  and scrambles back to the middle.
- Otherwise it heads for the nearest lobster, aiming a little ahead of where they're sliding.
- Within 22 it starts charging. It lets go once it's within 13 and charged to a level it picks
  at random (35%–100%), or after holding for 1.6 s.

Bots-only rounds last about 10 s with 2 lobsters and 25–30 s with 4 to 8.

## Sounds

| Cue | When |
|---|---|
| `tick`, `go` | The countdown and the start. |
| `shove`, `friendShove` | You lunged, or someone else did (quieter). |
| `bump` | Two lobsters hit hard (closing faster than 10). |
| `splashMe`, `splash` | You fell in, or someone else did. |
| `roundWin`, `roundOver` | You won the round, or someone else did (or nobody). |
| `win`, `finish` | The end: a fanfare if you won, a shorter tune if not. |

`cues.ts` works out which cues to play by comparing one state with the next. Hard bumps are
counted in `bumps` in the state, so browsers know when to thud.

## Tuning

Sizes are in sea units (the sea is 100 across). Times are in seconds.

| Setting | Value | File |
|---|---|---|
| `TO_WIN` / `MAX_ROUNDS` | 3 / 5 | `match.ts` |
| `FIRST_READY` / `READY` / `ROUND_OVER` / `DONE` | 4 / 3 / 3 / 6 | `match.ts` |
| `MAX_ROUND` / `SOLO_ROUND` | 90 / 45 | `match.ts` |
| `BERG_START` / `BERG_MIN` | 40 / 12 | `match.ts` |
| `SHRINK_AFTER` / `SHRINK_SPEED` | 6 / 0.55 a second | `match.ts` |
| `ACCEL` / `DRAG` | 40 / 1.6 | `match.ts` |
| `CHARGING_ACCEL` | 0.35 | `match.ts` |
| `CHARGE_TIME` | 1 | `match.ts` |
| `SHOVE_MIN` / `SHOVE_MAX` | 22 / 58 | `match.ts` |
| `SHOVE_LASTS` / `SHOVE_COOLDOWN` | 0.35 / 0.5 | `match.ts` |
| `BOUNCE` / `BRACED` / `LOUD_BUMP` | 0.9 / 2× / 10 | `match.ts` |
| `INPUT_TIMEOUT` | 1.5 | `match.ts` |
| `RADIUS` / `TICK_MS` | 3.5 / 50 ms | `shared.ts` |
| `THINK_EVERY` / `EDGE_FEAR` / `LOOK_AHEAD` | 0.2 / 9 / 0.6 | `bot.ts` |
| `CHARGE_RANGE` / `SHOVE_RANGE` / `MAX_HOLD` | 22 / 13 / 1.6 | `bot.ts` |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. Bots
  (`bot.ts`) call the same `steer`, `charge` and `shove` as players.
- **Actions:** `{ dir: [x, y] }`, `{ charge: true }` when the button goes down and
  `{ shove: true }` when it comes up. The server times the charge itself.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK
  (`packages/game-sdk/src/pace.ts`). It checks every 10 ms and runs each tick when it's due.
- **Updates:** each tick is sent to everyone, stamped with `at`, the time it was due.
  Everyone sees the same state: there's nothing secret in this game.

### Browser

- **Spacing updates:** the browser spaces updates by their `at` stamps, not by when they
  arrive, which bunches up on slow laptops.
- **Every lobster, yours too,** is drawn 100 ms in the past, gliding between updates; if an
  update is late they keep sliding in a straight line for up to one tick. On ice, the delay is
  hard to notice. Your own lobster turns at once when you steer, so aiming feels quick.
- **The iceberg** shrinks smoothly between updates too.
- **Drawing** is on a canvas (`draw.ts`): the sea, the iceberg with a wobbly edge, a charge
  ring and aiming arrow around anyone charging, speed lines during a lunge, and a splash where
  someone fell in.
- **The Shove! button** is never disabled, only grayed out, because a disabled button doesn't
  hear the finger lift and the charge would get stuck.

## Known issues

- Not yet play-tested with a full lobby of 8 people on phones.
