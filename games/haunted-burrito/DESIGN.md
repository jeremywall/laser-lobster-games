# Haunted Burrito

Everyone is an ingredient in a burrito that somebody is eating. Glowing tooth marks show what the next bite
takes, and the whole burrito tips toward the mouth. Scramble, hold on, and be the last one inside. Get eaten
and you come back as a ghost, to haunt whoever's left.

The plan is issue #409, built in three stages. The first (#415) was the burrito, bites from both ends, tipping,
grabbing, ghosts that nudge, and scoring. The second (#416) added bots, a trick for every ingredient, four more of
them, the ghosts' chill, hot sauce and squeezing. Still to come: shaking and flipping, the drop on the floor, more
foods, music and polish (stage 3).

2 to 8 players, with bots to fill in, so one person can play. In the game browser it's tagged Party and Action (`src/manifest.ts`). It's 2D, drawn on a
canvas. Its controls, `gamepad.ts` and the way it hides lag are copied from [Grandma's Purse](../grandmas-purse/DESIGN.md)
(games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server
won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's
details panel, and it's beside the game's name at the top while playing.

## Lobby options

The host picks **Rounds**: **3** (default) or **5**.

## A game

| Phase | How long | What happens |
|---|---|---|
| `pick` | 10 s, or 1 s once everybody's said they're ready | Pick an ingredient. You start on the one you had last time. |
| `ready` | 3 s | "Round 1… 3", inside a whole burrito. You can already move about, hop and grab. |
| `play` | Up to 65 s | Bites, with trouble between some of them, until one ingredient is left. |
| `scores` | 7 s | Who was last, and then everyone's points and this round's in green. The burrito levels out, and nobody's eaten. |

After the last round, `done` (10 s) shows the winner instead, then everyone goes back to the lobby.

## Rules

### The burrito

- It's a long tube, 52 units from end to end and 15 across, with a soft, bumpy lining. An ingredient is 4.8 across.
  `burrito.ts` says what shape it is, for the server and the browser alike.
- **The ends are rounded and closed** until they're bitten off. After that they're open, and you can fall out.
- **Loose filling** (9 bits of corn, onion and olive) rolls about in it. Pushing through a pile of it is slow, so hop over. It
  slides as the burrito tips, falls out of open ends and gets eaten.

### Bites

- **Ten bites** eat it all, each a tenth of it. The first is 8 s after "go", and each comes sooner after the last than the one
  before (the gap shrinks by 8% each time).
- **The warning** is 2 s: tooth marks glow where the bite will cut, everything it'll take turns red, and the mouth opens wide. At
  the same moment the burrito starts to tip toward the mouth.
- **The bite** takes everyone whose middle is in that chunk, holding on or not, the filling in it, and anyone hanging from that end.
- **Halfway, the eater turns the burrito around.** After the fifth bite there's a 3.2 s break: "They're turning it around! The
  other end's next". The gloves let go, the mouth slides away from one side and comes back at the other, and the last five bites are
  from there. It starts on the left or the right at random.
- **Left stays left.** The picture isn't mirrored when it's turned around, so nobody's controls are suddenly backward: we go
  around with the burrito, and see the mouth come round to the other end.
- **There's always somewhere safe,** at least another bite's worth in one piece, until the last bite. That one takes everything.

| Bite | 1 | 2 | 3 | 4 | 5 | turn | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Seconds after "go"** | 8 | 15.4 | 22.1 | 28.4 | 34.1 | 35.1 to 38.3 | 42.6 | 47.4 | 51.9 | 56 | 59.8 |
| **Tips to** | 15° | 17° | 19° | 21° | 23° | level | 24° | 26° | 28° | 30° | 32° |

That's without any trouble. A gap that's too short for its trouble (below) is stretched to fit, 6.6 s from bite to bite, so the last bite comes
61 to 65 s after "go". A round always ends by then, even if nobody moves.

### Trouble between bites

Four of the gaps between bites have trouble in them, picked at random each round, with at least one of each kind. There's never more than one
in a gap. It's never before the first bite, during the turn, or once there are less than 15 units of burrito left. Its warning starts 0.5 s after a
bite and lasts 1.7 s, and then the trouble lasts 2 s, while the burrito's level. It's over at least 0.4 s before the next tooth marks show.
Arrows show which way it'll take you, and where it won't, nothing's drawn.

- **Hot sauce:** a bottle drips from the top, 60% of the way from the mouth to the other end, and then pours. It runs along the floor to the mouth and
  washes everyone standing in it that way, at 10 units a second. Walking against it just about works. Holding on works too, but your grip tires 1.4
  times as fast, and doesn't come back while you're in it. **Safe places:** behind the bottle, where it stays dry, or up in the air or on the ceiling.
- **Squeeze:** one glove slides to the middle and the other goes round to the top, and they push the floor and the ceiling in by 3.2 each.
  Everything between there and an open end squirts out at 15 units a second, faster than you can walk. **Safe places:** the tight bit in the middle, which
  glows green, holding on anywhere, or the end that's still closed.

### Tipping and moving

- It takes 0.8 s to tip, stays there until just after the bite, and takes 0.8 s to come back level.
- **Everything slides** toward the mouth while it's tipped, faster the steeper it is. You can still walk away from the mouth,
  slowly, even at the end.
- **Hop** from the ground, or from someone's head. A press up to 0.15 s early still counts, and so does one up to 0.1 s after
  walking off something.
- **Bumping:** there's no shove button. Walk into people to bounce off them and push them along. You can stand on them, too.

### Holding on

- **Hold Grab to grip the tortilla:** the floor, the ceiling (hop first) or a closed end, within arm's reach. You stay exactly where you
  are, however far it tips.
- **If someone's right in front of you when you press it,** you grab them as well. They can move about only as far as your arm reaches.
  In the air with no tortilla in reach, you hold only them.
- **A full grip lasts 4 s** and takes 4 s to come back, once you let go. A ring around you (and the Grab button) shows
  what's left. Run out and you slip: let go of the button before you can grab again, with at least a tenth of a grip.
- **Shaking someone off:** change direction 4 times within 1.4 s. That frees you from everyone holding you, and
  nobody can grab you for 1.5 s.

### Falling out

- Slide or walk out of an open end and you **hang from the edge** for 2 s, with a red ring counting down.
- **Hop** to climb back in (after the first 0.35 s). You vault in over the head of anyone by the edge.
- **Or be pulled in:** anyone in the burrito who presses Grab near that end pulls you in, instead of grabbing someone else.
- After that you're eaten.

### Ghosts

- **Everyone eaten is a ghost** until the next round. They float in any direction, inside the burrito or a little way
  outside it, through everything.
- **A nudge** pushes the closest ingredient within 7 units away from the ghost, about 5 units if they're on the ground. A dotted
  ring shows who it would be. Then the ghost waits 3 s (or 1 s after being eaten). With nobody in reach it isn't used up.
- **One nudge can't move someone who's gripping,** but if two ghosts nudge them within 1 s, they lose their grip and are pushed, and
  can't grab for 0.6 s.
- **A chill** (the trick button) makes the closest ingredient's grip tire twice as fast for 4 s, holding on or not. They turn blue, with snowflakes.
  Then the ghost waits 6 s (or 1 s after being eaten). It doesn't count as one of the two nudges, and does nothing to someone hanging.
- **Someone hanging** who's nudged can't climb for 0.6 s.

### Points

| What | Points |
|---|---|
| Each player eaten before you | 1 |
| Being the last one left | 2 more |
| As a ghost, each player you nudged or chilled in the 3 s before they were eaten | 1 |

- **Eaten at the same moment:** neither outlasts the other. If that's the last of them, they share being last, and all get the 2.
- The most points after the last round wins. A tie is a shared win.

### People leaving

- Someone who leaves takes their points with them. If they were still in the burrito, nobody gets a point for outlasting them. If
  they'd already been eaten, they still count.
- If that leaves one ingredient, the round ends. When only one player is left, the game ends and they win.
- Someone whose browser goes quiet for 1.5 s stops and lets go.

## The ingredients

Two players can be the same one, so each has an outline in their color and a name over them. Yours is on a tag of your color, and says
"You". They only differ by their trick. You can do it from inside the burrito, from 2 s after "go", and then it needs a wait, counted from when you
did it. Its name jumps out of whoever does one, so everyone knows what happened.

| Ingredient | Trick | Lasts | Wait | What it does |
|---|---|---|---|---|
| **Bean** | Roll | 1.2 s | 6 s | Rolls at 2.1 times walking speed, the way you push or face. It lets go to start, and grabbing again stops it. |
| **Cheese** | Stretch | Up to 0.8 s | 7 s | Swings itself up to 16 units ahead along the ceiling, over everyone. Holding on, it pulls over the closest person in front instead, and then it's got hold of them. |
| **Avocado** | Slime | 2 s | 8 s | Leaves slime on the floor behind it for 5 s. Nobody else can hold the floor there, and their feet slip. |
| **Jalapeño** | Burn | At once | 9 s | Everyone within 9 units jumps, lets go, and can't grab for 1 s. It costs half of its own grip. |
| **Tomato** | Squirt | At once | 7 s | Shoves everyone in front, up to 14 units off and about level, and itself backward unless it's holding on. |
| **Rice** | Split | 2.5 s | 8 s | Everyone lets go of it and can't grab it. Three decoys that look just like it scatter, hop about and bump people. |
| **Lettuce** | Float | Up to 3 s | 8 s | Shoots up and drifts down, hardly sliding however far it's tipped, and over any sauce. |
| **Raisin** | ??? | | The trick's own | One of the seven others, at random, and never the same one two rounds running. Nobody's told which, even you, until it's used. |

- **Pulling or squirting someone who's holding on** doesn't move them, but costs them a quarter of a grip.
- **Decoys** fool everything: grabbing, nudging or chilling one only pops it, and uses up the nudge or chill. A burn pops them too. You see through your own.

### How often each one won

From 10 games of 5 rounds (50 rounds) between 8 bots, with one of each ingredient in every round. About 9 rounds each would be even, since
people sometimes share being last. A round took 55 s on average, and half of the bots were out by 35 s.

| Ingredient | Rounds it was last in | Of those, on its own | Players it outlasted a round |
|---|---|---|---|
| **Bean** | 13 | 7 | 3.5 |
| **Avocado** | 12 | 5 | 3.3 |
| **Tomato** | 10 | 6 | 3.3 |
| **Raisin** | 10 | 6 | 3.3 |
| **Cheese** | 9 | 3 | 3.5 |
| **Jalapeño** | 7 | 3 | 2.8 |
| **Rice** | 7 | 0 | 2.5 |
| **Lettuce** | 6 | 4 | 2.9 |

With this few rounds, most of these differences could be luck. Rice looks the weakest, though its decoys may do better against people than bots.

## What you can see

Everyone gets the same state (`Match.view()`). A bite is only in it once its tooth marks show, trouble once its warning does, and a raisin's trick once
it's been used. The one thing that's only hidden by how it's drawn is which rice is real.

- **The whole burrito, the hands and the mouth** are always on screen, level or tipped, on any screen. The camera (`view.ts`) moves in as the
  burrito gets shorter, up to 1.7 times closer, so people are bigger when it's most crowded. A test checks it at phone and computer sizes.
- **The eater** is only a mouth, two gloves and a napkin. Being eaten is a pop and some crumbs, and then you're a ghost.
- **The top:** a chip for each player with their score (the best ringed in gold, 👻 for a ghost, and 🗣️ while they talk in voice
  chat), and the round.
- **The help line** explains the controls as a round starts, naming the controller's buttons once one is used, and then says
  what to do: get out of the glowing part, wiggle, climb back in, pull someone in, or nudge.
- **"◀ Wiggle! ▶"** shows over you when someone's got you and you aren't gripping anything yourself.
- **The trick button** says what your trick is (??? for a raisin that hasn't used it), and counts down the wait.
- **Faces** go wide-eyed in the part about to be bitten, and while hanging.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Picking an ingredient:** left and right step through them, or tap one. The hop button says you're ready.
- **Move:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad, or a thumb joystick that appears
  where you touch, anywhere but the buttons. Ghosts float in any direction, and up is always up the screen.
- **Hop, or climb back in:** Space, ✕ (A), or the Hop button (it says Climb! when you're hanging).
- **Grab (hold), or nudge as a ghost (each press):** F, the left mouse button anywhere, R2 (RT) or R1 (RB), or the Grab button, which
  becomes Nudge and counts down the wait.
- **Your trick, or a ghost's chill:** E, □ (X), or the Trick button, which is named after the trick.
- **Shake someone off:** wiggle left and right.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the
  thumb joystick, capped at full speed, and several controllers add up the same way. Browsers only offer
  controllers on https or localhost.
- **M and T** are left free for voice chat.

## Bots

`src/bot.ts`. The lobby's bots play as ingredients and then as ghosts. They pick any ingredient and are ready within 3 s, so they never hold anybody up.
They only know what's on the screen (`Match.view()`), so decoys fool them and a raisin bot doesn't know its trick until it's tried it.

- **Bites:** they run out of the glowing part and 1 to 4 units further, hopping over whatever's in the way, and hold on once they're there. Otherwise they
  don't grip, so it's full for the tilt.
- **Trouble:** they get behind the bottle or to the middle if it's close, and hold on if it isn't.
- **In between** they wander, between 15% and 85% of the way from the mouth (20% to 65% once both ends are open).
- **Tricks** go off when they'd help: a bean or cheese far from safety, a jalapeño that's safe with others close by, a tomato with someone between it and
  the mouth, and so on. Now and then it's for no reason.
- **Ghosts** pick someone nearby, get behind them and nudge them toward the mouth, mostly during a bite. They chill people who are holding on.
- **Mistakes:** they take 0.25 to 0.8 s to notice a warning, and 0.9 s more one time in 5. One time in 8 they stop just short of safety, and one time in 5 they let go before
  it's level again. They take 0.6 to 1.9 s to climb back in, which can be too late. Each walks at 82% to 100% of full speed.

## Sounds

`cues.ts` compares one state with the next to work out what happened, and the sounds are made by
`@lobster/game-sdk/synth` in `sounds.ts`:

- **The burrito:** a long creak as it starts to tip, a chomp with some munching after, and a whoosh as it's turned around.
- **Your grip:** a little catch as you grab on, and a greasy squeak as it slips.
- **Being eaten:** a pop, bigger when it's you.
- **Tricks:** each has its own, such as a rumble, a rubber band, a hiss or a squelch. A decoy that's popped puffs.
- **Trouble:** drips and then a long pour, or gloves rubbing together and then a squash.
- **Chills:** falling chimes, with chattering teeth when it's you.
- **Nudges:** a ghostly giggle, with a boing when it's you who's nudged. A point for haunting is two notes.
- **Falling out,** being pulled back in, shaking someone off, hops (fainter for other people's), and ticks before a round.
- **A tune** at the end of each round, and the win jingle if you win.

There's no music yet: that's stage 3.

## Tuning

Every number is in `src/tuning.ts`. Distances are in units (above), and speeds in units a second.

| Setting | Value |
|---|---|
| `ROUND_CHOICES` | 3 or 5 (the first is the default; the manifest's `rounds` option must offer the same) |
| `PICK_SECONDS` / `ALL_READY_SECONDS` / `READY_SECONDS` / `SCORES_SECONDS` / `DONE_SECONDS` | 10 / 1 / 3 / 7 / 10 s |
| `OUTLAST_POINTS` / `LAST_POINTS` / `HAUNT_POINTS` | 1 / 2 / 1 |
| `HAUNT_SECONDS` | 3 s from a nudge to being eaten for it to score |
| `HALF_LENGTH` / `HALF_HEIGHT` | 26 / 7.5 |
| `BUMPS` | Two waves in the lining, 0.16 and 0.12 high |
| `BITES` / `TURN_AFTER` | 10 / 5 |
| `FIRST_BITE` / `BITE_SPEEDUP` / `WARNING_SECONDS` / `TURN_SECONDS` | 8 s / 0.92 / 2 s / 3.2 s |
| `FIRST_TILT` → `LAST_TILT` | 15° → 32° |
| `TILT_IN` / `TILT_STAY` / `TILT_OUT` | 0.8 / 0.2 / 0.8 s |
| `TROUBLE_COUNT` / `TROUBLE_ROOM` | 4 gaps a round / 15 |
| `TROUBLE_AFTER` / `TROUBLE_WARNING` / `TROUBLE_SECONDS` / `TROUBLE_REST` / `TROUBLE_RAMP` | 0.5 / 1.7 / 2 / 0.4 / 0.35 s |
| `SAUCE_FROM` / `SAUCE_DEPTH` / `SAUCE_SPEED` / `SAUCE_TIRES` | 0.6 of the way / 2 / 10 / 1.4 times |
| `SQUEEZE_IN` / `SQUIRT_OUT_SPEED` | 3.2 / 15 |
| `SQUEEZE_WIDE` / `SQUEEZE_MOST` / `SQUEEZE_FLAT` | 0.3 of what's left, up to 8, each side / the middle half of that is flat, and safe |
| `DRIFT_GRIP` | 5: how firmly sauce and squeezes carry you |
| `RADIUS` / `GRAVITY` / `WALK_SPEED` / `HOP_SPEED` | 2.4 / 62 / 13 / 33 |
| `WALK_GRIP` / `SLIDE_GRIP` | 5 / 3.2: lower slides further when it tips, walking and standing still |
| `BOUNCE` | 0.45 |
| `GRIP_SECONDS` / `GRIP_BACK_SECONDS` / `MIN_GRIP` | 4 s / 4 s / 0.1 of a grip |
| `TORTILLA_REACH` / `GRAB_REACH` / `ARM_LENGTH` | 2.2 / 1.6 / 2.2 |
| `WIGGLES` / `WIGGLE_SECONDS` / `SHAKEN_SECONDS` | 4 / 1.4 s / 1.5 s |
| `HANG_SECONDS` / `CLIMB_WAIT` / `RESCUE_REACH` | 2 s / 0.35 s / 10.5 |
| `GHOST_SPEED` / `NUDGE_REACH` / `NUDGE_SPEED` | 17 / 7 / 16 along and 8 up |
| `NUDGE_WAIT` / `FIRST_NUDGE_WAIT` / `NUDGE_PAIR_SECONDS` / `LOOSE_SECONDS` | 3 / 1 / 1 / 0.6 s |
| `CHILL_WAIT` / `CHILL_SECONDS` / `CHILL_TIRES` | 6 s / 4 s / 2 times |
| `FIRST_TRICK_WAIT` / `TRICK_WAITS` / `TRICK_SECONDS` | 2 s / in the ingredients' table / the same |
| `ROLL_PACE` | 2.1 |
| `STRETCH_REACH` / `REEL_SPEED` / `REEL_END` / `TUG` | 16 / 36 / 9 / 0.25 of a grip |
| `SLIME_SIZE` / `SLIME_SECONDS` / `SLIME_GRIP` | 1.9 each side / 5 s / 0.28 of the usual |
| `BURN_REACH` / `BURN_COST` / `BURN_JUMP` / `BURN_LOOSE` | 9 / 0.5 of a grip / 7 along and 13 up / 1 s |
| `JUICE_REACH` / `JUICE_HIGH` / `JUICE_SPEED` / `JUICE_BACK` | 14 / 4.2 up or down / 23 along and 7 up / 12 |
| `DECOYS` | 3 |
| `FLOAT_JUMP` / `FLOAT_WEIGHT` / `FLOAT_FALL` | 24 / 0.18 of the usual / 4 |
| `FILLING_COUNT` / `FILLING_WEIGHT` | 9 / 0.3 of a player |

## How it's built

### Server

- **The rules** are in `Match` (`match.ts`), with no clock or network of their own, so the tests drive it directly.
- **When the bites come** is worked out at the start of a round by `planBites` in `burrito.ts`, with the trouble that `dealTroubles` picked. `tiltAt` says how far
  it's tipped at any moment, and `troubleAt` what trouble there is.
- **Trouble** is part of the burrito's shape (`Tube`), so the physics is the same everywhere: `floorIn` and `ceilingIn` are the squeezed floor and ceiling, and
  `driftAt` how fast sauce or a squeeze carries something. Someone gripping goes up and down with the floor or ceiling they've got hold of.
- **What tricks do** is in `tricks.ts`, for the server. How rolling, floating and slime change the way someone moves is in `step` in `physics.ts`, for the browser too.
- **The physics** (`physics.ts`) is our own: everything's a ball in a bumpy tube. The burrito stays level in the sums, and gravity
  turns instead. Positions are along the burrito and across it, so they don't change as it tips. Someone gripping can't be moved, and an arm is a
  tether with a longest length.
- **Ticks** are 50 ms (three physics steps each), kept on the clock by `Pace` from the game SDK. Each state is stamped with when its tick was due.

### Browser

- **Others** are drawn 100 ms in the past, gliding between states spaced by those stamps.
- **You** move at once, with the same physics (`self.ts`), bumping into others where they're drawn. The server's answers are compared with where
  you were back then, and the difference is blended in. While you're gripping, held, swinging or hanging, you're drawn where the server
  says. `flung` counts the times something sent you flying, so your browser takes on that speed all at once.
- **Drawing:** `draw.ts` draws the burrito, the eater, everyone and the signs over them, `food.ts` the ingredients and ghosts, and `view.ts` is
  the camera. The words, buttons and scores are HTML over the canvas (`client.ts`, `style.css`).

## Known issues

- Nobody has played it with real people yet, so the numbers are guesses to tune on beta.
- Rice may be a bit weak and bean a bit strong (see "How often each one won").
- When everyone's careful, the last few can still reach the last bite and share being last.
- With 8 people in the last bit of burrito, names overlap.
- On a phone held upright the burrito is small at first, since the whole of it has to fit across. It gets bigger as it's eaten, and
  sideways is roomier.
