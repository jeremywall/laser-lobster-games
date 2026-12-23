# Haunted Burrito

Everyone is an ingredient in a burrito that somebody is eating. Glowing tooth marks show what the next bite
takes, and the whole burrito tips toward the mouth. Scramble, hold on, and be the last one inside. Get eaten
and you come back as a ghost, to haunt whoever's left.

The plan is issue #409, built in three stages. This is the first (#415): the burrito, bites from both ends,
tipping, grabbing, four ingredients that only look different, ghosts that nudge, and scoring. Still to come: bots,
a trick for every ingredient, four more of them, the ghosts' chill, hot sauce and squeezing (stage 2), and then shaking
and flipping, the drop on the floor, more foods, music and polish (stage 3).

2 to 8 players, with no bots yet. In the game browser it's tagged Party and Action (`src/manifest.ts`). It's 2D, drawn on a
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
| `play` | Up to 60 s | Bites, until one ingredient is left. |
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

So a round always ends within 60 s, even if nobody moves.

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
- **Someone hanging** who's nudged can't climb for 0.6 s.

### Points

| What | Points |
|---|---|
| Each player eaten before you | 1 |
| Being the last one left | 2 more |
| As a ghost, each player you nudged in the 3 s before they were eaten | 1 |

- **Eaten at the same moment:** neither outlasts the other. If that's the last of them, they share being last, and all get the 2.
- The most points after the last round wins. A tie is a shared win.

### People leaving

- Someone who leaves takes their points with them. If they were still in the burrito, nobody gets a point for outlasting them. If
  they'd already been eaten, they still count.
- If that leaves one ingredient, the round ends. When only one player is left, the game ends and they win.
- Someone whose browser goes quiet for 1.5 s stops and lets go.

## The ingredients

Bean, cheese, avocado and jalapeño. For now they only look different. Two players can be the same one, so each has an
outline in their color and a name over them. Yours is on a tag of your color, and says "You".

## What you can see

Everyone gets the same state (`Match.view()`), and there are no secrets in it: a bite is only in it once its tooth marks show.

- **The whole burrito, the hands and the mouth** are always on screen, level or tipped, on any screen. The camera (`view.ts`) moves in as the
  burrito gets shorter, up to 1.7 times closer, so people are bigger when it's most crowded. A test checks it at phone and computer sizes.
- **The eater** is only a mouth, two gloves and a napkin. Being eaten is a pop and some crumbs, and then you're a ghost.
- **The top:** a chip for each player with their score (the best ringed in gold, 👻 for a ghost, and 🗣️ while they talk in voice
  chat), and the round.
- **The help line** explains the controls as a round starts, naming the controller's buttons once one is used, and then says
  what to do: get out of the glowing part, wiggle, climb back in, pull someone in, or nudge.
- **"◀ Wiggle! ▶"** shows over you when someone's got you and you aren't gripping anything yourself.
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
- **Shake someone off:** wiggle left and right.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the
  thumb joystick, capped at full speed, and several controllers add up the same way. Browsers only offer
  controllers on https or localhost.
- **M and T** are left free for voice chat.

## Bots

None yet: they come in stage 2.

## Sounds

`cues.ts` compares one state with the next to work out what happened, and the sounds are made by
`@lobster/game-sdk/synth` in `sounds.ts`:

- **The burrito:** a long creak as it starts to tip, a chomp with some munching after, and a whoosh as it's turned around.
- **Your grip:** a little catch as you grab on, and a greasy squeak as it slips.
- **Being eaten:** a pop, bigger when it's you.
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
| `RADIUS` / `GRAVITY` / `WALK_SPEED` / `HOP_SPEED` | 2.4 / 62 / 13 / 33 |
| `WALK_GRIP` / `SLIDE_GRIP` | 5 / 3.2: lower slides further when it tips, walking and standing still |
| `BOUNCE` | 0.45 |
| `GRIP_SECONDS` / `GRIP_BACK_SECONDS` / `MIN_GRIP` | 4 s / 4 s / 0.1 of a grip |
| `TORTILLA_REACH` / `GRAB_REACH` / `ARM_LENGTH` | 2.2 / 1.6 / 2.2 |
| `WIGGLES` / `WIGGLE_SECONDS` / `SHAKEN_SECONDS` | 4 / 1.4 s / 1.5 s |
| `HANG_SECONDS` / `CLIMB_WAIT` / `RESCUE_REACH` | 2 s / 0.35 s / 10.5 |
| `GHOST_SPEED` / `NUDGE_REACH` / `NUDGE_SPEED` | 17 / 7 / 16 along and 8 up |
| `NUDGE_WAIT` / `FIRST_NUDGE_WAIT` / `NUDGE_PAIR_SECONDS` / `LOOSE_SECONDS` | 3 / 1 / 1 / 0.6 s |
| `FILLING_COUNT` / `FILLING_WEIGHT` | 9 / 0.3 of a player |

## How it's built

### Server

- **The rules** are in `Match` (`match.ts`), with no clock or network of their own, so the tests drive it directly.
- **When the bites come** is worked out at the start of a round by `planBites` in `burrito.ts`, and `tiltAt` says how far it's tipped at any moment.
- **The physics** (`physics.ts`) is our own: everything's a ball in a bumpy tube. The burrito stays level in the sums, and gravity
  turns instead. Positions are along the burrito and across it, so they don't change as it tips. Someone gripping can't be moved, and an arm is a
  tether with a longest length.
- **Ticks** are 50 ms (three physics steps each), kept on the clock by `Pace` from the game SDK. Each state is stamped with when its tick was due.

### Browser

- **Others** are drawn 100 ms in the past, gliding between states spaced by those stamps.
- **You** move at once, with the same physics (`self.ts`), bumping into others where they're drawn. The server's answers are compared with where
  you were back then, and the difference is blended in. While you're gripping, held or hanging, you're drawn where the server says.
- **Drawing:** `draw.ts` draws the burrito, the eater, everyone and the signs over them, `food.ts` the ingredients and ghosts, and `view.ts` is
  the camera. The words, buttons and scores are HTML over the canvas (`client.ts`, `style.css`).

## Known issues

- Nobody has played it with real people yet, so the numbers are guesses to tune on beta.
- When everyone's careful, the last few often reach the last bite and share being last. Stage 2's hot sauce and squeezing should break that up.
- With 8 people in the last bit of burrito, names overlap.
- On a phone held upright the burrito is small at first, since the whole of it has to fit across. It gets bigger as it's eaten, and
  sideways is roomier.
