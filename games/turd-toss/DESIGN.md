# Turd Toss

Apes in the jungle fling poop at each other. Last ape standing wins!

A 3D, third-person brawl: everyone is a different colour of ape, and the camera follows yours from
behind. 2 to 8 players, with bots. In the game browser it's tagged Party and Action
(`src/manifest.ts`). It's meant to be silly and friendly for 8-year-olds: cartoon poop with a face,
hearts instead of health bars, no gore. It came from issue #39; issue #41 made it easier to steer and aim and made rounds last longer.

**Archived:** it's only on the beta site. The manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A game

3 rounds. Everyone is in each round; the game ends early if fewer than 2 players are left.

| Phase | How long | What happens |
|---|---|---|
| `ready` | 5 s before the first round, 3 s before the others | Apes stand in a ring facing the middle and can already move. The banner reads "Round N…" or "Final round…", then the countdown. |
| `play` | Until the round ends, at most 240 s | Throw poop, grab power-ups, stay out of the storm. The clock counts up. |
| `roundOver` | 3 s | Who is the top ape. |
| `done` | 6 s | The winner, then back to the lobby. |

A round ends when one ape is left (or none), or after 240 seconds (the storm normally ends it
long before).

## Rules

### The jungle

- A round ground of radius 40 units, with palm trees and bushes around it (just scenery).
- Apes have radius 1.6, and can't walk through each other or off the edge.
- They walk at 11 units a second, 17 with Banana Boost, and 60% of walking speed backwards. They turn
  at 2.0 radians a second.

### Throwing poop

- **Poop is infinite, but there's a reload:** after a throw you wait 1 s for a fresh one. A poop
  in hand is drawn raised above the ape's shoulder, and the Toss button fills while it loads.
- A poop flies straight at 42 units a second for up to 55 units. It arcs a little, but that's just for
  looks: it hits the first other ape whose body it passes through (radius 1.6 + 0.9). It misses
  nobody by flying over them, and its thrower can't be hit by it.
- **Aim help:** if someone is within about 23° of where you're facing (and in range), the throw bends
  to hit them. Without it, small kids on touch screens could never hit anyone.
- A hit takes one **heart**. Everyone starts with 5 (at most 7). After a hit you're safe for 1 s and
  flash; poops landing then just splat on the floor.
- Out of hearts and you're out for the round: you vanish, the camera follows the first ape still in,
  and you wait.

### The storm

- For the first 35 s the sky is clear (it darkens as the storm builds).
- Then a calm circle shrinks from the whole ground to a radius of 7 over 90 s.
- Outside the circle (shown with a glowing purple edge and dark swirly ground) you lose a heart every
  2 s, starting 2 s after you step out. A coconut shield doesn't help against the storm.
- The calm circle's tiny final size means the storm ends every round by about 130–140 s.

### Power-ups

- A new one appears every 6 s, with at most 3 out at once, anywhere inside the calm circle.
- Each lasts 15 s if nobody grabs it. Walk into one to take it.

| Power | Does | Lasts |
|---|---|---|
| 🥥 Coconut Shield | Blocks one splat, then 0.6 s safe | Until used |
| 🍌 Banana Boost | Run at 17 instead of 11 | 6 s |
| 💩 Triple Toss | Each throw is three poops, 15° apart | 8 s |
| ❤️ Heart | Get a heart back (not picked up at 7 hearts) | Instant |

### Scoring

- At the end of each round you score 1 point for every ape that was out before you. Surviving beats
  everyone who was splatted. Apes out in the same tick tie (each scores for the ones before).
- Most points after the last round wins, and ties share the win. If nobody scored, nobody wins.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** W and S (or the up and down arrows) walk forward and back, A and D (or left and
  right) turn. Space throws.
- **Mouse or touch:** drag anywhere: a joystick appears under your finger (a big, gentle one, with a small dead zone). Up walks, left and right
  turn. There's a big Toss button.
- **Aiming:** the white dots on the ground show which way you throw.
- **Lost connection:** if a player's browser goes quiet for 1.5 s, their ape stops.

## Bots

Bots see only what a person would see, and each gets its own mix of skill (`src/bot.ts`):

- They run to the middle if the storm is near, grab a power-up that's close if nobody is within 12
  units, otherwise chase the nearest ape and stop about 18 units away.
- **Aim:** each bot is off by 0.06–0.2 radians, picked again every 0.6 s.
- **Patience:** each waits up to 0.2–1.4 s after reloading before throwing.
- Bots don't dodge, so they can be hit by a kid who keeps walking.

## Sounds

Made with the SDK's synth (`src/sounds.ts`, chosen by `src/cues.ts`): throw whoosh, splat for you and
for friends, coconut clonk, power-up jingles, a sad tune when an ape is out, storm rumble and
thunder, reload ping, countdown, round and win tunes.

## Tuning

Most settings are at the top of `src/match.ts`. Sizes, speeds and the storm start are in
`src/shared.ts`, and bot skill is in `src/bot.ts`.

| Setting | Value |
|---|---|
| `ROUNDS` | 3 |
| `MAX_ROUND` | 240 s |
| `RELOAD` | 1 s |
| `HEARTS` / `MAX_HEARTS` | 5 / 7 |
| `AIM_ASSIST` | 0.4 rad |
| `FAN` (Triple Toss) | 0.26 rad |
| `SAFE_AFTER_HIT` | 1 s |
| `STORM_START` / `STORM_SHRINK` / `STORM_MIN` | 35 s / 90 s / 7 units |
| `STORM_HURT` | a heart every 2 s |
| `PICKUP_EVERY` / `MAX_PICKUPS` / `PICKUP_LASTS` | 6 s / 3 / 15 s |
| `POOP_SPEED` / `POOP_RANGE` | 42 / 55 units |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped
  with `at`, the time it was due.
- The server holds all the truth: positions, hearts, poops and hits. Clients only send their
  steering (`{ turn, walk }`) and `{ throw: true }`.

### Browser

- **No 3D library:** `draw.ts` is a small perspective engine on a 2D canvas. The camera sits 13 units
  behind and 6.5 above the ape it follows, and the ground, trees, apes, poops and power-ups are
  projected and drawn far to near. Apes, trees and poops are drawn from canvas shapes, so there are no
  assets to download.
- **Spacing updates:** the browser spaces states by their `at` stamps, not by when they arrive.
- **Other apes** are drawn 100 ms in the past, gliding between states. Poops come from the same older
  state, carried forward, so they land where the ape is drawn.
- **Your own ape** and the camera ease toward the server's answer; there is no prediction, so steering
  has a touch of network delay (fine on home Wi-Fi).
- **Effects:** poop bursts, a brown screen splat when you're hit, rain and lightning once the storm is
  on.

## Known issues

- Not play-tested with real players yet. Walking speed, reload time and the storm timings are
  first guesses.
- Dead apes just vanish; there's no spectator choice.
