# Paper Pilots

Paper planes loose in a giant office after everyone's gone home. You've got no engine, so you ride the air from vents, fans and hot copiers in a
race from the mail room, through five areas in a different order each time, to the open window.

The plan is issue #452, built in three stages. Stage 1 (#457) was flying, moving air, one route with two shortcuts, checkpoints, the four folds,
being printed again, the shredder, and races with points. Stage 2 (#458) added bots, crumpling and coffee, tape, switches, supplies to throw, the break room and the copy room.
Stage 3 (#459) added the boss's office and the server room, a different route each race, the four surprises, papers, awards and music.
It was called Paper Plane Office until #480.

1 to 8 players, with bots. In the game browser it's tagged Racing and Action (`src/manifest.ts`).
It's 3D, drawn with three.js, with the camera behind your plane. The client's prediction and timing, the controller code and the server loop started as copies of
[Snack Bombers](../snack-bombers/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's details panel, and it's beside the game's name at the
top while playing.

## A game

Three races (the default) or five, with the `races` option. That's about 7 or 11 minutes.

| Phase | How long | What happens |
|---|---|---|
| `pick` | 12 s | Before every race. Everyone's on the mail cart, picking a fold and a paper. It says which way tonight's race goes. |
| `ready` | 3 s | 3, 2, 1. It says how to play. |
| `race` | About 95 to 115 s | Everyone's thrown off the cart together. |
| `break` | 9 s | Between races: places, times and points, looking out of the window. |
| `over` | 15 s | After the last race: the final scores, who won, and the awards. Then it's back to the lobby. |

- **The end of a race:** 20 s after the first plane's out of the window, or a moment after the last one if that's sooner. A race nobody finishes ends by itself after 180 s.
- **Places:** planes that got out, in order, and then everyone else by the furthest they got, even if they were being printed at the time.
- **Points by place:** 10, 7, 5, 4, 3, 2, 1, 1. The most over all the races wins, and a tie is shared.
- **Places on the cart** move along one each race.
- **Once you're out,** you watch your plane go, and then whoever's in front of those still flying.
- **Leaving** takes you out of the race, the scores and the awards.

## Rules

### Flying (`src/physics.ts`)

- **Nose down** speeds you up and **nose up** climbs and slows you down. Leave it alone and it drifts slowly back to a gentle glide.
- **You always sink a bit,** more when you're slow, so you have to find rising air.
- **Stalling:** under 6.5 the nose drops by itself, whatever you hold, until you're back up to 9.5. The screen says "Stalling! Nose down".
- **Near the floor** the air bunches up under you and starts to bring a diving nose up. It helps, but it won't save you from a steep dive.
- **Turning** costs a little speed, and you turn a bit worse when you're slow.

### The easy setting

- **It keeps you level:** the nose comes back to a glide quickly when you let go, and can't point very far up or down.
- **It stops you stalling,** by not letting you climb once you're slow, and brings the nose up near the floor if you've the speed for it.
- **It pulls you gently toward good air** when you aren't steering: the next vent or copier along the way, or just the way through. It never goes for the ducts, which are for people to find.
- **On by default** on phones and tablets, off elsewhere, and remembered on the device. It can be changed at any time.

### The folds (`src/folds.ts`)

Picked before each race, with a picture and stars for speed, turning and floating. You keep your last one until you change it, and the device remembers it.

| Fold | Speed | Turning | Floating | How it flies |
|---|---|---|---|---|
| Dart | 5 | 1 | 3 | Fast, turns badly, sinks fastest |
| Glider | 2 | 3 | 5 | Hardly sinks, but it's slow |
| Stunt | 3 | 5 | 3 | Turns more than twice as tightly as the Dart |
| Crumpled Ball | 2 | 4 | 1 | Drops like a ball, bounces off everything and rolls |

**The Crumpled Ball** never crashes on the floor. It rolls by itself at 15.5, bounces off walls and furniture, and vents and copiers throw it up in the air. Holding up bounces higher, and holding down
bounces less and rolls a bit faster. It's slower than a well-flown plane, but it never has to be printed again unless it's shredded.

### Moving air (`src/air.ts`)

| Air | What it does | How you see it |
|---|---|---|
| Floor vents (25), one in every corridor | Lift you | Orange ribbons and dust going up |
| Hot things (14): copiers, the microwave, the toaster and the server room's red grilles | Lift you, and dry you at once if you're soggy | The same, off something glowing |
| The boss's ceiling fan | Turned round to pull the air up, over a wide patch | Orange ribbons, and big wooden blades |
| Fans (11) | Carry you along, and speed you up if you're facing their way | Blue ribbons and dust, and spinning blades |
| Air ducts (3) | The same, harder, round a corner | Blue ribbons and dust inside |
| Shredders (3) | Pull you down | Red dust |

- **Strongest in the middle** and gone at the edges. Rising air gives out toward the top, so nobody's pinned to the ceiling.
- **Three extra-strong ones** sit in front of the three ducts and throw you high enough to get in.

### The way through (`src/areas.ts`, `src/office.ts`)

- **Mail room, five areas, window.** It always starts in the mail room, and then goes through the cubicles, the break room, the copy room, the boss's office and the server room in any order, with a
  short corridor before each. The open window's at the end of the last one, in a bay of its own. It's 1,151 long whatever the order.
- **A different order each race,** picked by the server and the same for everyone. No two races of a game start or finish with the same area, so the way out's always somewhere new. All 120 orders can come up.
- **The areas turn to fit:** three of them have a bend, and any of them can be swapped left to right, so the building's a different shape every time and never runs into itself. The same order always comes out the same.
- **Finding your way:** glowing arrows on the floor, and signs over every door, on the walls you'd hit if you didn't turn, and across from where the ducts come out. "Wrong way! Turn around" shows if you go backward for 1.6 s.
- **Twelve checkpoints,** counting the start, each a dashed green line on the floor with a printer beside it. Going through a duct counts as going the same share of the way it skips, so it takes you past the checkpoints there too.
- **Three shortcuts** through air ducts, high on the wall, with yellow frames and signs: out of the cubicles and out of the copy room, each round a corner into the corridor after it (or the window's bay), and straight through the wall in
  the server room. There's a shredder right under the first.

| Area | What's there |
|---|---|
| Cubicles | Two islands to wind between, cubicles down both sides, and a shredder under the duct |
| Break room | A kitchen along one side, with a coffee machine whose pipe runs under the ceiling and leaks in three places, a microwave and a toaster to dry off over, a fridge, vending machines and tables |
| Copy room | A row of hot copiers that throw sheets of paper across the way, one more copier on the way, a shredder for whoever cuts the corner, shelves and piles of paper |
| Boss's office | A big fish tank to go round, a clock with a golf putter for a pendulum, a putting green, a huge desk, a ceiling fan that lifts you, and a shredder on the inside of the bend |
| Server room | Two halls of blinking machines with a doorway between them off to one side, strong hot air from red grilles in the floor, and the straight duct |

- **Never stuck:** there's rising air on the way at least every 62 along. `test/stuck.test.ts` flies every fold out of every printer to the next checkpoint, and the whole way in one flight, in all 120 orders. It does it with the easy setting and nobody steering at all in some of them,
  and rolls a ball out of every corner of every room. `test/mischief.test.ts` does it again fully crumpled and soggy the whole time, with the five switches every way they can be (all 32), and `test/surprise.test.ts` with each surprise in each area.
- **What you see is what you hit:** the scenery is built from the same lists of rooms and boxes the rules use. Only small things (lamps, mugs and paper) and the curtains aren't solid.

### Bumping and crashing

- **Bumping into things** slows you by up to 45% and turns you away, but never below 7.5, so you always get going again. A hard one crumples you too (below). On top of a desk you skid until you slide off.
- **Other planes** are just eased apart.
- **Landing on the floor** crashes you (except the ball). You lie there a moment, and 3 s after the crash the printer at your last checkpoint throws you out at 16, facing the right way.
- **A shredder** gets anything within 1.8 of its top, the ball included. You turn to confetti, and then it's the same.

### Crumpling and tape

- **A hard bump crumples you** a level, up to three: at least half square on, and at least 8 fast into the wall. Then nothing does for 1 s, so one crash into a corner only counts once.
- **Each level** adds 8% to a plane's drag and makes it sink 0.15 a second faster. The ball rolls and drifts 5% slower for each. It crumples off walls like everyone else, but not from bouncing on the floor.
- **You can see it:** the paper gets creased, knocked about and shadowed, and the wings sag. A label over your speed says how crumpled you are.
- **Tape dispensers (6)** stand beside the way in a ring on the floor. Pass inside the ring, under 17 high, and all your crumples come off.
- **Being printed again** makes you flat, dry and new.

### Coffee and water

- **Drips (3)** run from the leaky pipe in the break room all the way to the floor, so they get the ball too. **Big mugs (8)** stand on tables and the boss's desk, and only get you if you fly low over them. The good way through keeps clear of all of them.
- **Soggy for 5 s:** heavier, a bit slower, and rising air does a bit less. You turn brown and drip.
- **Water does the same,** but you turn blue: skimming closer than 2 over the fish tank, or being under the sprinklers.
- **Flying over something hot** dries you at once: any copier, the microwave, the toaster or a red grille in the server room. Floor vents don't, and nothing does under the sprinklers.

### Switches

- **Five cords,** one in each area, hang from the ceiling, each with a big handle and dashes along the floor to its fan. Fly through one, at any height, and its fan changes for 6 s and then goes back. Until then, flying through it again does nothing. It blinks just before.
- **Three fans are usually on,** and their cords hang past them, so you can turn one off for whoever's behind you: in the cubicles and the break room, and the boss's ceiling fan.
- **Two are usually off,** and their cords hang before them, off to one side, so you can turn on a strong push for yourself: into the copy room, and through the server room's second hall.
- **Green** means the fan's on, and red that it's off. Its ribbons go limp and its blades stop.
- **They all start as usual** each race. No fan's ever needed to get anywhere (see "Never stuck").

### Supplies

- **Drawers** float in eight pairs across the way, with a glow to show how high they count (16). Fly through one and you might find something. You can look in the same one again after 8 s, and other people looking in it doesn't matter.
- **Further back finds more:** in first place there's a 40% chance, going up evenly to always in last. On your own you always do.
- **You hold one,** and it hangs under your plane, where everyone can see it. While you do, drawers do nothing.
- **Throwing it** sends it by itself at the nearest plane ahead of you, or the nearest behind if nobody ahead is within 130. If nobody is at all, you keep it. It's lost if a wall gets in the way or they crash first, but it goes over furniture.

| Supply | What it does |
|---|---|
| Sticky note | Covers part of their screen for 2 s, never all of it. Bots wobble about. |
| Rubber band | Turns them about 30° and shoves them about 5 sideways, one way or the other |
| Paper clip | Pulls their nose down for 3 s. Pulling up still works. The ball gets heavy and hardly bounces. |

- **Nobody can be hit again for 3 s** after a hit, and nothing's aimed at them until then.

### Flying sheets

The three copiers along the copy room's wall each throw a sheet of paper across the way every 2.7 s. One that hits you shoves you along with it and costs 18% of your speed. It doesn't crumple you.
Where they are depends only on the race's clock (`src/sheets.ts`), so nobody has to be told.

### The boss's clock (`src/putter.ts`)

It hangs over the way through the boss's office, and its pendulum's a golf putter, swinging right across and back every 3.8 s. Its head or its shaft knocks you along at 24 the way it's going, takes 15% of your speed and crumples you a level, and then can't again for 1.5 s.
Yellow stripes on the floor show where it swings. Like the sheets, where it is depends only on the race's clock.

### Surprises (`src/surprise.ts`)

One or two a race, each in a different area. They all turn up before any comes back. You can see where each will be from the start: the cat's asleep on its tower, the vacuum's parked, the cleaner's standing there, and there are red sprinkler heads on the ceiling.

- **The warning:** once the first plane's within 40 of the area, there's 3.5 s of it: a note for everyone, a noise, a red lamp flashing over it, and a red label at the top that stays for as long as it lasts.
- **Each happens once,** and then it's over for that race.

| Surprise | How long | What it does |
|---|---|---|
| The office cat | 22 s | Sits up on its tower and has a go every 1.7 s, with its paw up for 0.6 s first. It gets the nearest plane within 11 (the ring on the floor) and 9 above or below: shoved away at 24, 20% slower, and crumpled a level. Every area has a tower. |
| The robot vacuum | 22 s | Drives up and down the middle of the way at 7, pulling in anything lower than 9 and within 11. Within 2.4 and it's got you, even the ball: you're printed again. |
| The sprinklers | 12 s | Soak everyone in that room, however high, and its hot air doesn't dry anyone until they stop. The corridors stay dry. |
| The leaf blower | 20 s | The night cleaner, in big headphones, waves it from side to side across the way: a beam of air at 19, reaching 46. |

### The start

- **Everyone's thrown** at 19 from side by side on the mail cart.
- **The boost:** press nose-down in the last second of the countdown, and still be holding it at the throw, for 9 more speed. Holding it from before then does nothing, and so does letting go too soon.
- **For 0.8 s after the throw** nose-down does nothing, so holding on a bit too long doesn't fly you into the floor.

### Papers (`src/papers.ts`)

What you're folded out of: lined, graph, a pizza menu, a tax form, a treasure map or a crayon drawing. It's picked with your fold, remembered on the device, and only for looks. We made up and painted them all (`src/paperPictures.ts`).

### Awards (`src/awards.ts`)

At the very end, counted over the whole game.

- **Always given, if anybody did it:** Most crumpled, Soggiest, Most shredded, and Office menace (the most supplies that hit somebody). A tie goes to whoever has fewer.
- **For whoever hasn't got one:** whatever they did the most of next to everyone else. Duct tourist (ducts), Cat toy, Dust bunny (vacuumed up), Hole in one (putted), Floor inspector (crashes), Meddler (cords), Notice board (got hit), Mostly tape and Paper cut (flying sheets).
- **Fresh off the printer** is for whoever didn't do any of it.

## Bots (`src/bot.ts`)

They steer, point their noses and throw like everybody else, without the easy setting.

**Bot skill** is the host's pick in the lobby (`botSkill` in the manifest's `options`), on every site. It's for all the bots in the game, and it's Normal unless the host changes it:

| | Who it's for | First of eight out | Out before the window closes | Throws by all eight in a race |
|---|---|---|---|---|
| **Easy** | Young kids and first-timers | 96 to 108 s, 103 on average | About half | One every three races |
| **Normal** | Anyone still learning. Just as they were before there was a choice. | 76 to 95 s, 85 on average | About two in three | About 7 |
| **Hard** | People who know the game. About as good as they were before #480. | 55 to 74 s, 66 on average | About two in five, since the first is out so soon | About 10 |

It only changes how well they fly and how soon they throw (the table of numbers below). Their planes, the physics, the air and the boosts are the same as everybody's at every level.

- **Folds:** each picks one that few of the others have, and tends to change between races. Papers are any old one.
- **The way:** they head for the next rising air, go up in it, and hold their noses a bit down out of it, lower and faster the better they are. Each keeps a bit to one side, so they don't fly nose to tail.
- **They're still learning,** so people can win. They fly the same planes as everyone, only less well. All of it's worse the clumsier they are, more so on Easy, and hardly there on Hard (the table below):
  - **They notice late** where to go next, and that they've flown into or out of rising air. If they've passed what they were heading for, they go straight on until then.
  - **They aim loosely,** to one side of the good air, and turn wide.
  - **They climb too long** in some rising air, until they're nearly stalling.
  - **They slip:** they steer the wrong way, dive, climb too hard or let go of everything.
- **Careful after a crash:** until they're past where they last crashed, they fly just like the autopilot in the tests, which always gets there: no slips, no detours and nothing late or loose. That keeps one from crashing at the same corner all race.
- **Shortcuts:** on Easy and Normal they never mean to take more than one duct a race. On Hard they decide about each one, so they can take several. They go over the strong vent first, fly carefully inside, and think better of it if they're too low to get in, or if they aren't out after 12 s. Balls never do.
- **What's lying about:** they go for a tape dispenser once they're crumpled, look in drawers just ahead when they've nothing, and sometimes go for a switch: about half the time for a fan that's off, and a quarter for one that's on.
- **Surprises:** they steer round the cat and the vacuum once they're up to something, wider the better they are. They ignore the putter, the sprinklers and the leaf blower.
- **Throwing:** on Normal they hold on to what they find for 24 to 59 s, less if they're better, so with eight planes each gets hit about once a race. Hard is much the same at 14 to 44 s, and on Easy (89 to 132 s) they've usually still got it at the end.
- **Some are better than others,** whatever the level. Each has its own skill, which goes from 0.1 to 0.75. Out of eight, two are clumsy (0.1 and 0.25), four are in the middle (0.34 to 0.51) and two are good (0.6 and 0.75). A bot on its own is 0.5.

How they fly is in `BOT_SKILLS` in `src/bot.ts`. Each is from a bot of skill 0 to one of skill 1:

| | Easy | Normal | Hard |
|---|---|---|---|
| `late`: how late they notice things | 1.1 to 0.6 s | 0.8 to 0.25 s | 0.35 to 0 s |
| `miss`: how far to one side they aim, at most | 8 to 4.5 | 7 to 2.5 | 3 to 0 |
| `turns`: how hard they turn for each radian they're off (the autopilot's is 2.5) | 0.95 to 1.5 | 1.1 to 2.1 | 2 to 2.6 |
| `glides`: how far down they hold the nose out of rising air, in radians (the autopilot's is 0.1) | 0.02 to 0.045 | 0.045 to 0.075 | 0.065 to 0.13 |
| `greedy`: how often they climb too long, until they're down to 8 (`GREEDY_SLOW`) | 75 to 50% | 60 to 25% | 10 to 0% |
| `boosts`: how often they get the boost | 0 to 20% | 10 to 55% | 25 to 80% |
| `ducts`: how often they mean to take a duct | 10 to 25% | 30 to 60% | 15 to 50% for each one (`everyDuct`) |
| `slipEvery`: time between slips, plus up to 5 s (`SLIP_SPREAD`) | 2 to 5 s | 3 to 8 s | 2.5 to 10 s |
| `slipMost`: the longest a slip lasts (the shortest is `SLIP_LEAST`, 0.4 s) | 1.8 to 1.2 s | 1.4 to 0.8 s | 1.2 to 0.7 s |
| `holds`: how long they hold a supply, plus up to 25 s (`HOLDS_SPREAD`) | 110 to 82 s | 35 to 20 s | 20 to 12 s |

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** A and D or left and right steer. W or up is nose up, and S or down is nose down. E turns the easy setting on or off, and F flips up and down. While picking, A and D or 1 to 4 choose a fold, and W and S a paper.
- **Touch:** drag anywhere for a thumb joystick. The Easy and Up/down buttons are over the Throw button (top left while you're picking, and beside it on phones), and can be clicked too.
- **Game controller** (`src/gamepad.ts`): the left stick or d-pad steers and points. While you're picking, left and right choose a fold, and up and down a paper. △ (Y) is the easy setting and □ (X) flips. Several pads on one device count as one.
- **Up is nose up** unless it's flipped. The flip is remembered on the device.
- **Steering eases in** over 0.17 s.
- **Throwing:** Space, ✕ (A), or the round button bottom right, which shows what you're holding and can be tapped or clicked.

## Screen

- **Top left:** your place, the clock and which race it is. The clock counts up, and then down from 20 in orange once somebody's out.
- **Top middle:** everyone's dot on the way from the cart to the window, with a tick for each checkpoint and a picture for each area. On phones it's lower down. Under it, a red label for any surprise that's coming or going on, and where.
- **While picking:** the folds, the papers, and tonight's areas in order.
- **Top right:** everyone in order with their points, 🖨️ for being printed, 🪟 for out, and a 🗣️ by whoever's talking in voice chat.
- **Bottom middle:** your speed, with the stalling part of the bar in red.
- **Over your speed:** how crumpled you are, and the seconds left of being soggy or nose-heavy.
- **Bottom right:** what you're holding, and how to throw it.
- **A sticky note** covers just under half the height of the screen, somewhere different each time.
- **Under you:** your shadow with a white ring round it, straight down. It shows how high you are and what you're over.
- **At the end:** the scores, with the awards under them.
- **In the middle:** the countdown, "Fly!", your place when you get out, and the last 5 seconds. Notes say when you crash, get shredded or get the boost, and who's out.
- **Names** float over everyone else, and streaks in their color follow their wing tips.
- **The light on a printer** is green on the one that would print you, and blue on the ones behind it.

## Looks

A huge moonlit office with warm desk lamps, and no assets: everything's boxes, flat paper triangles and painted canvases.

- **The light is baked** (`src/bake.ts`): the glow of about 30 lamps, the moonlight and the bright patches under the windows are worked out once a race and painted into the corners of everything. Nothing in the office is lit as it's drawn, so it's cheap on phones.
- **The office** (`src/scenery.ts`): cubicles with notes pinned up, desks, screen savers, pigeonholes, parcels, whiteboards, city windows with shafts of moonlight, and the open window with its curtains blowing and the moon outside. Each area's drawn on its own plan and then put wherever it is this race.
- **The air** (`src/breeze.ts`): all the ribbons are one draw and all the dust is another, moved by the graphics card, which is told how hard each fan with a switch is blowing.
- **Everything that does something** (`src/gadgets.ts`): cords, drawers, rolls of tape, mugs, drips, flying sheets, the boss's clock and fish, the servers' blinking lights (one draw) and whatever's been thrown.
- **The surprises** (`src/actors.ts`): the cat, which watches the nearest plane, the vacuum, the cleaner, and the rain, which is only drawn near you.
- **The planes** (`src/plane.ts`): whichever paper you picked, with the player's lobby color on the wings and keel. They bank into turns and shiver when they stall. Crumpling cuts every triangle into 16 and knocks the corners about.
- **The camera** (`src/client.ts`, `src/view.ts`) comes in closer when something's in the way, turns slowly for the ball so its bounces aren't sickening, and doesn't draw other planes right in front of it.
- **People who ask for less motion** (`prefers-reduced-motion`) get no shaking, shivering, blowing curtains or widening view. The air still moves, since you need to see it.

## Sounds

Made with the SDK's synth and a few filters (`src/sounds.ts`, chosen by `src/cues.ts`): wind that follows your speed, a rush when you're in moving air, a very quiet office hum, scrunching for a crash,
a growl and tearing for the shredder, beeps and a whoosh from the printer, bumps and bounces, checkpoints, the countdown, the boost, getting out, the last 20 seconds, picking a fold, and a win or lose tune.
Then crumpling, tape being pulled off its roll, a splash, a sizzle as you dry, a slap from a sheet, a click and a fan speeding up or slowing down, finding something or nothing, throwing, being hit by each supply, and hitting somebody.
Paper rustles in a tight turn and flaps in a stall, fans hum as you pass them, the printer grumbles before it prints you, and each surprise has its own warning (a meow, some beeps and a motor, an alarm, and a cord being pulled), with the motors and the rain going on for as long as they do.
Other people's are much quieter.

**Music** (`src/music.ts`): our own tiptoeing little tune, on a plucked bass and a vibraphone with somebody typing along. It's just the tune while you're picking and looking at the scores, the whole band in a race, and 20% faster for the last 20 seconds.

## Tuning

Nearly all of it is in `src/tuning.ts`. Distances are in units (a plane is about 2 long and a desk 5 high), and speeds are units a second.

| Setting | Value |
|---|---|
| `PICK_SECONDS` / `READY_SECONDS` / `LAST_SECONDS` / `RACE_MOST` | 12 / 3 / 20 / 180 s |
| `BREAK_SECONDS` / `OVER_SECONDS` | 9 / 15 s |
| `POINTS` | 10, 7, 5, 4, 3, 2, 1, 1 |
| `THROW_SPEED` / `THROW_PITCH` | 19 / 0.16 radians up |
| `BOOST_WINDOW` / `BOOST_SPEED` / `FLUNG_SECONDS` | 1 s / 9 more / 0.8 s |
| `GRAVITY` | 15 units/s² |
| `NOSE_UP` / `NOSE_DOWN` / `NOSE_RATE` | 0.85 / 1.05 radians / 2.1 radians a second |
| `SETTLE` / `SETTLE_EASY` | 0.55 / 3 a second |
| `STALL` / `STALL_OUT` / `STALL_NOSE` / `STALL_RATE` | 6.5 / 9.5 / 0.62 radians down / 2.4 radians a second |
| `CRUISE` / `CUSHION` / `CUSHION_RATE` / `TURN_COST` / `FASTEST` | 13 / 6 up / 3 radians a second / 1 unit/s² / 36 |
| `EASY_PULL` / `EASY_LOW` / `EASY_SLOW` / `EASY_NOSE` | 0.36 radians a second / 5 up / 10 / 0.5 radians |
| `AIR_GRIP` / `AIR_GAS` | 5 a second / 0.85 of the air's speed each second |
| `BODY` / `BUMP_COST` / `BUMP_LEAST` / `BUMP_TURN` / `PLANE_WIDE` | 0.55 / 0.45 / 7.5 / 0.35 / 1.5 |
| `BALL_GRAVITY` / `BALL_DRIFT` / `BALL_ROLL` | 13 units/s² / 13 / 15.5 |
| `BOUNCE` / `BOUNCE_UP` / `BOUNCE_DOWN` / `BOUNCE_SIDE` | 0.55 / 0.8 / 0.15 / 0.8 |
| `HARD_BUMP` / `HARD_SPEED` / `CRUMPLE_REST` / `CRUMPLES` | 0.5 / 8 / 1 s / 3 |
| `CRUMPLE_DRAG` / `CRUMPLE_SINK` / `BALL_CRUMPLE` | 0.08 / 0.15 a second / 0.05 |
| `SOGGY_SECONDS` / `SOGGY_DRAG` / `SOGGY_SINK` / `SOGGY_LIFT` / `BALL_SOGGY` | 5 s / 0.12 / 0.4 a second / 0.95 / 1.18 |
| `DRIP_NEAR` / `CUP_NEAR` / `TAPE_NEAR` / `TAPE_HIGH` | 2 / 2.1 / 6.5 / 17 |
| `SWITCH_SECONDS` / `SWITCH_NEAR` | 6 s / 2.8 |
| `DRAWER_NEAR` / `DRAWER_HIGH` / `DRAWER_REST` / `FIND_FIRST` / `FIND_LAST` | 3 / 16 / 8 s / 0.4 / 1 |
| `SHOT_SPEED` / `SHOT_FAR` / `SHOT_SECONDS` / `SHOT_NEAR` / `SAFE_SECONDS` | 46 / 130 / 4 s / 2 / 3 s |
| `STICKY_SECONDS` / `PING_TURN` / `PING_SHOVE` / `CLIP_SECONDS` / `HEAVY_RATE` / `BALL_HEAVY` | 2 s / 0.5 radians / 26 / 3 s / 0.8 radians a second / 1.5 |
| `SHEET_EVERY` / `SHEET_NEAR` / `SHEET_SHOVE` / `SHEET_KEEP` / `SHEET_REST` | 2.7 s / 2 / 13 / 0.82 / 1 s |
| `PUTTER_LONG` / `PUTTER_HIGH` / `PUTTER_SWING` / `PUTTER_SECONDS` | 20 / 23 up / 1.05 radians each way / 3.8 s |
| `PUTTER_NEAR` / `PUTTER_SHAFT` / `PUTTER_KNOCK` / `PUTTER_KEEP` / `PUTTER_REST` | 3 / 1.3 / 24 / 0.85 / 1.5 s |
| `TANK_NEAR` | 2 |
| `SECOND_SURPRISE` / `SURPRISE_EARLY` / `SURPRISE_WARNS` | 0.5 / 40 before / 3.5 s |
| `CAT_SECONDS` / `VACUUM_SECONDS` / `SPRINKLER_SECONDS` / `CLEANER_SECONDS` | 22 / 22 / 12 / 20 s |
| `CAT_EVERY` / `CAT_WINDS_UP` / `CAT_NEAR` / `CAT_TALL` / `CAT_SHOVE` / `CAT_KEEP` | 1.7 s / 0.6 s / 11 / 9 / 24 / 0.8 |
| `VACUUM_PULL` / `VACUUM_WIDE` / `VACUUM_HIGH` / `VACUUM_NEAR` / `VACUUM_SPEED` | 9 / 11 / 9 up / 2.4 / 7 |
| `BLOWER_SPEED` / `BLOWER_REACH` / `BLOWER_WAVE` / `BLOWER_SECONDS` | 19 / 46 / 0.7 radians each way / 5 s |
| `FLOOR` / `PRINT_SECONDS` / `PRINT_SPEED` | 0.45 up / 3 s / 16 |

| Fold | Drag | Turn (radians a second) | Sink | Lift |
|---|---|---|---|---|
| Dart | 0.006 | 1.15 | 1.45 | 1 |
| Glider | 0.0135 | 1.6 | 0.3 | 1.05 |
| Stunt | 0.0085 | 2.5 | 1 | 1 |
| Crumpled Ball | None (it has its own speeds) | 2.2 | None | 1 |

Each fold's numbers are in `src/folds.ts`. Where everything is, and how strong each bit of air is (most vents are 12.5, copiers 12, the server room's grilles 14, the ones by the ducts 17, fans 12, the ones that are usually off 17, the ceiling fan 10, ducts 21), is in `src/areas.ts`. So are the tape, mugs, drips, switches and drawers,
the cat's towers, and where the vacuum drives and the cleaner stands. The corridors, the window's bay and how far you can be from a shredder's top (`SHRED_HIGH`, 1.8) are in `src/office.ts`. How the bots fly is in `src/bot.ts`, with its numbers under [Bots](#bots-srcbotts). How fast steering eases is in `src/controls.ts`, dead zones are in `src/gamepad.ts`, and the camera and name tags are in `src/client.ts`.

**How long it takes:** a careful autopilot gets the Dart out in about 69 s, the Stunt in 75, and the Glider and the ball in 85, whatever the order. In the 12 races
of eight Normal bots in `test/bot.test.ts`, the first was out after 76 to 95 s (85 on average), a race took 96 to 115 s, and about two in three got out (3 to 7 of them), with nearly all the rest most of the way. No bot beat the autopilot's time for its fold. The best bot came about second
on average, and the clumsiest seventh. The ball and the Stunt usually did best, and the Glider about two places worse. A bot on its own always got out, after 70 to 158 s, so `RACE_MOST` (180 s) cuts nobody off.

**Easy and Hard** were measured over 6 races of eight bots each, also in `test/bot.test.ts` (their times are under [Bots](#bots-srcbotts)). An Easy bot on its own took 96 to 158 s, except for one clumsy Dart in 36 tries that wasn't out by 180 s. A Hard one took 58 to 119 s. The ducts let a Hard bot beat the autopilot, which goes the long way.
Somebody flying steadily with the easy setting on is out in 69 to 88 s, depending on the fold, so they beat Easy bots: in the test they won all three races against seven of them.

### Test options (beta only)

In the manifest's `testOptions`, read by `testPicks` in `match.ts`:

- **First area** and **Last area:** pick which area comes right after the mail room, and which has the window. The same one for both only counts for the first.
- **Surprises:** none, or one of the four in the first area of every race, about 10 s in.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The office, the air, the folds and the flying (`areas.ts`, `office.ts`, `air.ts`, `folds.ts`, `physics.ts`) are shared with the browser.
- **The office is built from the order of its areas** (`officeFor`, about 1 ms), which is all the server sends. Each area's a plan of its own, with a way in and a way out, and a `Place` (`place.ts`) turns it a quarter turn at a time, maybe swaps it left to right, and puts it down. `arrange` tries every way round and picks from the ones that fit.
  Everything that asks about the office is given one, since each lobby on the server is in its own.
- **The building is a list of rooms** (boxes of air that overlap at corridors and ducts) and a list of solid boxes in them. You're always kept inside a room, so nothing gets through a wall however fast it's going.
- **Progress** (`progressAt`) is how far along a line down the middle of the way through you are. The line's clear along the floor, so a ball can always roll it. It only looks at the line in the area you're in, since another one may be just through the wall.
- **Out of the window** (`outBy`) means past the window's line, level with it, and no more than 245 on (`VIEW.far`), which `arrange` keeps clear of building. In one order (mail room, cubicles, server room, boss's office, break room, copy room) the mail room is straight out from the window, further off than that. Before 1.4.1 there was no limit, so everyone was "out" 3 seconds after the throw.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped with `at`, the time it was due.
- **The switches** are sent as the seconds each has left. The flying code gets them as a number with a bit for each (`flipsOf`), so the browser and the server blow you about the same.
- **Surprises** are sent as a kind, an area and when each woke up. What they do after that depends only on the time, so the browser works out the same air (`gustsAt`) as the server.
- **What happens** (boosts, crashes, crumpling, splashes, switches, hits and the rest) is sent as a list of news (`Happening`), numbered, for 2 s each. Browsers play the ones they haven't heard.
- **Two out in the same tick:** whoever crossed the window sooner within it.
- **Actions:** `{ fly: [turn, nose, easy], n }`, sent already flipped, `{ fold }` and `{ paper }`, which count while picking, and `{ throw: true }`.
- **Size:** a state is under 4 KB with eight players. Nothing's secret, so everyone gets the same one.

### Browser

- **Your own plane** is flown straight away with the same `stepPlane` code (`self.ts`), then nudged toward where the server says it was. Crashing, being printed, crumpling, coffee and being hit come only from the server, and are blended in. `test/self.test.ts` checks the two agree over a slow connection.
- **Other planes** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive. On a bumpy connection that grows, up to 350 ms. Their news waits until they're drawn doing it.
- **Flying sheets** are drawn where they'll be when the server hears from you, like your own plane. Thrown things are drawn in the past, like other planes.
- **Each race's office** is built as picking begins, which holds up one frame (170 to 370 ms on a slow computer), and the last one's thrown away.
- **Draws:** about 65 to 145 a frame with 8 players, and 45,000 to 95,000 triangles. There are no shadow maps and no lights except on the planes and the flying bits.
- **Slow devices:** phones, Chromebooks and 2-core devices start with fewer pixels and less dust, and Chromebooks and 2-core devices with no edge smoothing. Any device that can't keep up halves its dust and then drops its pixel count. The frame counter on the beta site says how many pixels it's drawing.

### Tests

`office.test.ts` (in all 120 orders: it fits, the way's clear, checkpoints, ducts, air, and only the window counts as out), `physics.test.ts` (flying, stalling, the easy setting, the folds, air, bumping, the ball, and that nothing gets out of the building), `stuck.test.ts` (any fold can always get there, a clumsy little kid with
the easy setting included), `match.test.ts` (races, picking, the throw and the boost, printing, the shredder, places, points, leaving, and eight planes racing the whole way), `mischief.test.ts` (crumpling, tape, coffee, switches, supplies, sheets, and never being stuck at the worst of it), `surprise.test.ts` (each surprise, the putter, the fish tank, and that nobody's ever stopped by one), `awards.test.ts` (awards and papers), `music.test.ts`, `bot.test.ts` (whole games of bots: how long they take, how often they're hit, that no Normal one beats the autopilot and none gets stuck, the three levels next to each other, somebody steady against Easy ones, and one on its own),
`self.test.ts` (the browser and the server agreeing), `words.test.ts` (what the screen says and what you hear),
`gamepad.test.ts` (controllers and the thumb joystick) and `server.test.ts`. Their random numbers are fixed (`dice` in `help.ts`), so they go the same way every time.

## Known issues

- **Not play-tested yet** by people. The speeds, how much air there is, and how the folds compare are first guesses, checked with an autopilot and with bots.
- **The easy setting flies most of the way by itself.** Letting go of everything still finishes, though well behind anyone who's trying. If that feels like cheating, turn down `EASY_PULL`.
- **Without the easy setting it's hard** for someone who jabs at the keys: the test's clumsy kid crashes about 5 to 13 times a race.
- **Nobody has listened to the sounds or the music.** Controllers were tried only with a pretend one in the browser.
- **Not tried on a real phone or Chromebook,** only at phone sizes in a browser on a computer without a graphics card, where it ran at about 17 to 35 frames a second with eight planes.
- **Bots are balanced against an autopilot,** not against people, at every level. If a level's too good, turn its `glides` in `BOT_SKILLS` (`src/bot.ts`) toward 0 to slow all of them, or turn down `MOST` for the best ones at every level.
- **The first Normal bot is out a bit sooner than meant** in some races: 76 s at the quickest, where 80 to 100 was the plan.
- **Bots hardly ever get batted, vacuumed or shredded,** since they know to keep away. People should meet all three more.
- **Three of the areas always bend, and two never do,** so once you know an area, only which way it bends is new.
- **You can fly out through a duct's wall** when the cubicles or the copy room come last (48 of the 120 orders): their duct comes out into the window's bay, and its outer wall is inside the night air past the window (`nightAir` in `src/office.ts`). Off to the side of the window you aren't out, so you'd fall, crash and be printed again.
- **Controllers** only work on secure pages (https or localhost), so not over plain http on home Wi-Fi.
