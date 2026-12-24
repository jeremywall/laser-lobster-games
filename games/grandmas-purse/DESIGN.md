# Grandma's Purse

Everyone is a loose item at the bottom of Grandma's giant purse. Grandma gives three clues about what she
wants, and then her enormous hand comes down. If the clues fit you, get grabbed. If they don't, stay well away,
or you'll be tossed out.

The plan is issue #398, built in three stages, all done: the purse, both views, six items, the clues, the hand and scoring
(#399), then bots, a trick for every item, six more items and loose junk (#400), and then weird rounds, six weird items,
odd events, music and polish (#401).

2 to 8 players, with bots to fill in, so one person can play. In the game browser it's tagged Party and Action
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

Between rounds, and at the end, **Grandma peers in** over the far side of the purse to see what she's got.

### It gets weirder

- **The items:** the first rounds are all ordinary ones, weird ones creep in partway, and the last round is all weird. Every
  round in between has at least one of each. With 8 players, this many are weird (`weirdCount` in `deal.ts`):

| Rounds | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| **5** | 0 | 0 | 2 | 5 | 8 | | | |
| **8** | 0 | 0 | 0 | 1 | 3 | 5 | 6 | 8 |

- **The card before the round** says when it starts, and when it's the last round.
- **The music** goes further out of tune, with more boings.
- **Odd events** start (below).

### Odd events

In the second half of the game (rounds 3 to 5 of 5, or 5 to 8 of 8), three in four rounds have one, and the last always does. There's
never more than one a round, or the same one twice running. Grandma says what's coming 1.5 s before, with a sound, and the help
line says what to do.

| Event | What happens | How long |
|---|---|---|
| **She shakes the purse** | Three jolts, 0.6 s apart, throw everyone and all the loose junk the same way. You can still steer | 1.8 s, from 0.2 s before a shadow |
| **Both hands** | Her other hand comes down at the same time as the first, at least 3.5 m away. Each grabs whoever is closest to it | 2 reaches |
| **Lights out** | She shuts the purse, and it's black but for a little round you. The next shadow has already begun when it opens, with 1.4 s left before the hand closes | 1.5 s, from 0.6 s before a shadow |

Each goes with the first or second reach. If only one player fits, it's always the first, since the round could be over after that.
An event stops if the round ends. Being shaken into the hand scores nobody a point. **Two right items** picked at the same
moment are both first, so they get 3 each.

### The clues

- Grandma gives **three clues**, 0.5, 3.5 and 6.5 seconds into the round, each an icon and a few words in her speech
  bubble. They stay up for the rest of the round.
- **You fit if your item has all three traits.** The clue the most players match comes first, so several people think
  it's them until the last one.
- **Your card** is always on screen (bottom left): your item's picture, name, three traits and trick. Traits she's called get a
  ✓, and it says how many match so far, then "It's you!" or "Not you". The trick has a ✓ when it's ready, and counts down
  its wait when it isn't. The clues in the bubble get a ✓ or ✗ for you
  too.

### Dealing (`deal.ts`)

- **About a third of the players fit** (`players / 3`, rounded, and at least one): 1 of 2, 3 or 4 players, 2 of 5, 6
  or 7, and 3 of 8. Everyone who fits is the same item.
- **It evens out:** whoever has fitted least goes first, with a little luck, so someone one turn ahead can still be picked
  and nobody can be sure from the rounds before. The last two rounds are strict. If nobody leaves, everyone's turns are
  within one of each other by the end.
- **She wants a weird item** more often the weirder the round is, if there are enough of them for everyone who fits.
- **You're never the same item twice running.** People who don't fit are spread over the other items. Three in four of them
  get one that shares a trait or two with what she wants (if there is one of the right sort, ordinary or weird), so they think it's them for a while (`ODD_ONES`).

### The hand

- It reaches in **up to 5 times**, 4 seconds apart, with the first shadow 8.5 s into the round.
- **A shadow** shows where for 2 seconds, with a ring as far as the hand can reach. The ring is white until you know, then
  green if it's you she wants and red if it isn't. Then the hand drops in 0.3 s and closes.
- **It grabs whoever is closest to its palm**, within 1.7 m across the floor. Neither hopping nor hiding under
  junk dodges it, and only the button's trick is high enough to. With nobody in
  reach it grabs nothing: "Hmm, nothing there."
- **Where:** nine spots around the purse, two of them on the pockets. It never uses one twice in a round, and each is
  at least 3.5 m from the last (then up to 0.45 m off, at random). It never aims at players.
- **A right item:** she says something about it, such as "Now, where did I park?" for her keys (`hooray` in `items.ts`), and it's lifted
  out happily.
- **A wrong item:** "A mint? That's not it!", and after a look it's tossed out over the side. That player watches the rest of the
  round, and is back for the next.
- **The round ends** once every right item has been picked, or after the last reach.

### Points

| What | Points |
|---|---|
| Fit, and picked first | 3 |
| Fit, and picked later | 2 |
| Didn't fit, and still in the purse at the end of the round | 1 |
| A wrong item you shoved, or moved with a trick, is grabbed within 2 s | 1 |

The tricks that move people are the mint's blast, the coin's roll, the gum's pull (which counts from when it lets go), the goldfish's
splash, Grandpa's cane, the smaller purse's spit, the sandwich's smell (from when they're out of it) and the dentures' nip.
Only the last person to move them counts, whether or not that person fits. Fitting and never being picked scores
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
| **Tissues** | Paper, bends, see-through | A squashy pack. Soft, light and easy to steer |
| **Coupon** | Paper, bends, pink | Flutters along. Quick, but slides a bit and is the easiest to shove |
| **Pen** | Long and thin, see-through, pink | Glides point first. Nearly as fast as the coin, and rolls on nearly as far |
| **Hairpin** | Long and thin, shiny, bends | Springs along in little bounds, unevenly |
| **Glasses** | Round, shiny, see-through | Scuttle along on their arms. Turn sharply |
| **Perfume** | Round, smells nice, see-through | Waddles. Slow, but heavy, so as hard to shove as the keys |

And the weird ones:

| Item | Traits | How it moves |
|---|---|---|
| **Goldfish in a bag** | Alive, see-through, stinks | Sloshes about. Quick enough, but turns wide and slides on |
| **Tiny Grandpa** | Alive, married her, very old | Walks on two legs. Turns sharply and stops dead |
| **Smaller purse** | Bites, pink, jingles | Waddles. Slow, but as hard to shove as the keys |
| **Sandwich from 1987** | Alive, very old, stinks | Flops along, followed by flies |
| **Dentures** | Bites, married her, pink | Chatter along in quick, uneven bites. Light |
| **Very old phone** | Very old, jingles, has holes | Shuffles along, giving a ring now and then. Heavy |

Grandma's weird clues are "It shouldn't be alive", "It stinks!", "I married it" (the dentures are Grandpa's), "It's older than me"
and "It bites!".

No two items share all three traits, and every trait belongs to at least two items (`items.ts`). Each weird item shares a trait with
at least two other weird ones, so the last round still keeps people guessing. They all cross the
purse in 1.35 to 1.55 s. Two players can be the same item, so each has a ring under them and a name over
them in their color. Yours is bigger, with a white edge, and says "You".

### Moves

- **Move** in any direction. Slopes pull you a little toward the middle.
- **Hop** to get onto a pocket or over someone. There's no wait: hop again as soon as you land.
- **Shove** sends anyone up to 1.75 m in front of you (within about 70° either side) flying. Light items go further.
  They can't steer for 0.4 s. You can shove again after 1.2 s.
- A hop or shove pressed up to 0.15 s too early still counts, as soon as it can.

### Tricks

Each item has one, on its own button. Then it has to wait, counted from when the trick starts.

| Item | Trick | What it does | Wait |
|---|---|---|---|
| **Mint** | Fresh blast | Blows everyone within 2.7 m back, a bit less hard than a shove, but all round | 6 s |
| **Coin** | Speedy roll | 1.6 times as fast for 1.2 s, steering better too. Knocks over anyone it runs into | 6 s |
| **Button** | Big bounce | Bounces nearly 4 m up. The hand can't catch it while it's more than 1.9 m off the ground, about 1 s | 6 s |
| **Keys** | Loud jingle | Everyone within 3 m freezes for 0.9 s: no moving, hopping, shoving or tricks. A shove sets them loose | 7 s |
| **Lipstick** | Slippery streak | 1.3 times as fast for 1.4 s, drawing a streak that lasts 6 s. Rivals on it can hardly turn or stop | 6 s |
| **Gum** | Sticky | Sticky for 1.2 s. The first rival within 1.7 m sticks to it and is dragged along for 2 s | 7 s |
| **Tissues** | Hide | A tissue pops out and covers it for 4 s, or until it hops or shoves. It hides it, and takes one shove for it | 8 s |
| **Coupon** | Float | Hops, then glides down slowly, 1.25 times as fast and steering well. In the air, it just starts to glide | 5 s |
| **Pen** | Ink blot | Squirts a blot 1.7 m ahead that lasts 5 s. Rivals in it go at 0.4 of their speed | 6 s |
| **Hairpin** | Long jump | Springs about 6 m forward, or the way you're steering | 5 s |
| **Glasses** | Peek | Only you see a ring where the hand goes next, until its shadow shows (6 s at most) | 8 s |
| **Perfume** | Spray | Leaves a cloud for 5 s that hides who's in it, and names, from rivals. You see through your own | 8 s |
| **Goldfish** | Splash | Washes everyone within 2.3 m back, more gently than the mint, and leaves a puddle for 4 s, as slippery as a streak | 7 s |
| **Tiny Grandpa** | Shoo! | Shakes his cane for 1.8 s, and sends off anyone who comes within 1.7 m | 8 s |
| **Smaller purse** | Gulp | Opens wide for 0.9 s. It swallows the first rival within 1.6 m, carries them for 1 s and spits them out in front | 7 s |
| **Sandwich** | Big stink | Leaves a smell for 3.5 s that drives rivals out of it, 2.3 m each way | 8 s |
| **Dentures** | Nip | 1.3 times as fast for 1.5 s. Whoever they run into jumps in the air | 6 s |
| **Old phone** | Ring ring! | Shuffles off by itself for 1.6 s, 1.35 times as fast. You can steer it. Rivals within 2.6 m can't shove or do tricks until it's stopped or they're clear | 7 s |

- **Your own** streak, ink, cloud, puddle and smell don't bother you.
- **Inside a smaller purse** you can't do anything, and nothing can happen to you: the hand can't grab you, and shoves hit the purse. You're out
  at once if the purse is shoved, frozen, grabbed or leaves.
- **Someone hiding** under the tissue pack's own tissue isn't swallowed. The purse only gets the tissue.
- **You can't start one** while you're dizzy from a shove or frozen. The bounce and the long jump need the ground.
- **The gum comes unstuck** if either of them is shoved, picked up or leaves, if the gum is frozen, or if they end up 2.8 m
  apart.
- **The glasses** aren't used up if there's no reach left to see.
- **The hand's shadow** shows on top of ink, streaks and junk, so they never hide it. A cloud can.

### Loose junk

Nine tissues, wrappers and receipts lie about, somewhere new each round (`junk.ts`).

- **Push it** by walking into it. A shove or the mint's blast sends it flying.
- **Hide under it** by coming down from a hop onto it. It goes where you go, and rivals see only the junk: not you, your ring
  or your name. You see through your own.
- **It comes off** when you hop, shove, do a trick or are shoved. It only hides you: just the tissue from the tissue pack's own
  trick takes a shove for you.
- **Junk that falls on someone** covers them.
- **It doesn't stop the hand.** If it grabs you, your junk is left behind.

## Bots

They're in `bot.ts`, and only know what a player could: the clues so far, the shadow, and rivals they can see, a little
late. They can't see anyone under junk or in a rival's cloud, or anything at all with the lights out. With both hands in, they mind the
closer one.

- **Working it out:** each clue takes them 0.4 to 1.6 s. Until they know, they wander near the middle.
- **If they fit** they go for the shadow, aiming a bit off the middle, and shove or trick rivals who are in the way.
- **If they don't** they get out from under it, then try to get round behind a wrong rival and shove them in as it closes.
- **Tricks** are saved for when they'd help: the button bounces as the hand closes, and the coin rolls when it has far to go.
- **They go and hide** under junk now and then while they wait.
- **Mistakes:** they notice each shadow 0.4 to 1.5 s late and miss 15% altogether. In 15% of rounds they get the clues
  wrong until the second shadow. They go at 70% to 90% of full speed, each bot at its own.

In test games of only bots, nearly every bot that fits is picked in the end, after 2 or 3 reaches, and about 1 in 12 that
don't is tossed out. Each item does about as well as the others, weird ones too: about 1.35 to 1.6 points a round.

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
before its shadow shows. That's sent only to someone peeking through the glasses.

- **The top:** a chip for each player with their score (the best is ringed in gold, a ★ was picked this round, someone
  tossed out is crossed out, and 🗣️ shows while they talk in voice chat), the round, and ✋ with the reaches left.
- **What happened to you** comes up big: "Picked!" or "That's not it!", and points float up from whoever scored.
- **The help line** at the bottom explains the controls for the first 6 s, naming the controller's buttons once one is
  used, and then says what to do.
- **The waits** drain down the Shove and Trick buttons, and the trick's drains across your card too.
- **Frozen** people shiver, with a "!" over them. Anyone who can't think for a phone's ringing has a "♪".
- **Funny faces:** items have googly eyes and most have a mouth. They look about and blink, go wide-eyed under a shadow (whether
  or not they fit), roll their eyes when they're shoved, grin when they're picked and droop when they're not.
- **The odd event's** words come up under the clues.
- **On a computer or a sideways tablet** your card stands at the left and the buttons at the right, clear of the purse.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Move:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad (full
  speed, eight directions) or a thumb joystick that appears where you touch the left half of the screen.
- **Hop:** Space, ✕ (A), or the Hop button.
- **Shove:** F, a mouse click anywhere, R2 (RT) or R1 (RB), or the Shove button. You shove the way you're facing.
- **Trick:** E, □ (X), or the Trick button, which shows your trick's picture.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the
  thumb joystick, capped at full speed, and several controllers add up the same way. Browsers only offer
  controllers on https or localhost.
- **M and T** are left free for voice chat.

## Sounds

**The music** (`music.ts`) is a silly oom-pah tune on a kazoo. It speeds up as the hand comes down, to nearly twice as fast as it closes, and
calms down again after. It goes further out of tune as the game gets weirder, and muffled while the purse is shut.

`cues.ts` compares one state with the next to work out what happened, and the sounds are made by
`@lobster/game-sdk/synth` in `sounds.ts`:

- **Grandma** mumbles made-up syllables with each clue, higher when she's pleased and lower for "That's not it!"
- **A clue you match** adds a soft ding.
- **The hand:** a low hum as its shadow appears, and a whoosh as it drops.
- **A happy grab:** a quick run up when it's you, and two faint notes when it's someone else.
- **A toss:** a slide whistle.
- **A shove:** a thump (fainter for other people's), and a wobble down when you're the one shoved.
- **Tricks:** each has its own, such as a gust, a boing or a rattle of keys. Other people's are fainter, except the jingle.
- **Each item** has a sound of its own as well, such as a coin spinning or a phone ringing. You hear yours when you find out what you are, and
  anyone's when they're picked up. A very old phone in the purse gives a faint ring every 4 s.
- **Odd events:** a warning for each, a rattle for each jolt, and the zipper shutting and opening.
- **Being swallowed**: a gulp.
- **Being frozen**, gum sticking, and a rustle as you go under some junk.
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
| `WEIRD_FROM` | Weird items start a third of the way through |
| `EVENT_CHANCE` / `EVENT_WARNING` / `EVENT_REACHES` | 0.75 / 1.5 s / goes with one of the first 2 reaches |
| `EVENTS` | When each odd event starts, and how long it lasts (see "Odd events") |
| `JOLT_EVERY` / `JOLT_SPEED` / `JOLT_LIFT` | 0.6 s / 5 m/s across / 4.5 m/s up |
| `ITEM_RADIUS` / `ITEM_HEIGHT` | 0.55 / 1.2 m |
| `GRAVITY` / `AIR_GRIP` / `SLIDE` | 20 / 0.35 of the grip in the air / 3.2 down slopes |
| `STEP_UP` / `BOUNCE` | Walk up ledges of 0.3 m / keep 0.35 of your speed off the sides |
| `TRICK_STATS` | How long each trick lasts, and its wait (see "Tricks") |
| `BLAST_…`, `ROLL_…`, `BOUNCE_UP`, `OVER_HAND`, `JINGLE_REACH`, `FREEZE_…`, `DRAW_SPEED`, `STREAK_…`, `STICK_…`, `PULL…`, `FLOAT_…`, `INK_…`, `LEAP_…`, `CLOUD_…`, `SPLASH_…`, `PUDDLE_…`, `SHOO_…`, `GULP_…`, `SPIT_…`, `STINK_…`, `NIP_…`, `RING_…` | The rest of each trick's numbers |
| `JUNK_COUNT` / `JUNK_MOST` | 9 pieces to start with / 14 at most, with popped tissues |
| `JUNK_COVERS` | Land within 0.8 m of a piece to be under it |
| `JUNK_RADIUS` / `JUNK_STOP` / `JUNK_GRAVITY` / `JUNK_FALL` / `JUNK_SHOVED` / `JUNK_LIFT` | 0.4 m / 4 / 11 / 4 m/s at most / 6.5 m/s across / 5 m/s up |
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
| Tissues | 6 | 9 | 8 | 0.85 | 7.5 | 0 |
| Coupon | 6.4 | 5.5 | 3 | 0.8 | 7.9 | 0 |
| Pen | 6.9 | 4.2 | 1.5 | 1.05 | 7.2 | 0 |
| Hairpin | 6.5 | 12 | 8 | 0.95 | 8 | 0.35 |
| Glasses | 5.8 | 13 | 11 | 1.05 | 7.3 | 0 |
| Perfume | 5.7 | 8.5 | 6 | 1.35 | 7 | 0 |
| Goldfish | 6.4 | 4.4 | 2 | 1 | 7.9 | 0 |
| Tiny Grandpa | 5.8 | 14 | 14 | 0.95 | 7.2 | 0 |
| Smaller purse | 5.7 | 8 | 6 | 1.35 | 7.1 | 0 |
| Sandwich | 6.1 | 7 | 5 | 1.1 | 7.3 | 0 |
| Dentures | 6.6 | 12 | 8 | 0.9 | 7.9 | 0.35 |
| Old phone | 5.9 | 9 | 7 | 1.35 | 7 | 0.2 |

The bots' numbers are at the top of `bot.ts`. The purse's size, slopes, pockets, starting spots and hand spots are in `purse.ts`. How things look is beside the code
that draws them: the cameras' tilts in `view.ts`, the hand's path in `hand.ts` and the purse's sides in `world.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which `test/match.test.ts` drives directly: the clues, the hand
  grabbing and missing, every kind of point, the shove's time limit, rounds ending early, the options, ties and people
  leaving. `test/deal.test.ts` checks the dealing for 2 to 8 players and both lengths of game, and the mix of weird items by round.
- **Movement** is in `physics.ts`, shared with the browser. `test/physics.test.ts` checks nobody can get out, every item
  can hop onto the pockets, and none is much slower than the rest.
- **Tricks:** what they do to other people is in `match.ts`, and how they change your own moves is in `tricks.ts`, shared with the
  browser. What they leave behind (streaks, ink, clouds, puddles and smells) is `zones` in the state. `test/tricks.test.ts` checks each one
  starting, ending and waiting, and a rival being moved into the hand.
- **Odd events** are planned when the round is dealt (`planEvent`), and `eventNow` says whether one's happening. Her other hand is `other`, which
  always does the same as `hand`. `test/events.test.ts` checks each one starting and ending.
- **Junk** is moved by `junk.ts`, checked by `test/junk.test.ts`.
- **Bots** press the same buttons as people (`Bot.think`, once a tick). `test/bot.test.ts` plays whole games with 2 to 8 of them.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every
  10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], n }`, `{ hop: true }`, `{ shove: at }` and `{ trick: at }`.
- **Shoves and lag:** your screen shows rivals a moment in the past, so a shove says which moment (`at`) it was showing.
  The server judges it by where rivals were then, up to 0.3 s back. The mint's blast and the keys' jingle work the same way.

### Browser

- **Your own item** moves, hops, lunges and does its trick at once (`self.ts`), before the server hears about it, and the server's answer
  is blended in gently. `test/self.test.ts` checks the two agree over a slow connection. Shoves landing, grabs and
  points always wait for the server, and so does what a trick does to anyone else. While you're stuck to someone's gum or in someone's purse, you're
  drawn where the server says, like everyone else.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not
  by when they arrive. **The hand** is drawn as it is right now, since dodging it is what counts.
- **The hands' shadows** are painted by the lining's own material (`takeShadow` in `hand.ts`), so they follow the slopes and
  pockets.
- **Tricks** are drawn by `effects.ts`: patches that follow the floor, clouds, strands of gum and the glasses' ring. **Junk** is
  drawn by `junkModels.ts`, as crinkled sheets that are pulled up tall over whoever's under them. Ink, streaks and junk take the
  hand's shadow too.
- **Grandma** is in `grandma.ts`. Between rounds she's placed so that her eyes are in the gap over the scores, on any screen.
- **Lights out** is a dark layer over the picture with a hole round you, and a **shake** moves the whole scene a little (not if the device asks for
  less motion).
- **The items** are built from simple shapes in `models.ts` and `weirdModels.ts`, with faces from `faces.ts`, and the pictures on the cards are drawn from the same models
  when the game opens. Flat things (the coin, mint, keys, coupon and glasses) always turn their flat side a bit toward the camera, so they
  never look like a thin line.
- **The trait icons** are in `icons.ts`, used for both the clues and the cards.
- **Sounds and music:** `test/cues.test.ts` checks what's heard when, and that the tune speeds up.
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers). `test/gamepad.test.ts`
  checks the controller.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any
  device that can't keep up lowers its pixel count as it goes.

## Known issues

- **Not play-tested yet** by people: the items' balance, the tricks and their waits, the shove, how good the bots are, and the
  hand's reach and timing are first guesses. So are the odd events, and nobody has listened to the music or sounds.
- **Bots seldom manage to shove a rival into the hand:** about once in two games of 6 bots.
- **With 4 players** only one fits each round (a quarter), and with 5, two do.
- **In the cutaway on a phone held upright** the purse is only as wide as the screen, so items are small. Holding the
  phone sideways, or the view from above, draws them bigger.
- **The glasses** only see where her usual hand goes, not the other one.
- **The hand hides** what's behind it for a moment as it drops and lifts.
