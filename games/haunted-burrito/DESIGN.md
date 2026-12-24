# Haunted Burrito

Everyone is an ingredient in a burrito that somebody is eating. Glowing tooth marks show what the next bite
takes, and the whole burrito tips toward the mouth. Scramble, hold on, and be the last one inside. Get eaten
and you come back as a ghost, to haunt whoever's left. The next round it's a taco, and then a sub.

The plan is issue #409, built in three stages. The first (#415) was the burrito, bites from both ends, tipping,
grabbing, ghosts that nudge, and scoring. The second (#416) added bots, a trick for every ingredient, four more of
them, the ghosts' chill, hot sauce and squeezing. The third (#417) added turning it over, dropping it on the floor, the taco and the sub, music,
funny faces and the napkin wipe.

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
| `pick` | 10 s, or 1 s once everybody's said they're ready | What's being eaten this round, and pick an ingredient. You start on the one you had last time. |
| `ready` | 3 s | "Round 1: the burrito… 3", inside a whole one. You can already move about, hop and grab. |
| `play` | Up to 69 s | Bites, with trouble between some of them, and maybe a drop, until one ingredient is left. |
| `scores` | 7 s | Who was last, and then everyone's points and this round's in green. The burrito levels out, and nobody's eaten. |

Between rounds, the eater wipes the whole picture with a napkin. After the last round, `done` (10 s) shows the winner instead, then everyone goes back to the lobby.

## Rules

### The food

It's a different one each round: **the burrito, the taco, the sub**, and then the burrito again. Each is a tube of its own shape, bitten and tipped in
its own way. `burrito.ts` says what shape it is, for the server and the browser alike. An ingredient is 4.8 across. "The burrito" below means whichever it is.

| | Burrito | Taco | Sub |
|---|---|---|---|
| **Inside** | 52 long, 15 high | 48 long, 15 high in the middle | 58 long, 12.4 high |
| **What's different** | Soft and bumpy | Open along the top, so there's no ceiling to hold. The floor curves up to the ends, so people roll to the middle | Long and flat. The ceiling's low enough to grab in any hop |
| **Bites** | 10 | 8 big ones | 12 small ones. Four of them (the 2nd, 5th, 8th and 11th) are quick: 2.3 s after the one before |
| **Turned around** | Once, after 5 | Twice, after 3 and 6 | Once, after 6 |
| **Tips** | In 0.8 s, from 15° to 32° | Rocks 0.55 as far the wrong way for 0.6 s, and then the right way. From 18° to 34° | Slowly, in 1.6 s, from 11° to 25°. It stays tipped between two quick bites, which is longer than a grip lasts |
| **Trouble** | 4 a round | 3 | 4 |

- **The ends are rounded and closed** until they're bitten off. After that they're open, and you can fall out.
- **Loose filling** (9 bits of corn, onion and olive) rolls about in it. Pushing through a pile of it is slow, so hop over. It
  slides as the burrito tips, falls out of open ends and gets eaten.

### Bites

- **The first bite** is 8 s after "go", and each comes sooner after the last than the one
  before (the gap shrinks by 8% each time, not counting the quick ones).
- **The warning** is 2 s: tooth marks glow where the bite will cut, everything it'll take turns red, and the mouth opens wide. At
  the same moment the burrito starts to tip toward the mouth.
- **The bite** takes everyone whose middle is in that chunk, holding on or not, the filling in it, and anyone hanging from that end.
- **The eater turns it around** partway. There's a 3.2 s break: "They're turning it around! The
  other end's next". The gloves let go, the mouth slides away from one side and comes back at the other, and the next bites are
  from there. It starts on the left or the right at random.
- **Left stays left.** The picture isn't mirrored when it's turned around, so nobody's controls are suddenly backward: we go
  around with the burrito, and see the mouth come round to the other end.
- **There's always somewhere safe,** at least another bite's worth in one piece, until the last bite. That one takes everything.

Seconds after "go" that each bite comes, and how far it tips, with nothing else going on:

| Bite | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Burrito** | 8 | 15.4 | 22.1 | 28.4 | 34.1 | 42.6 | 47.4 | 51.9 | 56 | 59.8 | | |
| **Tips to** | 15° | 17° | 19° | 21° | 23° | 24° | 26° | 28° | 30° | 32° | | |
| **Taco** | 8 | 15.4 | 22.1 | 31.6 | 37.3 | 42.6 | 50.6 | 55.1 | | | | |
| **Tips to** | 18° | 20° | 23° | 25° | 27° | 29° | 32° | 34° | | | | |
| **Sub** | 8 | 10.3 | 17.7 | 24.4 | 26.7 | 33 | 41.9 | 44.2 | 49.5 | 54.3 | 56.6 | 61.1 |
| **Tips to** | 11° | 12° | 14° | 15° | 16° | 17° | 19° | 20° | 21° | 22° | 24° | 25° |

A gap that's too short for its trouble (below) is stretched to fit, 6.6 s from bite to bite, or 10.7 s for a drop. So the last bite comes
61 to 69 s after "go" for a burrito, 55 to 62 s for a taco and 62 to 69 s for a sub. A round always ends by then, even if nobody moves.

### Trouble between bites

Three or four of the gaps between bites have trouble in them (see the table above), picked at random each round, with at least one of each kind. There's never more than one
in a gap. It's never before the first bite, during a turn, between two quick bites, or once there are less than 14 units of burrito left. Its warning starts 0.5 s after a
bite and lasts 1.7 s, and then the trouble lasts 2 s, while the burrito's level. It's over at least 0.4 s before the next tooth marks show.
Arrows show which way it'll take you, and where it won't, nothing's drawn.

- **Hot sauce:** a bottle drips from the top, 60% of the way from the mouth to the other end, and then pours. It runs along the floor to the mouth and
  washes everyone standing in it that way, at 10 units a second. Walking against it just about works. Holding on works too, but your grip tires 1.4
  times as fast, and doesn't come back while you're in it. **Safe places:** behind the bottle, where it stays dry, or up in the air or on the ceiling.
- **Squeeze:** one glove slides to the middle and the other goes round to the top, and they push the floor and the ceiling in by 3.2 each (2.4 for a sub, and only the floor, by 3, for a taco).
  Everything between there and an open end squirts out at 15 units a second, faster than you can walk. **Safe places:** the tight bit in the middle, which
  glows green, holding on anywhere, or the end that's still closed.
- **Turned over:** the gloves jiggle it, "Over it goes!", and then it goes over in 0.55 s, so up is down and everyone tumbles onto the ceiling. You can walk and hop there. Then it goes
  back. Meanwhile it's shaken toward the mouth and back again, at up to 8 units a second, which tips out people within 5.5 of an open end (those parts turn purple). Left
  stays left, and people are always drawn the right way up. A taco has a napkin held over the top, so nobody falls out, but there's nothing to hold up there. **Safe
  places:** holding on, or away from the open ends. A grip with less than a quarter left slips as it goes over.

### Dropped on the floor

Seven rounds in ten have a drop, in a gap with no other trouble, after at least two bites. There's never more than one a round.

1. **"Butterfingers! Hold on!"** The gloves fumble it for 1.6 s, and then it falls for 0.5 s, when hardly anything weighs anything.
2. **Splat!** It splits open at any end that wasn't already. Holding on to the tortilla keeps you in. Of everyone who isn't, half (rounded up) spill out, the ones nearest
   an end first. The rest are only bounced. Anyone who was hanging from an end is spilled too.
3. **"Five-second rule! 5"** counts down. The floor's sticky, so people go at half speed. Run back to the end and press hop within 5 units of it to get back in, even if that end hasn't been
   bitten off. Anyone inside can pull you in, with Grab, just like someone hanging. Walking out of an open end now puts you on the floor.
4. **Ghosts get in the way:** a nudge pushes people away from the burrito, and a chill slows them to 0.55 of that speed. Either counts for the ghosts' point.
5. **It's picked up** after 5 s, by gloves that reach down from above. Anyone still on the floor is out. The splits are pinched shut again, and the next tooth marks show 1.1 s later.

### Tipping and moving

- It takes 0.8 s to tip, stays there until just after the bite, and takes 0.8 s to come back level.
- **Everything slides** toward the mouth while it's tipped, faster the steeper it is. You can still walk away from the mouth,
  slowly, even at the end.
- **Hop** from the ground, or from someone's head. A press up to 0.15 s early still counts, and so does one up to 0.1 s after
  walking off something.
- **Bumping:** there's no shove button. Walk into people to bounce off them and push them along. You can stand on them, too.

### Holding on

- **Hold Grab to grip the tortilla:** the floor, the ceiling (hop first, and not in a taco) or a closed end, within arm's reach. You stay exactly where you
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
| **Cheese** | Stretch | Up to 0.8 s | 7 s | Swings itself up to 16 units ahead along the ceiling (or a taco's rim), over everyone. Holding on, it pulls over the closest person in front instead, and then it's got hold of them. |
| **Avocado** | Slime | 2 s | 8 s | Leaves slime on the floor behind it for 5 s. Nobody else can hold the floor there, and their feet slip. |
| **Jalapeño** | Burn | At once | 9 s | Everyone within 9 units jumps, lets go, and can't grab for 1 s. It costs half of its own grip. |
| **Tomato** | Squirt | At once | 7 s | Shoves everyone in front, up to 14 units off and about level, and itself backward unless it's holding on. |
| **Rice** | Split | 2.5 s | 8 s | Everyone lets go of it and can't grab it. Three decoys that look just like it scatter, hop about and bump people. |
| **Lettuce** | Float | Up to 3 s | 8 s | Shoots up and drifts down, hardly sliding however far it's tipped, and over any sauce. |
| **Raisin** | ??? | | The trick's own | One of the seven others, at random, and never the same one two rounds running. Nobody's told which, even you, until it's used. |

- **Pulling or squirting someone who's holding on** doesn't move them, but costs them a quarter of a grip.
- **Decoys** fool everything: grabbing, nudging or chilling one only pops it, and uses up the nudge or chill. A burn pops them too. You see through your own.

### How often each one won

From 40 games of 5 rounds (200 rounds) between 8 bots, with one of each ingredient in every round. About 33 rounds each would be even, since
people sometimes share being last (54 of the 200). A round took 57 s on average, and half of the bots were out by 44 s. Of 320 people who were spilled, 12 didn't get back in.

| Ingredient | Rounds it was last in | Of those, on its own | Players it outlasted a round |
|---|---|---|---|
| **Cheese** | 52 | 27 | 3.6 |
| **Bean** | 43 | 25 | 3.3 |
| **Avocado** | 31 | 17 | 3.1 |
| **Jalapeño** | 31 | 18 | 3.5 |
| **Tomato** | 30 | 14 | 3 |
| **Lettuce** | 30 | 21 | 2.9 |
| **Raisin** | 27 | 15 | 3 |
| **Rice** | 21 | 9 | 2.8 |

Cheese looks strongest and rice weakest, though rice's decoys may do better against people than bots.

## What you can see

Everyone gets the same state (`Match.view()`). A bite is only in it once its tooth marks show, trouble once its warning does, and a raisin's trick once
it's been used. The one thing that's only hidden by how it's drawn is which rice is real.

- **The whole burrito, the hands and the mouth** are always on screen, level or tipped, on any screen, and so is all of the floor people can be on. The camera (`view.ts`) moves in as the
  burrito gets shorter, up to 1.7 times closer, so people are bigger when it's most crowded. A test checks it at phone and computer sizes.
- **The eater** is only a mouth, two gloves and a napkin. Being eaten is a pop and some crumbs, and then you're a ghost.
- **The top:** a chip for each player with their score (the best ringed in gold, 👻 for a ghost, and 🗣️ while they talk in voice
  chat), and the round.
- **The help line** explains the controls as a round starts, naming the controller's buttons once one is used, and then says
  what to do: get out of the glowing part, wiggle, climb back in, run back to the end, pull someone in, or nudge.
- **"◀ Wiggle! ▶"** shows over you when someone's got you and you aren't gripping anything yourself.
- **The trick button** says what your trick is (??? for a raisin that hasn't used it), and counts down the wait.
- **Faces:** each ingredient has its own: a bean's buck teeth, a cheese's raised eyebrow, a sleepy avocado, a jalapeño's mustache, a tomato's lashes, a rice's
  glasses, a lettuce with its tongue out, and a raisin's bushy eyebrows and beard. They go wide-eyed in the part about to be bitten and while hanging, grit their
  teeth while holding on, and see spirals while tumbling.
- **Ghosts keep a hint of who they were:** that face, and something of the ingredient, such as a tomato's leaves, a cheese's holes or a lettuce's frilly bonnet.
- **The napkin wipe** (`wipe.ts`) covers everything as one round changes to the next, pushed along by a glove. It fades instead for anyone whose device asks for less movement.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Picking an ingredient:** left and right step through them, or tap one. The hop button says you're ready.
- **Move:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad, or a thumb joystick that appears
  where you touch, anywhere but the buttons. Ghosts float in any direction, and up is always up the screen.
- **Hop, climb back in, or hop back in off the floor:** Space, ✕ (A), or the Hop button (it says Climb! when you're hanging, and Hop in! when you're on the floor).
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
- **Trouble:** they get behind the bottle or to the middle if it's close, and hold on if it isn't. When it's about to be turned over, they hold on if they're near an open end, and about half the time if they aren't.
- **Drops:** they think to hold on 55% of the time. Spilled, they take a moment to notice, and then run back and hop in.
- **In between** they wander, between 15% and 85% of the way from the mouth (20% to 65% once both ends are open).
- **Tricks** go off when they'd help: a bean or cheese far from safety, a jalapeño that's safe with others close by, a tomato with someone between it and
  the mouth, and so on. Now and then it's for no reason.
- **Ghosts** pick someone nearby, get behind them and nudge them toward the mouth, mostly during a bite, or away from the burrito if they're on the floor. They chill people who are holding on.
- **Mistakes:** they take 0.25 to 0.8 s to notice a warning, and 0.9 s more one time in 5. One time in 8 they stop just short of safety, and one time in 5 they let go before
  it's level again. They take 0.6 to 1.9 s to climb back in, which can be too late. Each walks at 82% to 100% of full speed.

## Sounds

`cues.ts` compares one state with the next to work out what happened, and the sounds are made by
`@lobster/game-sdk/synth` in `sounds.ts`:

- **The food:** a long creak as it starts to tip, a bite with some munching after (a chomp for the burrito, a crunch for the taco and a soft one for the sub), a happy "mm-mmm!"
  after every third bite, and a whoosh as it's turned around.
- **Your grip:** a little catch as you grab on, and a greasy squeak as it slips.
- **Being eaten:** a pop, bigger when it's you.
- **Tricks:** each has its own, such as a rumble, a rubber band, a hiss or a squelch. A decoy that's popped puffs.
- **Trouble:** drips and then a long pour, or gloves rubbing together and then a squash, or an excited rattle and then a whoop and some bumps.
- **A drop:** whoa-whoa-whoa, a slide whistle, a splat, a tick for each second, and a rising whistle as it's picked up.
- **The napkin:** a swish between rounds.
- **Chills:** falling chimes, with chattering teeth when it's you.
- **Nudges:** a ghostly giggle, with a boing when it's you who's nudged. A point for haunting is two notes.
- **Falling out,** being pulled back in, shaking someone off, hops (fainter for other people's), and ticks before a round.
- **A tune** at the end of each round, and the win jingle if you win.

**The music** (`music.ts`) is a haunted mariachi waltz of our own, sixteen bars in A minor: two trumpets, a strummed guitar, a fat bass, and a ghost who hums where the
trumpets stop for breath. It plays from picking an ingredient until the round's over, and speeds up as the food shrinks, from 260 to 450 half beats a minute. It goes muffled
while the food's on the floor. Its volume and pace are at the top of the file.

## Tuning

Every number is in `src/tuning.ts`. Distances are in units (above), and speeds in units a second.

| Setting | Value |
|---|---|
| `ROUND_CHOICES` | 3 or 5 (the first is the default; the manifest's `rounds` option must offer the same) |
| `PICK_SECONDS` / `ALL_READY_SECONDS` / `READY_SECONDS` / `SCORES_SECONDS` / `DONE_SECONDS` | 10 / 1 / 3 / 7 / 10 s |
| `OUTLAST_POINTS` / `LAST_POINTS` / `HAUNT_POINTS` | 1 / 2 / 1 |
| `HAUNT_SECONDS` | 3 s from a nudge to being eaten for it to score |
| `SHAPES` | What each food is like: its size, bumps, bites, turns, quick bites, tilts and how many troubles (see "The food") |
| `SKY` | 13: the highest anyone can go over a taco |
| `FIRST_BITE` / `BITE_SPEEDUP` / `WARNING_SECONDS` / `TURN_SECONDS` | 8 s / 0.92 / 2 s / 3.2 s |
| `QUICK_AFTER` / `TILT_QUICK` | 0.3 s from a bite to a quick one's warning / 0.8 s |
| `TILT_STAY` / `TILT_OUT` | 0.2 / 0.8 s |
| `TROUBLE_ROOM` | 14 |
| `TROUBLE_AFTER` / `TROUBLE_WARNING` / `TROUBLE_SECONDS` / `TROUBLE_REST` / `TROUBLE_RAMP` | 0.5 / 1.7 / 2 / 0.4 / 0.35 s |
| `SAUCE_FROM` / `SAUCE_DEPTH` / `SAUCE_SPEED` / `SAUCE_TIRES` | 0.6 of the way / 2 / 10 / 1.4 times |
| `SQUIRT_OUT_SPEED` | 15 |
| `SQUEEZE_WIDE` / `SQUEEZE_MOST` / `SQUEEZE_FLAT` | 0.3 of what's left, up to 8, each side / the middle half of that is flat, and safe |
| `FLIP_SECONDS` / `FLIP_GRIP` | 0.55 s to go over, and to come back / 0.25 of a grip |
| `SHAKE_SPEED` / `SHAKE_REACH` | 8 / 5.5 from an open end |
| `DRIFT_GRIP` | 5: how firmly sauce, squeezes and shaking carry you |
| `DROP_CHANCE` / `DROP_AFTER` | 0.7 of rounds / 2 bites |
| `FUMBLE_SECONDS` / `FALL_SECONDS` / `FLOOR_SECONDS` / `PICKUP_SECONDS` | 1.6 / 0.5 / 5 / 0.7 s |
| `FALL_WEIGHT` / `SPILL_SHARE` | 0.1 of the usual / 0.5 of whoever isn't holding on |
| `SPILL_SPEED` / `LAND_BOUNCE` | 18 to 25 along and 13 up / 13 |
| `FLOOR_PACE` / `FLOOR_CHILLED` / `FLOOR_REACH` | 0.5 of walking / 0.55 of that / 5 |
| `FLOOR_ROOM` / `GROUND_BELOW` | 16 past the end / 2.7 below the inside |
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
  it's tipped at any moment, `troubleAt` what trouble there is, and `dropAt` where a drop has got to.
- **Trouble** is part of the burrito's shape (`Tube`), so the physics is the same everywhere: `floorIn` and `ceilingIn` are the squeezed floor and ceiling, and
  `driftAt` how fast sauce or a squeeze carries something. Someone gripping goes up and down with the floor or ceiling they've got hold of.
- **Turning it over** only turns gravity: `weightIn` goes from 1 to -1, and `downIn` says which way everyone falls and hops. So for people inside, `y` is always across the
  burrito. For ghosts, and anyone hanging or on the floor, down is down the screen. `turnOf` goes between the two.
- **On the floor** is a mode of its own (`floor`), moved by `stepOutside` in `physics.ts` between the end of the burrito and the edge of the picture.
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
- **Drawing:** `draw.ts` draws the food, the eater, the kitchen floor, everyone and the signs over them, `food.ts` the ingredients and ghosts, and `view.ts` is
  the camera. The words, buttons and scores are HTML over the canvas (`client.ts`, `style.css`).

## Known issues

- Nobody has played it with real people yet, so the numbers are guesses to tune on beta.
- Nobody has listened to the music or the new sounds. Their loudness was measured, not heard.
- Bots nearly always make it back in off the floor, so drops may be too easy, or not, for people.
- Rice may be a bit weak, and cheese and bean a bit strong (see "How often each one won").
- When everyone's careful, the last few can still reach the last bite and share being last.
- With 8 people in the last bit of burrito, names overlap.
- On a phone held upright the burrito is small at first, since the whole of it has to fit across. It gets bigger as it's eaten, and
  sideways is roomier.
