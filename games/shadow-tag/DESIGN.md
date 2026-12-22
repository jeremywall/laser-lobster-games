# Shadow Tag

Tag, but you tag people by **stomping on their shadow**. Everyone hunts at once, somewhere sunny: a
park, a beach or a town square. The sun crosses the sky during each round, so shadows start long, shrink at
noon, then stretch out again at sunset, swinging round as they go.

The plan is issue #375, built in three stages, all described here: the core game in one playground (#376), bots
and power-ups (#377), and more places, clouds, music and polish (#378).

2 to 8 players, and bots can be any of them, so one person can play. In the game browser it's tagged Party and Action (`src/manifest.ts`). It's 3D, seen from above. Its controls, `gamepad.ts`,
server loop and the way it hides lag are copied from [Statue Sneak](../statue-sneak/DESIGN.md) (games
can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server
won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's
details panel, and it's beside the game's name at the top while playing.

## A game

Three rounds, each in a different place: the park, the beach and the town square, in a random order. Each is one
whole day:

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (8 s before the first round) | "Round 2 of 3" and the place's name. Sunrise. Everyone stands at their starting spot and can't move yet. The last 3 seconds tick. |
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
  of reach, even at the edge with the rest of their shadow outside it.

### The sun

- It rises on the left (shadows point right), passes over the far side at noon (shadows point toward the
  camera) and sets on the right (shadows point left). It moves smoothly the whole time.
- A shadow is 2.5 times as long as its owner is tall at sunrise and sunset (4.75 m), and 0.75 times at
  noon (1.4 m), so there's always something to stomp and it never crosses the whole place.
- The light goes from rosy at sunrise to gold, white at noon, gold again, and then orange and purple at sunset
  (`sky.ts`).

### Shade

- **Trees, parasols and buildings cast shade**, which moves with the sun. Standing in it (it goes by
  the middle of where you stand) hides your shadow, so it can't be stomped.
- **For 3 seconds.** Then your shadow **glows yellow** whenever you're in the shade, and can be
  stomped there too.
- **3 seconds in the sun** and shade works again. That needn't be all at once, but time in the shade
  doesn't count. If you leave the shade before it's used up, it comes back bit by bit at the same rate.
- Everyone starts each round with all 3 seconds.

### Clouds

Twice a round a cloud drifts over and hides **every** shadow for 4 seconds:

- **The warning** is 3 seconds long: a whoosh, a countdown in the help line, the cloud drifting in from the left,
  and a little one sliding toward the sun at the top of the screen.
- **While it covers the sun** nobody has a shadow, so no stomp can score, and the light goes gray. Shade time
  stands still: it isn't used up, and it doesn't come back either. Power-ups carry on.
- **When:** at a random moment from 18 to 30 s into the round, and again from 50 to 64 s. The last 20 seconds
  are always clear.
- As with any shadow, a stomp counts if the shadow was still there on the stomper's own screen.

### Power-ups

Three kinds appear around the place, one at a time. Walk into one (within 0.9 m of its middle) to take it, and
it works at once, for 6 seconds. If two people get there together, the nearer one gets it.

| Power-up | What it does |
|---|---|
| ☂️ **Umbrella** | Your shadow is hidden, even in the sun and even with your shade time used up. Standing in the shade under one doesn't use up shade time. |
| ↔️ **Stretch** | Everyone else's shadow grows to 1.6 times as long and 1.3 times as wide, over 0.4 s, and shrinks back after. Yours doesn't. |
| 👟 **Speedy shoes** | You run 1.45 times as fast. |

- **When:** the first appears 6 s into each round. Each waits until someone takes it, and the next appears 8 to
  12 s after that. The last one has always worn off by then, so only one is ever at work.
- **Where:** one of nine spots in the open, picked at random from those at least 4 m from everybody, so there's
  a race for it.
- **Which:** all three come up, in a random order, before any comes again.
- Being stomped doesn't lose you a power-up. A new round, or leaving, does.

### People leaving

Their points go with them. When only one player is left, the game ends and they win.

### Test options

Where test tools are on (beta), the host can pick these in the 🧪 Test options panel.

**Place** is **A new one each round** (default), or always the park, the beach or the town square.

**Time of day** tries each kind of shadow without waiting:

| Choice | Where the sun is |
|---|---|
| **Normal** (default) | Sunrise to sunset, as above |
| **Stuck at morning** | 15% of the way through the day: long shadows pointing right and a little down |
| **Stuck at noon** | Shortest shadows, pointing toward the camera |
| **Stuck at sunset** | Longest shadows, pointing left |

The clock, the clouds and everything else stay the same.

## Bots

Each bot (`bot.ts`) plays by the same rules as people, using the same controls. About every 0.15 s it picks
where to go:

- **Chasing:** it heads for the nearest shadow and sticks with it, going round buildings that are in the way.
  When a rival's shadow falls on a building, it goes right up beside them instead.
  Shadows that are hidden or can't be stomped yet count as further away. Once it's on one it stomps, a moment
  later.
- **Keeping its shadow safe:** of all the ways it could step, it picks one that gets it nearer without
  bringing its own shadow near a rival, so it circles round to keep its shadow turned away from them.
- **Shade:** with someone after its shadow, it sometimes runs for nearby shade, hides for 0.6 to 1.8 s and comes
  out again before its shade time is gone. With its shade time used up, it prefers the sun.
- **Clouds:** with no shadows about, it stops stomping and stops worrying about its own.
- **Power-ups:** it fancies about 6 in 10 of them, and leaves one if two others are nearer or it's almost on a
  shadow.

**They're meant to be beaten.** Each bot runs at its own pace, 72% to 90% of a person's, and sees rivals 0.1 to
0.25 s late. It takes 0.2 to 0.7 s to stomp once it's on a shadow, by when the shadow has often gone. About 4
times in 10 it gets carried away for a few seconds and forgets its own shadow. In simulated rounds a bot
scores about 10 a round and misses a bit over half its stomps.

## The places

All three are 26 m by 19 m, and share one camera (`places.ts` says what stands where, and `scenery.ts` draws it).
Each has its own starting spots, all in the sun at sunrise, and nine power-up spots. Shade covers about 13% to 27%
of the ground, depending on the place and the time.

| Place | What casts shade | Just for looks |
|---|---|---|
| **The park** | Four trees, a playhouse and a brick wall | Path, sandbox, flowers, and a low hedge round it |
| **The beach** | Five parasols, a palm, the lifeguards' hut and a sandcastle | Towels, shells, a rope round it, and the sea along the far side with waves rolling in |
| **The town square** | A clock tower in the middle, a bakery, two market stalls and three trees | Paving, flowers, and street lamps round it |

- **The clock tower** is a sundial: its long shade sweeps over the hours marked on the paving. Its clock tells the
  time of day too, from 6 at sunrise to 6 at sunset.
- **Lamps and windows** light up toward sunset, and a little under a cloud.
- **The playhouse and bakery** back onto the far edge, so nobody can hide behind them. The hut backs onto the left one.
- **Anything in front of someone turns see-through:** leaves, parasols and buildings.

## What you can see

Everyone sees everything (`Match.view()`): there are no secrets.

- **The camera** (`view.ts`) is high above, tilted, and never moves during play. It's placed to fit the
  whole place between the scores and the controls. **On a tall screen**, such as a phone held upright, it
  looks from the right-hand side instead, so the long way runs up the screen and everyone
  is drawn bigger. Shadows then point down the screen at sunrise and up at sunset. Moving is always as
  you see it on your own screen.
- **Your own shadow** has an outline in your color.
- **Shadows:** dark normally, gone when shade or a cloud hides them, yellow and pulsing with an outline when they
  glow, and faded when they can't be stomped.
- **Shade time:** "Hidden" and a bar over your own head while you're in the shade, then "Glowing!", or
  "No shade" in the sun until it's back. The box at the bottom left always shows the seconds left.
- **A power-up** waiting to be taken floats and turns over a ring in its color, with its name above it.
- **Someone using one** has the same ring at their feet, and its icon on their chip at the top. They hold up the
  umbrella or wear the shoes. Its name floats up when they take it, and the ring, umbrella and shoes flicker for
  the last 1.5 s.
- **Your own power-up** is named over your head, with a bar for the time left. The help line says what it does,
  and says who has stretched your shadow.
- **The stomp wait** drains down the Stomp button.
- **The top:** a chip for each player with their score (the best is ringed in gold, with 🗣️ while they talk
  in voice chat), the time left, and a small sun crossing
  a sky that changes color with the day.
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
  used. It comes back when your shade time runs out, while a power-up is helping or hurting
  you, and for a cloud.
- **Power-ups** have no button: walk into one to use it.
- **M and T** are left free for voice chat.

## Sounds

**The music** (`music.ts`) is a cheerful plucked tune over an oom-pah bass. It starts at an easy pace at sunrise and
speeds up all day, most of all toward sunset, and stops for the scores. **Birds** chirp in the morning, and
**crickets** start up in the last quarter of the day and carry on through the scores.

For the rest, `cues.ts` compares one state with the next to work out what happened. They're made by
`@lobster/game-sdk/synth` in `sounds.ts`:

- **A stomp:** a thud when you land, and a quieter one for anyone else.
- **A hit:** a bright double ding when you score, and a faint blip when someone else does.
- **A stumble:** a wobbly slide down when you're stomped.
- **Shade:** three quick beeps with 1 s left, a falling buzz when it runs out, and a soft rise when it's back.
- **Power-ups:** two soft notes when one appears, a quick run up when you take one, a faint one when someone else
  does, a rising swoop when a rival's Stretch grows your shadow, and two notes down when yours wears off.
- **Clouds:** a rising whoosh and two notes for the warning, a falling one as it covers the sun, and a quick run up
  when the sun is back.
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
| `CLOUD_TIMES` | One cloud from 18 to 30 s into the round, and one from 50 to 64 s |
| `CLOUD_WARNING` / `CLOUD_LASTS` | 3 / 4 s |
| `POWER_SECONDS` | 6 s each for umbrella, stretch and shoes |
| `FIRST_POWER` / `POWER_GAP` | 6 s into the round / 8 to 12 s after one is taken. Keep the gap at least as long as the longest `POWER_SECONDS`, so only one is ever at work |
| `POWER_CLEAR` / `POWER_REACH` | 4 / 0.9 m |
| `SHOES_SPEED` | 1.45 times |
| `STRETCH_LONG` / `STRETCH_WIDE` / `STRETCH_GROW` | 1.6 times / 1.3 times / 0.4 s |

The bots' numbers are at the top of `src/bot.ts`:

| Setting | Value |
|---|---|
| `THINK_EVERY` | 0.15 s, give or take 30% |
| `PACE` | 0.72 to 0.9 of a person's speed |
| `LATE` | Sees rivals 2 to 5 ticks late |
| `PRESS` | 0.2 to 0.7 s from being on a shadow to stomping |
| `MIND_LASTS` / `FORGETS` | Every 1.5 to 4 s, a 0.4 chance to forget its own shadow |
| `WORRY` / `WORRY_WORTH` | Worried by rivals within 2 m of being able to stomp it / counts 2 times against the hunt |
| `SHY` / `SHADE_NEAR` / `HIDE_LASTS` / `SHADE_KEPT` | A 0.5 chance to run for shade within 6 m / 0.6 to 1.8 s there / leaves with 0.5 s left |
| `SUN_WORTH` | With no shade time, goes 1 m out of its way for sun |
| `FANCIES` / `POWER_QUEUE` / `PREY_CLOSE` | 0.6 of power-ups / not if 2 others are nearer / not with a shadow within 1.2 m |

Where things stand (and where people start and power-ups can appear) and how big they are is in `places.ts`. How
things look is beside the code that draws them: the darkness of shadows, the outline's width and how see-through a
cloud is in `world.ts`, the day's colors in `sky.ts`, the places in `scenery.ts`, and the camera's tilt in `view.ts`.
The music's volume and pace (`SLOW` and `FAST`, 208 to 352 half beats a minute) are at the top of `music.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests (`test/match.test.ts`) drive directly:
  stomps that hit, miss, hit two shadows and hit each other, the wait, stumbling and being safe, shade
  hiding a shadow, running out and coming back, the rounds, scoring, ties and people leaving.
- **Shadows** are in `sun.ts`, shared by the server and the browser. `sunAt` says which way shadows point
  and how long they are. A player's shadow is a line with round ends, a tree's shade is two of them (trunk
  and leaves; a parasol is the same, with a pole and a top), and a building's is the outline round its corners and where the sun throws them.
  `test/places.test.ts` checks their direction and length, that the drawn edge is the edge the rules use,
  and that every place has sun, shade and clear starting spots, and nowhere to get stuck.
- **The place** is in each state (`place`), and `Match` picks the order when the game starts.
- **Clouds** are timed at the start of each round (`Match.clouds`). Each state says how long until one covers the sun
  and until it's gone (`cloud`). Under one, everyone counts as hidden. `test/cloud.test.ts` checks the warning, the
  stomps, the shade time and the places' order.
- **Power-ups** are in `Match.usePowers`. Each player's state says what they're using (`power`) and how far a
  rival's Stretch has grown their shadow (`grown`, 0 to 1). `playerShadow` takes `grown`, so a stretched shadow is
  drawn just as it's judged. `test/power.test.ts` checks each one starting and ending, and when and where they appear.
- **Bots:** `server.ts` runs a `Bot` for each player with `isBot`, just before each tick. It only steers and
  stomps, like a person. `test/bot.test.ts` checks that bots chase, dodge, go round buildings, use shade, fetch
  power-ups and miss sometimes.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every
  10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], n }` says which way to walk, and `{ stomp: at }` stomps.
- **Stomps and lag:** your screen shows rivals a moment in the past, so a stomp says which moment (`at`) it
  was showing. The server judges the landing by where rivals were that much earlier, up to 0.3 s, and by whether
  their shadow was hidden or grown then. So what you see is what counts. Whether someone is safe is always as of now.

### Browser

- **Your own player** moves and hops at once (`self.ts`, `client.ts`), before the server hears about it, and
  the server's answer is blended in gently. Hits and points always wait for the server.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not
  by when they arrive.
- **Drawing:** three.js, without its own shadows. Every shadow is a flat shape on the ground (`Patch` in
  `world.ts`) made from the same outlines as the rules use. Shade is drawn with a stencil, so where two
  shades overlap it's no darker. Players are built from simple shapes (`models.ts`).
- **The places** are all built when the game opens, and only one shows at a time, so a new round doesn't stutter.
- **The cloud** is drawn see-through in two passes, so it's no thicker where its puffs overlap.
- **The music** lines up its notes a moment ahead, and its pace, birds and crickets come from the time of day
  (`test/day.test.ts`).
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers). `test/gamepad.test.ts`
  checks the controller.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any
  device that can't keep up lowers its pixel count as it goes.

## Known issues

- **Not play-tested yet** by people: the walking speed, shadow lengths, the places' size and layout, stomp
  wait, shade time, clouds, power-ups and the bots' skill are first guesses. Nobody has listened to the music yet.
- **Someone brand new may lose badly to bots:** in a test game, random key presses scored 11 to the bots' 26 to 28.
  `PACE`, `PRESS` and `FORGETS` in `bot.ts` make them easier.
- **Standing at the edge** on the side shadows point to keeps most of your shadow outside, so
  rivals have to come right up to you to stomp it.
- **Being stomped can feel late** on a slow connection: the stomper's screen decides, so you may have just
  walked clear, or into the shade, on yours.
