# Shadow Tag

Tag, but you tag people by **stomping on their shadow**. Everyone hunts at once, in a sunny park. The
sun crosses the sky during each round, so shadows start long, shrink at noon, then stretch out again at
sunset, swinging round as they go.

The plan is issue #375, built in three stages. **Stage 1** (#376) is the core game in one playground,
described here. Stage 2 adds bots and power-ups, and stage 3 more places, sounds and polish.

2 to 8 people. **No bots yet:** `manifest.bots` is off, so a lobby's bots sit out. In the game browser
it's tagged Party and Action (`src/manifest.ts`). It's 3D, seen from above. Its controls, `gamepad.ts`,
server loop and the way it hides lag are copied from [Statue Sneak](../statue-sneak/DESIGN.md) (games
can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server
won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's
details panel, and it's beside the game's name at the top while playing.

## A game

Three rounds. Each is one whole day:

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (8 s before the first round) | "Round 2 of 3". Sunrise. Everyone stands at their starting spot and can't move yet. The last 3 seconds tick. |
| `play` | 90 s | The day, from sunrise to sunset. The last 5 seconds tick. |
| `scores` | 6 s | "The sun has set!", with everyone's points and this round's in green. |

After the third round, `over` (9 s) shows the winner and the final scores, then everyone goes back to
the lobby. Points add up over the rounds, and the most wins. **A tie is a shared win.** Starting spots
move round one each round, so nobody keeps the same one.

### Stomping

- **A stomp** is a quick hop straight up. It lands 0.25 s after the press, right where you're
  standing: you can't walk during it. You can start another 1 s after starting the last. A press up to
  0.15 s too early still counts, as soon as it can.
- **Landing on a rival's shadow scores 1.** Landing on more than one scores 1 for each. A stomp counts
  if any of the shadow is within 0.5 m of the middle of where you land, about as wide as you are.
  Walking over a shadow does nothing.
- **Being stomped:** you stumble for 0.5 s (no moving or stomping, and a hop you'd started is lost), and
  then can't be stomped for 2 s. You lose no points. Your shadow is faded and you're in a bubble while
  you're safe. You can stomp others then.
- **Both at once:** everyone who lands on the same tick is worked out before anyone stumbles, so two
  players can stomp each other and both score, and two can score on the same shadow. All shadows point the
  same way, so to stomp each other two players have to be side by side, almost touching.
- **Right up against someone** you're always on their shadow, whichever side you're on. So nobody is out
  of reach, even at the edge of the park with the rest of their shadow outside it.

### The sun

- It rises on the left (shadows point right), passes over the far side at noon (shadows point toward the
  camera) and sets on the right (shadows point left). It moves smoothly the whole time.
- A shadow is 2.5 times as long as its owner is tall at sunrise and sunset (4.75 m), and 0.75 times at
  noon (1.4 m), so there's always something to stomp and it never crosses the whole park.
- The light turns from orange to white to a deeper orange.

### Shade

- **Trees, the playhouse and the wall cast shade**, which moves with the sun. Standing in it (it goes by
  the middle of where you stand) hides your shadow, so it can't be stomped.
- **For 3 seconds.** Then your shadow **glows yellow** whenever you're in the shade, and can be
  stomped there too.
- **3 seconds in the sun** and shade works again. That needn't be all at once, but time in the shade
  doesn't count. If you leave the shade before it's used up, it comes back bit by bit at the same rate.
- Everyone starts each round with all 3 seconds.

### People leaving

Their points go with them. When only one player is left, the game ends and they win.

### Test option: Time of day

Where test tools are on (beta), the host can pick **Time of day** in the 🧪 Test options panel, to try
each kind of shadow without waiting:

| Choice | Where the sun is |
|---|---|
| **Normal** (default) | Sunrise to sunset, as above |
| **Stuck at morning** | 15% of the way through the day: long shadows pointing right and a little down |
| **Stuck at noon** | Shortest shadows, pointing toward the camera |
| **Stuck at sunset** | Longest shadows, pointing left |

The clock and everything else stay the same.

## The park

26 m by 19 m (`park.ts`), with a low hedge round it. Four trees, a playhouse and a brick wall are solid.
The path, sandbox and flowers are flat, and only for looks. The playhouse backs onto the far edge, so
nobody can hide behind it. A tree's leaves turn see-through when anyone is behind them.

## What you can see

Everyone sees everything (`Match.view()`): there are no secrets.

- **The camera** (`view.ts`) is high above, tilted, and never moves during play. It's placed to fit the
  whole park between the scores and the controls. **On a tall screen**, such as a phone held upright, it
  looks from the park's right-hand side instead, so the park's long way runs up the screen and everyone
  is drawn bigger. Shadows then point down the screen at sunrise and up at sunset. Moving is always as
  you see it on your own screen.
- **Your own shadow** has an outline in your color.
- **Shadows:** dark normally, gone when shade hides them, yellow and pulsing with an outline when they
  glow, and faded when they can't be stomped.
- **Shade time:** "Hidden" and a bar over your own head while you're in the shade, then "Glowing!", or
  "No shade" in the sun until it's back. The box at the bottom left always shows the seconds left.
- **The stomp wait** drains down the Stomp button.
- **The top:** a chip for each player with their score (the best is ringed in gold, with 🗣️ while they talk
  in voice chat), the time left, and a small sun crossing the sky.
- **A stomp** puffs a white ring, or a big gold one and a "+1" if it hit. Someone who stumbles sees stars.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Moving:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad (full
  speed, eight directions) or a thumb joystick that appears where you touch the left half of the screen.
  Up is up the screen. Letting go stops you dead.
- **Stomp:** Space, a mouse click anywhere, ✕ (A) or R2 (RT), or the Stomp button. Each press is one
  stomp, however long it's held.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the
  thumb joystick, capped at full speed, and several controllers add up the same way. Browsers only offer
  controllers on https or localhost.
- **Help text** at the bottom says what to do for the first 14 s, naming the controller's buttons once one is
  used. It comes back when your shade time runs out.
- **M and T** are left free for voice chat.

## Sounds

`cues.ts` compares one state with the next to work out what happened. All of them are made by
`@lobster/game-sdk/synth` in `sounds.ts`:

- **A stomp:** a thud when you land, and a quieter one for anyone else.
- **A hit:** a bright double ding when you score, and a faint blip when someone else does.
- **A stumble:** a wobbly slide down when you're stomped.
- **Shade:** three quick beeps with 1 s left, a falling buzz when it runs out, and a soft rise when it's back.
- **The win jingle** if you win, and a flatter tune otherwise and at the end of each round.
- **The countdown:** ticks through the last 3 seconds of `ready` and 5 of `play`, and a longer note to start.

## Tuning

The rules' numbers are all in `src/tuning.ts`:

| Setting | Value |
|---|---|
| `ROUNDS` / `ROUND_SECONDS` | 3 / 90 s |
| `READY_SECONDS` / `FIRST_READY_SECONDS` / `SCORES_SECONDS` / `OVER_SECONDS` | 4 / 8 / 6 / 9 s |
| `WALK_SPEED` | 5 m a second |
| `PLAYER_RADIUS` / `PLAYER_HEIGHT` | 0.5 / 1.9 m |
| `INPUT_LASTS` | 1.5 s before someone whose browser goes quiet stands still |
| `HOP_SECONDS` / `STOMP_WAIT` / `EARLY_PRESS` | 0.25 / 1 / 0.15 s |
| `FOOT_REACH` | 0.5 m. With `SHADOW_RADIUS`, it must add up to more than two `PLAYER_RADIUS`, or players couldn't stomp each other at once |
| `STUMBLE_SECONDS` / `SAFE_SECONDS` | 0.5 / 2 s |
| `MAX_REWIND` | 0.3 s (see "Stomps and lag") |
| `SHORTEST` / `LONGEST` | 0.75 / 2.5 m of shadow for each meter of height |
| `SHADOW_RADIUS` | 0.6 m, half a shadow's width |
| `STUCK` | 0.15 / 0.5 / 1 of the day, for the test option's morning, noon and sunset |
| `SHADE_SECONDS` / `SUN_SECONDS` / `SHADE_WARNING` | 3 / 3 / 1 s |

Where things stand and how big they are is in `park.ts`. How things look is beside the code that draws
them: the darkness of shadows and the outline's width in `world.ts`, and the camera's tilt in `view.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests (`test/match.test.ts`) drive directly:
  stomps that hit, miss, hit two shadows and hit each other, the wait, stumbling and being safe, shade
  hiding a shadow, running out and coming back, the rounds, scoring, ties and people leaving.
- **Shadows** are in `sun.ts`, shared by the server and the browser. `sunAt` says which way shadows point
  and how long they are. A player's shadow is a line with round ends, a tree's shade is two of them (trunk
  and leaves), and a building's is the outline round its corners and where the sun throws them.
  `test/park.test.ts` checks their direction and length, that the drawn edge is the edge the rules use,
  and that nobody can get stuck in the park.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every
  10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], n }` says which way to walk, and `{ stomp: at }` stomps.
- **Stomps and lag:** your screen shows rivals a moment in the past, so a stomp says which moment (`at`) it
  was showing. The server judges the landing by where rivals (and whether shade hid them) were that much
  earlier, up to 0.3 s. So what you see is what counts. Whether someone is safe is always as of now.

### Browser

- **Your own player** moves and hops at once (`self.ts`, `client.ts`), before the server hears about it, and
  the server's answer is blended in gently. Hits and points always wait for the server.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not
  by when they arrive.
- **Drawing:** three.js, without its own shadows. Every shadow is a flat shape on the ground (`Patch` in
  `world.ts`) made from the same outlines as the rules use. Shade is drawn with a stencil, so where two
  shades overlap it's no darker. Players are built from simple shapes (`models.ts`).
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers). `test/gamepad.test.ts`
  checks the controller.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any
  device that can't keep up lowers its pixel count as it goes.

## Known issues

- **Not play-tested yet** by people: the walking speed, shadow lengths, park size, stomp wait and shade time
  are first guesses.
- **Standing at the edge** on the side shadows point to keeps most of your shadow outside the park, so
  rivals have to come right up to you to stomp it.
- **Being stomped can feel late** on a slow connection: the stomper's screen decides, so you may have just
  walked clear, or into the shade, on yours.
- **Behind the wall** on a phone held upright, a player standing close is partly hidden.
