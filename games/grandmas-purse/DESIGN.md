# Grandma's Purse

Everyone is a loose item at the bottom of Grandma's giant purse. Grandma gives three clues about what she
wants, and then her enormous hand comes down. If the clues fit you, get grabbed. If they don't, stay well away,
or you'll be tossed out.

The plan is issue #398, built in three stages. This is **stage 1** (#399): the purse, both views, six items, the
clues, the hand and scoring. **Still to come:** bots, item tricks, six more items and loose junk (stage 2), then
weird rounds and items, music and polish (stage 3).

2 to 8 players, all people: there are no bots yet. In the game browser it's tagged Party and Action
(`src/manifest.ts`). It's 3D, drawn with three.js. Its controls, `gamepad.ts`, server loop and the way it hides
lag are copied from [Shadow Tag](../shadow-tag/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server
won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's
details panel, and it's beside the game's name at the top while playing.

## Lobby options

The host picks these in the game's details panel, and they're the same for everyone.

| Option | Choices |
|---|---|
| **View** | **From above** (default), or **Cutaway (from the side)** |
| **Rounds** | **5** (default) or **8** |

## A game

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (8 s before the first round) | You see your new item, big, with its three traits and how it moves. Everyone stands still. The last 3 seconds tick. |
| `play` | Up to 28.5 s | The clues, and then the hand. |
| `scores` | 6 s | What she wanted, with everyone's points and this round's in green. |

After the last round, `over` (9 s) shows the winner and the final scores, then everyone goes back to the
lobby. The most points wins. **A tie is a shared win.** Starting spots move round one each round.

### The clues

- Grandma gives **three clues**, 0.5, 3.5 and 6.5 seconds into the round, each an icon and a few words in her speech
  bubble. They stay up for the rest of the round.
- **You fit if your item has all three traits.** The clue the most players match comes first, so several people think
  it's them until the last one.
- **Your card** is always on screen (bottom left): your item's picture, name and three traits. Traits she's called get a
  ✓, and it says how many match so far, then "It's you!" or "Not you". The clues in the bubble get a ✓ or ✗ for you
  too.

### Dealing (`deal.ts`)

- **About a third of the players fit** (`players / 3`, rounded, and at least one): 1 of 2, 3 or 4 players, 2 of 5, 6
  or 7, and 3 of 8. Everyone who fits is the same item.
- **It evens out:** whoever has fitted least goes first, with a little luck, so someone one turn ahead can still be picked
  and nobody can be sure from the rounds before. The last two rounds are strict. If nobody leaves, everyone's turns are
  within one of each other by the end.
- **You're never the same item twice running.** People who don't fit are spread over the other five items.

### The hand

- It reaches in **up to 5 times**, 4 seconds apart, with the first shadow 8.5 s into the round.
- **A shadow** shows where for 2 seconds, with a ring as far as the hand can reach. The ring is white until you know, then
  green if it's you she wants and red if it isn't. Then the hand drops in 0.3 s and closes.
- **It grabs whoever is closest to its palm**, within 1.7 m across the floor. Hopping doesn't dodge it. With nobody in
  reach it grabs nothing: "Hmm, nothing there."
- **Where:** nine spots around the purse, two of them on the pockets. It never uses one twice in a round, and each is
  at least 3.5 m from the last (then up to 0.45 m off, at random). It never aims at players.
- **A right item:** "There it is!", and it's lifted out happily.
- **A wrong item:** "That's not it!", and after a look it's tossed out over the side. That player watches the rest of the
  round, and is back for the next.
- **The round ends** once every right item has been picked, or after the last reach.

### Points

| What | Points |
|---|---|
| Fit, and picked first | 3 |
| Fit, and picked later | 2 |
| Didn't fit, and still in the purse at the end of the round | 1 |
| A wrong item you shoved is grabbed within 2 s | 1 |

Only the last person to shove them counts, whether or not the shover fits. Fitting and never being picked scores
nothing.

### People leaving

Their points go with them. If the only one who fits leaves, the round ends (after any reach under way), and everyone
still in the purse gets their point. If someone leaves while they're in the hand, it carries on empty. When only one
player is left, the game ends and they win.

## The items

| Item | Traits | How it moves |
|---|---|---|
| **Mint** | Round, sweet, smells nice | Rolls. Light and quick, and easy to shove |
| **Coin** | Round, shiny, jingles | Rolls on its edge. The fastest, but turns wide and rolls on |
| **Button** | Round, pink, has holes | Slides along flat, skidding a bit. Hops highest |
| **Keys** | Shiny, jingles, has holes | Shuffle along, swinging. Slowest to get across, but steer well and are the hardest to shove |
| **Lipstick** | Shiny, pink, smells nice | Topples end over end in lurches |
| **Gum** | Sweet, pink, smells nice | Stretches along like a caterpillar. Turns sharply and stops dead |

No two items share all three traits, and every trait belongs to two or three items (`items.ts`). They all cross the
purse in 1.35 to 1.55 s. Two players can be the same item, so each has a ring under them and a name over
them in their color. Yours is bigger, with a white edge, and says "You".

### Moves

- **Move** in any direction. Slopes pull you a little toward the middle.
- **Hop** to get onto a pocket or over someone. There's no wait: hop again as soon as you land.
- **Shove** sends anyone up to 1.75 m in front of you (within about 70° either side) flying. Light items go further.
  They can't steer for 0.4 s. You can shove again after 1.2 s.
- A hop or shove pressed up to 0.15 s too early still counts, as soon as it can.

## The purse

`purse.ts` says what shape it is, for the server and the browser alike. It's 14 m by 8 m, with a soft quilted floor that
dips in the middle and slopes up at the left, right and back. **Two pockets** have flat tops 1.2 m up: one at the back
on the left, one on the right. You need a hop to get onto them from the front, or can climb round from the slope beside
them. The sides are soft: you bounce off them, and can't get out.

## The two views

It's one purse with two cameras (`view.ts`). Only the camera and what's hidden differ: the rules never look at the view,
which the server only passes along. **Up on the stick always moves away from the camera.** The camera never moves during
play, and the whole purse is always on screen between the words and the buttons.

- **From above:** looking down through the open top at a slight tilt. The side nearest the camera is lower. On a
  tall screen, such as a phone held upright, the camera looks from the purse's right-hand side instead, so the long way
  runs up the screen and everyone is drawn bigger.
- **Cutaway:** from the side, with the front of the purse cut away and its cut edge showing. On a tall screen it looks
  down more steeply.

## What you can see

Everyone gets the same state (`Match.view()`). **Kept secret:** the clues still to come, and where the hand is going
before its shadow shows.

- **The top:** a chip for each player with their score (the best is ringed in gold, a ★ was picked this round, someone
  tossed out is crossed out, and 🗣️ shows while they talk in voice chat), the round, and ✋ with the reaches left.
- **What happened to you** comes up big: "Picked!" or "That's not it!", and points float up from whoever scored.
- **The help line** at the bottom explains the controls for the first 6 s, naming the controller's buttons once one is
  used, and then says what to do.
- **The shove wait** drains down the Shove button.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Move:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad (full
  speed, eight directions) or a thumb joystick that appears where you touch the left half of the screen.
- **Hop:** Space, ✕ (A), or the Hop button.
- **Shove:** F, a mouse click anywhere, R2 (RT) or R1 (RB), or the Shove button. You shove the way you're facing.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the
  thumb joystick, capped at full speed, and several controllers add up the same way. Browsers only offer
  controllers on https or localhost.
- **M and T** are left free for voice chat.

## Sounds

There's no music yet. `cues.ts` compares one state with the next to work out what happened, and the sounds are made by
`@lobster/game-sdk/synth` in `sounds.ts`:

- **Grandma** mumbles made-up syllables with each clue, higher when she's pleased and lower for "That's not it!"
- **A clue you match** adds a soft ding.
- **The hand:** a low hum as its shadow appears, and a whoosh as it drops.
- **A happy grab:** a quick run up when it's you, and two faint notes when it's someone else.
- **A toss:** a slide whistle.
- **A shove:** a thump (fainter for other people's), and a wobble down when you're the one shoved.
- **A hop**, two notes for a point, ticks and a longer note to start each round, and a tune at the end of one.
- **The win jingle** if you win.

## Tuning

The rules' numbers are all in `src/tuning.ts`:

| Setting | Value |
|---|---|
| `ROUND_CHOICES` | 5 or 8 (the first is the default; the manifest's `rounds` option must offer the same) |
| `READY_SECONDS` / `FIRST_READY_SECONDS` / `SCORES_SECONDS` / `OVER_SECONDS` | 4 / 8 / 6 / 9 s |
| `CLUE_TIMES` | 0.5, 3.5 and 6.5 s after "go" |
| `REACHES` / `FIRST_REACH` | 5 / 8.5 s after "go". At most as many reaches as `HAND_SPOTS` |
| `SHADOW_SECONDS` / `DROP_SECONDS` / `LIFT_SECONDS` | 2 / 0.3 / 1.7 s |
| `TOSS_LEFT` | A wrong item flies out with 0.95 s of the lift left |
| `HAND_REACH` / `HAND_WANDER` / `HAND_APART` | 1.7 / 0.45 / 3.5 m |
| `FIRST_POINTS` / `LATER_POINTS` / `STAY_POINTS` / `SHOVE_POINTS` | 3 / 2 / 1 / 1 |
| `SHOVE_COUNTS` | 2 s from a shove to a grab for it to score |
| `FIT_SHARE` | A third of the players |
| `ITEM_RADIUS` / `ITEM_HEIGHT` | 0.55 / 1.2 m |
| `GRAVITY` / `AIR_GRIP` / `SLIDE` | 20 / 0.35 of the grip in the air / 3.2 down slopes |
| `STEP_UP` / `BOUNCE` | Walk up ledges of 0.3 m / keep 0.35 of your speed off the sides |
| `EARLY_PRESS` / `INPUT_LASTS` | 0.15 s / 1.5 s before someone whose browser goes quiet stops |
| `SHOVE_WAIT` / `SHOVE_REACH` / `SHOVE_ARC` | 1.2 s / 1.75 m / 1.2 radians either side |
| `SHOVE_SPEED` / `SHOVE_LIFT` | 9.5 m/s across (divided by weight) / 3 m/s up |
| `DIZZY_SECONDS` / `DIZZY_STOP` | 0.4 s / 2 |
| `MAX_REWIND` | 0.3 s (see "Shoves and lag") |

Each item's numbers are in `ITEM_STATS`:

| Item | `speed` | `grip` | `stop` | `weight` | `hop` | `lurch` |
|---|---|---|---|---|---|---|
| Mint | 6.3 | 7 | 2.4 | 0.85 | 7.6 | 0 |
| Coin | 7 | 3.2 | 1.3 | 1 | 7.1 | 0 |
| Button | 6.2 | 4.6 | 1.8 | 0.95 | 8.4 | 0 |
| Keys | 5.6 | 10 | 8 | 1.35 | 7 | 0 |
| Lipstick | 6.8 | 11 | 6 | 1.15 | 7.3 | 0.45 |
| Gum | 5.7 | 15 | 16 | 1.2 | 7.7 | 0 |

The purse's size, slopes, pockets, starting spots and hand spots are in `purse.ts`. How things look is beside the code
that draws them: the cameras' tilts in `view.ts`, the hand's path in `hand.ts` and the purse's sides in `world.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which `test/match.test.ts` drives directly: the clues, the hand
  grabbing and missing, every kind of point, the shove's time limit, rounds ending early, the options, ties and people
  leaving. `test/deal.test.ts` checks the dealing for 2 to 8 players and both lengths of game.
- **Movement** is in `physics.ts`, shared with the browser. `test/physics.test.ts` checks nobody can get out, every item
  can hop onto the pockets, and none is much slower than the rest.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every
  10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], n }`, `{ hop: true }` and `{ shove: at }`.
- **Shoves and lag:** your screen shows rivals a moment in the past, so a shove says which moment (`at`) it was showing.
  The server judges it by where rivals were then, up to 0.3 s back.

### Browser

- **Your own item** moves, hops and lunges at once (`self.ts`), before the server hears about it, and the server's answer
  is blended in gently. `test/self.test.ts` checks the two agree over a slow connection. Shoves landing, grabs and
  points always wait for the server.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not
  by when they arrive. **The hand** is drawn as it is right now, since dodging it is what counts.
- **The hand's shadow** is painted by the lining's own material (`takeShadow` in `hand.ts`), so it follows the slopes and
  pockets.
- **The items** are built from simple shapes in `models.ts`, and the pictures on the cards are drawn from the same models
  when the game opens. Flat things (the coin, mint and keys) always turn their flat side a bit toward the camera, so they
  never look like a thin line.
- **The trait icons** are in `icons.ts`, used for both the clues and the cards.
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers). `test/gamepad.test.ts`
  checks the controller.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any
  device that can't keep up lowers its pixel count as it goes.

## Known issues

- **Not play-tested yet** by people: the items' balance, the shove, the hand's reach and timing are first guesses, and
  nobody has listened to the sounds.
- **With 4 players** only one fits each round (a quarter), and with 5, two do.
- **In the cutaway on a phone held upright** the purse is only as wide as the screen, so items are small. Holding the
  phone sideways, or the view from above, draws them bigger.
- **The hand hides** what's behind it for a moment as it drops and lifts.
