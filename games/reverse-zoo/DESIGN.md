# Reverse Zoo

The animals run the zoo, and **you're the one behind the glass**. The sign on your room says what humans
do, and the animals have it hilariously wrong: "Humans dance with their lamps." Act it out, grab the peanuts they
throw, and don't let anyone else have the lamp.

The plan is issue #408, built in three stages, and **all three are done:** the core game in the living room (#412), then bots, the
gorilla zookeeper, signs that change, feeding time and the escape (#413), then the office, stranger signs, more visitors,
music and the gift shop (#414).

2 to 8 players, and bots can be any of them, so one person can play. In the game browser it's tagged Party and Action (`src/manifest.ts`). It's 3D, seen from
the visitors' side of the glass. Its controls, `gamepad.ts`, server loop and the way it hides lag are copied from
[Shadow Tag](../shadow-tag/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it
unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`.

**Keep it about silly modern life.** No cages or chains, nothing about any real culture or people, and never "human
zoo" or "human exhibit": they name a real and racist part of history.

## A game

Everyone's for themselves in one shared room, and the most peanuts wins. **Each day is in the living room or the office,**
picked at random. The host picks **3 days** (the default) or **5
days** in the lobby, and how good the bots are (see "Bots"). Both are `options` in the manifest.

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (8 s before the first day) | "Day 2 of 3". Everyone stands at their starting spot, empty-handed. The last 3 seconds tick. |
| `play` | 75 s | The day: four signs, or three and feeding time. The last 5 seconds tick. |
| `scores` | 7 s | "The zoo is closed for the night!", with everyone's peanuts and today's in green. |

After the last day, `over` (10 s) shows the winner, the final scores and the gift shop, then everyone goes back to the lobby. **A tie is
a shared win.** Starting spots move round one each day.

### Signs

- **Everyone acts out the same sign.** Each is up for 15 s, with a 3.5 s gap before it, so there are four a day. From
  day 2, feeding time has the place of one of them. The next one is never sent to browsers early.
- **Never the same one twice in a game.** A 5-day game uses 16 to 20 of the 65, depending on the monkey. Each room has
  enough of its own for every day to be there: 36 work in the living room and 37 in the office.
- **They get stranger:** each sign has a level.

| Level | What it asks for | 3 days | 5 days |
|---|---|---|---|
| 1 | One pose or one prop | Day 1 | Day 1 |
| 2 | A pose with a prop | Day 2 | Days 2 and 3 |
| 3 | One of three twists (below) | Day 3 | Days 4 and 5 |

- **Level 3 signs have a twist, and they take turns,** so the last day has at least one of each:
  - **A place** in the room, with a pose, a prop or both: "Humans wave at the plant so it grows."
  - **Two props,** one to hold and one to be close to: "Humans unclog a keyboard with a plunger."
  - **A partner:** "Humans shake hands with their feet." See "Signs for two".

- **What counts as right:** everything the sign asks for at once, kept up for half a second. The server decides. Then a
  check mark shows over your head for as long as you keep it up.
  - **Hold** a prop: it has to be in your own hands.
  - **Close to** a prop ("Humans wave at their toast"): within 1.5 m of one, on the floor or in anyone's hands, yours included.
  - **A place:** standing on the couch or rug, or beside anything else. An outline glows on the floor round it.

### Signs for two

- **Strike the pose within 1.6 m of someone else who's doing it,** and you're partners, with a heart between you. The nearest
  people pair up first, and nobody can have two partners.
- **You stay partners** until one of you stops, moves more than 1.9 m away, is shoved or is caught.
- **The first pair gets the burst: 6 each.** Then both get the usual peanut every 1.5 s.
- **Nobody left to pair up with?** Do it beside **the stand-in** instead: the mailbox in the living room, or the potted plant in
  the office. The animals can't tell the difference. It earns the peanut every 1.5 s but not the burst, and it's always there,
  because nobody can carry it off. A pale outline shows where. If someone joins you there, you're a pair like any other.

### Peanuts

- **The first to do it right gets a burst of 6.** If two people get there on the same tick, both do.
- **Then everyone doing it gets one every 1.5 s** for as long as they keep it up.
- **They're thrown to land near whoever earned them,** 0.3 to 1.7 m away, and take 0.8 s to land. A dark spot
  shows where. **Anyone can pick them up** by walking over them (within 0.65 m). Some land close enough to
  collect without moving, but for the rest you have to choose between posing and collecting.
- **They vanish** after 6 s on the floor, flickering for the last 1.5. Any left when the day ends are swept up.

### Poses and moves

- **Sitting, dancing, waving and lying down** last until you move or shove. **Jumping** is over and over for as long as
  you hold it, and you can walk while you do it.
- **Striking a pose stops you walking,** even with the stick still held. Let go or turn it to set off again.
- **Grab** picks up the nearest prop within 1.25 m, favoring one the sign says to hold, then one it says to be close to. With something in your hands it puts it
  down in front of you instead. You hold one at a time.
- **Shove** hits the nearest person in front of you within 1.45 m. They slide back about a meter, drop their
  prop and up to 3 of the peanuts they've picked up **today**, and snap out of their pose. They can't do anything for
  0.5 s, and then can't be shoved for 2 s (they're in a bubble). You can shove again after 1.2 s. Two people can
  shove each other at once. A shove is the only way to take something out of someone's hands.

### Props

Each room has its own eight, and always at least one of each:

- **The living room:** a lamp, phone, shoe, pillow, toaster, umbrella, banana and rubber duck.
- **The office:** a briefcase, stapler, mug, keyboard, tie, donut, clipboard and plunger.

- **When a sign needs one,** there's one of each kind it needs for every two players, rounded up, and always at least one fewer than there
  are players: 1 for 2 players, 2 for 3 or 4, 3 for 5 or 6, and 4 for 7 or 8. The extras drop in as the sign goes up, on free
  spots at least 2 m from everybody if there are any.
- **Extras go away** when the next sign goes up, but never out of anyone's hands.
- **Each new day** starts with one of each, on random spots.

### Trouble

Each day's trouble is planned as it starts (`planDay` in `match.ts`), and spread out so there's mostly one kind at a time:

| Day | Gorilla | Changing sign | Feeding time | His keys |
|---|---|---|---|---|
| 1 | One visit, knocking 20 to 30 s in | Never | Never | Never |
| 2 onward | Two visits: one knocking 6 to 10 s in, and one just before or just after feeding time | 3 days in 4, one sign | In place of the third or fourth sign | Never |
| The last | The same, unless he drops his keys: then he only comes back for them | The same | Always in place of the fourth sign | About 2 games in 3, as his first visit ends |

**The gorilla zookeeper** (`gorilla.ts`)

- **He knocks for 3 s,** with his eyes at the window in the door, then comes in and stays 12 to 15 s. He finishes what he's doing
  before he goes.
- **He tidies props away.** He walks to the nearest one on the floor, carries it to **the bin** in the front corner and
  drops it in. Anyone can Grab things back out, the one the sign asks for first. Being near the bin counts as being close to
  what's in it. He never takes anything out of anyone's hands, and nobody can take what he's carrying.
- **After each one he stops for 2 s and looks round,** turning his head one way and then the other.
- **What he sees** is a patch of light on the floor: up to 6 m away, and about 34° to each side of where his head points.
  It turns red when you're in it, and your Shove button says "He sees!". Furniture doesn't block his view.
- **If he sees a shove hit someone,** and he'd had whoever did it in sight for 0.2 s, they're caught. They drop everything
  and freeze, and he runs over, carries them over his head to **the time-out chair** and sits them there for 4 s. They can't be
  shoved, pick anything up or do the sign until they're let out, and can't be shoved for 2 s after that. If he catches
  someone else first, whoever's in the chair gets up early.
- **He misses** anything behind his back, anything that hits nobody, and everything else while he's busy with someone he's caught.
- **You can't push him,** but he pushes you out of his way.

**Signs that change:** a monkey peeks out beside the sign, goes "ook ook", and 0.9 s later swaps it, exactly halfway
through. The new sign has the 7.5 s that are left, and always asks for a different pose. The first to do it gets a burst, even
if someone had already been first at the old one.

**Feeding time** (15 s)

- **A bucket tips something awful into the trough,** which takes 3 s. Then hold Grab beside the trough (within 0.95 m) to
  eat it happily. You stay put until you let go.
- **It earns a peanut every 1.5 s, and two at a time after the first two mouthfuls,** so it pays to keep going. They're thrown near you, like
  any others.
- **Stop, and you pull a face for 1.3 s:** green, with your tongue out, while the crowd gasps. You can't eat until it's over,
  and then you start again from one at a time. Letting go, being shoved and shoving someone all count as stopping. Still
  eating when the food runs out doesn't.

**The escape**

- **His keys fall out** as his first visit of the last day ends, always more than 4 m from the door. It happens at most once a game.
- **Walk into them to pick them up.** You keep whatever's in your hands, but you walk at 60% speed. They float over your
  head and show on your chip, and everyone's told who has them.
- **A shove knocks them loose,** and after 0.4 s in the air anyone can pick them up, whoever did the shoving too.
- **Get them to the door,** marked with a ring on the floor, for **15 peanuts**. The door swings open, the crowd loves it, and the day
  carries on. They count as picked up today, so a shove can knock out up to 3 of them.
- **After 20 s the gorilla's back.** He knocks 3 s before that, runs straight to the keys, takes them even from someone's hands, and leaves.

### People leaving

They put down what they were holding, the gorilla's keys too, and their peanuts go with them. When only one player is left, the game ends and
they win.

## The two rooms

Both are 12 m by 8 m (`room.ts`), with the same fixtures in the same places: the gorilla's door ("ANIMALS ONLY") in the back wall, the
time-out chair in the back left corner, his bin in the front left one, and the trough ("YUM!") on the right. All eight
players fit at any of a room's four places at once.

- **The living room,** as animals imagine it: a **couch**, a **TV** showing a fish, a **rug** with a paw print, a **mailbox** growing out of the
  floor, fish-bone wallpaper, and a framed sandwich. You can walk on the couch's seat. Its back is solid, like everything
  else but the rug.
- **The office,** likewise: a **photocopier** that turns out paw prints, a **water cooler** with a goldfish in, a **swivel chair** that
  turns by itself, and a **potted plant** with a face. There's paw-print carpet, necktie wallpaper, a chart measured in
  bananas, a clock with three hands and a poster of a cat asleep ("WORK!"). All four are solid, and the floor's flat.

## What you can see

Everyone sees everything (`Match.view()`). The only secret is the next sign, which isn't sent.

- **The camera** (`view.ts`) is on the visitors' side of the glass and never moves during play. It fits the whole room
  between the sign and the animals, whatever the screen's shape, and looks down more steeply the taller that space is.
- **The sign** at the top has a picture for each thing it asks for, then the sentence. A prop to **hold** has a hand
  under it, one to be **close to** is in a dashed ring, a **place** has a map pin, and a **partner** is
  two people with a heart. Each picture turns green once
  you've got that part right. Below the sentence is the next thing to do ("Grab a lamp!", "Dance! (3)"), and a bar for the time left.
  The board flips over for each new sign.
- **The props a sign needs** bounce in a yellow ring. The pose it needs is ringed on the buttons.
- **The players** are ordinary people straight out of bed: striped, spotted or checked pajamas in their player's color, some in
  robes, some in bunny slippers, all with messy hair. Yours has a ring in your color at its feet. Anyone doing the sign right has a
  green ring, a check mark over their name, and a ✔ on their chip.
- **The animals** are a row of heads along the bottom, seen from behind. They have a strip of the screen to themselves, so they
  never cover the players. A wide screen has 12, and the smallest phones 3. Most turn toward whoever's doing well and bounce, and with nothing
  to watch they turn to each other. Now and then one says something, over the animals and never over the room. Some have their
  own ways (`crowd.ts`) and their own things to say (`visitors.ts`):
  - **Penguins** waddle from foot to foot. When nobody's done the sign for 6 s, they stamp, hold up REFUND signs and ask for their
    money back.
  - **Giraffes** keep their heads down, then crane their necks for a good look.
  - **The ducklings** are a school trip of three in red caps, on a crate. They hop one after another.
  - **The cat** never bounces. The better the show, the more it turns its back on it to look at you. "I’ve seen better, Sam."
- **The loudspeaker** makes announcements in a speech bubble, in made-up animal words with what they mean underneath: "Honk honk
  hoot! Moo honk! It’s feeding time! Please don’t join in." The same words always make the same noises (`announce.ts`). It opens each day by
  saying which room it is, and speaks at feeding time, halfway through day 1, and at the end of each day and the game. During play the
  bubble is over the back wall for 5 s, and trouble hides it.
- **The gift shop** is on the final screen, and sells a wind-up toy of the winner for as many peanuts as they got. After a tie there's a toy of
  each, up to 3, with yours first (`shop.ts`).
- **Trouble** is announced in a few words over the back wall for 3.6 s (`news.ts`), in yellow if it's about you or you
  need to act: "Here comes the gorilla! Don’t let him see you shove!", "The gorilla dropped his keys! Take them to the door for +15!".
  At feeding time the sign itself says what to do. The animals comment too ("Bad human, Sam!").
- **"+1"** floats up when you pick up a peanut, and "-3" from anyone who's shoved.
- **The top:** a chip for each player with their peanuts (the best is ringed in gold, with 🗣️ while they talk in voice
  chat), the time left and the day.
- **Phones:** upright, the buttons are under the room and the space beside Grab is for your thumb. Sideways, names go down
  the left and the buttons down the right.

## Bots

Each bot (`bot.ts`) plays by the same rules as people, pressing the same buttons.

**Bot skill** is the host's pick in the lobby (`botSkill` in the manifest's `options`), for everyone and not just on beta. It's for all the bots in the
game, and it's Normal unless the host changes it. It only changes how well they play:

| | Who it's for | Someone new wins against three | Against one |
|---|---|---|---|
| **Easy** | Young kids and first-timers | About 80% of games | About 93% |
| **Normal** | Most people, new to the game or not | About 50% | About 65% |
| **Hard** | People who know the game. Just as the bots were before there was a choice. | About 1% | About 3% |

"Someone new" is a made-up player in the tests, over 3-day games. See "How they're balanced" below.

They think every 0.1 to 0.2 s:

- **Signs:** it reads the sign, fetches the prop (from the bin too), goes to the place and strikes the pose. If every prop is taken, a Hard bot
  goes and shoves someone who has one. Normal bots do that on 7 signs in 10, and Easy ones seldom. Otherwise it wanders about until one's put down.
- **Getting it wrong:** now and then it misreads the sign, with the wrong pose or the wrong prop, and proudly does that for a
  few seconds before it notices.
- **Signs for two:** it goes to the nearest person without a partner, favoring anyone already in the pose. After 3 to 6 s with no luck it
  goes to the stand-in.
- **Peanuts:** it breaks off posing once 2 to 4 it fancies have landed nearby, and dives for them when there's no sign to do. It always fancies its
  own. On Hard it fancies everyone else's as well, on Normal not quite half of them, and on Easy a quarter. It still picks up any it walks over. Easy and Normal bots also
  take a moment to see that some have landed.
- **Shoving:** now and then it shoves someone in front of it who's doing well, and nearly always whoever has the keys, at every level. In a 3-day game with
  three bots, each presses Shove about 10 times on Hard, 5 on Normal and 1 or 2 on Easy. It mostly behaves while the gorilla's looking, but not always: one
  gets caught in about half of Hard games, a quarter of Normal ones and hardly any Easy ones.
- **Trouble:** it eats at the trough for a while before it can't stand any more, and goes for the keys 6 or 7 times in 10.

The numbers are in `BOT_SKILLS` at the top of `bot.ts`. A range is rolled once for each bot where it says so, so no two in a game are quite alike,
and otherwise each time:

| Setting | Easy | Normal | Hard |
|---|---|---|---|
| `reads`: seconds to read a new sign, or notice feeding time or the keys | 1.8 to 3.5 | 1.6 to 3.2 | 1 to 2.4 |
| `press`: seconds before pressing Grab or striking a pose | 0.3 to 0.8 | 0.25 to 0.7 | 0.12 to 0.45 |
| `pace`: share of a person's walking speed (each bot) | 71% to 86% | 74% to 89% | 80% to 95% |
| `wrong`: signs it misreads | 30% | 25% | 18% |
| `wrongLasts`: seconds before it notices | 3.5 to 6 | 3.2 to 5.7 | 3 to 5.5 |
| `greed`: peanuts nearby before it stops posing (each bot) | 2 to 4 | 2 to 4 | 2 to 4 |
| `spots`: seconds after peanuts land before it goes for them (each bot) | 0.3 to 1 | 0.25 to 0.9 | 0 |
| `pinches`: how many of other people's peanuts it goes for | 25% | 45% | All |
| `mean`: how often it shoves someone in front who's doing well, each time it thinks (each bot) | 0.05% to 0.2% | 0.3% to 1.2% | 0.8% to 3% |
| `snatches`: signs on which it'll shove someone for a prop | 15% | 70% | All |
| `reckless`: how often it forgets the gorilla's looking | 30% | 40% | 45% |
| `fanciesKeys`: how often it goes for the keys, or whoever has them | 60% | 60% | 70% |
| `patience`: seconds it looks for a partner | 3 to 6 | 3 to 6 | 3 to 6 |
| `eats`: seconds it eats for | 4 to 10 | 4 to 10 | 4 to 12 |

**How they're balanced.** The tests have two made-up players, who play the way a bot does but better:

- **Someone new to the game** takes 2 to 3.5 s to read a sign and 0.3 to 0.8 s before each press, walks at 85% to 100% speed and gets 1 sign in 10 wrong.
  They only think of shoving someone for a prop on about 1 sign in 3. The table of levels has how often they win. Easy and Normal are close together
  because small changes make a big difference to who wins.
- **Someone who knows it** reads a little faster than a Hard bot, seldom gets it wrong and walks at nearly full speed. They win about 55% of games against three Hard bots,
  with about 73 peanuts to the bots' 58 each, and nearly every game against three Normal ones, with about 111 to 44.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Moving:** WASD or the arrow keys, the left stick (speed follows how far you push), or a thumb joystick that appears where
  you touch the left half of the screen. Up is away from the glass. Letting go stops you dead.
- **Grab or put down:** E, □ (X), or the Grab button, which shows what you're holding.
- **Eat at feeding time:** hold Grab beside the trough. The button changes to a trough and "Eat (hold)".
- **Shove:** F, a mouse click anywhere but a button, R2 (RT) or R1 (RB), or the Shove button.
- **Poses:** 1 sit, 2 jump, 3 dance, 4 wave, 5 lie down (or the number pad); the d-pad's left, ✕ (A), right, up and down; or the
  row of picture buttons. The d-pad doesn't move you here.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the thumb joystick,
  capped at full speed. Browsers only offer controllers on https or localhost.
- **M and T** are left free for voice chat.

## Sounds

`cues.ts` compares one state with the next to work out what happened, and `sounds.ts` makes the sounds with
`@lobster/game-sdk/synth`. The music is in `music.ts`.

- **The music** is our own cheerful oom-pah tune, playing from the start of each day to its end. **It gets stranger every day:** notes slide
  about, some come out wrong, the beat limps, and later in the game the animals sing along. The office adds a typewriter.
- **The loudspeaker:** a bing-bong, then a noise for each word: honk, hoot, ook, oink, quack, moo, eek or grr.

- **Signs:** a whoosh, a clack and two notes as one flips up, and a softer clack as it comes down.
- **Doing it right:** two bright notes when you get it right, or four if you're first. The animals cheer, hoot and honk for
  whoever's first, and mutter now and then when nobody's doing it.
- **Partners:** two notes that go together when you get one.
- **The penguins:** cross honking and stamping when they want their money back.
- **Peanuts:** a tap as they land, and a blip when you pick one up.
- **Props:** a rising note to grab, and a falling one to put down or drop.
- **Shoves:** a whoosh (quieter for other people's), a thump when one lands, and a wobbly slide down when it's you.
- **Trouble:** three thumps on the door, a clunk as something lands in the bin, "Oi!" when the gorilla sees a shove and a wah-wah-wah for the
  chair; "ook ook!" from the monkey; a dinner bell, a splat, munching while you eat, a gasp when someone stops and a groan when
  it's you; and jingling keys, a grunt when he takes them back, and a fanfare when someone opens the door.
- **The win jingle** if you win, and a flatter tune otherwise and at the end of each day. Then the gift shop's cash register goes ka-ching.
- **The countdown** ticks, and three rising notes start the day.

## Tuning

The rules' numbers are all in `src/tuning.ts`:

| Setting | Value |
|---|---|
| `DAY_CHOICES` / `DAY_SECONDS` | 3 or 5 / 75 s |
| `READY_SECONDS` / `FIRST_READY_SECONDS` / `SCORES_SECONDS` / `OVER_SECONDS` | 4 / 8 / 7 / 10 s |
| `SIGN_SECONDS` / `SIGN_GAP` | 15 / 3.5 s. Four of both have to fit in a day |
| `RIGHT_SECONDS` | 0.5 s |
| `DAY_LEVELS` | Which level each day uses (the table in "Signs") |
| `NEAR_REACH` | 1.5 m |
| `PARTNER_REACH` / `PARTNER_KEEPS` | 1.6 / 1.9 m, to pair up and to stay a pair |
| `WALK_SPEED` / `PLAYER_RADIUS` / `INPUT_LASTS` | 4.2 m a second / 0.42 m / 1.5 s before someone whose browser goes quiet stands still |
| `GRAB_REACH` / `PUT_DOWN` / `PROP_RADIUS` | 1.25 / 0.7 / 0.35 m |
| `propCount` / `PROP_CLEAR` | Half the players, rounded up, at most one fewer than there are / 2 m |
| `SHOVE_REACH` / `SHOVE_FACING` | 1.45 m / 0.2 (about 78° either side of dead ahead) |
| `SHOVE_WAIT` / `EARLY_PRESS` | 1.2 / 0.15 s (a press this much too early still counts) |
| `SHOVE_SPEED` / `SHOVE_SLOWS` | 6.5 m a second / 6, together about a meter |
| `STUN_SECONDS` / `SAFE_SECONDS` | 0.5 / 2 s |
| `SHOVE_SPILLS` | 3 peanuts |
| `DROP_FAR` / `SPILL_FAR` | A dropped prop lands 0.9 to 1.5 m away / spilled peanuts 0.9 to 1.8 m |
| `BURST` / `TRICKLE_EVERY` | 6 peanuts / 1.5 s |
| `THROW_FAR` / `THROW_SECONDS` / `SPILL_SECONDS` | 0.3 to 1.7 m / 0.8 / 0.5 s |
| `PEANUT_LASTS` / `PICK_REACH` | 6 s / 0.65 m |
| `SWAP_CHANCE` / `PEEK_BEFORE` / `PEEK_AFTER` | 0.75 a day from day 2 / 0.9 / 1.5 s |
| `POUR_SECONDS` / `EAT_REACH` / `FACE_SECONDS` | 3 s / 0.95 m / 1.3 s |
| `EAT_EVERY` / `EAT_WARMS_UP` | 1.5 s / 2 mouthfuls worth one peanut before they're worth two |
| `KNOCK_SECONDS` / `GORILLA_STAYS` | 3 / 12 to 15 s |
| `VISIT_FIRST_DAY` / `VISIT_EARLY` / `VISIT_BEFORE_FOOD` / `VISIT_AFTER_FOOD` | 20 to 30 / 6 to 10 / 35 to 37 / 56 to 57 s into the day |
| `GORILLA_WALK` / `GORILLA_RUSH` / `GORILLA_TURN` | 2.6 / 7 m a second / 3.4 radians a second |
| `GORILLA_RADIUS` / `GORILLA_REACH` | 0.6 / 1.3 m |
| `SIGHT_FAR` / `SIGHT_WIDE` / `SIGHT_GRACE` | 6 m / 0.6 radians each side / 0.2 s |
| `LOOK_SECONDS` / `LOOK_TURN` / `TIMEOUT_SECONDS` | 2 s / 1.1 radians each way / 4 s |
| `KEYS_CHANCE` / `KEYS_SECONDS` / `KEYS_BONUS` | 0.65 / 20 s / 15 peanuts |
| `KEYS_SLOW` / `KEYS_REACH` / `KEYS_FLY` / `DOOR_REACH` | 0.6 of full speed / 0.8 m / 0.4 s / 1 m |

Where the furniture, starting spots and prop spots are, and how close counts as being at each place, is in `room.ts`. How
things look is beside the code that draws them, such as the camera's tilt in `view.ts`. How long the penguins wait is
`REFUND_AFTER` in `visitors.ts`, and the music's speed and loudness are at the top of `music.ts`.

## Testing it

With test tools on, the host has three settings (`testOptions` in the manifest):

- **Trouble:** "All of it, every day" gives every day, the first one too, a visit from the gorilla 6 s in, his keys dropped at the end of
  it, a changing sign and feeding time.
- **Room:** always the living room, or always the office.
- **Signs:** "The strangest, every day" uses level 3 signs from day 1, partners included.

## Adding a sign

Add one line to `signs` in `src/signs.ts`:

```ts
{ id: 'lamp-dance', level: 2, text: 'Humans dance with their lamps.', pose: 'dance', hold: 'lamp' },
```

- **`id`** is its own short name, and **`text`** one short sentence (48 letters at most), starting "Humans".
- **`pose`** is `sit`, `jump`, `dance`, `wave` or `lie`. **`hold`** and **`near`** are one of the props, and **`place`** is `couch`,
  `tv`, `rug`, `mailbox`, `copier`, `cooler`, `swivel` or `plant`. Leave out what it doesn't need.
- **`partner: true`** makes it a sign for two. It has a pose and nothing else, so that the stand-in works.
- **`level`:** 1 for just one of those, 2 for a pose with a prop, and 3 for a place, two props or a partner.
- **Which room it's for** comes from its props and place, which all have to be in the same one. A sign with neither works in both, unless
  it has `room: 'living'` or `room: 'office'`.

The rules, the pictures, the hints, the extra props and the tests all come from that line. Run `pnpm test`: it checks that the
sign matches its level and can be done in time, for 2 to 8 players. In each room, keep at least 4 of level 1, and 8 each of
levels 2 and 3, with 4 of each twist, so a 5-day game never repeats one.

**A new prop** also needs its name in `PROP_KINDS` (`signs.ts`) and in its room's `props` (`room.ts`), a model (`propModels.ts`), a picture (`pictures.ts`) and its
words in `PROP_NAMES` (`client.ts`). **A new place** needs its spot in `places` and its room (`room.ts`), something to look at
(`living.ts` or `office.ts`) and a picture.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. `test/match.test.ts` covers poses, props, the half
  second, the burst and trickle, stealing and vanishing peanuts, shoving, days, ties and people leaving. `test/signs.test.ts` has a
  scripted player do every sign in every room it's used in for 2 to 8 players, does every sign for two with even and odd numbers, checks each kind right, nearly right and wrong, and checks
  that none repeats. `test/zoo.test.ts` covers the loudspeaker, the visitors and the music.
- **The rooms** are `rooms` in `room.ts`: each one's places, props, solid things and spots. `Match.room` is today's, and `room` in the state
  tells browsers which to draw.
- **Pairs** for signs for two are worked out by `pairUp` in `match.ts`, and sent as each player's `partner`.
- **The gorilla** is `Gorilla` in `gorilla.ts`: a list of things he does (`GorillaDoes` in `shared.ts`), each leading to the next. The match tells him when
  to come and which shoves he might have seen. `test/gorilla.test.ts` covers what he sees and misses, time-out, and props going to the
  bin and back. `test/trouble.test.ts` covers the day's plan, changing signs, feeding time and the keys.
- **Finding the way** round furniture is `wayRound` in `paths.ts`, for the bots and the gorilla.
- **Bots:** `server.ts` runs a `Bot` for each player with `isBot`, just before each tick. It gives them all the level from `botSkillOf`. `test/bot.test.ts` plays whole games with them at every
  level, and checks how often the two made-up players beat them. Each peanut on the server has `to`, whoever it was thrown to, for the bots. It isn't sent to browsers.
- **Whether a sign is right** is `partsOf` in `signs.ts`, which lists each part of it and whether it's done. The browser uses the
  same code for the green pictures and hints, but only the server's `doing` earns anything.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every 10 ms. Each tick is
  sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], n }`, `{ pose }` (null stops jumping), `{ grab: true }`, `{ hold }` (whether Grab is down, only
  sent at feeding time) and `{ shove: true }`.
- **Peanuts** are sent with when they were thrown, land and vanish, on the same clock as `at`, so browsers can draw the whole
  throw smoothly.

### Browser

- **Your own player** moves, poses and lunges at once (`self.ts`, `client.ts`), before the server hears about it, and the
  server's answer is blended in. Grabbing, check marks and peanuts wait for the server.
  Eating starts at once too. While the gorilla has you, you're drawn where the server says, like everyone else.
- **Other players** and the gorilla are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they
  arrive.
- **The layout** is a CSS grid (`style.css`). Two of its boxes are empty: the camera fits the room into `.rz-room`, and the
  animals' heads into `.rz-crowd`. Nothing in the grid changes size with the scores or the sign, so the camera never moves.
- **Drawing:** three.js. People, props and animals are built from simple shapes (`models.ts`, `gorillaModel.ts`, `propModels.ts`, `crowd.ts`), the
  rooms are in `living.ts` and `office.ts` (with the walls and floor in `shell.ts`), `world.ts` shows today's and the outlines on the floor, the door, bin, chair, trough and keys are in `fixtures.ts`, and all the peanuts are drawn in one go (`peanuts.ts`). The pictures on the signs and buttons are
  SVGs (`pictures.ts`), so they look the same on every device.
- **The gift shop's toys** are drawn by the same renderer in a corner of the picture, just before the room's drawn over it, and copied onto the
  shelf.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any device that can't keep
  up lowers its pixel count as it goes.

## Known issues

- **Hardly play-tested yet** by people. The walking speed, how many peanuts there are, the reach and wait of a shove, the size
  of the rooms, how near partners have to be and how often trouble comes are first guesses. The bots were too good when
  they were tried on beta (#482), and nobody has played the easier ones yet. Nobody has listened to the sounds or the
  music yet.
- **Crowding:** eight people going for the couch, the TV or the trough hide each other a bit.
- **The same room can come up every day,** about 1 game in 4 with 3 days, since each is picked at random.
- **The gorilla can pin someone behind his bin,** between it and the glass, while he's standing at it. They can't get out until he moves on, which can take
  up to about 7 seconds.
- **Bots nearly always get the keys to the door** within the 20 seconds, so the gorilla seldom has to come back for them.
- **News over the back wall** can cover the head of someone standing on the couch for a few seconds.
- **Shoves are judged by where people are on the server,** not where the shover's screen showed them, so on a slow connection a
  shove at someone running past can miss.
- **An extra prop someone was holding** when the next sign went up stays until the sign after that.
