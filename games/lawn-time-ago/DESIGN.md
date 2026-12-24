# Lawn Time Ago

Suburban dads race through history on time-traveling lawn mowers. Each lap is a later age on the same track, and
what gets mowed in one age changes the next: cut down a sapling in the dinosaur age, and there's no giant tree blocking the shortcut later.

The plan is issue #410, built in three stages. Stage 1 (#418) was one track, three ages, driving, drifting, bumping, the grass,
the time storm, and the sapling, flowers and hedges. Stage 2 (#419) added bots, clippings, items, the Wild West and the far future, the dinosaur nest,
the mystery weed, and three races in a game. Stage 3 (#420) added a second track, mowers and dads to pick from, music, awards and the history book.

1 to 8 players, with the lobby's bots to fill in. In the game browser it's tagged Racing and Action (`src/manifest.ts`).
It's 3D, drawn with three.js, with the camera behind you. The driving, bumping, controller code and server loop started as copies of
[Road Rascals](../road-rascals/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's details panel, and it's beside the game's name at the
top while playing.

## A game

One race of five laps, about 8 minutes with everything. Each lap is one age: **Dinosaurs**, **Castles**, the **Wild West**, **Today**, then the **Far Future**.
The host can pick one race (the default) or three, with the `races` option, and how good the bots are with `botSkill`: **Normal** (the default), **Easy** or **Hard** (see [Bots](#bots-srcbotts)).

Each race is on one of two tracks, **Maple Loop** or **Willow Bend**, picked at random. Three races are never all on the same one (`pickCourses` in `src/courses.ts`).
Where test tools are on, the host can force one with the **Track** test option.

| Phase | How long | What happens |
|---|---|---|
| `pick` | 10 s, before the first race only | Everyone picks a mower and a dad, with the camera round in front of them. |
| `ready` | 4 s | Everyone sits on the grid, in pairs behind the line. The banner counts 3, 2, 1. |
| `play` | About 80 s a lap | Everyone races. `clock` counts up from 0 in each age. |
| `storm` | 8 s | When the leader finishes any lap but the last: the jump to the next age, and what changed. |
| `set` | 3 s | Everyone waits in line at the start of the new age, with a 3, 2, 1, Go! Then back to `play`. |
| `done` | 18 s, or 15 between races | Everyone's points, the awards and the history book, then the next race or back to the lobby. |

- **The last lap** ends normally. The race ends 35 seconds after the first person crosses, or as soon as everyone has. Anyone still driving is
  placed by how far they got. Once you've finished, your mower rolls on by itself, cuts nothing and can't be bumped.
- **If nobody gets round in 300 seconds,** the storm comes anyway (or, in the last age, the race ends), so it can't go on forever.

### Points

| Place | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th |
|---|---|---|---|---|---|---|---|---|
| Points | 10 | 8 | 6 | 5 | 4 | 3 | 2 | 1 |

- **Grass:** 4 for the most cut over the whole race, 2 for second and 1 for third. The same amount is the same bonus, and cutting none earns nothing.
- **The most points wins,** and a tie is a shared win. Over three races, points add up. The table shows this race's and the total.
- **Each race starts over:** a new history, a full lawn, and nothing in anyone's bag or hands. Whoever came last starts at the front.
- **If the winner leaves** while the points are up, it goes to the next best.

### Awards

Given out after every race (`src/awards.ts`), just for fun: they're worth no points.

| Award | For |
|---|---|
| 🏆 **Best Kept Lawn** | The most grass cut |
| 📜 **Ruined History** | The most spots mowed |
| 😈 **Neighborhood Menace** | Getting other people the most, with items and clippings |
| 🎯 **Trouble Magnet** | Being hit the most |
| 🦆 **Pond Inspector** | The most falls in a pond |
| 🧦 **Cleanest Socks** | The fewest hits, hard bumps and falls. Not given on your own. |

Two people can share one. If more than two tie, or nobody did it, it isn't given.

### The history book

Beside the points, or on the next page where there's no room for both: every spot, age by age, with who mowed it (or "Nobody") and what came of it, such as "Dave mowed the sapling and
saved the shortcut". For the nest, that's everything that came out of it by the age the race got to: a herd of dinosaurs, a dragon and chickens in space helmets. Each race has its own.

### People leaving

The race carries on, even for one person. Their mower goes, and what they mowed stays mowed. If the leader leaves, whoever's next is the leader.

## Changing history

Each track has twelve spots that can be mowed, each with a sign over it showing what it becomes if nobody does (such as 🌱→🌳). The nest's sign is a red warning (🥚→🦕 ⚠️), because leaving it is trouble for the rest of the race. There's one history, shared by everyone.

On **Maple Loop:**

| Spot | Age | Where | Mowed | Left alone |
|---|---|---|---|---|
| **The sapling** | Dinosaurs | Just inside the shortcut, on the right | The shortcut stays open | A giant tree blocks it |
| **The daisies** | Dinosaurs | On the left, before the shortcut | Plain grass | A boost strip |
| **The dinosaur nest** | Dinosaurs | On the right, in the middle of the long straight at the bottom | Nothing | Something wanders across the track (see below) |
| **The fern hedge** | Dinosaurs | Across the inside of the left-hand bend after the shortcut | A gap that stays open | A wall |
| **The mystery weed** | Dinosaurs | On the left, on the way up from the last hairpin | Nothing | Bigger every age, and in the far future its vines cover part of the track |
| **The roses** | Castles | On the right, after that bend | Plain grass | A boost strip |
| **The castle hedge** | Castles | Across the inside of the first hairpin, before the long straight | A gap that stays open | A wall |
| **The tulips** | Castles | On the left, in the S-bend | Plain grass | A boost strip |
| **The bluebonnets** | Wild West | On the left, in the bend the shortcut misses out | Plain grass | A boost strip |
| **The cactus hedge** | Wild West | Across the inside of the last hairpin | A gap that stays open | A wall |
| **The petunias** | Today | On the right, just after the start | Plain grass | A boost strip |
| **The privet hedge** | Today | Across the inside of the bend at the end of the long straight | A gap that stays open | A wall |

On **Willow Bend**, where the same kinds of spot do the same things:

| Spot | Kind | Age | Where |
|---|---|---|---|
| **The acorn sprout** | Sapling | Dinosaurs | Just inside the shortcut, on the left |
| **The buttercups** | Flowers | Dinosaurs | On the right of the straight, soon after the start |
| **The palm hedge** | Hedge | Dinosaurs | Across the inside of the first bend |
| **The giant nest** | Nest | Dinosaurs | On the left, in the big bend on the far right |
| **The odd little weed** | Weed | Dinosaurs | On the right, on the way down from the middle bend |
| **The holly hedge** | Hedge | Castles | Across the inside of the top left bend |
| **The lilies** | Flowers | Castles | On the left, on the way out of the S-bend |
| **The royal hedge** | Hedge | Castles | Across the inside of the middle bend |
| **The prickly pear hedge** | Hedge | Wild West | Across the inside of the dip at the top, just before the pond |
| **The poppies** | Flowers | Wild West | On the right, in the bend the shortcut misses out |
| **The marigolds** | Flowers | Today | On the left, on the way into the dip |
| **The lilac hedge** | Hedge | Today | Across the inside of the last bend |

- **Mowing one** is just driving over it. Whoever does it first gets the credit, and everyone sees who it was straight away.
- **Only in its own age:** after that it's whatever it became, for the rest of the race.
- **There's one sapling,** because there's one shortcut, and once that's saved it stays open. Every later age but the last has new flowers and a new hedge.
- **All round the lap:** every age but the last has something to decide in both halves.
- **Going round:** every spot can be passed without mowing it. The sapling leaves room beside it.
- **A hedge** costs you 45% of your speed as you go through it. Once it's gone, the inside line's open to everybody.
- **A wall** covers a little over half of the track, on the inside of a bend, and the rest is always open. It has a striped post at the end you go round.
- **A blocked shortcut** is closed at both ends, so nobody can drive into a dead end.
- **A boost strip** gives you 0.9 s of boost, from when you leave it. It's 5.2 wide the age after its flowers, then 7.2, 9.2 and 11.2.
- **What comes out of the nest** (`src/wild.ts`) is a herd of three little dinosaurs in the castle age, a dragon in the Wild West, and a chicken farm (a hen house on wheels and four chickens) today.
  In the far future it's still the chicken farm, with space helmets. They wander from side to side of the track, there and back in 17 s, so you can see from far off which way to go. At least 8 of the track's 28 is always clear.
- **The mystery weed** stands just off the track, watching you go by, and only matters in the far future. Then three vines sway over its side, never more than half of the track.
- **Hitting any of them** counts as a hit (see below), and then you go through: nothing alive ever blocks the way.

**Every combination works.** `test/history.test.ts` drives every different version of both tracks in every age, with and without the shortcut where it's open: 4,096 of each in the far future.
It also drives all of those with someone who only holds go and never steers. Two combinations that get to the next spot in the same place, at the same speed and heading, are the same from there on, so the rest is driven once for both. None are left out.

## The time storm

When the leader finishes a lap, a whirlwind comes up the track to each person, picks them up and takes over the screen. For about 7 seconds it says what changed and who
did it ("Dave mowed the sapling: the shortcut stays open"), and what the nest, the weed and the old boost strips are up to. That's never more than six lines, all there from the start, and they fit on a phone.

**The nest stands out.** Until somebody's mowed it, every storm says that nobody did and what's coming, in orange and a bit bigger than the rest. After the first storm it's the top line too, so
someone who only reads one still knows where the dragon came from. Each track has its own name for the nest.

| Going into | If nobody mowed the nest |
|---|---|
| Castles | "Nobody mowed the dinosaur nest: a herd of dinosaurs is on the track!" |
| Wild West | "Nobody mowed the dinosaur nest: now there's a dragon on the track!" |
| Today | "Nobody mowed the dinosaur nest: now it's a chicken farm on wheels!" |
| Far Future | "Nobody mowed the dinosaur nest: the chickens are back, in space helmets!" |

If somebody did, the first storm says so ("Dave mowed the dinosaur nest: no dinosaurs on the track") and later ones don't mention it. The weed's lines work the same way, without the orange.

**Then a countdown:** the storm clears, and for 3 seconds everyone sees the new age and their own mower at the start line, with a big 3, 2, 1, Go! Nobody can drive, spray, use an item or be hit until Go, which is when the age's
clock, the wanderers and the vines start. You can hold go early, but it does nothing until it's your turn.

**Nobody loses their lead.** People wait in their order, in pairs 7 apart, the first two on the line. Every other pair is further out to the sides, so nobody's in front of anyone's camera. At Go the leader's off, already going at 20, and the rest
cross the line **in their order, half a second apart**, at the same speed. Those further back roll up to it by themselves just in time, so waiting further back costs nothing.
The lawn's long again and everything's in its new place. You keep your bag of clippings and your item.

## Rules

### The tracks

- **Each is one closed loop,** 28 wide, all of it lawn, lined with mossy rocks, a castle wall, a rail fence, a picket fence or lights. It's the same shape in every age.
- **Maple Loop** is about 2500 long, with mostly right-hand bends. The shortcut is on the right, after the first bend. Then come a left-hand bend, a hairpin, the long straight along the bottom, an S-bend, and two hairpins back to back before the home straight. The ponds are on the outside of the first bend and of the first of those two hairpins.
- **Willow Bend** is about 2350 long, shaped like an M standing on a long straight, and driven the other way round, with mostly left-hand bends. It starts on the straight, then comes an S-bend and up over the M. The shortcut is on the left, over halfway round, and the last bend is a hairpin back to the straight. The ponds are on the right, on the way out of the dip at the top and on the way into the last bend.
- **The shortcuts** cut the end off a bend. They're 13 wide and save about 130 on Maple Loop and 140 on Willow Bend, or 4 to 5 seconds.
- **The ponds,** two on each track, are where a shove would put you. Falling in takes 2 seconds, and then you're back on the track, at or just behind where
  you left it.
- **Laps and places** go by how far round you've got since the start of the age. Every place on the track, the shortcut included, counts as one distance round the loop, so driving
  backward takes off just what it put on, and going in and out of the shortcut gains nothing. The banner says "Wrong way!" if you face the wrong way.

### Driving (`src/physics.ts`)

- **Go** speeds you up to 30. Letting go slows you slowly. Brake slows you quickly and then reverses, up to 9.
- **Steering** turns tighter the slower you go. With go held you can turn even against a wall.
- **Drifting:** hold drift while steering at 16 or more, and the mower slides that way until you let go. Steering into the slide tightens it and steering out opens it up. Sparks from the back
  wheels show what it's earned: gray for nothing yet, blue for a small boost (0.55 s) and orange for a big one (1 s). Let go to get it. The boost's top speed is 40. Braking, a bump, a wall or slowing below 11 ends
  the slide with nothing. A hard slide earns it faster than a gentle one.
- **Walls** slow you a little if you scrape along them and a lot if you hit them head-on, and turn you along them.
- **Stuck:** anyone trying to drive for 2.5 seconds without getting more than 2 away is put back on the track, like after a pond.
- **Bumps:** mowers are circles of radius 1.5 and bounce off each other. The part of the knock along your nose changes your speed. The rest shoves you sideways, a bit harder than in Road Rascals.
  A bump also ends a drift.

### Grass

- **The whole track is long grass** at the start of each age. Your mower cuts everything within 2.1 of its middle, in a stripe tinted with a bit of your color.
- **A square counts for whoever cut it first.** Going over it again gets nothing, so the leader takes the racing line and everyone behind has to go wider for fresh grass.
- **The number on screen** (🌿) is how many squares you've cut all race. A clean lap in fresh grass is about 4,500. A lawn is about 30,000.
- The ponds, walls, boost strips and a blocked shortcut aren't grass.

### Clippings

- **Cutting fresh grass fills your bag:** 600 squares is a full one, about 10 s of clean mowing. The 🌿 button shows how full it is.
- **Spraying** empties the whole bag out of the back, over up to a second. It needs a quarter of a bag, and more in the bag makes a longer cloud. Each puff hangs about for 1.8 s.
- **Driving into someone's cloud** slows you right down for a second and covers part of your screen. Your own never gets you.
- **A full bag** takes 3% off your top speed.

### Items

Ten rows of three pick-ups cross the track, never more than about 350 apart. Each age has its own item, and a pick-up comes back 4 s after it's taken. You can hold one at a time, and keep it until you use it, even into later ages.

| Age | Item | What it does | A golden one |
|---|---|---|---|
| Dinosaurs | 🐣 Dinosaur egg | Drops behind you. A second later it hatches into a baby dinosaur, which waits up to 20 s to trip the next person. | Two side by side |
| Castles | 🏇 Jousting lance | A 1.2 s charge. It throws anyone you touch off to the side, and you go straight past. | 1.7 s |
| Wild West | 🤠 Lasso | Catches the next person ahead, up to 75 away: they're slowed, and you're pulled up to them for 1.2 s. With nobody there, it catches a fence post for a 0.7 s tug. | 1.7 s |
| Today | 💦 Garden hose | Sprays 19 ahead of you for 1 s. Anyone in it slides, and it leaves puddles that last 2.5 s. | 1.4 s |
| Far Future | 🛸 Hover boost | 1.5 s of boost, floating over ponds, vines, eggs and puddles. It never runs out over the water. | 2.1 s |

**Golden ones** are for whoever's in the back half when they pick it up. They last 1.4 times as long.

### Boost boxes

Spinning blue boxes with a lightning bolt on every side (`src/boxes.ts`). Driving into one starts a random boost at once. It doesn't use your item slot, so you can keep an item too, and a note on screen says which you got.

| Boost | What it does | In the front half | In the back half |
|---|---|---|---|
| 💨 Putt-putt | 0.6 s of boost | 45% | 31.5% |
| ⚡ Turbo | 1.2 s of boost | 35% | 31.5% |
| 🔥 Mega | 2.2 s of boost | 15% | 25% |
| 🚀 Rocket mower | 1.8 s at 48, where any other boost is 40, with flames out of the back | 5% | 12% |

- **The back half** is whoever's in it when they hit the box. On your own, you're in the front half.
- **They come in groups of 3,** side by side across the track and 6 apart. A mower takes a box from 2.3 away, so it can't take two at once. Each box has its own random boost, rolled when it's hit.
- **Each age has 5 groups,** in new places every time: one somewhere in each fifth of the lap, at least 120 apart, and not where one was the age before.
- **The middle of a group** is up to 4 either side of the middle of the track, picked at random, so there's always room to drive past.
- **Never near anything else:** they're at least 24 along the track from every spot, whatever it became and every row of pick-ups, at least 20 from both ends of the shortcut, and 50 past the start line or 30 before it.
- **A clear run after them:** for 75 there's no hedge, wall, pond, wanderer or vine, and no bend tighter than a rocket mower can hold.
- **A box comes back** in the same place 6 s after it's taken.
- **They're boosts like any other.** They work with drifting, boost strips and floating, and a hit ends them. The longest boost counts, so a new one never cuts it short and they never add up. A rocket mower that picks up a Mega is a rocket for as long as it was going to be, and then has the rest of the Mega.
- **While you're being held up by a hit** you can't take one, just as a boost strip does nothing. It stays there for the next person.

### Being hit

- **One rule for everything** (`hurt` in `src/match.ts`): clippings, items, the wanderers and the vines all hold you up for a second, and then nothing can hit you for 2 more. You flicker while you're safe.
- **Spinning** (eggs, lances, wanderers): you lose speed and can hardly steer. **Slowed** (clippings, lassos, vines): your top speed is 9. **Sliding** (water): you can hardly steer or speed up.
- **Whichever it is, it costs about a second** in all, counting getting back up to speed. It ends any boost, drift or item you were using, but you keep what's in your hand.
- **Bumps, walls and ponds aren't hits,** and still happen while you're safe. You're safe for 2 s after a pond too.
- **A note on screen** says what hit you and whose it was, or who you got.

## Bots (`src/bot.ts`)

They fill in up to 8, use the same controls as everyone else and follow the same rules.

**The host picks how good they are** in the lobby (`botSkill` in `src/manifest.ts`), for the whole game:

| | Easy | Normal (the default) | Hard |
|---|---|---|---|
| For | First-timers and young kids | People who've played a few races | People who know the tracks |
| The clean driver wins | 85% | 48% | 20% |
| The beginner comes, on average | 4.8 of 8 | 6.6 | 7.9 |
| Hits a race on someone who never dodges (the beginner) | 19 | 21 | 19 |
| Bots that drift | 4.6 of 7 | 6.4 of 7 | 7 of 7 |
| Spots that get mowed | 47% | 50% | 54% |

The clean driver and the beginner are made up, in `test/races.ts`, and race seven bots. The clean driver knows the tricks. The beginner is slow to react and wobbly, and doesn't drift, dodge or take the shortcut. These were measured over
400 races for the clean driver and 200 for the beginner, half on each track. `test/bot-skill.test.ts` checks them over far fewer, so it allows plenty of room.

- **Fair at every level:** only how well they drive changes. They have the same mowers, top speed, boosts and items as people, and they never speed up or slow down because of where people are.
- **The tracks:** a leading bot laps Maple Loop in about 77 s on Easy and Normal and 76 s on Hard, and Willow Bend in about 6 s less. The clean driver wins a bit more often on Willow Bend at every level (89%, 52% and 24%, against 81%, 44% and 16%).
- **The last bot** finishes about 23 s after the first on Easy (the race ends at 35), 20 s on Normal and 15 s on Hard.
- **Lanes:** a few times a second, a bot scores 13 lanes ahead of it by what's in the way (walls, ponds, wanderers, vines, things people left, slower mowers), what's worth having (boost strips, boost boxes, pick-ups), and where the
  grass is fresh. Some care more about grass than others.
- **Skill** goes from 0 to about 1. A better one takes a tighter line, steers straighter, sees trouble sooner, dodges more, and goes for the boost strips and the shortcut more often. Only those over 0.35 drift.
  Each bot has a rank, spread evenly over the bots in a game from the worst (0) to the best (1), and the level says what skill and pace that comes to.
- **Boost boxes** are worth as much to a bot as a boost strip, and more to a better one. They don't know what's inside. Each takes 10 to 12 a race, and the clean driver 15 to 20.
- **History:** each bot makes up its mind at the start of a race which spots it'll mow. The more bots there are, the less each one wants to, so a spot is about as likely to be left as mowed however many are playing, and at every level.
- **Items and clippings:** they hold an item for a few seconds and then use it once there's someone to use it on, or after 14 s anyway. They spray when someone's right behind, and then not again for a while. On Normal and Hard they also
  save an item that gives a boost until they aren't already boosting.

What each level changes is `BOT_SKILLS` in `src/bot.ts`:

| | Easy | Normal | Hard |
|---|---|---|---|
| `skill`: the worst bot's and the best's | 0 to 1 | 0.28 to 1.08 | 0.65 to 1.2 |
| `pace`: the share of top speed they keep to (over 1 is never letting off) | 0.73 to 0.97 | 0.73 to 1 | 0.78 to 1.02 |
| `curve`: how the rest are spread between those (1 is evenly, more is nearer the slow end, less is nearer the fast one) | 1.6 | 0.9 | 0.5 |
| `waits`: how long they hold an item before looking for a good moment | 2 to 9 s | 1 to 5 s | 0 to 1.5 s |
| `bag`: how full their bag has to be to spray | 0.5 | 0.4 | 0.3 |
| `rests`: how long from one spray to the next, at least | 22 to 48 s | 22 to 48 s | 14 to 32 s |
| `saves`: whether they save an item's boost while they're boosting | No | Yes | Yes |

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Before the first race,** F (or □/X) picks the next mower and E (or ○/B) the next dad. They can be tapped or clicked too.
- **Keyboard:** A and D or left and right steer, W or up goes, S or down brakes and then reverses. Hold Space to drift. F or a click sprays clippings, and E uses your item.
- **Touch:** dragging on the left half is a thumb joystick that steers, side to side. Going is automatic. There's a big Drift button and a Brake button, bottom right, with the 🌿 and item buttons above them. Drift and Brake show once you touch the screen and
  go when you use a key or a controller.
- **Game controller** (`src/gamepad.ts`): the left stick or d-pad steers, R2 (RT) goes and L2 (LT) brakes, by how far they're squeezed. Hold ✕ (A) or R1 (RB) to drift. □ (X) sprays clippings and ○ (B) uses your item, once a press. Several pads on one
  device count as one.
- **Steering eases** toward full lock in 0.2 s and back in 0.125 s, on every kind of control.

## Screen

- **Top left:** your place, the age and lap, and your grass.
- **Before the first race:** the mowers and dads to pick from, along the bottom, with yours in front of you.
- **Top right:** a small map, with the track's name under it, everyone's dot, the ponds, a small yellow dot for each group of boost boxes with any left in it (three side by side would be too small to tell apart), and an icon for every spot: what it is now (🌱 🌼 🌿 🥚 ☘️), or what it became (🌳 ⚡ 🧱, whatever came out of the nest, and 👾). Spots that were mowed are gone.
- **Bottom right:** your bag, filling up round the 🌿, and your item, with a gold ring if it's a golden one. Each shows its key or button, except on touch, and can be clicked or tapped.
- **Names** over everyone else, the same size however far away they are, up to a point. They fade out up close.
- **In the middle:** the countdowns, "Splash!", "Hurry! 12" and your place once you've finished. A note says who mowed what as it happens.
- **Clippings** cover about a third of the screen in clumps for a second, under the words and the map.
- **At the end** of each race: a table of places, grass and points, with the awards under it, and the history book. They're side by side where the game has at least 1000 by 540 pixels.
  Anywhere smaller, it turns from the points to the book by itself after 42% of the time, and a button turns it either way.
- The game doesn't show who's talking itself, so in voice chat the site's top bar lists them.

## Looks

Bright and cartoony, with no assets: everything's made of simple shapes and painted canvases.

- **The mowers** (`src/dad.ts`, listed in `src/garage.ts`): a **ride-on**; a **push mower**, with a little trailer for him to stand on; a **robot**, with a lawn chair on top; and a **goat on wheels**. They all drive exactly the
  same and are the same size to bump into. Each is in its player's color, with a humming time machine taped to the back.
- **The dads:** a **visor** with a polo shirt and sunglasses; a **straw hat** with a flowery shirt; a **bathrobe**, with bed hair and a coffee; and **too much sunscreen**, with the bottle. All of them wear white socks pulled right up, and sandals.
  Skin and hair vary by player. You can see what they're holding over their shoulder.
- **Picking:** everyone starts out different, or as what they picked last time on that device (`localStorage`). It's kept for all three races. Bots keep what they start with.
- **Each age adds its own touch** to everybody: a caveman's club, a spotted fur and a bone in the hair; a knight's helmet with a plume, and shoulder plates; a cowboy hat, a neckerchief and a sheriff's star; an apron and
  a spatula; and a space bubble with a jet pack. The helmet and the cowboy hat go on instead of their own hat.
- **The ages** (`src/scenery.ts`) each have their own sky, haze, grass, edging and scenery: a volcano, long-necks and T. rexes among tree ferns; castles, tents and a windmill; cactuses, mesas
  and a main street; streets of houses with gnomes, barbecues and flamingos; and glowing trees, towers, flying saucers and the same gnomes. Someone from each age is having a dip in each pond.
- **The big things** (dinosaurs, castles, houses) were laid out by hand round Maple Loop. On either track, each moves to the nearest place with room for it, if there isn't any where it is, and turns to face the track (`settle` in `src/scenery.ts`). The small things are dotted all over the land, up to about 100 past the track, so there's something along all of it.
- **People who ask for less motion** (`prefers-reduced-motion`) get no spinning, camera shake, camera swing or swaying grass.

## Sounds

Made with the SDK's synth and a few oscillators (`src/sounds.ts`, chosen by `src/cues.ts`): a mower engine that follows your speed and whines in a drift, a hiss while you're cutting fresh grass,
bumps, a splash (a quieter one for other people's), a snip when you mow a spot, a ping for each level of drift boost, a whoosh for the boost, the time storm, setting off when it's your turn after one, each item, a boost box (a pop, then a rising note for what was inside, longer and louder for a Mega and most of all for a Rocket mower), spraying, being hit and hitting someone, picking a mower or a dad, turning to the history book, both countdowns (the same ticks), a finish jingle and a win or lose tune.

**Music** (`src/music.ts`): one proud tune, our own, eight bars long and in C. Each age plays it its own way: bone horns, logs and stomping; a harpsichord and a recorder over a drone; a whistling cowboy with a banjo and hooves; a garage band; and
robots with an echo. It changes over about a second into the storm without missing a beat, so the new age's band plays while you read what changed, once the storm's own whoosh (2.5 s) has gone by. The last lap, which is always the far future, is 24% faster. It stops for the results.

## Tuning

Nearly all of it is in `src/tuning.ts`. Distances are in units (a mower is about 4 long).

| Setting | Value |
|---|---|
| `PICK_SECONDS` / `READY_SECONDS` | 10 / 4 s |
| `STORM_SECONDS` / `SWEEP_SECONDS` | 8 s, of which the whirlwind takes 1 |
| `SET_SECONDS` | 3 s of countdown after each storm |
| `DONE_SECONDS` / `BREAK_SECONDS` / `BOARD_SHARE` | 18 / 15 s between races / 0.42 of that on the points before the book |
| `RELEASE_GAP` / `RELEASE_SPEED` | 0.5 s apart / at 20 |
| `QUEUE_ROW` / `QUEUE_SIDES` | Pairs wait 7 apart / 3 to each side of the middle, then 9, in turn |
| `LAST_CHANCE_SECONDS` / `MAX_AGE_SECONDS` | 35 / 300 s |
| `PLACE_POINTS` / `GRASS_POINTS` | 10, 8, 6, 5, 4, 3, 2, 1 / 4, 2, 1 |
| `HALF_WIDTH` / `CUT_HALF` / `EDGE` | 14 / 6.5 / a mower's middle stops 1.4 short of the edge |
| `TOP_SPEED` / `BOOST_SPEED` / `DRIFT_TOP` / `REVERSE_SPEED` | 30 / 40 / 28 / 9 |
| `GAS` / `BRAKE` / `REVERSE_GAS` / `BOOST_GAS` / `OVER_SPEED` / `COAST` | 19 / 45 / 14 / 55 / 26 / 0.7 a second |
| `TURN` / `TURN_FADE` / `PIVOT_SPEED` | 2.2 radians a second / 0.95 less at top speed / 3.5 |
| `DRIFT_SPEED` / `DRIFT_STEER` / `DRIFT_KEEP` | 16 to start / 0.3 of full lock / 11 to keep going |
| `DRIFT_TURN` / `DRIFT_BEND` | 1.4 radians a second / 0.75 either way for steering |
| `DRIFT_SMALL` / `DRIFT_BIG` | 0.55 / 1.15 s of sliding |
| `SMALL_BOOST` / `BIG_BOOST` / `STRIP_BOOST` | 0.55 / 1 / 0.9 s |
| `MOWER_RADIUS` / `BUMP_BOUNCE` / `BUMP_MIN` / `BUMP_SHOVE` | 1.5 / 0.7 / 5 / 1.35 times the sideways part |
| `KNOCK_FADE` / `KNOCK_MAX` / `BUMP_FELT` | 3 a second / 24 / 4, closing |
| `POND_RADIUS` / `POND_SIDE` / `DUNK_SECONDS` | 11 / 15 from the middle of the track / 2 s |
| `STUCK_SECONDS` / `STUCK_DISTANCE` | 2.5 s / 2 |
| `CELL` / `DECK` / `PART_SQUARES` | Squares of 1.5 / cuts out to 2.1 / 5,000 at most in one state |
| `SPOT_REACH` / `HEDGE_SLOW` | 1.2 / 0.45 |
| `STRIP_HALF` / `STRIP_LENGTH` / `WALL_THICK` | 2.6, 3.6, 4.6 then 5.6 / 7 (all half-sizes) / 1.6 |
| `WANDER_SWING` / `WANDER_SECONDS` | 8.5 either side of the middle / 17 s there and back |
| `VINE_REACH` / `VINE_STRETCH` / `VINE_SWING` / `VINE_THICK` | 11.5 / 2 longer or shorter / 0.4 radians / 1.3 |
| `HURT_SECONDS` / `SAFE_SECONDS` | 1 / 2 s |
| `SPIN_DRAG` / `SPIN_SPEED` / `SLOW_TOP` / `SLIDE_DRAG` / `SLIDE_STEER` | 1.7 a second / down to 6 / 9 / 1.3 a second / 0.2 of your steering |
| `BAG_FULL` / `BAG_LEAST` / `BAG_SLOW` | 600 squares / 0.25 / 0.03 of your top speed |
| `SPRAY_SECONDS` / `PUFF_EVERY` / `PUFF_RADIUS` / `PUFF_SECONDS` | 1 s for a full bag / 0.15 s / 3 / 1.8 s |
| `PICKUP_SECONDS` / `PICKUP_REACH` / `GOLD` | 4 s / 2.6 / 1.4 times as long |
| `BOX_GROUPS` / `BOX_GAP` / `BOX_REACH` / `BOX_SIDE` | 5 of three boxes / 6 / 2.3 / the middle one is up to 4 off to a side |
| `BOX_SECONDS` / `BOX_BOOST` / `ROCKET_SPEED` | 6 s / 0.6, 1.2, 2.2 and 1.8 s / 48 |
| `BOX_ODDS` | See [Boost boxes](#boost-boxes) |
| `BOX_CLEAR` / `BOX_RUNWAY` / `BOX_BEND` / `BOX_SPREAD` | 24 / 75 / a radius of 45 at the tightest / 120 |
| `HATCH_SECONDS` / `BABY_SECONDS` / `EGG_REACH` | 1 / 20 s / 2.4 |
| `LANCE_SECONDS` / `LANCE_REACH` / `LANCE_SHOVE` | 1.2 s / 4 / 17 |
| `LASSO_SECONDS` / `LASSO_REACH` / `LASSO_PULL` / `POST_SECONDS` | 1.2 s / 75 / 26 / 0.7 s |
| `HOSE_SECONDS` / `HOSE_REACH` | 1 s / 19 |
| `PUDDLE_EVERY` / `PUDDLE_AHEAD` / `PUDDLE_RADIUS` / `PUDDLE_SECONDS` | 0.3 s / 15 / 2.6 / 2.5 s |
| `HOVER_SECONDS` | 1.5 s |

The tracks, with their shapes, spots, ponds and pick-ups, are one list: `COURSES` in `src/courses.ts`. What each kind of spot becomes is `KINDS` in `src/history.ts`. What the nest and the weed turn into is `WANDERERS` and `WEEDS` there, and how they move is `src/wild.ts`. The items are in `src/items.ts`. How the bots play, and `BOT_SKILLS`, what each bot skill changes, are at the top of `src/bot.ts`. How fast the music goes and how loud it is are at the top of `src/music.ts`. How fast steering eases is in
`src/controls.ts`, dead zones are in `src/gamepad.ts`, and how the camera and mowers move on screen is at the top of `src/client.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The track, history, lawn and driving (`track.ts`, `history.ts`, `lawn.ts`, `physics.ts`) are shared with the browser.
- **Tracks:** a `Track` (`track.ts`) is a shape, and everything about places on it. A `Course` (`courses.ts`) is a track with its spots, ponds and pick-ups. The state says which one the race is on by its number in `COURSES`.
  To add one, add it to `COURSES` and to the Track test option: the tests go through every track there is.
- **The ground:** `groundFor(course, age, history)` works out the track for an age from what was mowed: whether the shortcut's open, the walls, the boost strips, and how old the nest and the weed are. Both sides work it out for themselves, so only who mowed what is sent.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped with `at`, the time it was due. People take turns at being moved first, so nobody always wins a square two reached at once.
- **What's alive** (`wild.ts`) is worked out from the time since the age began, so nothing about it is sent either. Browsers draw it at the moment their own mower is drawn at, which is a bit ahead of the server, so what you dodge on screen you dodge.
- **Actions:** `{ outfit: [mower, dad] }`, which counts until the first race starts, `{ drive: [steer, gas, drift], n }`, `{ press: 'spray' | 'item' }`, and `{ lawn }`, see below.
- **Only new squares are sent.** The lawn is a grid of 339 by 322 squares, big enough for either track (three characters can number 262,144, and there are 109,158), and the server keeps a list of them in the order they were cut. Each state has the ones cut since the last state that player was sent, three characters each. That's under 120 characters with two people cutting, in a state of
  about 3 KB with eight. A browser that finds it's missed some, such as after opening the page again, says how many it has (`{ lawn: 0 }`) and gets the rest in parts, 5,000 squares or 15 KB in each state. A whole lawn, about 90 KB, takes 7 states, or a third of a second.
- **Boost boxes:** the server picks where they are when an age begins, and what's in one when it's hit. Each state has the five groups' places and which boxes are there, about 80 characters. A box is taken if the mower passed close enough at any time in the tick, so fast ones don't jump over it.
- **Each race** starts with `lineUp`, which puts everything back to the beginning but the points.
- **The line after a storm:** `queueSpot` in `track.ts` says where someone waits and how they roll up to the start line, from their place in it and the seconds until it's their turn (`hold`). The server moves them until then.
- **`driver.ts`** is a simple driver that goes round whatever's in the way. Mowers that have finished use it, and so do the tests.

### Browser

- **Your own mower** is driven straight away with the same `stepMower` code (`self.ts`), drifting and boosts included, then nudged toward where the server says it was. It bumps off the others where they're drawn. Being hit, floating, being a rocket mower, and the bag come only from the server, and are carried on from there. `test/self.test.ts` checks that the two agree over a slow connection.
- **When you can drive** is one function, `driving` in `shared.ts`, worked out from the state: not in a countdown, the line after a storm or the pond. `test/self.test.ts` checks that it's just when the server lets you.
- **A boost box** you hit pops straight away and starts the smallest boost there is, because it's always at least that. The rest comes with the server's answer. If someone else got there first, the boost is taken back, and the box shows again after 1 s if it's still there.
- **Your own stripe** is cut straight away too. If the server never agrees, the grass stands up again after 1.5 s. Other people's appears when they're drawn cutting it.
- **Other mowers** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive. On a bumpy connection that grows, up to 350 ms.
- **The grass** (`grass.ts`) costs the same however much is cut, or however long the track is. Two small pictures, a pixel for each square, say what's lawn and who cut it. The ground's shader paints stripes from them, and the blades of long grass, which are one draw and always around the camera, look themselves up in the same pictures to know whether to stand up. Only the squares that change are sent to the graphics card.
- **The mowers and dads** are made again for each age, as one shape each, while the storm covers the screen. One takes 2 or 3 ms, and is 4,000 to 9,000 triangles.
- **The next age** (`world.ts`) is built while the storm covers the screen, so there's no stutter in the race. Working out what's lawn takes about 1 ms, and finding places for the scenery about 10 to 15.
- **Crowds** (`crowd.ts`): what lines the track, the scenery, and the houses and shops, which there are lots of, are only drawn within 180 to 320 of the camera (less on phones) and in front of it, and in the shadows only right around you. So a frame is 50,000 to 190,000 triangles, fewer than when the tracks were half as long.
- **Draws:** about 30 to 110 a frame, the most when all 8 players are in sight. What lines the track, each kind of scenery, the pick-ups, the boost boxes (`crates.ts`), everything people leave on the track (`things.ts`) by kind, and all the flying bits (`bits.ts`) are one draw each. Item models (`kit.ts`) are made once and shared. A frame's script takes about 2 ms.
- **The land** past the track is in many pieces and pushed back a little. As two huge triangles, rounding put it in front of the lawn for a frame now and then.
- **Slow devices:** phones start with smaller shadows, less grass and scenery and fewer pixels, and Chromebooks and 2-core devices with no shadows and no edge smoothing. Any device that can't keep up drops its shadows and half its grass first, and then its pixel count. The frame counter on the beta site says
  which it's doing.

### Tests

`history.test.ts` (each spot, every combination) and `wild.test.ts` (the wanderers and vines, and room to get past), both on every track, `courses.test.ts` (picking tracks, their shapes, and something to do in both halves), `awards.test.ts`, `crowd.test.ts` (only drawing what's in sight), `music.test.ts` (the same tune in every age, and faster on the last lap), `items.test.ts` (each item, clippings, being hit and being safe after), `boxes.test.ts` (the odds, the groups of 3, where they can and can't be after lots of different histories, coming back, and boosts not cutting each other short),
`bot.test.ts` (bots finishing races), `bot-skill.test.ts` (the host's pick of Easy, Normal or Hard, and how hard each is; the made-up drivers for both are in `races.ts`), `lawn.test.ts` (grass), `match.test.ts` (the storm, the countdown after it, laps, the finish, points, three races, the ponds, bumps, drifting, leaving), `self.test.ts` (the browser and the server agreeing), `words.test.ts` (what the screen says, with the nest's line in every storm on every track, and what you hear),
`gamepad.test.ts` and `server.test.ts`.

## Known issues

- **Not play-tested yet** by people, on either track. The speeds, the drift, how hard bumps are, how much each spot matters, and how strong each item is are first guesses, checked only against pretend drivers. So are the bot skills: the bots were too easy when they were tried on beta, and Normal and Hard are from after that. The tracks were made twice as long after playing on beta, and nobody's played those yet.
- **The longer storm and the countdown** haven't been played: whether 7 seconds is right for the slowest reader and not too long for everyone else is for beta to say.
- **Boost boxes** haven't been played either: whether they're too strong, and whether the back half's luck is too good, is for beta to say.
- **Nobody has listened to the sounds or the music.** The music's loudness was measured, not heard. Also, controllers have tests but haven't been tried with a real one.
- **Not tried on a real phone,** only at phone sizes in a browser on a computer without a graphics card, which can't show the real frame rate.
- **The grass bonus** is worth less than a place or two, so it may not tempt people off the racing line. Watch for that on beta.
- **Red players' stripes** look yellow, because red on green does.
- **Controllers** only work on secure pages (https or localhost), so not over plain http on home Wi-Fi.
