# Boo Patrol

A co-op game: everyone against the ghosts. The crew are kids with homemade ghost-catching gear, called
to the haunted Creaky Pines Hotel. Follow the scanner to the ghosts hiding in the furniture, hold
them with your beams, drag them over a lunchbox trap and carry them out to the van, before the hotel
gets too scary. Get paid, vote for an upgrade, and do it again on the second floor, where the ghosts have new
tricks. On the third, once the ghosts are caught, there's a giant one to face on the roof. Everyone gets a silly award at the end.
The crew wins or loses together.

The plan is issue #383, built in four stages (#384 to #387), and all of them are here: the core game with
the basic ghost; bots, overheating beams, breakable things, pay and upgrades; the second floor and four more
kinds of ghost; and the third floor, the boss, awards and music.

1 to 4 people, with bots filling in up to a crew of 4 when the host adds them. In the game browser it's tagged Adventure and Spooky (`src/manifest.ts`). It's
3D and third person, with its camera, server loop, `controls.ts`, `gamepad.ts` and `self.ts` copied
from [Statue Sneak](../statue-sneak/DESIGN.md) and the pointer lock from Bonk Royale (games can't
import from each other).

**Our own design:** nothing is copied from existing films or games. No names, logos, uniforms,
vehicles, music, catchphrases or ghost designs; no vacuum cleaners, and no round white ghosts that
cover their faces. Keep it that way when adding to it.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the
server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's
details panel, and it's beside the game's name at the top while playing.

## A game

| Phase | How long | What happens |
|---|---|---|
| `ready` | 6 s | The crew stands by the van. "Boo Patrol! 4 ghosts are hiding in the hotel. Catch them all!" Before the other floors it says which upgrade won, too. Nobody can move yet. |
| `play` | about 3 minutes | Until every ghost is in the van, or the fright meter is full. On the third floor, the boss turns up partway. |
| `vote` | up to 18 s | The first or second floor is cleared: the pay, and a vote for one of three upgrades. It ends 2.5 s after the last person votes. Then `ready` on the next floor. |
| `lost` | 7 s | "Too scary!" after losing a floor, and what got broken. Then `ready` again: the crew's one retry starts by itself. |
| `over` | 16 s | The result, the pay and everyone's award, one at a time. Then everyone goes back to the lobby. |

- **Three floors,** one after the other. (The code calls each one a round.) The second has more ghosts, and all the new kinds. The third has only a
  few, and then the boss.
- **Winning:** put every ghost in the van on all three floors, the boss included.
- **Losing:** the fright meter fills up. The crew gets one more try at that floor, with the ghosts
  hidden somewhere new, everything mended and the meter back to nothing. That's one retry for the whole game: a
  second loss, on any floor, ends it. Losing to the boss is losing the third floor, so the retry starts with its ghosts again.
- **The result** is shared: everyone wins, or nobody does. The manifest's `coop` makes the lobby say
  "Sam and Pip won Boo Patrol together!"

### Difficulty

A lobby option (`options`): Normal, Easy or Hard. Normal is the default, so it's first in the list. All of the numbers are in `src/tuning.ts`.

| | Easy | Normal | Hard |
|---|---|---|---|
| **Who it's for** | Younger kids | Most crews: a fair first floor, then a tense second and third | A crew that has won on Normal |
| **Fright meter, a second** (first floor / upstairs / the boss) | 0.38 / 0.35 / 0.28 | 0.62 to 0.65 / 0.76 to 0.97 / 0.82 to 1.09 | 0.65 to 0.7 / 0.78 to 0.98 / 0.83 to 1.1 |
| **Banking every ghost on a floor** takes off | 45 | 29 | 28 |
| **Swoops:** how soon, and the warning | 4 to 9 s, 1.6 s | 3 to 7 s, 1.2 s | 2 to 5 s, 0.9 s |
| **Throws:** the warning | 1.1 s | 0.8 s | 0.6 s |
| **A loose ghost rushing past breaks things** | 40% of the time | 60% | 70% |
| **The boss** brings the meter down to | 20 | 35 | 37 |
| **His spit, arms and shadow** warn for | 1.4, 0.8 and 2 s | 1, 0.8 and 1.5 s | 0.75, 0.6 and 1.2 s |
| **Beam to wear him out,** by crew | 12, 31, 48, 64 s | 18, 44, 68, 88 s | 20, 46, 72, 89 s |

The meter is fastest for one person, and slower for bigger crews, who have more ghosts to find:

| Fright meter, a second, for a crew of | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| **Normal,** first floor | 0.65 | 0.62 | 0.62 | 0.62 |
| **Normal,** upstairs | 0.97 | 0.86 | 0.82 | 0.76 |
| **Normal,** the boss | 1.09 | 1 | 0.86 | 0.82 |
| **Hard,** first floor | 0.7 | 0.66 | 0.65 | 0.65 |
| **Hard,** upstairs | 0.98 | 0.87 | 0.87 | 0.78 |
| **Hard,** the boss | 1.1 | 1.01 | 0.87 | 0.83 |

There are more ghosts and more special ones the harder it gets, too (below).

### How many ghosts

More for bigger crews, and fewer on Easy. A retry counts the crew again, so it's easier if someone has left.

| Crew, bots included | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| **Easy** | 3, 4, then 1 | 5, 6, then 3 | 6, 7, then 4 | 7, 8, then 5 |
| **Normal** | 4, 5, then 2 | 7, 8, then 4 | 8, 9, then 5 | 9, 10, then 6 |
| **Hard** | 4, 5, then 2 | 7, 8, then 5 | 8, 9, then 6 | 9, 10, then 7 |

The first floor has only basic ghosts, so it's the place to learn. On the second, a splitter counts here as the three it bursts
into, so the number on screen starts two lower and goes up when it does. The third floor's don't count the boss. These are the second floor's others (`SPECIALS`); the rest are basic:

| Crew, bots included | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| **Food throwers** | 1 (Hard 2) | 1 | 1 (Hard 2) | 2 (Easy 1) |
| **Pretenders** | 1 (Hard 2) | 1 (Hard 2) | 2 (Easy 1) | 2 (Hard 3) |
| **Possessors** | none | 1 | 1 (Hard 2) | 1 (Hard 2) |
| **Splitters** | none | 1 | 1 | 1 |

The third floor always has a pretender, a possessor for a crew of 2 or more, and a splitter for 3 or more (Easy none, Hard for 2 or more). Hard has a second pretender
there, except for a crew of 2, and a second possessor for a crew of 4. There are no food throwers, since there's no kitchen.

One person with no bots never gets a possessor or a splitter, since both need a second person. If everyone else leaves, the ones left
turn into basic ghosts.

### The fright meter

It rises steadily, from 0 to 100, while any ghost is loose, whether hiding or out. A ghost in a trap
isn't loose, so with every last one trapped the meter stops. Banking a ghost takes some off: 29 on Normal, shared
between all the floor's ghosts, never below 0. With nothing banked, it fills in under 3 minutes on
Normal's first floor and about 4½ on Easy's. Everything that breaks adds a little too (see below). The boss has a rate of his own.

### The basic ghost

`src/ghosts.ts`. Every ghost starts hidden in its own piece of furniture, spread over the rooms.

- **Hiding:** it stays 14 to 28 s, then comes out by itself. You can't see it: only the scanner
  gives it away.
- **Floating:** it drifts about for 9 to 16 s, then goes to hide somewhere else. Loose ghosts float
  through walls and over furniture.
- **Flushed out:** shine a beam at its furniture for 0.7 s (less with two) from within 8 m. The
  furniture shakes, and the ghost darts out.
- **Swooping:** 3 to 7 s after coming out (Easy 4 to 9, Hard 2 to 5), a floating ghost picks the nearest person within 8 m in
  plain sight. It puffs up, turns red, shows a "!" and moans for 1.2 s (Easy 1.6, Hard 0.9). Then it swoops for 1.1 s,
  bending only a little, so running sideways dodges it. Beaming it stops it.
- **Fleeing:** when it gets free it runs, through walls, toward whichever of a few spots is furthest from the crew.

The other kinds do all this too, apart from what's below. The first time one that needs explaining comes near, a message says what it is.

### The food thrower

Orange and round, with a saucepan for a hat. It can't sit still: it only hides for 6 to 14 s.

- **Raiding the kitchen:** with nothing to throw, it heads there, rattles about for 1.6 s, and leaves with four pies and
  plates whirling round it.
- **Throwing:** it goes looking for people. With someone in plain sight within 9 m it puffs up, turns red and shows a "!" for 0.8 s (Easy 1.1, Hard 0.6), then
  throws a pie or a plate (at random) at where they are. That flies straight, so a step sideways dodges it. The next comes 1.6 to 3 s later. It never swoops.
- **A pie** slimes you, just like a swoop. A raincoat stops it.
- **A plate** knocks you back and makes you let go of your ghost. It always breaks, whatever it hits: $5 and +0.4 fright each.
- **Stopping it:** beam it while it's puffed up, and it doesn't throw.

### The pretender

- **Disguised:** it stands by a wall as a floor lamp, a chair or a plant. Seven real ones stand about too, somewhere different each time.
- **What gives it away:** the scanner. Up close it's also not quite right: the lampshade is on upside down, the chair has
  three legs and a crooked back, or the plant has a purple pot. It breathes, and opens its eyes for a look every 4 s.
- **Finding it:** shine at it for 0.7 s, like any furniture. "That chair was a ghost!" It never comes out by itself.
- **After that** it floats about and swoops like a basic ghost, still wearing a lampshade, and finds a new spot to pretend in 16 to 26 s later,
  at least 4 m from anyone.
- The real ones and the pretenders are both solid. They can't be broken.

### The possessor

Thin and violet, with horns and a tail. It goes looking for people, hides for only 6 to 14 s, and swoops 2 to 5 s after coming out.

- **Jumping in:** its swoop looks and dodges like a basic ghost's, but instead of slime, it goes into you.
- **Possessed:** walking is back to front, and so is looking left and right. You let go of your ghost, but can still beam, carry and use things.
- **Getting it out:** a teammate within 2.4 m presses Use to blow it out with the hair dryer. It comes out half worn out,
  so it's easy to catch. Otherwise it comes out by itself after 8 s, good as new.
- **Who's possessed:** they glow violet with horns and yellow eyes, wisps whirl round them, their arms wave, their name has a 😈, and a flashing 😈 badge
  points to them. On their own screen the edges throb violet, with a countdown.
- **Only with help about:** it never possesses anyone unless there's another person or bot who isn't possessed. Nobody is possessed again
  for 10 s after.

### The splitter

A big green one, with three little faces in its belly.

- **Two beams:** one beam only slows it down, however long you hold it. Two can drag it, and fill the bar over its head in 4 s.
- **Bursting:** when the bar is full, or as soon as two beams bring it within 2 m of an open trap, it bursts into three little ones, which
  shoot off in different directions. It can't be trapped whole.
- **Little ones** are quick and tire twice as fast, so one person can manage one. They don't swoop. Each has to go in the van, takes
  up a whole space in a trap, and pays like any other ghost.

### The boss: Old Grumblewick

`src/boss.ts`. The hotel's oldest guest, who never checked out: a giant pale blue ghost in a stripy nightcap and tartan slippers, with baggy eyes, bushy
brows and a walrus mustache. All that racket has kept him awake.

- **Getting up:** when the last of the third floor's ghosts goes in the van, the hotel shakes and he rises through the roof, yawning, for 5 s. The
  fright meter drops to 35 if it was higher (Easy 20, Hard 37), then goes up by 1.09, 1, 0.86 or 0.82 a second for a crew of 1, 2, 3 or 4 (Easy 0.28, Hard a touch more) until he's caught.
- **Where he goes:** he drifts round the middle of the rooftop, at 45% speed while he's beamed. He never leaves it or hides. With nobody
  up there he does nothing, but the meter keeps rising.
- **Wearing him out:** he can't be dragged and never wriggles free. Every second of beam counts, and everyone's adds up: it takes 18, 44, 68 or 88 in all for a crew of
  1, 2, 3 or 4 (Easy 12, 31, 48 or 64, Hard 20, 46, 72 or 89). It never wears off, so take turns to cool down. The bar at the top of the screen empties as he tires.
- **Spitting slime:** his cheeks swell, he turns green and shows a "!" for 1 s (Easy 1.4, Hard 0.75). Then he spits three blobs at the closest person, spread out,
  and one at everyone else in sight within 15 m. A step sideways dodges them. One that hits slimes you, or slides off a raincoat.
- **Falling furniture:** he throws up his arms for 0.8 s (Hard 0.6) and bangs on the roof. A shadow with a red ring appears under everyone on the roof, and two more nearby.
  A yellow ring closes in on each, and 1.5 s later (Easy 2, Hard 1.2) a sofa, an armchair, a bathtub, a wardrobe, a drum or a toybox lands there. It knocks anyone within
  1.3 m away and makes them let go. It costs nothing: it's his own furniture.
- **How often:** every 2.2 to 3.8 s; sooner once he's half worn out, and less often for one person alone. Never the same thing three times running.
- **Each hit** adds to the fright meter: 3.5, 1.6, 1.1 or 0.7 for a crew of 1, 2, 3 or 4.
- **In a daze:** worn out, he sits down with stars round his head for 40, 32, 28 or 28 s for a crew of 1, 2, 3 or 4 (Easy 10 more). Now one beam drags him
  slowly, and more drag him faster.
- **Catching him takes both traps at once:** both open, within 3 m of him, with at least one beam on him. (The ring on the floor round an open trap is that wide while he's
  about.) They can be put there before he's worn out, which is how one person does it: slide both in near each other, wear him out, and drag him over.
- **Too slow:** he gets up again, 55% worn out, and the meter goes up by 5.
- **Half of him is in each trap,** and both have to go to the van. The meter stops, and nothing is left to open them. He pays $500.
- **When someone leaves,** he's only as tough as the crew that's left.

### Beams

- **Locking on:** hold the beam and point within about 22° of a ghost that's within 10 m, with no wall
  between (furniture doesn't matter). The beam sticks to it.
- **One beam** slows a fresh ghost to a crawl, but it still pulls away. It wriggles free after 2.2 to
  6 s, then can't be locked on to for 1 s.
- **Tired:** one beam wears a ghost (but not a splitter) out in 4 s, and two in 2 s. A bar over its head fills up; when it's full it turns
  green and the ghost droops and gets a 💤. A tired ghost can't wriggle, and **one person can drag it**, slowly. Let go and
  it's fresh again after 12 s. Until then it gets away at only 30% of its speed, so one person whose beam overheats can
  catch it again once it cools.
- **Two or more beams** can drag a ghost at once, tired or not, about twice as fast.
- **Dragging:** the ghost is reeled in to 2.6 to 4 m in front of you, wherever you point. With several
  people it goes to the middle of where they all point. It can't be pulled through a wall.
- **Losing it:** the beam lets go if you do, past 13 m, or after 0.7 s pointing more than about 70° away or with
  a wall between.
- **At furniture:** a beam that isn't on a ghost catches on the furniture you point at.
- You walk at 65% speed while your beam is on.

### Overheating

- **Heating up:** a beam overheats after 10 s of steady use: long enough for one person to tire a fresh ghost and drag it about 10 m. The ghost
  gets loose, and the beam won't come on again until it has cooled right down, which takes 3 s.
- **Sharing a ghost:** while two or more beams hold the same one, each heats up half as fast. When only one is left, it's back to the usual speed.
  This doesn't count on the boss, since everyone's always on him.
- **Cooling:** let go early and it cools just as fast, and works again at once.
- **The beam shows its heat,** for everyone to see: it goes from yellow to orange to red, and from 65% it rattles, harder and harder (not with reduced
  motion on). The glow at its end stays its player's color.
- **More warnings:** a bar under your feet fills up. From 65% it shakes, says "Getting hot!" and beeps faster and
  faster. Overheated, it says "Too hot!" with the seconds left, and so does the Beam button. Everyone's flashlight glows red
  as it heats, and smokes once it's overheated.

### Crossed beams

Two beams that cross spark and crackle, more and more wildly. After 1 s there's a blast: both people are
knocked back, their ghosts get free (from everyone), their beams overheat, and anything breakable within 4.5 m (and
not behind a wall) smashes. Uncross them
in time and the sparks die down. Beams on the same ghost, or shining at the same furniture, meet there and don't count as
crossing. Your own beam crackles softly as it gets close to crossing someone's, before it does.

### Lunchbox traps

The crew shares two, a red one and a blue one, which start beside the van.

- **Pick one up** (within 2 m), and carry it at 88% speed. You can't use your beam while carrying.
- **Slide it** along the floor the way you're looking: about 4 m, less if it hits something.
- **It opens by itself** as soon as it stops, or a wall or furniture stops it, if there's room inside. So setting a trap takes two presses: pick up, then slide.
  A full one stays shut.
- **Open,** light shines out of it. A ghost held by any beam within 1.2 m of it, the ring on the floor, is
  caught, and the lid snaps shut. A loose ghost just floats over. One ghost fits in each, or two with the upgrade.
- **It tugs:** a ghost held by a beam is pulled toward an open trap within 2.5 m, at 1 m a second, so nobody has to aim perfectly. It's still only caught
  inside the ring. Point more than 2.5 m from the trap and the ghost comes away again. Loose ghosts aren't tugged, nor is anything through a wall, nor
  a splitter with only one beam on it. The boss isn't either.
- **Bank it:** carry a full one to within 2 m of the van. The empty trap goes back to its place.
- **Use on an open trap** picks it up again, which shuts it. Use does nothing to a trap while it slides on its way to opening, or for 1 s after it opens, so
  an extra press doesn't undo it.
- **A shut trap on the floor** with room inside was dropped (its carrier left), or a ghost broke out of it. It stays shut until someone opens it with Use.
- **A double trap** stays open after the first ghost, for a second. Picking it up shuts it, and one ghost can be banked by
  itself. It works like an empty trap until it's full: slide it, and it opens again.
- **Breakouts:** a full trap left on the floor for 10 s tempts the nearest loose ghost. It comes over
  (a warning, a rattle, and ⚠️ on the trap's badge) and fiddles with the catch for 3 s, then everything inside is loose. A double trap with one inside counts as full for this. Pick the trap
  up, or beam the ghost, to stop it. With no other ghost loose, it's safe.

### Slime

A swoop that hits covers you in goo. You can't use your beam, but can still walk, carry traps and help others.
It wears off after 8 s, or a teammate within 2.4 m presses Use to blow it off with a hair dryer. You can't be slimed again
for 4 s after. You keep hold of a trap you were carrying.

### Things that break

15 things on the first floor, 19 on the second and 15 on the third, listed under `breakables` and `stands` in `src/floors.ts`. Breaking one adds to the fright meter and comes out of the pay.
They're all mended for a retry.

| Thing | First floor | Second floor | Third floor | Cost | Fright |
|---|---|---|---|---|---|
| Stack of plates | 4 | 6 | 4 | $15 | +1 |
| Vase | 6 | 7 | 7 | $30 | +1.5 |
| Lamp | 4 | 5 | 3 | $40 | +1.5 |
| Chandelier (over the lobby, the ballroom and the attic) | 1 | 1 | 1 | $100 | +5 |
| A plate a ghost throws | | any number | | $5 | +0.4 |

- **A ghost held by a beam** smashes anything it bumps into (within 0.8 m), so drag it round the vases, and
  don't drag one under the chandelier.
- **A loose ghost** fleeing or swooping past something has a 60% chance (Easy 40%, Hard 70%) of knocking it over. One just floating by doesn't.
- **It counts as they get there:** a ghost that comes out of a desk doesn't break the lamp on top on its way out.
- **A crossed-beams blast** smashes everything near it.
- People can't break anything by walking. The vases (and a lamp) on stands are in the way, though.

### Pay

$100 for each ghost in the van, and $500 for the boss, less what broke, and never below $0. The total so far is at the top right, and "💥 −$30"
pops up under it when something breaks. The board at the end of the floor lists it all, and the last board has the
whole game's pay too. A lost floor pays nothing.

### Upgrades

After the first floor, and again after the second, the crew votes on one of three, picked at random (`src/upgrades.ts`). They last for that game only, retry
included.

| Upgrade | Normal pay | Great pay (90% or more of what the ghosts were worth) |
|---|---|---|
| 🧊 Cooler beams | Last 30% longer | Last 60% longer |
| 💪 Stronger pull | Drags 35% faster | Drags 70% faster |
| 🧰 Double trap | The red trap holds two | Both traps hold two |
| 👟 Faster shoes | Everyone walks 15% faster | 30% faster |
| 🧥 Raincoats | Slime slides off each person twice a floor | Slime always slides off |

- **One vote each,** which can be changed until time's up. The board shows who voted for what.
- **A tie** is settled at random between the ones that tied. If nobody votes, one is picked at random.
- **Bots don't vote,** so a person with three bots gets what they picked. Nobody waits for someone who's left.
- **An upgrade the crew has already** isn't offered again, unless it's the better kind.
- **Raincoats** show as a see-through yellow poncho, which goes when it's used up.

### Awards

`src/awards.ts`. When the game ends, won or lost, everyone still playing gets a silly award, bots too, and no two are the same.

- **What they're for:** Most Vases Broken, Bull in a China Shop (other things smashed), Crossed the Most Beams, Slimiest, Hottest Hands (overheating), Best
  Haunted House (possessed), Furniture Magnet (hit by falling furniture), Best Nose for Ghosts (found hiding), Strongest Grip (holding a ghost as it's caught), Ghost Taxi (rides to the van),
  Top Hairdresser (blow-dries), Bedtime Enforcer (seconds of beam on the boss), Itchiest Feet (meters walked), Worst for the Batteries (seconds of beam) and Lunch Monitor (meters
  carrying a trap).
- **Who gets which:** only someone nobody beat at it can have one. Each person gets the one they did most of, next to how many is a lot (`big`).
- **Breaking things** counts for everyone whose beam held the ghost that did it, and for whoever crossed beams for a blast.
- **For anyone left over:** Shiniest Colander, Best Use of Duct Tape, Bravest Socks or Least Wobbly Knees.

### The scanner

It beeps by itself, faster and higher the closer you are to the nearest **hidden** ghost, from 13 m
(1.3 s apart) to 2 m (0.11 s). A wall between weakens it to 45%, so it's strongest in the right
room. On screen it's eight bars at the bottom left, which shakes and says "So close!" when a ghost is right
there. It ignores ghosts you can see.

### People leaving

- **While carrying a trap:** it drops where they were, full or empty.
- **While holding a ghost:** their beam lets go.
- **While possessed:** the ghost comes out.
- The number of ghosts stays the same until the next floor or a retry. With one player left, possessors and splitters turn into basic ghosts. When the last person leaves, the lobby ends the game.

## The hotel

`src/floors.ts`. Three floors, each 44 m by 32 m, with a driveway out front where the van is parked. The hotel is built into a steep hill, so the
second floor has terrace doors to a driveway of its own, and so does the attic, higher up. The van waits in the same place at each.

**The first floor:**

- **The lobby** is inside the front door, with **the lounge** to the west and **the library** to the east.
- **The hallway** runs right across the middle.
- **The game room, the music room and the laundry** are along the back.

**The second floor:**

- **The ballroom** is inside the terrace doors, with **the restaurant** to the west and **the royal suite** to the east.
- **The kitchen** is behind the restaurant, through two swing doorways.
- **The corridor** runs east from the kitchen.
- **The twin, rose, sky and moon rooms** are along the back, each with a door to the next.

**The third floor:**

- **The attic** is inside the doors, with **the trunk room** to the west and **the dressing-up room** to the east.
- **The rooftop** is north of them, out in the open: a low wall, strings of lights and the tops of the pines. Its middle is kept clear for the boss. Two
  ways lead onto it from indoors, and two from the greenhouse.
- **The greenhouse** is at its west end.

Every room has at least two ways in, a sign over each doorway naming the room beyond, and its own floor and wall
colors. Every room has at least three pieces of furniture to hide in, 24 on the first floor, 39 on the second and 24 on the third. Downstairs there are desks, a grandfather clock, luggage,
plants, a sofa, an armchair, cabinets, bookcases, a globe, wardrobes, a ping-pong table, an arcade machine, a
toy box, a piano, a drum, washing machines, a hamper and a laundry table. Upstairs adds dining tables, a dessert cart, a stove, a kitchen counter,
a fridge, a buffet, a harp, beds and bathtubs. The third floor has old trunks, cardboard boxes, a rocking horse, racks of costumes, planters, chimneys, a water tank and a pigeon loft.

Little stands along the walls, seven on the first floor and nine on each of the others, hold a vase or a lamp each. Nothing hides in them.

The second floor also has 16 nooks and the third 13: spots by the walls where a floor lamp, a chair or a plant might be, real or pretending.

## Bots

`src/bot.ts`. Bots play through the same `steer` and `use` a browser sends, and only know what a person would: the ghosts
that are out, and their own scanner's reading. **They help, and people lead,** the same way on every difficulty. "Playing" below means someone has touched the
controls, or looked round, in the last 20 s (`AWAY`).

- **Joining in:** a person holding a ghost alone comes before anything else but slime and possessors, up to 40 m away. If every bot is busy with ghosts of their own, the closest
  lets go and comes. They pull the way that person is pulling, or toward an open trap close by.
- **Traps are for people.** A trap job (fetching one, opening one that was dropped, or banking a full one) is left for 25 s for someone who's playing (`PATIENCE`), even if
  they're busy. When everyone who's playing is slimed or possessed, or nobody's playing, a bot does it after 2.5 s (`NOBODY_FREE`). A trap a bot has slid is left to open by itself.
- **Holding a ghost alone:** a bot goes for a loose ghost within 24 m, but lets go after 2.5 to 4.5 s, or once it's 75% worn out, and leaves it be for 7 s. 12% of the time it
  hangs on (35% with nobody playing). While someone's playing, it doesn't join another bot's ghost, or start on one that's nearly half worn out: that's for people to finish.
- **Finding ghosts:** a bot works out which furniture fits what its scanner says, goes to the closest and shines at it for about a second. Then it takes 4 to 9 s before the
  next piece, and doesn't try the same one again for 14 s. With no reading, it tries another room. Bots look in different places from each other.
- **In between,** a bot tags along about 3.5 m from someone who's playing, out of the way of where they're pointing. Several bots share themselves out between everyone.
- **Guarding:** the closest free bot stands by a full trap until someone banks it, and beams any ghost that comes within 9 m of it, above all one that's after the trap.
- **Beams getting hot:** when someone else has the ghost too, a bot usually lets go at 85% to cool down. One time in four it
  forgets, and overheats.
- **Crossed beams:** a bot steps round to where its beam won't cross anyone's before turning it on. If beams do cross, it
  notices in 0.1 to 0.45 s and pulls its own away, and always gives way to people. 12% of the time it's dozy, and takes 0.9 to 1.4 s.
- **Slime:** the closest bot within 13 m runs to clean a teammate. Bots notice a swoop and run sideways 55% of the time.
- **Food throwers:** bots go for one that's carrying food before other ghosts, and sidestep 55% of what's thrown at them.
- **Pretenders:** when their scanner says so, bots try the lamps, chairs and plants standing about, just like the furniture. They can't tell a real one by looking.
- **Possessors:** the closest bot runs up to 22 m to blow one out of a teammate, even if it has to let go of a ghost. A possessed bot
  holds still, so it's easy to help.
- **Splitters:** a bot only starts on one if someone else is free to join in, and joins in with anyone holding one alone, bots too. Two bots see it through until it bursts.
- **The boss:** bots beam him from about 7 m, and step out from under falling furniture 70% of the time. They leave the traps to people, just like
  downstairs. When it's up to them, they slide each one in by the other, or into the middle of the roof. Once he's worn out they drag him between the two.
- **They walk** at 90% speed, and turn no faster than a person.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Moving:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad (full
  speed, eight directions) or a thumb joystick that appears where you touch the left half of the
  screen. Moving is relative to the camera.
- **Looking:** the mouse, the right stick (up looks up, never inverted), or a drag anywhere on a touch
  screen outside the joystick. Clicking the game locks the mouse pointer and Esc lets go. If the browser won't
  lock it, dragging looks. The camera swings gently behind you as you walk, unless you've just looked around.
- **Beam:** hold the left mouse button, F, R2, or the Beam button. Dragging on the Beam button looks
  around, so one thumb can beam and aim. It points where you look.
- **The camera helps:** while your beam holds a ghost you can't drag yet, and you aren't looking around, it
  turns to keep the ghost in front. Once you can drag, it stays put, and where you point is where the ghost goes.
- **Use:** E, □ (X), or the Use button. It does one thing at a time, in this order (`use.ts`, shared by the
  server and the browser), and the button says which:
  1. Carrying: bank a trap with a ghost in it at the van, or else slide it. The button says "Slide open" when it has room inside, and "Slide" when it's full.
  2. Beside a slimed or possessed teammate: use the hair dryer on them.
  3. Beside a trap: open it if it's shut, on the floor and has room inside; otherwise pick it up, but not while your beam holds a ghost. Nothing while it's sliding
     open, or for 1 s after it opens (`settling` in what browsers are sent).
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone on both sticks and a 0.3 trigger point. Use acts once per
  press. Controller pushes add to the keys and the thumb joystick, capped at full speed, and several controllers add
  up the same way. Browsers only offer controllers on https or localhost.
- **While possessed,** walking (every way) and looking left and right are flipped, on the keyboard, mouse, touch and controllers. Looking up and down isn't.
- **Voting:** 1, 2 or 3 on the keyboard; left and right to pick one out (keys, left stick or d-pad), then E, Enter, Space, □ (X)
  or ✕ (A); or tap or click a card. The mouse pointer is let go for the vote. Keys and buttons don't count for the first
  0.9 s, in case someone's still pressing Use at the van.
- **M and T** are left free for voice chat.

## On screen

- **Top:** everyone's name, with what they're up to (🔦 beaming, 🧰 or 👻 carrying a trap, 😈 possessed, 🤢 slimed, 🥵 overheated) and 🗣️
  while they talk in voice chat; the fright meter, with a face that gets more worried; how many ghosts are in the van; and the pay.
- **Under your feet:** how hot your beam is, while it's warm.
- **Badges** point to the traps nobody's carrying (🧰, 👻 when full, ⚠️ when a ghost is after it) and, while you carry a full
  one, to the van (🚐). A flashing 😈 points to a possessed teammate. They sit at the edge of the screen when the thing is out of view, and hide within 3.5 m.
- **The boss's bar** is under the fright meter: how much fight he has left, and then how long before he gets up. A 😡 (or a 💤 in his daze) points to him from more than 13 m away.
  While he's up the camera moves back and looks higher, and it shakes when he bangs on the roof (not with reduced motion on).
- **Bottom:** the scanner, one line of help saying what to do next, and the Use and Beam buttons.
- **The edges** turn green while you're slimed, throb violet with a countdown while you're possessed, and turn purple as the fright meter passes 55.

- **The lights** flicker now and then, and more often and more deeply as the hotel gets scared: two soft dips, never a strobe. Not with reduced motion on.
- **Ghosts' faces** change with their mood: a cheeky smile (and a tongue, now and then), a fanged grin before a swoop, gritted teeth when held, a round "oh!" as they
  flee and heavy lids when worn out. They blink, and their eyes follow you.
- **The awards** pop up one by one on the last board, each with a ding.

## Sounds

All made by `@lobster/game-sdk/synth` in `sounds.ts`. `cues.ts` compares one state with the next to work out what happened.

- **The beam's hum:** quiet for teammates' beams, louder for yours, and rising as your ghost tires.
- **The scanner's beeps**, and **crackling** while beams cross.
- **Beams:** a zip when one locks on, a rubbery boing when a ghost wriggles free, and a boom for the blast.
- **Ghosts:** a "woo!" when flushed out, and a rising moan before a swoop.
- **Heat:** beeps that speed up as your own beam nears overheating, and a fizzle and hiss when it does.
- **Slime:** a splat, a boing when it slides off a raincoat, and the hair dryer.
- **Breaking things:** a crack and a tinkle, or a long crash for the chandelier.
- **Traps:** picking up, sliding, opening, snapping shut, rattling (a ghost is after it) and a breakout.
- **Jingles** for banking a ghost, getting paid, the upgrade, winning, losing, and starting the retry. A blip for each vote. Ticks count down the start.
- **Upstairs:** pots and pans rattling as a thrower loads up, a whoosh for each throw, a splat for a pie and a smash for a plate, a "yoink" when a
  pretender is found, a slurp and a nasty chord when someone's possessed, and a wet pop with three squeals for a splitter.
- **The boss:** a rumble as he gets up, spitting, a boom and a whistle as he bangs on the roof, crashes, a bonk on a colander, a slide whistle and birdies for his daze, and a long
  slurp as he goes into the traps. A ding for each award.
- **Footsteps:** only your own.
- **Ghost voices** (`voices.ts`): wordless oohs, giggles, grunts, snores and wails, made by a buzz through two filters shaped like a mouth. Each kind has its own pitch: little ones squeak,
  splitters rumble and the boss is deepest. They call out when they flee, swoop, slime someone or get caught, and the closest one within 15 m has something to
  say every 2 to 6 s. The further off, the quieter.
- **Music** (`music.ts`): all our own tunes. A tiptoeing plucked bass, which picks up a tune, a woodblock, a busy second part and a drum, and speeds up, as the
  fright meter rises. The boss has a grumpy march that hurries as he tires, and a music-box lullaby over a ticking clock for his daze. It stops once he's caught, and for the vote and the boards.

## Tuning

Everything that sets how it plays is in `src/tuning.ts`, each with a comment. The main ones:

| Setting | Value |
|---|---|
| `GHOSTS` / `SPECIALS` | How many, and which aren't basic, by difficulty, floor and crew (see above) |
| `FRIGHT_RATE` / `BANK_RELIEF` | By difficulty, floor and crew (see above) / 45, 29, 28 in all on Easy, Normal and Hard |
| `READY_SECONDS` / `LOST_SECONDS` / `OVER_SECONDS` / `LOSSES` | 6 / 7 / 16 s / 2 |
| `VOTE_SECONDS` / `VOTED_SECONDS` | 18 / 2.5 s |
| `OVERHEAT_SECONDS` / `COOL_SECONDS` / `HEAT_WARNING` | 10 / 3 s / 0.65 |
| `SHARED_HEAT` | 0.5: how fast beams on the same ghost heat up |
| `GHOST_PAY` / `BOSS_PAY` / `GOOD_PAY` / `FRAGILE` | $100 / $500 / 0.9 / what each thing costs (see above) |
| `SMASH_REACH` / `SMASH_CHANCE` / `BLAST_REACH` | 0.8 m / 0.6 (Easy 0.4, Hard 0.7) / 4.5 m |
| `COOLER_BEAMS` | 1, 1.3, 1.6 times as long: without the upgrade, with it, and the super kind |
| `STRONGER_PULL` / `DOUBLE_TRAPS` / `FASTER_SHOES` / `RAINCOATS` | What each of the other upgrades does, the same way |
| `WALK_SPEED` / `BEAMING_SLOW` / `CARRY_SLOW` | 5.5 m a second / 0.65 / 0.88 |
| `BEAM_RANGE` / `SNAP_RANGE` / `LOCK_ANGLE` / `SNAP_ANGLE` | 10 / 13 m / 0.38 / 1.2 radians each side |
| `WRIGGLE` / `WRIGGLE_EXTRA` / `SLIPPERY` | 2.2 to 6 s / 5 s more for each beam that joins in / 1 s |
| `TIRE_SECONDS` / `REST_SECONDS` / `SLEEPY_SLOW` | 4 / 12 s / 0.3 |
| `PULL_SPEED` / `DRAG_SPEED` / `TIRED_DRAG_SPEED` | 1.3 / 3.6 / 1.9 m a second |
| `FLOAT_SPEED` / `FLEE_SPEED` / `SWOOP_SPEED` / `RAID_SPEED` | 1.8 / 4.6 / 8.5 / 3.4 m a second |
| `HIDDEN_FOR` / `OUT_FOR` / `SWOOP_AFTER` | 14 to 28 / 9 to 16 / 3 to 7 s (Easy 4 to 9, Hard 2 to 5) |
| `FLUSH_SECONDS` / `FLUSH_RANGE` / `SHINE_ANGLE` | 0.7 s / 8 m / 0.26 radians |
| `SWOOP_WARNING` / `SLIME_SECONDS` / `SLIME_SAFE` / `CLEAN_REACH` | 1.2 s (Easy 1.6, Hard 0.9) / 8 / 4 s / 2.4 m |
| `KIND_SPEED` | How fast each kind is, next to a basic ghost: thrower and pretender 1.1, possessor 1.05, splitter 0.75, little one 1.3 |
| `RESTLESS` / `EAGER` | 6 to 14 / 2 to 5 s |
| `LOAD_SECONDS` / `ARMFUL` | 1.6 s / 4 |
| `THROW_WARNING` / `THROW_EVERY` / `THROW_SIGHT` | 0.8 s (Easy 1.1, Hard 0.6) / 1.6 to 3 s / 9 m |
| `FOOD_SPEED` / `FOOD_SECONDS` / `FOOD_HIT` / `PLATE_BUMP` | 9 m a second / 1.3 s / 0.75 m / 4.5 m a second |
| `PROPS` / `FLUSTERED` / `SETTLE_AWAY` | 7 / 16 to 26 s / 4 m |
| `POSSESS_SECONDS` / `POSSESS_SAFE` / `BLOWN_TIRED` | 8 / 10 s / 0.5 |
| `BURST_SECONDS` / `BURST_REACH` / `LITTLE_ONES` / `LITTLE_TIRES` | 4 s / 2 m / 3 / 2 times |
| `WAKE_SECONDS` / `BOSS_CALM` / `BOSS_FRIGHT` | 5 s / 35 (Easy 20, Hard 37) / by difficulty and crew (see above) |
| `BOSS_GRIT` | 18, 44, 68, 88 s of beam by crew (Easy 12, 31, 48, 64, Hard 20, 46, 72, 89) |
| `BOSS_SPEED` / `BOSS_HELD` / `BOSS_HEAVY` | 1.7 m a second / 0.45 / 0.75 |
| `BOSS_EVERY` / `BOSS_CROSS` / `BOSS_ALONE` | 2.2 to 3.8 s / 0.72 / 1.3 times |
| `SPIT_WARNING` / `SPIT_SPREAD` / `SPIT_SIGHT` / `GOO_SPEED` / `GOO_SECONDS` | 1 s (Easy 1.4, Hard 0.75) / 0.42 radians / 15 m / 7.5 m a second / 2 s |
| `SLAM_WARNING` / `DROP_SECONDS` / `DROP_EXTRAS` / `DROP_HIT` / `DROP_BUMP` | 0.8 s (Hard 0.6) / 1.5 s (Easy 2, Hard 1.2) / 2 / 1.3 m / 7 m a second |
| `HIT_SCARE` | 3.5, 1.6, 1.1, 0.7 by crew |
| `DAZE_SECONDS` / `EASY_DAZE` / `DAZE_KEEPS` / `DAZE_SCARE` / `BOSS_REACH` | 40, 32, 28, 28 s by crew / 10 s / 0.55 / 5 / 3 m |
| `CROSS_SECONDS` / `BLAST_SPEED` | 1 s / 10 m a second |
| `TRAP_REACH` / `VAN_REACH` / `CATCH_REACH` | 2 / 2 / 1.2 m |
| `TUG_REACH` / `TUG_SPEED` | 2.5 m / 1 m a second |
| `SLIDE_SPEED` / `SLIDE_DRAG` / `SLIDE_STOP` | 9 m a second, slowing by 2.4 a second / stopped below 0.5 m a second |
| `JUST_OPENED` | 1 s after opening when Use won't pick a trap up |
| `BREAKOUT_SECONDS` / `RAID_SECONDS` | 10 / 3 s |
| `SCAN_RANGE` / `SCAN_CLOSE` / `SCAN_WALL` | 13 / 2 m / 0.45 |

How it looks and handles is tuned where it's used: the camera, badges and chatter at the top of `client.ts`, the beeps
in `sounds.ts`, when each part of the music comes in in `music.ts`, how much of something earns an award in `awards.ts`, flickering in `world.ts`, stick and trigger feel in `gamepad.ts`, how good the bots are at the top of `bot.ts`, and room colors, lamps, rugs and windows in `world.ts`.

**How it was balanced:** a scripted crew (`Kid` in `test/helpers.ts`) plays whole games through the same `steer` and `use` as a
browser, with a guess at people's pace (14 s to find each hidden ghost, 2 s between presses). It never dodges anything. 40 games each, counting the one retry:

| Difficulty | Crew | Games won | First floor | Second floor | Third floor (the boss's share) | Floors lost: first, second, third | Fright at the end of each |
|---|---|---|---|---|---|---|---|
| **Easy** | 1 person | 40 | 77 s | 106 s | 91 s (61) | 0, 0, 0 | 0, 0, 0 |
| | 1 person and 3 bots | 40 | 103 s | 138 s | 121 s (48) | 0, 0, 0 | 0, 5, 0 |
| | 4 people | 40 | 92 s | 136 s | 111 s (42) | 0, 3, 0 | 0, 0, 10 |
| **Normal** | 1 person | 29 | 95 s | 113 s | 116 s (69) | 0, 23, 10 | 27, 77, 67 |
| | 1 person and 3 bots | 28 | 127 s | 150 s | 145 s (56) | 0, 34, 0 | 54, 89, 65 |
| | 4 people | 27 | 115 s | 138 s | 120 s (50) | 0, 19, 17 | 41, 73, 73 |
| **Hard** | 1 person | 13 | 97 s | 118 s | 123 s (66) | 1, 36, 23 | 32, 80, 65 |
| | 1 person and 3 bots | 21 | 126 s | 147 s | 156 s (57) | 0, 46, 0 | 59, 90, 72 |
| | 4 people | 13 | 113 s | 140 s | 141 s (51) | 0, 30, 30 | 43, 82, 90 |

Times are the average, and fright the middle one, of the floors that were won. The aim was nearly all of the games on Easy, two in three on Normal and one in three on Hard.

- **The crews in between** (2 or 3 people, or 1 person with 1 or 2 bots) won all 40 on Easy, 24 to 34 on Normal and 11 to 20 on Hard. On Normal, a crew of 2 is the likeliest to lose to the boss.
- **One person who stands still, with 3 bots,** won 39 on Easy, and none on Normal or Hard.
- **Bots banked** almost none of the ghosts while the scripted person was playing, and all of them when it stood still.
- **It's sharp:** adding just 0.03 a second to the second floor's fright rate can lose one or two more games in ten, so change it a little at a time.
- **Normal and Hard have almost the same rates** (`FRIGHT_RATE`, `BOSS_FRIGHT`). Hard is harder because of its ghosts: more special ones, more swoops and more things broken.
  The scripted crew never dodges, so it doesn't feel the shorter warnings at all, and people should find Hard harder than this.
- **The boss's rate matters more than his hits** (`HIT_SCARE` is low for a crew), so that people who dodge well and people who don't both have a fight on their hands.

To measure it again after changing a number or a bot, run `node test/balance.ts` in the game's folder. It takes about 4 minutes. `node test/balance.ts normal 10 1+3` plays 10 games on
Normal with 1 person and 3 bots. On average each person overheats 1 to 7 times a game.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly, with every ghost's behavior in `ghosts.ts`, the boss's in `boss.ts`, the upgrades' names in
  `upgrades.ts` and the awards in `awards.ts`. The boss is one more ghost, of the kind `boss`, so beams and traps work on him the usual way.
- **Bots** (`bot.ts`) think before each tick, and find their way with `paths.ts`: steps over a half-meter grid, worked out again only when
  the place they're heading for moves.
- **The floors** (`floors.ts`) are lists of rooms, doorways, walls, furniture and breakable things. `Floor` (`hotel.ts`) turns each list into
  something to walk round: pushing people out of solid things, whether a wall is in the way, where a beam ends (`shine`). The server and the browser
  share both. Every floor is the same size, with the van in the same place. To add one, add it to `floors`, its look to `LOOKS` in
  `world.ts`, and its ghosts to `GHOSTS`, `SPECIALS` and `FRIGHT_RATE`.
- **What each player is sent:** `view(id)` leaves hidden ghosts out altogether, so they can't be found by peeking. A pretender is sent as a lamp, chair or plant marked `odd`, since
  anyone can see it's odd. Each player
  gets one number for their own scanner instead.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every 10 ms. Each
  tick is sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], aim, beam, n }` says which way to walk, where the camera looks and whether the beam is held.
  `{ press: 'use', aim }` is the Use button; the server works out what it does. `{ vote }` votes for an upgrade, by its place on the board. If a browser goes quiet for 1.5 s, its player stands still and
  lets go of the beam. Browsers send where a possessed player really pushed, and the server flips it.

### Browser

- **Your own player** moves at once (`self.ts`), before the server hears about it, and the server's answer is blended in gently. Your beam
  comes on at once too, but only the server locks it on to a ghost.
- **Everything else** is drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive.
- **Changing floors:** the old floor is thrown away and the new one built as the crew arrives, which takes a fraction of a second.
- **Drawing:** three.js. The hotel (`world.ts`) is one merged mesh with the lamplight worked out once and painted into its colors, so
  there are no real shadows to slow it down. Each hiding place, lamp, chair and plant is its own mesh, so it can shake. The tops of doorways
  and hanging lamps hide when they'd come between the camera and you. The kids, ghosts, lunchboxes, breakable things, flying food, beams and sparks are in `models.ts`, and the boss and his furniture in `boss-model.ts`.
  The lights flicker by tinting all that paint at once.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any device that can't
  keep up lowers its pixel count as it goes.

### Tests

- `test/match.test.ts`: the rules, the three difficulties, traps opening by themselves and tugging, whole games played by the scripted crew, and the server's half.
- `test/upgrades.test.ts`: overheating, sharing a ghost, breakable things, pay, floors, voting and ties, and what each upgrade does.
- `test/ghosts.test.ts`: the four new kinds, what bots do about each, who gets which, and moving up to the second floor.
- `test/boss.test.ts`: the boss's tricks, wearing him out, both traps, winning and losing, the retry, the whole fight for crews of 1 and 4 and with bots, and the awards.
- `test/sounds.test.ts`: the music building up, the warning crackle, and every sound and voice of the fight turning up.
- `test/bot.test.ts`: what bots do, joining in, leaving traps and tired ghosts to people, taking over when nobody can, and whole games of one person with 1, 2 and 3 bots.
- `test/hotel.test.ts`: on every floor, everywhere can be walked to, every room has two ways in, nothing blocks a doorway, and a trap can't slide out of reach.
- `test/gamepad.test.ts`: the controller.
- `test/balance.ts` isn't a test, and `pnpm test` leaves it out: run it by hand with `node test/balance.ts` to play the practice games behind the table above.

## Known issues

- **Not play-tested yet:** every number is a first guess from the scripted crew. Look first at how long a floor takes, how often ghosts
  wriggle free, how easy swoops are to dodge, whether a trap opening by itself feels natural, whether Normal's first floor is a fair warm-up and the next two are tense but not hopeless, whether 10 s of beam feels fair, whether an open
  trap's tug feels helpful or sticky, and whether bots now help too much, too little or look lazy (`PATIENCE`, `GRIP` and `PONDER` in `bot.ts`). Upstairs, look at how hard pretenders are to spot, whether being possessed is funny or just
  annoying, whether food can be dodged, and whether the second floor is too big a step up. On the roof, look at how long the boss takes, whether 1.5 s is
  enough to get off a shadow, whether it's clear that he needs both traps, and whether carrying both halves of him to the van is a fun end or a chore.
- **Losing to the boss** means catching the third floor's ghosts again before another go at him.
- **Bots don't win by themselves:** with someone who only watches, even three bots mostly lose on Normal. That's on purpose.
- **The lobby stays lit** after its chandelier falls, since the lamplight is painted on.
- **Someone leaving mid-floor** makes it harder for the rest, since the number of ghosts doesn't drop until the next floor or a retry.
- **A burst splitter** leaves two beams that were on one ghost pointing at nothing, so they can cross for a moment.
- **A blast's knockback** isn't shown on your own screen until the server says so, so it's blended in a moment late.
- **Ghosts float through furniture**, so one can be half inside a tall bookcase.
