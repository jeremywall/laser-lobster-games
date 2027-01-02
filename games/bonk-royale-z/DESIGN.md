# Bonk Royale Z

An experiment: a separate copy of Bonk Royale, to be rebuilt with high-poly models to see how good
it can look without any risk to the real game. It was **copied from Bonk Royale 1.55.0** (issue
#520, stage 1 of the plan in issue #519).

- **Everything in the game is in high poly:** people, their weapons, hats, parachutes and ghosts (issue
  #521, version 1.1.0), the maps and the pickups (issue #522, version 1.2.0), then the creatures,
  vehicles and event pieces (issue #523, version 1.3.0). See "High-poly models" for how they're made,
  what's still simple and why, and what to look at when judging it.
- **Real materials** are on everything too (#534), so cloth looks like cloth and metal like metal: people, weapons,
  hats and parachutes (issue #535, version 1.4.0), the maps and pickups (issue #536, version 1.5.0), then the
  creatures, vehicles and events (issue #537, version 1.6.0). See "Materials" and "The maps' surfaces".
- **Only the looks change, apart from the land, what rockets do to it, and how lag is hidden on a bumpy connection.** The rules, weapons, bots, controls and sounds stay as they
  were copied, and what you see is still what you hit. The **big hills** on the Island and in the
  Forest (issue #539, version 1.7.0) are a real change to those two maps that Bonk Royale and Bonk Royale X don't have. See
  "Big hills". The City and the Suburbs have **gentle rises** (issue #561, version 1.13.0); see "Rises".
  The Forest has deep **valleys** too (issue #588, version 1.19.0); see "Valleys". At Medium and High the big hills are drawn with rough ground (issue #540, version 1.8.0), which is only a look.
- **The trees are fractal** (issue #541, version 1.9.0): grown by rules that repeat themselves, down to the twigs and leaves. See "Fractal trees". That's only a look too.
- **People move from motion capture** (#525): recordings of real people standing, jogging and sprinting forward (issue #526, version 1.10.0), then every other
  way, jumping, being hit and falling (issue #527, version 1.11.0), then swinging the mallet, dancing, celebrating and being a ghost (issue #528, version 1.12.0).
  See "Motion capture". Speeds, hits and timing are the same as before.
- **Rockets mark the map** (issue #569, version 1.14.0): burnt marks that stay until the match is over, and flying bits. See "Scorch marks". They're only a look too.
- **Rockets destroy trees and smaller things** (issue #570, version 1.15.0), which does change the game: cover can go. See "What rockets destroy".
- **Rockets damage buildings** (issue #571, version 1.17.0): cracks, broken windows, rubble and smoke, but they never fall. See "Damaged buildings". That's only a look.
- **Smoother players on a bumpy connection** (issue #585, version 1.18.0): the one change brought over from Bonk Royale since (its 1.56.0, issue #559). How far in the past everyone else is drawn stretches when updates
  come late. See "Everything else" under "How it's built". On a steady connection it plays as it did.
- **A fifth map, Neon** (issue #595, version 1.21.0), which Bonk Royale Z has to itself: 1980s synthwave. See "Neon".
- **Maps are built two to three times as fast** (issue #607, version 1.22.0), and are exactly the same. See "Building a map quickly" under "How it's built".
- **It's a snapshot.** Other than that, later changes to Bonk Royale and Bonk Royale X aren't copied here, and
  changes here aren't copied to them. It shares no code with them (`test/separate.test.ts` checks),
  so a change there can't change or break it.
- **Beta only:** the manifest sets `testOnly: true`, so the game browser hides it and the server
  won't start it unless test tools are on (see the README).
- **Its own settings:** everything it saves in `localStorage` starts with `bonk-royale-z`, so
  changing Quality, the view or easy controls in one game doesn't change it in the other.

The rest of this page came with the copy, so issue numbers and "added in" notes from before #520
are Bonk Royale's.

The game: drop in with a squeaky mallet, grab guns and gear, and be the last one standing!
Levi's idea: a first-person battle royale (three.js). The graphics lean realistic (brick,
glass, grass, shiny cars) but stay silly: everyone has googly eyes and a goofy hat, and rubber
ducks turn up in odd places. 1 to 8 players, with bots.
In the game browser it's tagged Shooter and Action (`src/manifest.ts`).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

Some notes below mention **Bonk Royale HD**. That was a copy of Bonk Royale with the graphics
turned all the way up, merged into Bonk Royale in 1.31.0 (issue #215). It's where the High quality
level comes from: HD's full look on a strong computer, and light settings on Chromebooks and
phones. See "Quality levels".

## A game

| Phase | How long | What happens |
|---|---|---|
| `pick` | Up to 12 s | Everyone votes for a map. It ends 1.2 s after the last vote. |
| `ready` | 15 s | "Fight in 15". Everyone rides across the map on a giant pigeon and jumps off where they like (see "The pigeon ride"). Nobody can be hurt. |
| `play` | Until one (or one team) is left, at most 360 s | Fight. The zone shrinks in stages. |
| `done` | 7 s, or 12 s with awards | The winner and your place, with the funny awards as cards under it (see "Awards"), then back to the lobby. |

- **Winning:** the last one standing wins. If the last two are knocked out on the same tick,
  they share it. If time runs out, whoever has the most health, shield and armor left wins,
  and ties share.
- **Teams:** the host can pick pairs, two big teams, or everyone against the bots. Then the last team standing wins (see "Teams").
- **Alone:** with one player it's about surviving. The game ends when you're knocked out or
  time runs out, and you win if you're still standing.
- **Aliens** never count as standing, and knocking them out doesn't count toward winning
  (see "The UFOs").
- **The sasquatch** never counts as standing either (see "The sasquatch").
- **The giant pigeon** never hurts anyone, never counts as standing, and scaring it off isn't a
  knockout (see "The giant pigeon").
- **The pirate ship** never counts as standing, and a cannonball knockout is nobody's (see "The
  pirate ship").
- **The tsunami** never hurts anyone, never counts as standing, and never ends the game (see
  "The tsunami").
- **The kraken** never counts as standing, pulling a tentacle back isn't a knockout, a slam
  knockout is nobody's, and it never ends the game by itself (see "The kraken").
- **Garden gnomes** never count as standing, popping one isn't a knockout, and a gnome knockout
  is nobody's (see "The gnome uprising").
- **The chicken rain** never counts as standing, chickens can't be hurt, and an egg knockout is
  nobody's (see "The chicken rain").
- **The zoo animals** never count as standing, can't be hurt, and their bumps never knock
  anyone out (see "The escaped zoo animals").
- **The disco storm** only heals, never ends the game by itself, and doesn't change who wins
  beyond the health and shield it gives (see "The disco storm").
- **Low gravity** changes how everyone moves for a while, but never hurts anyone or ends the game
  (see "Low gravity").
- **Nightfall** never hurts anyone, never counts toward winning and never ends the game (see
  "Nightfall").
- **The magic mushroom ring** never hurts anyone, never counts toward winning and never ends the
  game; being tiny or giant has a catch either way (see "The magic mushroom ring").
- **Vehicles** never count as standing, and a knockout from driving into someone counts for the driver (see "Vehicles").
- **Ghosts** (players already knocked out) never count as standing and never change who wins
  (see "Ghosts").

## Awards

At the end of a round with at least two players (bots count), 3 to 5 funny awards show as small
cards in a row under the result, all at once, so everyone can read them at their own pace. Each
card shows a big emoji, the title, the player's name in their color ("(you!)" if it's you), and
the number behind it. They pop in one after another, just after the result: the first 0.4 s in
(`AWARDS_AFTER`), then one every 0.15 s (`AWARD_POP`), each with a little pop and a ding, so all
five are up within a second. They stay until the round ends. With awards, the `done` phase is 5 s
longer (`AWARDS_READ`), 12 s in all, to leave time to read them.

- **Fitting the screen:** the cards wrap onto more rows when they don't fit across (two rows of
  three on a phone held upright), and they and their text are sized with `vmin`, so they're
  readable on a phone, a tablet, a Chromebook and a TV. On a round with awards the result sits a
  little higher (12% from the top instead of 22%) to leave them room.
- **No skipping:** nothing cycles, so there's nothing to skip; taps, keys and buttons on the end
  screen do what they always do.
- **The server picks them** when the fight ends (`pickAwards` in `awards.ts`) and sends them in
  every `done` state as `awards`, so every screen shows the same ones. Solo games have none.

| Award | Earned by | Needs |
|---|---|---|
| 🏆 Bonk Master | the most knockouts | 1 |
| 🤝 Helping Claw | the most teammates helped back up, with teams (see "Teams") | 1 |
| 🐙 Kraken Snack | knocked out by the kraken (the number is how many slams they took) | — |
| 🐔 Chicken Magnet | hit by the most eggs from the chicken rain | 1 |
| 👽 Alien Hunter | the most aliens knocked out | 1 |
| 🫧 Bubble Trouble | the most times catching someone in a bubble (aliens don't count) | 1 |
| 🏎️ Road Hog | the most players launched by driving into them (see "Vehicles") | 1 |
| 🚗 Road Trip | the furthest driven, in meters (riding along as a passenger doesn't count) | 200 m (`ROADTRIP_DRIVEN`) |
| 🔨 Whack Attack | the most things bonked with the mallet | 1 |
| 🥸 Master of Disguise | the longest time spent in disguise, in seconds, all told | 5 s (`DISGUISE_HIDDEN`) |
| 🎯 Sharpshooter | the longest-range hit on someone, in meters | 30 m (`SHARP_RANGE`) |
| 🟢 Slime Time | the most players slimed as a ghost | 1 |
| 🦶 Bigfoot's Buddy | swiped by the sasquatch the most | 1 |
| 🏄 Surf's Up | washed along by the tsunami the most | 1 |
| 🍄 Gnome Popper | the most garden gnomes popped | 1 |
| 💨 Speed Run | the first one knocked out ("It happens to the best of us!") | — |
| 🪂 Frequent Flyer | the most bounce pads; or, if nobody used one, the most seconds off the ground | 1 pad, or 4 s (`GLIDER_AIR`) |
| 🛡️ Tank | the most damage taken by someone still standing at the end; or, if nobody qualifies, the most shield and armor picked up (the chest's armor counts) | 60 damage (`TANK_TAKEN`), or 50 gear (`ARMORED_GEAR`) |
| 🏃 Marathon | the furthest walked, in meters (on the ground, under your own steam) | 80 m (`MARATHON_WALK`) |
| 🎁 Secret Santa | the most ghost gifts dropped | 1 |
| 🙈 Pacifist | the fewest shots fired by someone who lasted at least 40 s and half the fight; the longest-lasting wins a tie | at most 30 shots (`PACIFIST_SHOTS`), and nothing bonked with the mallet |

- **Picking:** the table is in order of how notable each award is. Each goes to whoever did it
  most; ties go to players before bots, then to whoever joined first. Going down the table, an
  award is given only if its winner hasn't got one yet, up to 5 (`AWARDS_MOST`). If that's fewer
  than 3 (`AWARDS_FEWEST`), the rest of the table is given out in order, doubling up, until there
  are 3 or there's nothing left. An award never goes to someone who didn't do it most. They're
  shown in the table's order.
- **Counting:** `Match` keeps a `Tally` for each player (`awards.ts`) during the fight: pads, air
  time, eggs, slams, aliens, gnomes, longest hit (the shooter's distance from who they hit, for
  rockets when it blows up), damage taken (before shields and armor, the zone too), gear, meters
  walked, things bonked with the mallet, people launched with a vehicle, meters driven, people caught in a bubble (which also counts for longest hit, from when it caught them), seconds in disguise, shots (a shotgun blast is one, a flamethrower puff is one, and
  a mallet swing is none), seconds lasted, players
  slimed, gifts, washes, swipes and teammates helped up.

## The vote

- **Choices:** City, Island, Suburbs, Forest, Neon, or Random.
- **Picking:** the most votes wins. A tie is broken at random, and Random picks one of the five.
  Nobody voting picks at random too.
- **Voting:** click or tap a map, or press 1–6 (6 is Random). On a phone held upright the six cards are two rows of three, and on its side one row. The arrows or Q and E move along the maps, and
  Enter or Space votes. On a controller, L1 and R1 (or the d-pad) move and ✕ votes.
- **Bots** vote at random 1–4 seconds in.

## The maps

Every map is built from its kind and a seed. Only those two numbers cross the network, and
every browser builds the same map from them (`arena.ts`). Square maps are 420 × 420 units, and
the island is round with its edge 200 units from the middle. (Before, they were 200 × 200 and
96 out.)

- **City:** a grid of ten streets each way with 9 × 9 blocks, one of them right in the middle.
  Most blocks have buildings with alleys between them, tallest toward the middle of town, and
  12 are plazas with a fountain, trees, crates and benches. There are about 80 parked cars to
  hide behind, crates along the roads, and a row of shops around the edge. About 110 trash cans
  (`TRASHCAN_COUNT`) stand along the edges of the sidewalks and plazas, just for show.
- **Suburbs:** six streets and five avenues lined with houses facing the road. There are
  sheds, hedges, and trees in the yards, low fences between back yards that you can hop over,
  and cars along the curb. A few lots are empty and have trees instead. About half the houses
  have a garden gnome on the front lawn or out the back (about 110–130 a map). They're just for
  show, and nothing bumps into them, until the gnome uprising. About half the houses (`BUSH_SHARE`) have a
  bush or two against the wall, front or back, also just for show.
- **Forest:** about 1,100 pines and leafy trees, with rocks, logs, cabins, a clearing in the
  middle and four smaller ones further out, all over rolling hills (see "Hills") with 2 or 3 deep valleys between them (see "Valleys"). There are 130 bushes
  (`BUSH_COUNT`) too, just for show.
- **Island:** a round island surrounded by water, with grass out to 162 units and sand from there
  to the shore. Palms grow near the beach and leafy trees inland, with huts, rocks, crates, and a
  red-and-white lighthouse. The grass rises into hills, and the beach stays flat (see "Hills").
- **Neon:** a dusk that never ends, with folded mountains, a canyon, a small town along one wide road, and an open grid with cover all over it. See "Neon".
- **Hills:** the Island and the Forest have hills, and the City and the Suburbs have low rises instead (see "Rises"). Each map
  gets its own from its seed, like everything else, and everything else stands on them (`Hill` and `groundAt` in
  `arena.ts`). The Island has 9 and the Forest 16 (`HILLS`), of which 3 and 5 are big ones (see "Big hills"). The rest are
  round and smooth, highest in the middle and easing off to nothing at the edge: 26–50 units across their radius on
  the Island and 26–58 in the Forest, and 0.1–0.19 of that high (`HILL_STEEP`), so the tallest of them are about 10 and slope
  at most about 16 degrees. All of them keep 8 inside the Island's grass, so the sand and beach stay flat, and 12 from
  the Forest's edge, so the low wall round it stays on flat ground. They can run into each other but never pile up into one mountain
  (`HILL_APART`). Huts, cabins, rocks, crates and logs only go where the ground under them is
  within 0.8 of level (or half their height, for low things) (`BOX_TILT`). Rocks, crates and logs
  lean to lie along it, and huts and cabins have a foundation (both below). Trees, pickups and pads sit on the ground where they are, and pads only go on ground
  that's flat across them. Trees and bushes keep off ground steeper than 0.5 (`TREE_STEEP`), pickups off 0.45 (`PICKUP_STEEP`), and
  vehicles off anything that tips them sideways (`VEHICLE_BANK`), which only big hills have. The Forest's outer clearings
  go somewhere level, if there's room (`CLEARING_TILT`). There's as much of everything on a map as there was without big hills.
- **One rule for everything on the ground** (`ground.ts`), on all five maps: `STANDS` says for each kind of thing which of five ways it stands, and everything goes
  through it, so a new map, or hills on a map that had none, need nothing more. It's also tested with made-up hills in the City and the Suburbs, much steeper than their rises.

  | How it stands | What does |
  | --- | --- |
  | **Leans** with the slope, its whole foot on the ground | Neon's cubes and low walls, crates, rocks, logs, parked cars, benches, bushes, trash cans, garden gnomes, rings under pickups and anything dropped (ammo boxes, gifts and disguises too), loot boxes, bounce pads, mushrooms, the pirates' chest, and vehicles, on their wheels |
  | Stands **level** on a foundation | office buildings, houses, sheds, huts, cabins, the lighthouse, Neon's pyramids, and fountains, as their water's level |
  | Goes **along** the ground, with its posts upright | fences, hedges, and the low wall round a square map |
  | Lies **draped** over the ground as it's drawn | roads and the paint on them, sidewalks, lawns, clearings, target circles, the burnt marks rockets leave, and the fireflies' glow |
  | Stands **upright**, its foot down to the lowest ground round it | trees, palms, grass, and eggs |

- **On a road, a sidewalk or a lawn** things stand on what's drawn there. Each is drawn a hair over the plain ground so it shows (`RAISE` in `arena.ts`: sidewalks 0.04, roads 0.02, lawns 0.005), and bare ground and sand 0.02
  under it. Since 1.12.3 whatever's on them is drawn that much higher or lower too, people and vehicles included, and something across a curb stands on the lower side. Before, things sank up to 0.04 into a sidewalk and floated 0.02 over sand, and
  a ring in one of the Forest's clearings was under the grass. Only the drawing moves: what's solid is where it was.
- **Fences and hedges** on a slope follow it in steps of at most 2.5, each sloping from one to the next with its pickets upright. They go down to the lowest ground across them, and further where it dips between two steps, so there's never a gap.
  What's solid is the same shape (`Box.run`), to shots, for cover, and to hop over or walk along.
- **Things lie along the slope** (`lean.ts`): a crate, a log or a rock leans as the ground under it does on the whole, along its length and across it, so its whole foot is on the
  ground and no side is buried deeper than the other. Where the ground bends under it, it sinks in just far enough that no part of its foot is off the ground, and a little
  more on a crest, which the ground's mesh cuts the top off at Low. That's mostly under 0.07. On the 8 seeds of each map tried, about 1 in 20 is more than 0.15 deep somewhere, and the most is about 0.5, on a sharp crest.
  Rocks sit a little way into the ground, as they do on the flat, but evenly all round. What's solid leans with it: shots, cover, walking into one and standing on
  it all go by the leaning shape (`Box.lean`), so the side that leans out keeps you further off and the top slants. You walk up and down a slanted top like a roof.
  A rock is a round stone and what's solid of it is still a box, as on flat ground. Loot boxes, bounce pads, bushes, trash cans, magic mushrooms and the pirates' chest lean too, and so do the rings under pickups and anything
  dropped, which also lie along a leaning top or a roof. Beams of light still go straight up. Trees stay upright, with their trunks down to the lowest ground round them. Everything's in the same place as before 1.12.2, and on
  flat ground nothing changed. `stills/slopes.jpg` shows a crate, a log, a rock and a loot box before and after, at Low and High.
- **Foundations:** a building on a slope stands level on a foundation, of upright boards under a hut and stone blocks under anything else (`FOUNDATION` in `world.ts`).
  That was huts and cabins until 1.12.3, and now it's the lighthouse too, and the City's and the Suburbs' buildings, sheds and fountains on their rises. Its walls start just above the highest ground within 0.75 of them (`FLOOR_ROUND`), so they, their trim and
  their doors are never buried, and the foundation goes 0.3 down into the ground all the way round (`FOOT_DEEP`), so there's never a gap under it. The walls, the roof and
  anyone on it are that much higher up than before 1.12.1: by about 1 at most on the 8 seeds of each map tried. The foundation is as solid as the walls (`Box.foot`), to shots and to people. On flat ground there
  isn't one, and about three in four huts and cabins are on flat ground. At Medium and High the doorstep stands on the ground, so on the downhill side it's below the door. Nobody goes in, so
  there are no steps up. The steps that are part of a house, a shop or the lighthouse stay at the door, with a block of stone under them down to the ground. `stills/ground.jpg` shows a hut and a cabin before and after, and a target circle. `stills/standing.jpg`
  shows things on all four maps before and after 1.12.3, and the City and the Suburbs on made-up hills.
- **Target circles** (a cannonball's, a tentacle's slam's and an egg's) lie along the ground, over every fold of it. See "The pirate ship".
- **Pickups:** every map has 210 pickup spots out in the open, at least 9 units apart: 160 of every
  kind (`PICKUP_COUNT`), and 50 more SMGs (`SMG_COUNT`), placed last so adding them moved nothing
  else. About 115 of them are guns. From where people land, the nearest gun is
  usually about 18 units away (2 s on foot), and within 36 (4 s) 19 times in 20.
- **Ammo boxes:** with limited ammo there are 45 more spots, each an ammo box (`AMMO_COUNT`),
  placed after every other pickup. A map with endless ammo is the same map without them.
- **Disguises:** 28 more spots (`DISGUISE_COUNT`), half for each of the map's two (`DISGUISES_ON`; see "Disguises"). The bushes and trash cans, which
  are there for people in disguise to blend in with, go down last of all, with their own random numbers, so adding them moved nothing. They aren't
  solid, to people or to shots, and they keep clear of pickups, pads, loot boxes and gnomes.
- **Loot boxes:** every map has 12 (`LOOT_COUNT`), from the map's seed but with their own random numbers, so
  they're in the same places with limited or endless ammo. On a map with hills there's at least one in each quarter of it. Each is in the open on flat enough ground, at least 12
  units from the edge, 55 from the next box (`LOOT_SPREAD`), 2 from anything solid (`LOOT_ROOM`), and clear of
  pickups, bounce pads and gnomes. See "Loot boxes" below.
- **Vehicles to drive:** every map has 16 (`VEHICLES_ON`), mostly the small silly ones: 2 to 4 each of the go-kart, golf cart, tricycle, bathtub and
  shopping cart, and 3 regular cars in the City and Suburbs. Neon has 3 too. The Island and the Forest have no roads, so no cars. They go down last of all, from the map's seed with their own random numbers, so adding
  them moved nothing. Cars stand on the roads. Each is in the open on flat enough ground, facing at least 14 units of clear way (`VEHICLE_AHEAD`), 45 from the
  next one (`VEHICLE_SPREAD`, less if the map's crowded), and clear of pickups, pads, loot boxes, gnomes, bushes and trash cans. The parked cars are still only cover. See "Vehicles" below.
- **Bounce pads:** every map tries for 10 (`PAD_COUNT`), and in practice always gets them. They
  come from the seed like everything else, placed after the rest of the map so adding them moved
  nothing. Each is in the open, at least 20 units from the edge, at least 50 from the next pad
  (`PAD_SPREAD`), with nothing solid within 5 units of its 4-unit square and no tree trunk
  within about 7 of its middle (`PAD_ROOM`), so nothing hangs over it. No pickup sits on one. See
  "Bounce pads" below.

### Rises

The City and the Suburbs go gently up and down, so you notice a street climbing or dipping, not a hill (`RISES` in `arena.ts`). They were flat until 1.13.0.
`stills/rises.jpg` shows a street on each before and after.

- **How big:** up to 8 on a map (7 or 8 on most), 60–110 across their radius and 1.5–4 high, in the same round shape as the Island's ordinary hills. Nowhere is steeper than 0.06
  (`RISE_STEEP`, about 3.5 degrees), even where two overlap: one that would make it steeper goes somewhere else. About half of each map is still just about level.
- **Different every game,** from the map's seed, with their own random numbers. The first is always at least 80 across its radius and 2.8 high, where a street goes near enough its top to climb at least 2 (`MAIN_RISE`).
- **Flat at the edge:** the last 12 units (`RISE_EDGE`) are level, so the wall round the map and the land past it are where they were.
- **Nothing moved:** everything is where it was on the flat map from the same seed, only higher or lower. Nothing keeps off a rise for being too steep: bounce pads lean with it
  (`PAD_TILT_RISE`), and the loot boxes don't have to be shared out between the quarters of the map, as they do where level ground is patchy.
- **Everything stands on them** by the one rule below. Buildings have a stone foundation: on the low side it's up to about 2 high under the biggest office blocks and 1 under a house.
- **Walking and sprinting** are just as fast as on the flat. Slides go further down a street and not as far up it, as on any hill: down the steepest stretches, up to about three times as far as on the flat.
- **Driving** feels as it did: a vehicle feels only a quarter of a rise's slope (`RISE_FELT`), so none is more than about 4% faster or slower than on the flat, except the shopping cart, which is up to
  about 10% faster downhill. Counting all of it, the shopping cart would be over 40% faster. Hills on the Island and in the Forest are felt as before.
- **The minimap** doesn't show them: they're too low to be worth finding.
- **The giant pigeon** picks from the same roofs as before (`PIGEON_ROOFS` counts from the foot of a building's walls).

### Big hills

Landmarks to climb, fight over and slide down, only in Bonk Royale Z. `stills/hills.jpg` shows both maps before and after.

- **How big:** the tallest on each map is 22 to 25 high (`BIG_TALLEST`), and clearly the tallest: the others, 2 more on the
  Island and 4 in the Forest, are 14.5 to 18.5 (`BIG_HEIGHT`). They reach 61–73 units out from the middle, and 46–58 for the others, though the last
  stretch is low. Nowhere is steeper than about 34 degrees.
- **Shapes:** 3 to 5 ridges run down from the top, bending on the way. One on each hill is a gentler way up, about 21
  degrees. About two in three of the others have a shoulder, a nearly level step partway down (`SHOULDER_CHANCE`). Up to 3 shallow gullies,
  2.2–3.4 deep at the top, run down between the ridges, starting as a notch in the edge of the top.
  Half have a flat top 16–23 across (`FLAT_TOP`), and half a craggy one: a peak with 2 or 3 lower knobs round it.
- **Where:** they stand further apart than other hills (`BIG_APART`), and in the Forest clear of the clearing in the middle (`BIG_CLEARING`).
- **Climbing:** you walk, sprint and drive up any side; it's only trees and rocks you go round. Vehicles are slower uphill, as on any hill (at
  worst 0.6 of their speed). There are no holes to get stuck in: gullies run downhill all the way.
- **Sliding** down one soon has you flat out (22 a second, `SLIDE_TOP`), and a slide lasts 4 s at most, so one from near the top takes you about 60 to 90
  units, to the bottom and a bit beyond.
- **Hiding:** nobody can see or shoot through one, and the top looks out over the trees. Trees thin out on the steep sides, so there's little cover on
  the way up away from the gullies.
- **Looks:** the steep sides are bare earth, ridges are lighter and gullies darker (`HILL_LOOK` in `world.ts`), so the shape reads from far off. High up
  a hill never fades into the fog completely (a tenth of it always shows), so its outline is there from right across the map, even in the Forest's fog.
  On the minimap, higher ground is lighter (not on the City's and the Suburbs' rises).
- **Rough ground:** at Medium and High roots, stones and mossy clumps stand up out of the Forest's big hills, and slabs of cracked rock, clumps of grass and
  loose stones out of the Island's, up close and against the sky. `stills/bumps.jpg` shows them before and after. It's only a look: the ground you walk on and that stops shots
  hasn't changed, and what you see is never more than 0.2 from it (`BUMP`), and mostly within 0.1. It fades out at a big hill's foot and round huts, cabins, rocks, trees, bushes, pads, pickups,
  loot boxes, vehicles' starting spots and the clearings. People, creatures and vehicles are drawn standing on it. See "Rough ground" under "How it's built".
- **Things that fly or flood:** the pigeon ride (70 up), UFOs (45) and the zone's wall clear every top. Cannonballs and the kraken's tentacles come down
  steeper than any hill, so they go over them. With the tsunami, about 15 to 21% of the Island, beach and all, is
  high enough to stay dry (9 to 16% before), so there's usually a hill to run for but most of the island still gets washed.

### Valleys

Somewhere low to match the big hills, in the Forest (Neon's canyon is dug the same way; see "Neon"): cover to fight from and through, below the flat ground. `stills/valleys.jpg` shows one before and after.

- **How many and how big:** every Forest has 2 or 3, different every game. The main one is 11.5–13.5 deep and about 128–172 long from rim to rim along its middle, and the others
  7.5–9.5 deep and 94–134 long. They're mostly 65–90 across, and winding, with a floor 11–22 wide to drive along (`VALLEYS` in `valleys.ts`). About two in five have a third one (`THIRD_CHANCE`, when there's room), which is as small as
  they get. Hills and valleys share the room there is, so the ordinary hills are in other places than before 1.19.0, and there are as many of them.
- **Shapes:** the sides are at most about 32 degrees, less than the steepest of a big hill. There's an easy way out, about 19 degrees (`EASY_WAY`), at both ends and up a winding gully on each side. Most have a shelf or
  two partway up (`SHELF_DOWN`, `SHELF_WIDE`), nearly level and 6–8 wide, and bites out of the rim that make it uneven (`BITES`).
- **Where:** clear of the clearing in the middle (`VALLEY_CLEARING`), the last 12 of the map, the big hills and each other. One can run right along a big hill's foot, which makes the hill look taller, but never cuts into it.
  Only the foot of an ordinary hill is ever in one's way (`VALLEY_APART`), and it's cut into.
- **Nobody gets stuck:** people, bots and every vehicle can walk or drive straight up any side, as on a big hill.
- **Cover both ways:** from the floor you can't see over the rim, and from the rim you look down in. Each floor gets 3–5 rocks, 2 or 3 logs and 6–10 trees of its own (`VALLEY_ROCKS`, `VALLEY_LOGS`, `VALLEY_TREES`), on top of whatever
  else ends up there, and two pickups worth going down for (`VALLEY_PICKUPS`): a sniper rifle, a rocket launcher or a shotgun, and armor or a shield. They count toward what the map has, so there's as much of everything as before.
- **Looks:** bare earth on the sides, a little less steep than on a hill, and mossier, darker ground on the floor (`HILL_LOOK` in `world.ts`). The big hills' rough ground carries on into them at Medium and High. On the minimap they're darker the
  deeper they are. The zone's wall goes down into them, and so does a UFO's beam.

### Neon

1980s synthwave, and only in Bonk Royale Z (issue #595, 1.21.0). Everything on it is made up: no real brands, songs, films or cars. `stills/neon.jpg` shows the strip, the open grid, the mountains, the sun and the little map, at Low and High.

- **Where things go** is in `neon.ts`, from the seed like the other maps, with the road along x on about half of them and along z on the rest. The town and the road are on flat ground, and the land keeps off them, the last 12 units of the map, and itself.
- **Mountains** (`mountains.ts`): folded out of flat triangles like paper, with a glowing line along every crease. One 23–25 high (`TALLEST`) stands right over the town, on one side or the other, with up to 3 more 16–19.5 high (`TALL`, at least 2) and up to 6 low
  ones, 6.5–11.5 (`LOW`). Their ways down take turns, a ridge and then a gully, 6 to 10 of them, and one ridge runs out further than the rest: that's the gentle way up, at most about 0.45 steep. The steepest face of a tall one is 0.66 (`TALL_STEEP`), the same as the other maps' big hills.
- **The canyon** is 9–12 deep and winds 118–158 from rim to rim. It's planned and dug by the Forest's valley code (`canyon` in `VALLEYS`), then folded into flat faces about 7 across (`foldDug`). Both ends are an easy way out, and there's a gully up each side. Its floor
  has rocks, cubes and palms of its own, and the same two pickups worth going down for as a Forest valley.
- **The strip:** one road 14 wide right across the map, and three side streets through the town about 62 apart. Dark blocky buildings stand in line along the main road, 10 from its middle, with alleys 3–4.5 wide between them, a wider alley behind, and a second row at the back: 24 to 40 in all, 7.5–16 high.
  About two in five are low (5.2, `LOW_ROOF`), and the ones on the main road have three blocks like stairs behind them, each a jump up, to their roofs. Cars are parked along the road and the streets.
- **The signs** (`SIGNS` in `neonlook.ts`) are 12 silly shops: Pixel Pinchers (an arcade), Roller Lobster (a roller rink), The Wobbly Waffle (a diner), Be Kind, Unwind (a video store), and so on. Every building on the main road has one.
- **The open grid:** cubes, pyramids, low walls, rocks, crates, palms and a few cars. After they're scattered, anywhere flat that's still over 10 from all of it gets something (`LONELY`), so on flat ground cover is within 11 nineteen times in twenty and never over 18 off. Steep
  mountainsides are bare, as on other maps' big hills. Cubes, pyramids and walls never break. Crates and palms do, as anywhere. A pyramid is a pitched roof on a low foot, so you can hop onto it and walk up.
- **Everything else** is as on the other maps: 210 pickups, ammo boxes, 12 loot boxes, 10 pads, 16 vehicles (3 cars), and disguises (a crate and a palm, in this map's colors). Footsteps and other sounds are the City's, and there's no music.
- **Events:** UFOs, the chicken rain, the disco storm and low gravity. None of the other maps' own.
- **Reading it in the dark:** people have a light rim (`NEON.rim`). The ground's grid fades out round pads, loot boxes and pickups, so they stand out. Big scenery keeps to magenta, orange, cyan and blue, and nothing on it is the zone wall's violet or the red of hit arcs. Signs swell and dim by 13% every
  5.5 seconds (`SIGN_PULSE`), and nothing else on the map flashes or pulses at all.
- **Rockets:** marks are pale ash, as soot wouldn't show (`ASH` in `scorches.ts`). A damaged building's glowing edges go out round where it was hit, in pieces 1.3 long, and a sign that's hit goes dark, in the road's reflection too. Bits of crates and palms are this map's colors.
- **The little map** shows the road, the sidewalks, purple buildings, and the mountains and the canyon with their creases.

## Rules

### Moving

- **Walking:** 9 units a second.
- **Jumping:** high enough to get onto a crate or car, or over a fence (up to about 1.6).
- **The drop:** everyone rides in on a giant pigeon and floats down from it by parachute (see "The pigeon
  ride"). You fall no faster than 7 units a second until you land.
- **Landing** never hurts, from any height, except falling out of a bubble (see "The bubble gun").
- **How people move:** everyone (you, other players and bots) moves the way
  real people were recorded moving (see "Motion capture"). There are four ways of standing about, from easy to crouched and
  ready, and people take the next one each time they've been for a run. No two people move quite alike: some take longer
  strides, some swagger more, and they don't step in time. Running, they take about four and a half long steps a second, with both feet off the
  ground between them, and lean into it, more when they sprint. Forwards at an angle, the feet go
  the way they're going, the hips turn some of the way, and the chest stays on the aim. A foot on the ground stays
  just where it landed. Setting off they lean in, and stopping they rock back with a dip of the knees.
  The gun and the head stay where they aim, nodding a little with each step.
- **Backwards, sideways, jumping, landing, being hit, falling and getting up** are from recordings too, or worked out where there
  isn't one, and they all blend into each other.
- **Hills:** you walk up and down them at the same speed as on the flat, with your feet on the
  ground the whole way, so you can jump from anywhere on a slope. Each foot lands on the slope and lies along it, strides get
  shorter the steeper it is, and people lean into the hill. Hills block shots and hide
  people behind them, so the top of one sees further and the far side is cover.
- **Low gravity** makes jumps about 3 times as high, and slower to come down (see "Low gravity").

### The pigeon ride

Everyone sits together on the back of a giant pigeon that flies straight across the map, and jumps off
wherever they like (`ride.ts`, issue #433). The ride is the whole `ready` phase. It's not the City's surprise pigeon
(see "The giant pigeon"): that one is gray, sits on a roof and comes later.

- **The line:** a random straight line over the middle of the map, the same for everyone. It sets off 180 units out
  (`RIDE_REACH`), passes within 45 of the middle (`RIDE_DRIFT`), and ends 180 out on the far side 15 s later
  (`RIDE_SECONDS`), at about 24 units a second. The passengers sit 70 units up (`RIDE_HEIGHT`; the tallest building is about 37).
- **Jumping off:** Jump, any time after the first second (`RIDE_BOARD`, so the press that voted for the map can't throw
  you off). Your parachute is open at once: you fall no faster than 7 a second and steer at walking speed, so you're in the air for about
  10 s and can land up to about 90 units from where you jumped.
- **The far side:** anyone still on when the ride ends is dropped off there, always over land.
- **Until the ride ends** nobody can shoot, swing or be hurt, and the zone's clock and the surprises wait. Once you've landed you can
  run, jump, slide, pick things up, open loot boxes and drive (nobody can be run over yet). Bounce pads and dances wait for the fight.
- **When it ends** the fight is on, also for anyone still floating down. Like after a bounce, they can shoot and be shot.
- **The Island:** wherever you steer, you stop at the shore, so nobody lands in the sea.
- **Awards:** floating down off the pigeon doesn't count as time off the ground.
- **The pigeon:** cream and caramel, about 23 units across the wings, in a leather flying cap with goggles and a long red
  scarf. On its back is a red saddle rug with a brass rail and eight colored cushions, two by two, and everyone sits on theirs with
  their legs out and their mallet up. It beats its wings four times, then glides, over and over, going up and down a little
  as it does. After the ride it climbs away over the edge of the map for 8 s (`RIDE_LEAVES`).
- **On screen:** "Fight in 12" counts down with what to do under it. A big bouncing "Space Jump!" (✕ on a controller) shows as soon as you
  can jump; on a touch screen the Jump button itself turns big and yellow and says "Jump!", and the other buttons wait. The minimap
  grows while you ride, and shows the line as a yellow dashed arrow and the pigeon where it is now.
- **The view:** in both 1st and 3rd person the camera circles the pigeon from 15 behind (`RIDE_BACK`) and 5.5 up (`RIDE_UP`),
  starting out looking ahead and down. Look round with the mouse, right stick or a thumb. When you jump it swoops in to your own view over 0.8 s
  (`LEAP_EASE`). With easy controls the view tips down by itself while you float, so you can see where you'll land.

### Sprinting

You can sprint in short bursts, limited by a sprint bar (`sprint.ts`). The controls work like a
console battle royale's (see "Controls").

- **Speed:** 13.5 a second (`SPRINT_SPEED`), 1.5 × walking.
- **The bar:** a full bar lasts 4 s of sprinting (`SPRINT_LASTS`). It drains only while you're
  actually sprinting.
- **Refilling:** it starts refilling 0.75 s after you stop sprinting (`SPRINT_REST`), and goes
  from empty to full in 6 s (`SPRINT_REFILL`).
- **A partial bar:** you can sprint any time the bar isn't empty, and a partly refilled bar gives
  a shorter sprint. When it runs out you drop back to walking, with a puff of breath, until you
  let go of sprint and press it again.
- **Forwards only:** sprint speeds up moving forwards and forwards-diagonally: within about 55°
  of where you face (`SPRINT_FORWARD`), with the stick pushed at least 0.3 (`SPRINT_MOVING`).
  Sideways and backwards stay at walking speed and don't drain the bar.
- **Can't start:** while aiming (L2), floating down (at the start or after a bounce pad), dancing,
  being washed along by the tsunami, or as a ghost.
- **Stops it:** firing, or starting to aim. Holding Shift, the sprint carries on once you stop;
  a controller's L3 sprint has to be clicked again.
- **Doesn't stop it:** jumping. A jump mid-sprint keeps the sprint's speed in the air.
- **Sliding:** crouch while sprinting slides (see "Sliding"). After a slide, still holding sprint,
  you sprint on.
- **Ghosts** float a bit faster than sprinting (see "Ghosts"), so sprinting slows a ghost down
  but doesn't escape one.
- **Sugar rush:** a ghost's gift opened at full health, shield and armor fills the bar and makes
  sprinting free for 5 s (`GIFT_RUSH`, see "Ghosts"). Slides still take their share of the bar.
- **The bar on screen:** a thin yellow bar under Health. It only shows while it's draining or
  refilling, fades out once it's full, and flashes red while it's empty.
- **Feel:** while you sprint the view widens by 6° (`SPRINT_FOV`), the gun in your hands bobs
  faster, you hear quick footsteps, and a light puff of dust kicks up at your feet. Everyone sees
  sprinters take longer, bouncier strides, with both feet off the ground between steps, a bigger
  arm swing, a lean forward, and dust.

### Sliding

Press crouch while sprinting and you drop low and slide along the ground, faster than running at
first, then slowing down (`slide.ts`, issues #240 and #255). It works like Fortnite's slide on a
controller: press, let go, and it carries on; press again to cancel. It's a quick way into cover, under a shot, or
down a hill. The server decides it, so everyone sees the same slide.

- **Starting:** press crouch (C, a controller's R3 or ○, or the touch Slide button; see "Controls")
  while sprinting, on the ground. It has to be a fresh press while you're already sprinting:
  walking and pressing crouch does nothing, and holding crouch before you start sprinting doesn't
  slide either. You slide the way you were running. Letting go of crouch afterwards does nothing.
- **Speed:** it starts with a burst of 16 a second (`SLIDE_SPEED`; sprinting is 13.5) and on flat
  ground slows by 4.7 a second (`SLIDE_FRICTION`), down to walking speed in about 1.5 s, when it ends.
- **Hills:** a slope pulls it along: 60 (`SLIDE_PULL`) times how steep the ground is, a second.
  Downhill, most hills (0.1 to 0.3 steep, and big ones up to 0.7) keep it going or speed it up, up to 22 a second
  (`SLIDE_TOP`), for as long as the hill lasts, up to 4 s (`SLIDE_LONGEST`). Uphill it stops sooner.
- **Steering:** only a slight turn: the move keys or stick turn it at most 0.9 radians (about 50°)
  a second (`SLIDE_STEER`). Pulling back doesn't turn it. You look and aim freely.
- **Low:** you're 0.95 tall while sliding (`SLIDE_HEIGHT`, about half of 1.8), so shots aimed at
  standing height go over you, and your eyes (where your shots start) are 0.75 up (`SLIDE_EYE`,
  1.55 standing). The server checks this back in time like everything else about a shot. Rockets,
  alien lasers and ghosts' sliming use the lower height too.
- **Shooting while sliding** is allowed, with the usual walking spread. Firing doesn't stop it.
- **Canceling it:** a second press of crouch stands you up and straight back to sprinting, with no
  second press of L3 or Shift, as long as you're still holding sprint (a controller's L3 sprint stays
  on while you hold the stick) and there's bar left.
- **Ending it:** slowing to walking speed, hitting a wall (moving less than
  0.4 of the way it should in a step, `SLIDE_STUCK`), aiming, being washed along, or after 4 s.
  Afterwards you're back to walking, or sprinting if you're still holding sprint (as after a cancel).
- **Jumping out** keeps the slide's speed into the jump, along the way you were sliding (with the
  same slight steering), until you land: the slide-jump. Sliding off a ledge does the same.
- **The sprint bar:** a slide takes 0.2 of it when it starts (`SLIDE_COST`), and you need that
  much to start one. While sliding (and in a slide-jump) the bar neither drains nor refills. So
  you can't chain slides for ever.
- **Cooldown:** 1 s (`SLIDE_COOLDOWN`) after a slide ends before you can slide again.
- **Can't slide:** while aiming, floating down (at the start or after a bounce pad), dancing,
  being washed along by the tsunami, as a ghost, or in the air. You can't
  start a dance mid-slide.
- **Feel:** your body drops low and leans back with one leg straight out in front and the other
  tucked under, the gun still on your aim. The view drops with you, tilts a touch and widens like a
  sprint, and you hear a scrape with a little whoosh on top (others within 30 units hear theirs
  too). A trail of dust kicks up behind anyone sliding, using the same cheap puffs as sprinting,
  so it costs nothing extra at Low quality. Everyone sees others slide.

### Bounce pads

A bright pink trampoline with yellow springs, a glowing ring round it, and a faint pink beam of
light above it so you can spot it from far away. Pads show on the minimap as pink dots.

- **The launch:** walk (or jump) onto a pad, within 1.7 units of its middle (`PAD_RADIUS`),
  and it throws you straight up at 36 units a second (`LAUNCH`). You top out about 27 units up.
  The mat squashes and springs back, and it goes "boing".
- **The parachute** opens by itself just before the top, once you're rising slower than 3 units a
  second (`CHUTE_OPENS`). It's the same parachute as off the pigeon: you fall no faster than 7 a second
  (`GLIDE_FALL`) and steer with the usual controls at walking speed. From a pad that's about
  5–6 s in the air, so you can glide 40–50 units, straight over buildings and fences. Come down onto a tree and you land on its top (see
  "Tree tops").
- **The parachute's look** (`chute.ts`): a squashed dome with four white
  cords, each running from a point on the dome's rim (2.1 out, y 4.7) down to the player's harness
  (0.3 out, y 1.4). `cordBetween` works each cord's length, middle and turn from its two ends.
- **Landing** packs the parachute away, with no damage, and you're back to normal.
- **Cooldown:** after you land from a glide, a pad waits 1 s (`PAD_COOLDOWN`) before it throws
  you again, so you can step off if you land on one. Stand on it longer and up you go again.
  A normal jump onto a pad doesn't wait.
- **When:** pads only work during the fight, not during the pigeon ride. They work for
  players and bots alike.
- **Shooting while gliding** is allowed, and you can be shot. Mid-fight, a bounce is a way to
  escape or to get the drop on someone, and shooting down from the sky is fun. It's fair
  because someone gliding is easy to hit: they fall slowly and steadily, can't jump or dodge
  up and down, and stand out against the sky under a big parachute. On the pigeon ride nobody can
  shoot, because the fight hasn't started.
- **Pickups** can't be grabbed while gliding, same as when you float down off the pigeon.
- **Low gravity** throws you about twice as high, about 54 up (see "Low gravity").

### The mallet

Everyone, bots included, drops in with a giant squeaky mallet and nothing else, and has to find a
gun. The mallet is always slot 1: it can't be dropped, lost or left behind (`MALLET` in
`shared.ts`; how it works is in `mallet.ts`).

- **A swing** does 25 damage, so 4 knock out someone with no shield or armor. You can swing every
  0.8 s, and holding fire keeps swinging. It lands the moment you swing.
- **What it reaches:** everything within 3 units of your eyes, measured to the near side of it,
  and within 0.6 rad (`MALLET_WIDE`) either side of where you aim. Up and down is looser (0.8 rad,
  `MALLET_TALL`), so a gnome by your feet is easy to hit. One swing bonks everything in reach.
- **Walls stop it.** You have to be able to see their middle or their top, so a low fence between
  you doesn't get in the way.
- **Flying back:** a hit knocks people about 6 units away from you (`MALLET_SHOVE`, fading like the
  sasquatch's swipe) and up off the ground (`MALLET_SHOVE_UP`). There's no fall damage, even when
  you're knocked off a roof.
- **Everything guns work on**, it works on: aliens, garden gnomes (one bonk pops one), the giant
  pigeon, the kraken's tentacles and zoo animals (which bolt). Like shots, it does nothing to the
  sasquatch but ruffle its fur.
- **Aiming** with it (L2) only slows your walk, and moves the camera in like any other weapon.
- **Seen and heard:** it swings up and down in your hands and in everyone's 3rd-person body
  (`swingAt`), with a whoosh. The whole body goes with it, from a recording of someone chopping wood (`chopAt`): they lean back and twist as it goes up,
  and fold right over as it comes down. The mallet itself moves at the same moments as it always has. When it lands there's a hollow thunk and a rubbery squeak, and yellow
  and pink stars. Your controller gives a short thunk too (`RUMBLE_BONK`). A swing isn't gunfire,
  so a miss shows no arc round the crosshair; a hit on you does.

### Weapons

Everyone starts with only a mallet (see "The mallet" above) and finds the rest. How much ammo each
gun has is under "Ammo and reloading" below.

| Weapon | Shots | Damage | Spread | Reach | Notes |
|---|---|---|---|---|---|
| Mallet | 1 every 0.8 s | 25 | — | 3 | Slot 1, always yours. Knocks people flying. |
| SMG | 10 a second | 8 | 0.035 rad | 70 | The most common gun on the map. |
| Shotgun | 1 every 0.85 s | 8 pellets × 11 | 0.09 rad | 30 | Pellets lose up to half their damage with distance. |
| Sniper | 1 every 1.2 s | 90 | none | 260 | Right mouse or Z zooms. |
| RPG | 1 every 1.4 s | Up to 85 | none | 200 | The rocket flies at 45 a second and blows up on walls, the ground, or people. The blast reaches 5.5 units and does 40% at its edge. |
| Bubble gun | 1 a second | Up to 20, from the fall | none, but it wobbles | 40 | A slow bubble that floats people up and drops them. See "The bubble gun". |
| Flamethrower | 20 times a second | 5 | 0.22 rad cone | 18 | Burns everyone in the cone who isn't behind a wall. Archived: see below. |

- **The flamethrower is archived.** Nothing hands it out: it isn't a map pickup, pigeon loot,
  an alien drop or in the pirates' chest, and its weapon slot stays hidden unless you have it.
  Its code (firing, flames, sound, bots using it) is all still there, so it can come back by
  adding it to those lists again (`arena.ts`, `PIGEON_LOOT_KINDS`, `DROP_WEAPONS`,
  `CHEST_WEAPONS`).
- **Hitting people:** shots hit a standing cylinder 0.75 units wide from the feet to just over
  the head. It's a little generous, so hits feel fair.
- **Delay:** shots are checked against where people were on the shooter's screen, up to
  0.35 s back (see "How it's built").
- **Aiming (controller only):** holding L2 brings the gun up to the middle of the view and
  narrows the view a little (to 80%). Your left arm comes up from below with it, and its hand
  holds the front of the gun (each gun's `fore` spot, in `HOLDS` in `weapons.ts`), dropping away again when
  you let go. While it's up you walk at half speed (`AIM_WALK`), and
  shots wander only 40% as far (`AIM_STEADY`: the SMG to 0.014 rad, the shotgun to 0.036 rad)
  and kick the view up only 40% as much. The flamethrower's cone stays as wide. With the sniper,
  L2 zooms the scope as well. The server slows you and steadies the shots; your browser does the
  same for its own prediction.
- **Your own rockets** never hurt you.
- **Low gravity:** rockets fired then fly 1.5 times as far (300) before they blow up by themselves.

### Scorch marks

A rocket leaves a dark burnt mark where it goes off. It's only a look: there are no real craters, and bots take no notice. (What a rocket breaks is next.)
`stills/scorches.jpg` shows marks on slopes, walls, roofs and a rock, and bits flying, at Low and High.

- **On the ground** it's painted to look like a shallow dip, about 4 across: a dark middle, a side in the sun and a side in the shade, a low broken rim of thrown-up dirt, and a ragged edge. It follows the slope.
- **On anything else solid** it's a flat burst of soot about 3 across, or 2 round a tree's trunk or a log: walls, roofs, rocks, crates, parked cars, fences, hedges, benches and the lighthouse. It's cut off at the edge of a
  wall, and at the ground.
- **Where:** on whatever's nearest, if that's within 0.95 (`SCORCH_NEAR`). So a rocket that goes off in the air, or on someone's chest out in the open, leaves none, and one at their feet or beside a wall does.
- **None** on the sea, the water in a fountain, vehicles you can drive, people or creatures. The pirates' cannonballs and the chickens' eggs leave none either, only rockets.
- **Everyone sees the same marks** in the same places, and so does someone who rejoins. They stay until the match is over, and the next one starts clean.
- **How many:** the newest 12 at Low, 30 at Medium and 60 at High. Past that the oldest fades out over 1.5 s.
- **When something's destroyed** its marks go with it, and a mark on a tree that's left leaning leans too.
- **Flying bits** of what was hit fly out, fall, land and fade within 2 s: dirt and turf off grass, sand, stone off roads, rocks and office blocks, wood, leaves off hedges (and with the wood off trees), and bits of metal off parked cars. There are
  10 a rocket at Low, 20 at Medium and 32 at High. Each browser throws its own.

### What rockets destroy

A rocket breaks the trees and smaller things its blast gets to, and they're gone for the rest of the match. The rules are in `smash.ts`.
`stills/rubble.jpg` shows a clump of trees and a back yard before and after, at Low and High.

| Thing | Rockets it takes |
|---|---|
| Crates, fences, hedges, benches, trash cans, bushes, and lawn gnomes that are just for show | 1 |
| Sheds, logs, and trees smaller than 1.2 (`BIG_TREE`; they come from 0.9 to 1.5) | 1 |
| Bigger trees | 2: the first leaves it scorched and leaning |
| Rocks, fountains, parked cars, the lighthouse, and every building, house, hut and cabin | never |

- **Within the blast:** some of it has to be within 5.5 units, with nothing solid between, just as for people. Whatever breaks still shields what was behind it from that same rocket. A fence or a hedge goes all at once.
- **Only the rocket launcher.** Other guns, the pirates' cannonballs, eggs and events break nothing.
- **Trees** fall over away from the blast in about a second, or until they catch on a wall, then break up into wood and leaves and leave a low stump. They stop shots and people no longer from the moment the rocket lands. The stump, the falling tree and all the
  flying pieces are only for show: nobody bumps into them, and they hurt nobody.
- **A leaning tree** still stops shots and people where its trunk stood upright, which at the top of the trunk is about half a unit from where it's drawn, or up to one on a palm. Its flat top moves with the leaves, so you stand where you see it.
- **Once it's gone it's gone for everything:** walking, driving, shots, sight, cover, bots, the camera and the minimap.
- **Anyone standing on it falls,** unhurt. Anything dropped on top falls to the ground too, and so do parked vehicles and eggs.
- **Disguises:** someone who's turned into a crate, a tree, a bush, a trash can or a gnome isn't a real one. They take the rocket's damage and come out of it.
- **Gnomes:** one that's been blown up never wakes in an uprising. One that came alive is shot like before, and once it's frozen again a rocket pops it. Neither counts for the award.
- **Pieces** fly out of it and land, then shrink away within 3 s. Each small thing makes 5 at Low, 10 at Medium and 16 at High, and a tree or a shed 10, 20 and 32. Each browser throws its own.
- **Everything's back** at the start of the next match.

### Damaged buildings

Buildings, houses, huts and cabins show what rockets have done to them, but they never fall. The rules are in `cracks.ts`.
`stills/cracks.jpg` shows each look on each kind, at Low and High.

| Rockets | Look |
|---|---|
| 0 or 1 | whole |
| 2 to 4 (`DAMAGED`) | damaged: cracks, broken windows and missing bits of trim |
| 5 or more (`WRECKED`) | badly damaged: bigger cracks, scorched walls, rubble round its foot and a thin trail of smoke |

- **What counts:** a rocket that goes off within 1.5 of its walls, roof or foundation (`HIT_NEAR`), whoever fired it. Only rockets: other guns, cannonballs, eggs and events do nothing. After five, more only leave scorch marks.
- **Where it shows:** round where each rocket hit, going round corners, over the eaves and down the foundation to the ground. So one end of a big office block can be a mess while the rest is fine, and a third or fourth rocket somewhere else cracks that part too.
- **It's as solid as ever:** its shape for walking, shots, cover and landing on never changes, and bots take no notice. Where something's broken away you see bricks or boards behind it, and broken windows are boarded up, so nothing looks like a way in or something to shoot through.
- **Missing trim:** an office block loses window frames, ledge blocks, coping stones and drainpipes. The others lose bits of whatever's there: gutters, shutters, logs, thatch. A hut has blinds and no glass, so no windows break.
- **Rubble** is no higher than 0.34, follows the slope, and is only for show: nobody bumps into it.
- **Everyone sees the same,** and so does someone who rejoins. It's all whole again next match.
- **At Low** there are only the cracks and scorching, with 6 pieces of rubble for each building. Medium has 16 and up to 4 trails of smoke at once, the nearest to you, and High 28 and 8.
- **The lighthouse,** sheds and everything else never look damaged this way. (A shed breaks.)

### The bubble gun

It hardly hurts, but it gets people out of your way, and out in the open. The rules and numbers are in
`bubble.ts`; its ammo is under "Ammo and reloading".

- **The shot:** one bubble a second. It flies at 18 a second (`BUBBLE_SPEED`), twice as fast as walking, so you can
  see it coming and step aside. It wobbles up to 0.45 to the side and 0.25 up and down (`BUBBLE_WOBBLE`), each its own
  way, and is 0.5 from its middle to its edge (`BUBBLE_RADIUS`). It pops on walls, the ground and tree trunks, or after
  40 units.
- **A hit** traps whoever it touches in a big bubble (1.4 from its middle to its edge, `CATCH_RADIUS`; half that round
  someone tiny and double round a giant). It floats them straight up 12 units, about 40 feet (`CATCH_HEIGHT`), in 3 s
  (`CATCH_SECONDS`), then pops. It catches people who are walking, sliding, jumping, under a parachute or being washed
  away. Never the one who fired it.
- **In the bubble** you can look around and swap weapons, but not walk, jump, shoot, swing, reload, dance, use things or
  pick them up. Being caught stops a reload, a dance, a slide and opening a loot box. Nothing can knock you about in there: not the
  pigeon's gust, not the tsunami. The zone still hurts (or heals, in a disco storm).
- **The fall** does up to 20 damage (`SPECS.bubble` in `shared.ts`): all of it from 12 units or more, and less from lower down, in step
  (`fallDamage`). Shield and armor soak it up like a shot, giants take half and a tiny shooter does less. It's a hit from whoever fired, so a knockout
  is theirs, with 🫧 in the feed. **It's the one fall that hurts:** every other landing is free. You can steer as you fall.
- **Landing on a roof** or a tree top counts as landing, and it's a shorter fall, so it hurts less. So does landing on a bounce
  pad or a mushroom cap, which then throws you. The tsunami's water breaks the fall.
- **Popping it early:** anyone's shot, blast, flame, laser, mallet swing, egg, swipe or other bubble pops it. That hit does nothing else
  to the person inside: no damage and no knock back, even from the rest of a shotgun blast. The bubble is as big a target as it looks.
- **Roofs and trees:** it pops as soon as it touches the eaves of a roof or the leaves of a tree, so standing under one is
  good cover. The leaves start at the top of the trunk and reach 1.9 (pine), 2.2 (leafy) or 1.6 (palm) times the tree's size
  out from it (`leavesReach`). The server works out how long it'll last as it catches you (`lastsFor`).
- **Nobody gets stuck:** you can't be caught again for 3 s after a bubble pops (`CATCH_AGAIN`). One that touches you before then
  just pops.
- **Aliens** can be bubbled the same way, and the fall does 20 to them too. Their saucer can still beam them back up out of one.
- **Everything else** only pops it: the sasquatch, the giant pigeon, zoo animals, the kraken's tentacles and garden gnomes. It goes
  through ghosts, chickens and pickups.
- **When the fight ends** with someone still in the air, they come down unhurt, so it never changes who won.
- **Seen and heard:** a see-through bubble with a bright edge, two glints and slow bands of pink, gold, green and blue. It swells up
  with a bounce and quivers. People inside roll gently about, and so does your view. From inside you see only a faint shimmer. It bursts into droplets. For the sounds
  see "Sounds". Notes say who caught you, and who you caught. A controller gives a soft wobble as you're caught.
- **The gun** is a teal toy with a pink wand ring on the front, a film of soap across it, and a bottle of soap upside down on top.

### Disguises

Something to find that turns you into a thing from the map, that looks just like the real ones there. The rules are in `disguise.ts`.

- **Each map has its own two:** a bush or a tree (a pine) in the Forest, a garden gnome or a bush in the Suburbs, a crate or a trash can in the City, and a
  palm or a crate on the Island. Lying about, one is a toy version of the thing in dark glasses, with a big nose and a mustache, on a light green ring.
- **You carry one at a time.** Picking up a different one swaps it, and the old one is gone. The same one again stays where it is. It isn't a weapon,
  so it never leaves your hands empty, and it's not in loot boxes. Getting knocked out loses it.
- **Using it:** press T, d-pad ↓, or the Hide button. (T is push-to-talk in other games, so here that's only the 🗣️ button in the top bar.) You turn into the thing in a soft puff. You have to be standing still with your feet on something:
  not in the air, under a parachute, on the giant pigeon, in a bubble or falling out of one, sliding, washed along, being knocked about, or a ghost. It works
  up on roofs too, and as soon as you've landed off the pigeon. When you can't, a note says why.
- **It ends** when you move, jump, shoot, swing the mallet, use something, dance or get hit (even if a shield soaks it up), or when anything else moves you: a gust, a
  wave, a bounce pad, a bubble. A ghost sliming you ends it too. There's another puff, and whatever you did happens at once, so you can jump out shooting.
- **What doesn't end it:** looking around, which never turns the thing, aiming, swapping weapons and reloading. A stick that's only a little off its middle doesn't either.
- **You keep it,** and it's ready again 3 s after it ends (`DISGUISE_AGAIN`), for the whole round.
- **What others see** (but not your team, see "Teams") is one more bush. No name, no weapon, nothing on the minimap, and no sign of slime, a sugar rush or being tiny or giant: the thing is always its usual size. Aim help doesn't
  pull toward it, and a shot that hits it sparks like a shot at a wall; only the hit marker and the damage say otherwise. The puff can be heard within 20 units (`DISGUISE_EARSHOT`).
- **The hit area is the thing's,** not yours (`bitsOf`): a gnome and a trash can are small, a crate is a square block, and a tree is its trunk and its branches, so it's easy to hit.
  Rocket blasts are measured to the nearest bit of it.
- **It stands like the real ones** (`propFor`): crates square to the map, and trees turned the way a tree there would be. On a slope a crate, a bush, a trash can or a gnome leans exactly as a real one there would, for shots as well as to look at,
  and a tree goes down to the lowest ground under it. Up on a roof or a leaning rock, they lean with that.
- **Your own view** goes to 3rd person, further out than usual, even if you play in 1st: right behind something small, and up over the top of a tree, so the others round it aren't in the way
  (`DISGUISE_LOOKS`). The sniper's scope is off. The crosshair still shows where your shot will go.
- **In disguise** you don't pick anything up or eat mushrooms. The zone still hurts you, and doesn't give you away until it knocks you out. Everyone comes out when the fight ends.
- **Creatures** are fooled too: aliens, the sasquatch, garden gnomes, the kraken and the pirates' gunners leave you alone unless they're within 6 units (`DISGUISE_NOTICE`; the gunners never aim at you). Zoo
  animals, the pigeon's gusts, eggs and slams that land on you anyway still get you.
- **On screen:** the disguise you carry is beside your weapons, with "Ready", "Hiding" or the seconds left. On a touch screen it's the Hide button instead.
- **Real or not?** A real bush, gnome or trash can lets shots through, and someone in disguise doesn't. Crates and trees stop both.

### Ammo and reloading

The host picks **Ammo: Limited or Endless** in the lobby, on every site. New lobbies start on Limited
(`ammo` in the manifest's `options`). The rules and numbers are in `ammo.ts`.

**Limited**

| Gun | Loaded when full | Spare when found | Reloading takes | From an ammo box |
|---|---|---|---|---|
| SMG | 30 | 60 | 1.5 s | 30 |
| Shotgun | 6 | 12 | 2.2 s | 6 |
| Sniper | 4 | 8 | 2 s | 4 |
| RPG | 1 | 3 | 2.5 s | 1 |
| Bubble gun | 3 | 6 | 2 s | 3 |

- **Found guns** come loaded, with the spare ammo above. That goes for guns on the map, from aliens,
  from the giant pigeon and from the pirates' chest.
- **One of each gun:** a gun you already have adds all its ammo to your spare instead. There's no
  limit to how much you can carry. It doesn't swap you off what you're holding.
- **Ammo boxes** are open red tins with three fat shells sticking out, on a red ring. There's one kind, and it gives
  some ammo for every gun you carry. You can't take one with no gun: it stays put, and a note says
  to find a gun first. They come back after 30 s like other pickups.
- **Reloading:** R, □, or tapping your ammo on a touch screen. It keeps what was still loaded. A gun
  that's empty does it by itself, also when you swap to it or find ammo for it. You can't
  shoot meanwhile, but you can walk, sprint, jump and slide.
- **Canceling:** swapping weapons stops a reload, and nothing goes in. So does swinging the mallet (you
  have to swap to it), finding a new gun (which you switch to), starting a dance, and being knocked out. Being hit doesn't.
- **Nothing left:** 0.3 s after its last shot (`SWITCH_AFTER`) you switch to your best gun that's loaded, else
  your best that needs reloading, else the mallet (`nextWeapon`; the RPG is best, then the
  sniper, the shotgun, the SMG and last the bubble gun, which can hardly knock anyone out by itself: `GUNS_RANKED`). An empty gun can't be picked, and swapping skips it, until you find
  ammo for it. If all your guns were empty, finding some ammo brings one back out.
- **Knocked out:** you leave your best gun with anything in it, with exactly what's left in it. If all your guns are
  empty you leave the best one, empty. Picking up an empty gun doesn't switch to it, but
  lets you use ammo boxes.
- **The server decides** all of it. Your browser only counts your own shots off
  a moment early (`LoadedGuess`), so the number keeps up with the trigger.
- **The scope** closes while you reload, and aiming (L2) lowers the gun, so you can see what you're doing.
- **The flamethrower** (archived) never runs out.

**On screen**

- What's loaded, big, and what's spare sit over the weapon slots, or over the Fire button on a phone
  held sideways. Each slot also shows its own gun's numbers.
- It says how to reload whenever you could. The number goes amber at a third of a load or less, and red and pulsing
  at half a load or less with nothing spare (`levelOf`).
- Over the crosshair, "Reloading…" has a bar that fills, and the crosshair fades. "Low ammo!" shows there for 2.5 s when you're
  nearly out.
- Finding ammo makes the number jump, and a gun running out for good says so.

**The reloading acts** (`reload.ts`) are the same in your own hands and on everyone's bodies, where the
left hand does the work:

- **SMG:** the magazine drops out, a new one goes in, and the bolt on top is racked.
- **Shotgun:** it's rolled over, four fat red shells go in underneath, and it's pumped.
- **Sniper:** the bolt is lifted and pulled back, four brass rounds go in, and it's pushed home.
- **RPG:** a new rocket is lined up with the front of the tube, slid in, and slapped on the nose. The tube shows
  empty once it's fired. On a body the arm stretches like a cartoon's to reach.
- **Bubble gun:** the empty soap bottle is plucked off the top like a cork, and a full one is plugged in, neck down,
  and glugs.

**Endless** plays as it did before ammo was limited: guns never run out or reload, there are no ammo boxes or
ammo numbers, you can't pick up a gun you already have, and pressing R makes a joke.

### Where shots come from

Arcs on a ring around the crosshair show which way nearby gunfire is coming from, so you can
turn and react even when you can't see the shooter, or have the sound off (`incoming.ts`).

- **What counts:** shots from other players and bots, rockets being fired, rocket blasts,
  other people's flamethrowers, and alien lasers, fired within 60 units of you
  (`INCOMING_RANGE`). Your own shots and blasts never count, and neither do the zone or the
  sasquatch's swipes.
- **Hits on you** always show, however far away the shooter is, as a thicker red arc
  (`#ff2b2b`). Near misses are a thinner, soft amber arc (`#ffcf70`) (`INCOMING_COLORS`).
- **Pointing:** each arc points at where the shot was fired from, or at the blast, and stays
  pointing there as you turn and move. Straight up on the ring is ahead and straight down is
  behind. A laser hit points back at where the laser was fired.
- **Fading:** an arc stays full for 0.25 s (`INCOMING_HOLD`), then fades out by 1.2 s
  (`INCOMING_FADE`). More fire from the same shooter keeps it fresh.
- **Not flooding:** each shooter has one arc, so a stream of SMG fire is one marker, and each
  alien's lasers are one too. A near miss doesn't turn a fresh red arc amber. There are never more
  than 6 at once (`INCOMING_MOST`); the oldest goes first.
- **When:** only while you're in and fighting, not while watching after you're knocked out.
  The same with easy controls, touch and the mouse.

### Health, shield and armor

- **Health:** 100. At 0 you're knocked out: you fall flat on your back, vanish in a puff of smoke 1.15 s later (`OUT_SECONDS`), and drop your best
  weapon and a health pack, which last 60 s. They're tossed out a little either side of you and
  fall to the ground (or a roof) below, so someone knocked out in the air no longer leaves them
  hanging there. In low gravity they float down slowly and land further out. Things aliens
  drop fall too.
- **Shield:** up to 50, blue. It takes hits first.
- **Armor:** up to 50, gold. It soaks up half of what gets past the shield, until it runs out.
- **The zone** goes straight through shield and armor.
- **Alien lasers** hit shield and armor like any other shot.

### Teams

The host picks **Teams** in the game's details panel, on every site (`teams` in `src/manifest.ts`, rules in `teams.ts`). Everyone for
themselves is where it starts, and plays exactly as it did before there were teams.

| Choice | Who's together |
|---|---|
| Everyone for themselves | nobody |
| Pairs | twos. An odd one out plays alone. Needs 3 players |
| Two big teams | half and half, up to 4 against 4 |
| Everyone vs bots | all the people against all the bots, however many of each |

- **Drawing them:** at random each round, people before bots (`drawTeams`). In Pairs, people are paired with people, and only the last
  one over gets a bot. In Two big teams, the people are split as evenly as they go, then the bots, so each side has as near as possible
  the same number of both. Uneven teams still play. The map vote says who you're with, and so does a toast as the ride starts.
- **If it can't work** (there'd be only one team: no bots for Everyone vs bots, or two players in Pairs), the map vote and a toast say
  why, and it's everyone for themselves.
- **Names and colors:** Team Coral 🪸, Bubble 🫧, Kelp 🌿 and Starfish ⭐, or Team Lobster 🦞 and Team Robot 🤖 in Everyone vs bots.
- **Teammates can't hurt each other** with anything. Shots, rockets and bubbles go right past a teammate, a mallet doesn't move them, a blast does
  nothing to them, and gunfire from them near you doesn't put an arc round your crosshair. Aim help ignores them.
- **Seeing them:** a name in the team's color over each teammate's head, through walls and at any distance, with how far away they are
  past 12 units. It fades when you're within 5. They're smaller arrows in the team's color on the minimap. Under the minimap is your team's name and each
  teammate's name, health and shield, with an icon for what they're up to (🐦 still on the pigeon, 🪂 floating down, 🫧 in a bubble, 🥸 in disguise,
  💫 down, 🤝 being helped, 👻 out). Your team knows where you are in disguise: they see the bush, with your name over it. Nobody else is told.
- **The drop:** "🪂 Pip jumped!" shows as a teammate goes, and while they float down a dashed line runs from them to a ring on the ground
  under them, so you can see where they'll land and follow.
- **Knocked down:** at 0 health with a teammate still standing, you're not out. You fall over, then sit up dizzy where you fell, rocking about with stars going round
  your head, and keep everything you carry. Nothing can hit you, the zone included, and nothing chases you. You can look around, from behind yourself, but not
  move or do anything. "💫 You're down!" counts down.
- **Getting someone up:** stand within 2.5 units of them (`HELP_REACH`), on the same level, for 3 s (`HELP_SECONDS`). There's no button. A ring
  fills up for both of you. They get up with 30 health (`HELP_HP`) in a burst of confetti. Stepping away starts it over. You can shoot while you help, and being
  hit doesn't stop it, but in disguise you have to come out first.
- **Knowing they need you:** a red "Pip is down!" sign at the top counts down, their row under the minimap flashes, they're a pulsing red cross on the
  minimap, and there's a dizzy ring over their head, or an arrow round your crosshair when they're off your screen.
- **Out of time:** after 20 s (`DOWN_SECONDS`) you're out, drop your things as usual, and come back as a ghost. The clock stops while someone's helping.
- **Whose knockout:** whoever knocked you down gets it, but only once you're really out. The feed shows a knock down with 💫, and someone helped up with 🤝.
- **A whole team down** is out at once, so a team of one is out straight away. If the last one standing leaves the game, the rest of their team is out too.
- **Winning:** the last team standing wins, everyone on it, ghosts too. Winners still down get up for the end screen. If time runs out, each team's
  health, shield and armor are added up (someone down adds nothing), and the most wins; ties share. If the last teams go out on the same tick, they share it. The end
  screen says "Team Coral wins!" with everyone on it, and your team's place. Before your team is out, a ghost's banner says "Your team's still in!".
- **Ghosts** only slime other teams, and their gifts are worth twice as much to their own (`TEAM_GIFT`): 40 health, 40 shield, 40 armor or a 10 s sugar rush.
  Anyone else gets the usual.

### Ghosts

Players who are knocked out don't just watch: they come back as a ghost and can keep playing in a
small, friendly way until the game ends (`ghost.ts`). It matters most for kids who go out early.

- **Coming back:** 1.5 s after you're knocked out (`GHOST_DELAY`), just after the puff of smoke, during which you watch whoever
  knocked you out, you come back where you went out as a see-through, glowing cartoon ghost in your own
  color, with big eyes, an "oo" mouth and stubby arms that wave about as it sways. "👻 You're a ghost!" shows for 4 s, with
  who knocked you out and your place.
- **Floating:** the same controls as walking, at 1.1 × sprinting speed (`GHOST_SPEED`, about 14.85
  a second): a bit faster than sprinting, so a ghost slowly gains on a sprinter and easily catches a
  walker. It follows `SPRINT_SPEED`, so it stays just above it if that changes. Jump floats up and crouch floats
  down, at 10 a second (`GHOST_RISE`), from 1 over the ground (`GHOST_LOW`, where you start, low
  enough to fly into someone standing) up to 40 (`GHOST_HIGH`), so you can float over the map.
  You go straight through walls, buildings and trees, and stay over the map (out to 20 past the
  Island's shore, `GHOST_SEA`). Your view is from the ghost's eyes, 1.2 above it (`GHOST_EYE`); in
  3rd person you see your own ghost from behind.
- **Can't be hurt:** nothing hurts a ghost, the zone included. Ghosts don't block shots, aren't
  chased or targeted by anything (bots, aliens, the sasquatch, gnomes, the pirates, the kraken,
  chickens, the tsunami), and can't pick anything up or open the chest.
- **Gifts:** one every 20 s (`GIFT_COOLDOWN`), on their own countdown. The first is ready as
  soon as you're a ghost. A small wrapped present (purple with a gold ribbon, on a purple ring)
  falls to the ground right below you, and lasts 60 s (`DROP_LASTS`). You see "🎁 You dropped a
  gift!".
  - **Within reach:** it falls through roofs and tree tops to the ground (`groundAt`). If the
    ground below is inside a building, wall or tree trunk, or out in the Island's sea past the
    shore, it lands on the nearest open spot of dry land instead (`nearestFree`, with room 0.6
    round it, `GIFT_ROOM`), so someone can always walk to it (`giftSpot` in `ghost.ts`).
  - **Always opens:** anyone still in who walks over it (within 1.7, as for any pickup), bots
    included, opens it, whatever their health. It pops in a burst of purple and gold confetti
    with a sparkly "ta-da" (for the opener, the ghost who dropped it, and anyone within 70 units).
  - **What's inside** depends on what the opener needs, checked in this order (`giftFor`):
    1. hurt (under 100 health): **+20 health** (`GIFT_HEAL`; a health pack is +40);
    2. full health, shield under 50: **+20 shield** (`GIFT_SHIELD`);
    3. full health and shield, armor under 50: **+20 armor** (`GIFT_ARMOR`);
    4. full on everything: a **sugar rush**: the sprint bar fills up, and for 5 s (`GIFT_RUSH`)
       sprinting doesn't drain it. It's the normal sprint at the normal speed (`SPRINT_SPEED`),
       just free. Candy-colored sparkles trail behind you meanwhile, for everyone to see, and
       "🍬 Sugar rush 5s" counts down at the top of your screen.
  - **The toasts:** the opener sees what was inside and whose it was: "🎁 +20 health, from
    Alex's ghost!", "🎁 +20 shield, from …", "🎁 +20 armor, from …" or "🎁 Sugar rush! Free
    sprinting for 5 s, from …" (`giftToast`). The ghost who dropped it sees "🎁 Sam opened your
    gift!".
  - **Counting:** shield and armor from a gift count in the opener's gear, as from pickups. The
    ghost's 🎁 Secret Santa award still counts gifts dropped.
- **Sliming:** a ghost slimes a player by flying into them: the ghost's body (0.6 round its
  middle, `GHOST_RADIUS`, and 1.6 tall, `GHOST_TALL`) overlapping someone still in, bots
  included. No button: chasing them down is the game. The server works out the touches, so every
  screen agrees on who was slimed.
  - **What they get:** green, gooey slime splats across their screen and their view blurs for
    1.5 s (`SLIME_SPLAT`), then it slides down and drips off; a wet squelch, for them and anyone
    within 70 units; "🟢 Slimed! <name>'s ghost flew right into you!"; and their body is coated
    in dripping green goo for 2 s (`SLIME_DRIP`), so others see who got slimed.
  - **No damage:** slime never hurts and never counts as a knockout. It doesn't slow them or stop
    them shooting, though it does stop a dance.
  - **The ghost** hears a happy little whoosh and sees "👻 Slimed <name>!".
  - **Recharge:** after sliming someone, that ghost waits 5 s (`SLIME_COOLDOWN`) before it can
    slime anyone again. A ring at the bottom of the screen fills up until it's ready, then turns
    green, pulses and says "Slime!", with a soft ding; under it, the gift's countdown, or the gift
    button once it's ready. A ghost that's ready to slime glows a brighter slime green, for
    everyone to see; while recharging it's in its own color.
  - **Not nonstop:** nobody can be slimed again, by any ghost, for 8 s after being slimed
    (`SLIME_AGAIN`). Ghosts pass straight through them meanwhile, and they show a faint green
    shimmer so ghosts know.
  - Gifts and slime only work during the fight.
- **Seeing them:** everyone sees ghosts, faded, bobbing gently, with "👻" and their name over
  them (within the usual 60 units), so the players still in know who's floating around.
- **No watching:** a ghost just floats. Swap, E, Q, the mouse wheel, R1, L1 and the touch Swap
  button do nothing as a ghost (the button is hidden). Only someone who's out but not a ghost (the
  round ending, say) can still watch others (see "Watching").
- **Touching:** `touches` (`ghost.ts`) measures the ghost's height and the player's each over the
  ground under it (`groundAt`), so on a hillside a ghost uphill or downhill of someone reaches them
  as easily as on flat ground. A ghost's lowest height (`GHOST_LOW`, 1) is inside a standing
  player's body anywhere. Roofs and jumps work too: a ghost floats up to them. The server and
  `GhostSelf` use the same `floatGhost`, which keeps a steady height over the ground and follows hills.
- **Bots** don't become ghosts, to keep things simple and fair. Nor does anyone in a game on their
  own: there, being knocked out ends the game.
- **Fair:** ghosts are never `alive`, so they never count as standing, can't win, and don't change
  anyone's place. A gift is at most half a health pack and slime does no damage, so ghosts can't
  decide a game. There's no option to turn them off.

### Dance emotes

Short cartoon dances (`dances.ts`) to show off, celebrate and tease each other. They're just
for fun: they never help or hurt anyone.

- **The dances** (`DANCES`), each a 2 s loop (`DANCE_LOOP`):
  1. 🐰 **Happy bounce:** jumping jacks: a hop on every beat, both arms flung up over their head on one and down
     on the next. From a recording, played twice.
  2. 🤖 **Robot:** stiff moves that click from pose to pose, eight to a loop, each over in a
     moment and then held dead still: elbows bent at right angles, one arm up and one down by
     turns, the head clicking side to side. Still worked out in code (see "Motion capture").
  3. 🌀 **Spin:** a ballet dancer's pirouette, twice round on one foot with both arms out, then a
     "ta-da!" lunge with one arm up high. From a recording.
  4. 🕺 **Wiggle:** the Twist: hips and knees swinging from side to side, down low and back up, with the arms
     swinging against them. From a recording, played twice. (Until 1.12.0 both arms waved overhead.)
- **The arms:** the gun is put away, and the same arms that held it do the dancing, with the fingers loosely open. In a recorded dance (`clip` in `Moves`) every joint is
  as recorded, the head too. The robot gives each arm its own moves (`armsUp`, `armsOut`, `elbows`), from hanging relaxed a little out from the body (`ARM_REST` in
  `people.ts`). Everything goes back just as it was afterward.
- **The eyes:** each dance says how hard the googly eyes are shaken (`wobble` in `Moves`, 0 to 1,
  where walking is 0.6): a little bounce on the Happy bounce's landings and the Spin's twirl, a
  touch in the Wiggle, and none in the Robot, so they settle and stay put.
- **Feet on the ground:** a recorded dance's feet are on the ground, or as far off it as the dancer jumped, and it stays within about a
  quarter of a unit of where you stand. The Robot dips just enough that its feet stay down. A dance sets every turn of the body, so nothing is left over from a
  walk, sprint, slide or the groove.
- **Picking one:** open the dance wheel (B, the 💃 button, or d-pad ↑) and pick with 1–4, a
  tap, a click, or the d-pad (↑ → ↓ ←). It shows the four dances with their key, and closes by
  itself after 4 s (`WHEEL_LASTS` in `client.ts`) or on any other key. See "Controls".
- **When:** during the fight and on the end-of-round screen, standing in it: not while floating
  down, being washed along by the tsunami, knocked out, or as a ghost. The winner (and anyone
  else still standing) can dance at the end. The award cards don't get in the way.
- **While dancing:** the gun is put away and you can't shoot; pulling the trigger says "No
  shooting while dancing! Move to stop. 💃". The dance loops until you move (pushing the stick
  past 0.2, `DANCE_STOP_MOVE`), jump, get hit by anything that hurts, are slimed, or are washed
  away. Picking another dance switches to it. Looking around doesn't stop it.
- **Everyone sees it:** others see your body dance, with a burst of colorful music notes (♪ ♫)
  over your head as it starts and another note every 0.5 s while you dance (`NOTE_EVERY`), and
  hear a bouncy little tune if they're within 40 units (`DANCE_EARSHOT`).
- **Camera:** in 1st person, dancing swings the camera round behind you (as in 3rd person) so you
  can see yourself, and back to your eyes when you stop.
- **The disco storm** still makes people out in it bob along (see "The disco storm"); that's
  separate, and a dance emote takes over from it while you do one.
- **When a dance stops** (for any reason), or changes to another, the whole body comes round to the next move in about a quarter of a second (`DANCE_BLEND`), the head too,
  even half way through a spin. After that it's exactly as if it had never danced. Tests in `dances.test.ts` check both.
- **The winner celebrates:** anyone who's won and stands still for half a second on the end-of-round screen (`CHEER_AFTER`) puts their weapon away and flings both arms up, struts with their
  hands on their hips, and does it again, until they move, shoot or dance. It's only for show: nobody picks it, it isn't sent to anyone, and dancing takes over from it.

### Pickups

- **Kinds:** SMG, shotgun, sniper, RPG, bubble gun (on a pink ring; 20 a map, `BUBBLE_GUN_COUNT`, where there are about 28 shotguns), health (+40), shield (+25) and armor (+25), and ammo boxes with
  limited ammo (see "Ammo and reloading"). Ghosts drop gifts
  (a surprise that always opens: +20 health, shield or armor, or a sugar rush; see "Ghosts").
  And disguises (see "Disguises").
- **Grabbing:** walk within 1.7 units. Picking up a new weapon switches to it.
- **Leaving them:** you can't pick up health, shield or armor you're already full of, an ammo box
  with no gun, or, with endless ammo, a weapon you already have. A ghost's gift is the exception: it always opens.
- **Coming back:** a pickup returns to its spot 30 s after someone takes it.

### Loot boxes

There are 12 on every map: chunky teal toy crates with googly eyes and a coral lid that won't sit still, with a
minty light leaking out from under it, a glowing ring on the ground, a soft beam of light overhead and a soft
hum. The rules and numbers are in `loot.ts`.

- **Opening one:** stand within 2.4 units (`LOOT_OPEN_REACH`) and hold Use for 1 s (`LOOT_OPEN_SECONDS`). A ring fills while
  you hold, the box shakes harder and its hum climbs. Everyone near sees it shake. You can shuffle about while you hold, as long as
  you stay close.
- **What pops out:** it bursts open and throws out 3 different things (`lootInside`), all round it, for anyone to grab after
  0.6 s (`LOOT_WAIT`): an SMG, shotgun, sniper, RPG, bubble gun, health, shield or armor, picked by `LOOT_WEIGHTS`. They last 60 s, like
  anything else dropped.
- **With limited ammo** one of the 3 is always a big ammo box: a wide red tray of six shells that gives every gun you carry
  twice what an ordinary ammo box does (`LOOT_AMMO`). Like those, you need a gun to take it.
- **Stopping:** letting go, walking away, being hit or shooting stops the opening, and so do dancing and being washed away. It starts again from
  nothing, and you have to let go of Use first. The zone's damage isn't a hit.
- **Two people** can hold Use on the same box. Whoever finishes first opens it.
- **Once a game:** an opened box is gone for good.
- You can walk through them, like pickups, and nothing hurts or moves them. They don't show on the little map.

### The Use button

Hold it next to something to use it: G on a keyboard, □ on a controller, and a button on touch screens that only
shows when there's something to use, named for what it does ("Open", "Drive", "Hop in", "Take over" or "Get out"). It opens loot boxes and gets you in and out of vehicles, and
it's built for more.

- **The prompt**, under the crosshair, says which button for what you're playing with ("Hold G to open", "Hold □ to open" or "Hold the
  Open button") beside the ring. It isn't there while you're in a vehicle, where the help in the corner says how to get out, unless there's a wheel to take. On a phone held upright it sits over the crosshair.
- **□ reloads** when you aren't next to something you can use. Next to a box it only opens it. For a passenger in a vehicle a tap reloads, and holding it for 0.5 s (`HOP_OFF_SECONDS`) gets you out.
- **Ghosts** can't use things: G and □ drop their gifts.
- **Holding it early** is fine: it starts once you're close enough. After it's done, or stopped, let go before the next one.

### Vehicles

Six kinds of vehicle stand about, 16 in all on every map, for anyone to hop into and drive (`vehicles.ts`). A yellow arrow bounces over each
empty one, so they don't get mistaken for the parked cars, and they're little yellow cars on the minimap.

| | Go-kart 🏎️ | Golf cart ⛳ | Car 🚗 | Tricycle 🚲 | Bathtub 🛁 | Shopping cart 🛒 |
|---|---|---|---|---|---|---|
| What it's like | the quickest on the flat | bounces off everything | sturdy and heavy | slow, squeaky, and it weaves about by itself, but it turns tightly | slides round corners sideways, and leaves a trail of bubbles | rattles, nothing special on the flat, and up to twice as fast down a hill |
| Where | everywhere | everywhere | City and Suburbs | everywhere | everywhere | everywhere |
| Top speed (walking is 9, sprinting 13.5) | 22 | 15.5 | 19.5 | 12 | 17 | 14.5, and 29 downhill |
| Backing up | 8 | 7 | 8 | 5 | 6 | 6 |
| Health | 90 | 120 | 200 | 60 | 150 | 80 |
| Seats | 1 | 2 | 2 | 1 | 2 | 2 |

- **What makes them different** is in `VEHICLES`: `grip` (how well the tires hold), `wobble` (how much it weaves) and `downhill` (the fastest it goes down a hill, in shares of its top speed),
  besides the numbers above. The weaving is worked out from where it is, so your browser and the server agree on it.

- **Getting in:** hold Use for 0.25 s (`ENTER_SECONDS`) within 2.9 units (`ENTER_REACH`) of one with nobody driving that's hardly rolling (`ENTER_SPEED`). You can as
  soon as you've landed from the pigeon ride. Getting in ends a disguise, a dance, a reload and a slide.
- **Getting out:** hold Use again, at any speed. You hop out on your own side, or whichever side has room, never inside anything solid, and it rolls to a stop without you.
- **Driving:** left and right steer. Up goes, and down brakes and then backs up. It only turns while it's rolling, more gently at top speed, so it's easy to hold straight. A stick is at full gas
  from about half way (`GAS_FULL`), so steering with a thumb never slows you down. There's no fuel.
- **While you drive** you can't shoot, swing, reload, change weapon, dance, hide, pick things up or help a teammate up. Jump honks. Your sprint bar fills up.
- **Passengers:** the golf cart, car, bathtub and shopping cart hold two. With someone driving and a free seat, slowed right down, Use says "Hop in".
  - **Who:** anyone can ride with anyone, but with teams only teammates can share one.
  - **What they do:** look where they like, shoot, reload, swap weapons and swing the mallet, and honk too. Not sprint, slide, dance, hide, pick things up or help a teammate up.
  - **A truce:** two people in the same vehicle can't hurt each other, whoever they are, until one gets out. Otherwise a mallet or a shotgun would always hit the driver too.
  - **If the driver goes** (gets out, is knocked out or leaves), it rolls to a stop, and the passenger can hold Use to take the wheel. Holding it again gets them out.
  - **Their view** can be 1st or 3rd person. In 3rd it sits further back and up than on foot (`SEAT_BACK`, `SEAT_UP`), to see over the vehicle. It turns with the vehicle, but not while they're firing or aiming.
- **The camera** sits behind it in 3rd person, whichever view you have picked, and swings round behind you as you turn. Look about with the mouse, a drag or the right stick, and it swings back after 1.2 s
  (`CHASE_WAIT`). It widens a bit at speed. A purple bar under your health shows how much the vehicle has left.
- **Driving into someone** at 6 or more (`RAM_SPEED`) launches them up and away with a silly boing, for 10 to 30 health, the most from 19 up (`RAM_DAMAGE`, `RAM_FULL`). Shield and
  armor soak it like a shot. A knockout counts for the driver, even one who hopped out up to 3 s ago (`RAM_CREDIT`). The same vehicle can't launch the same person again for 2 s (`RAM_AGAIN`), nor you just after you get out. Any slower only pushes them. Teammates are only ever pushed.
- **On foot** you walk round one. You can jump over the small ones, but not a golf cart.
- **Its health:** shots, the mallet, fire, rockets and hard crashes wear it down. A crash over 9 (`CRASH_SPEED`) takes 1.5 for each unit a second over, and a gentler knock nothing. Under half, it
  trails smoke. At 0 it breaks down for good in a puff of smoke ("Pfffft!"), and everyone in it hops out unhurt.
- **Being shot in one:** the bodywork stops shots low down, and whoever's in it sticks out over it and can be shot as usual. Your team's shots do nothing to a vehicle a teammate's in.
- **The world:** they climb hills (slower up, faster down), slide along or bounce off walls, trees and each other (the heavier one gives way less), and stop dead at the water's edge and the map's edge without a scratch. Nobody can get one into the sea.
- **Stuck or tipped over:** with the gas held and getting nowhere for 2.5 s (`STUCK_SECONDS`), one hops to the nearest clear spot, facing a way it can go. On its side, it springs back up after 1.3 s (`TIP_SECONDS`).

What the rest of the game does to them:

| What | To a vehicle |
|---|---|
| The zone | Nothing. Everyone in it is hurt outside it as usual, so it's no place to hide. |
| Bounce pads and mushroom caps | Throw it about 10 up and on the way it was going. It lands on its wheels without a scratch. |
| Bubbles | Lift the driver right out of the seat (or the passenger, if there's nobody else to lift), and it rolls on without them. An empty one just pops the bubble. |
| Rockets, cannonballs and the kraken's slams | Hurt it, shove it away, and tip it over if they're within 2 (`TIP_BLAST`). |
| Chicken eggs | Hurt it, but don't shove it. |
| Alien lasers | Hurt it. |
| The tsunami | Washes it along spinning, everyone in it and all, and sets it down on its side when the water lets go. It hurts nobody. |
| The sasquatch's swipe, the giant pigeon's gust, a mallet | Whatever would knock someone in it back shoves it instead, 0.45 as hard (`DRIVER_SHOVE`). |
| Driving into the sasquatch | It doesn't budge: you bounce off. |
| Driving into zoo animals, gnomes, aliens and chickens | Animals run off, gnomes pop, aliens are hurt, and chickens scatter. |
| Low gravity | It flies further off bumps and pads. |
| The magic mushrooms and disco | You can't eat a small mushroom from a vehicle. The disco heals everyone in it as usual. |

### The zone

The safe circle starts 305 units out from the middle, enough to cover every corner. It
shrinks in stages, and its center slides toward a random end point up to 74 units from the
middle, so each circle fits inside the last. Each stage takes about 1.5 times as long as it
used to, so the zone is gone after 315 s instead of 210 s.

| Play time | What happens | Damage outside |
|---|---|---|
| 0–60 s | Waits | 0.75 a second |
| 60–105 s | Shrinks to 158 | 0.75 a second |
| 105–143 s | Waits | 1.5 a second |
| 143–180 s | Shrinks to 84 | 1.5 a second |
| 180–210 s | Waits | 2.5 a second |
| 210–248 s | Shrinks to 34 | 2.5 a second |
| 248–270 s | Waits | 5 a second |
| 270–315 s | Shrinks to nothing | 5 a second |
| After 315 s | Gone | 6.25 a second |

### The UFOs

A surprise alien invasion in about **1 game in 3** (`UFO_CHANCE`). Whether it comes, when, and
how many UFOs it brings are picked at random when the map is built (`ufoMoment` and `ufoCount`
in `invasion.ts`).

- **How many:** 1 UFO (50%), 2 (35%) or 3 (15%) (`UFO_COUNTS`). They all arrive at the same
  moment, and each one is on its own from then on.
- **When:** at a random moment between 30 s and 180 s into the fight (`UFO_WINDOW`), so never
  in the first 30 s, and never once the zone is small (its edge is still at least 84 units out by then).
  An invasion comes at most once a game.
- **Heads-up:** everyone hears a spooky wobbling whistle and sees "👽 UFO incoming!" (or
  "👽 3 UFOs incoming!"), and the minimap shows a pulsing green saucer for each UFO. While
  they're here, a green label under the zone timer says how many aliens are left in all, and
  anyone an alien knocks out shows in the feed as "👽 An alien got …".
- **Arriving:** each is a giant saucer, 18 units across with spinning colored lights round its
  rim. It flies in over 5 s from its own direction to hover 45 units up over a random open spot
  inside the next safe circle. Each UFO's spot is at least 40 units from the others
  (`UFO_APART`), so they cover different parts of the map. If the circle is too crowded for
  that, it takes the furthest spot it found, and it may be nudged a few units off a building.
- **Beaming down:** a glowing green beam comes on under each UFO, and one alien floats down
  each beam every 0.6 s. One UFO brings 4 aliens with 1–2 people still in, 5 with 3–5, and 6
  with 6 or more (`alienCount`). Each UFO after the first adds 60% of that, shared evenly
  between them, and there are never more than 12 in all (`alienGroups`, `ALIEN_CAP`):

  | People still in | 1 UFO | 2 UFOs | 3 UFOs |
  |---|---|---|---|
  | 1–2 | 4 | 3 + 3 | 3 + 3 + 3 |
  | 3–5 | 5 | 4 + 4 | 4 + 4 + 3 |
  | 6 or more | 6 | 5 + 5 | 4 + 4 + 4 |

- **Leaving:** each UFO leaves on its own, once all its own aliens are knocked out, or 60 s
  after it started beaming (`UFO_STAYS`). Its beam comes back on and any of its aliens left
  float up into it. Then it flies away over 5 s, with a rising whoosh.

**The aliens** are little green aliens with big heads, large black eyes, and a laser gun.

- **Moving:** each chases the nearest person who has landed, bots included, at 65% of walking
  speed (`ALIEN_SPEED`), so you can always outrun them. They take no sides. Within 9 units they
  circle instead of coming closer. They step around things and hop over low things like bots do.
- **Shooting:** at whoever they're chasing, if that person is within 50 units (`ALIEN_SIGHT`)
  and not behind a wall. They wait 0.8–1.4 s after first seeing someone, then fire every
  1–1.6 s. They aim a little ahead of anyone running (`ALIEN_LEAD`), and their aim wobbles by
  up to 0.05 radians.
- **Lasers:** glowing green bolts that do 10 damage each (`LASER_DAMAGE`, a little more than
  an SMG bullet), fly at 26 units a second (`LASER_SPEED`, slow enough to sidestep) for up to
  2.2 s, and stop at walls, trees and the ground. They don't hurt other aliens.
- **Health:** 60 (`ALIEN_HP`), with no shield or armor, shown in a small bar over each head.
  That's 8 SMG bullets, one close shotgun blast, one sniper shot, or one rocket. Every weapon
  hurts them, and so does the zone.
- **Knocked out:** they pop in a cartoon puff of green smoke and leave a pickup that lasts
  60 s: health (30%), shield (30%), armor (20%), or a random weapon: shotgun, sniper, RPG or bubble gun (20%).
- **Their size to shots:** the same cylinder as people, but 1.5 tall instead of 1.8.

### The sasquatch

A surprise monster in about **1 Forest game in 2** (`SQUATCH_CHANCE`). Other maps never have
one. Whether it comes and when are picked at random when the map is built (`squatchMoment` in
`sasquatch.ts`). It can't be knocked out, so the only answer is to run.

- **When:** at a random moment between 30 s and 200 s into the fight (`SQUATCH_WINDOW`).
- **Where:** it steps out of the trees at an open spot inside the safe zone, as far from
  everyone as it can find, and at least 40 units away if there's room (`SQUATCH_AWAY`).
- **Heads-up:** everyone hears a deep roar and sees "🦶 Something big is in the woods…". It
  stands and roars for 1.5 s (`SQUATCH_ROAR`), arms up, before it starts hunting. While it's out,
  a brown "🦶 Sasquatch!" label shows under the zone timer, and the minimap shows it the whole
  time as a brown footprint with a pulsing ring, so you can keep away from it.
- **Looks:** a big, brown, hairy cartoon, about 3.9 tall (`SQUATCH_HEIGHT`, more than twice a
  person's 1.8): broad shoulders with a hump of fur, a barrel chest, long thick arms down to its
  knees, big hands and big flat feet, shaggy tufts, and googly eyes like everyone else. It runs
  with a heavy, rolling lumber.
- **Hunting:** it chases the nearest person still in who has landed, bots included, and finds
  its way round trees, rocks and cabins with the same `findWay` as bots and aliens. It walks at
  0.85 of a person's speed (`SQUATCH_SPEED`), so you can get away if you run and don't get
  cornered.
- **Mauling:** anyone within 2.7 units of its middle (`SQUATCH_REACH`) gets a big overhead swipe
  for 45 damage (`SQUATCH_DAMAGE`); shield and armor take it as usual. Then it waits 1.5 s
  before it can swipe again (`SQUATCH_SWIPE_EVERY`), so one catch isn't instant death; standing
  still next to it, three swipes knock out someone with full health and nothing else. Each
  swipe knocks you back about 2.8 units, away from it and a little up (`SQUATCH_SHOVE`,
  `SQUATCH_SHOVE_UP`, `SQUATCH_SHOVE_FADE`), with a whoosh and a heavy thump.
- **Can't be hurt:** bullets, shotgun pellets, sniper shots and rockets stop on it (so it shields
  anyone behind it) and do nothing, and flames don't bother it. Each hit makes it flinch and
  puffs a little tuft of fur, a dull thud plays, and "No effect!" pops up by your crosshair.
  It's a cylinder 1.1 wide (`SQUATCH_RADIUS`) and 3.9 tall to shots, checked back in time like
  people. The zone never hurts it.
- **Losing interest:** if it chases someone for 12 s without landing a swipe
  (`SQUATCH_BORED_AFTER`), it gives up on them for 10 s (`SQUATCH_BORED_FOR`) and goes after
  the next nearest person, or ambles about inside the zone. Every swipe that lands resets that
  clock.
- **Staying in the action:** it won't chase anyone more than 8 units outside the safe circle
  (`SQUATCH_ZONE_SLACK`), and if it ends up that far out itself it heads back to the middle of
  the next circle.
- **Knockouts:** someone it knocks out shows in the feed as "🦶 The sasquatch got …", and their
  screen says "Knocked out by the sasquatch 🦶!". Nobody gets a knockout for it.
- **Aliens:** if UFOs come in the same game, however many, the aliens and the sasquatch ignore
  each other. Aliens only chase and shoot people, their lasers fly straight through the
  sasquatch, and it only swipes people.

### The giant pigeon

A surprise visitor in about **1 City game in 3** (`PIGEON_CHANCE`). Other maps never have one.
Whether it comes and when are picked at random when the map is built (`pigeonMoment` in
`pigeon.ts`). It never hurts anyone: it just gets in the way, and it's worth scaring off.

- **When:** at a random moment between 30 s and 200 s into the fight (`PIGEON_WINDOW`).
- **Where:** it lands on the edge of a building's roof, 6 to 32 tall (`PIGEON_ROOFS`), inside
  the next safe circle (or the building nearest it, if the circle is too small for one). It
  prefers a building within 70 units of someone still in (`PIGEON_NEAR`). It sits on the edge
  that faces the middle of the next circle and has open ground below, facing out over the
  street (`perchFor`).
- **Heads-up:** everyone hears big wingbeats and a loud coo, and sees "🐦 A giant pigeon is
  landing on a roof!". It swoops down over 4 s (`PIGEON_ARRIVE`) from 120 units behind its
  roof and 50 up (`PIGEON_FLY_FROM`, `PIGEON_FLY_UP`). While it's here, a gray "🐦 Giant
  pigeon! 100%" label under the zone timer shows how much more it takes to scare it off (it
  counts down as it's shot),
  and the minimap shows it the whole time as a gray bird with a pulsing white ring.
- **Looks:** a cartoon pigeon 9 tall (`PIGEON_HEIGHT`, as tall as a small building): plump and
  gray-blue, a shiny green and purple neck, black bars on its wings, pink feet and big googly
  eyes. While it sits it puffs its chest and bobs its head as it coos.
- **Cooing:** loud, and heard up to 110 units away, about every 2.6 s (see "Sounds").
- **Flapping:** every 4–7 s (`PIGEON_FLAP_EVERY`) it lifts its wings for 0.6 s
  (`PIGEON_FLAP_WARN`, so you can see it coming), then beats them down with a whump. The gust
  blows everyone within 32 units of its middle (`PIGEON_GUST_REACH`, counting height) who isn't
  behind a wall from it, away from it across the ground. Right next to it you're thrown about
  12 units (`PIGEON_GUST`, fading like the sasquatch's knock back), less further out (about 4–6
  from the street 15–20 away), and nothing past 32. A push that big is taken in short steps
  (`SHOVE_STEP`), so it can't carry you through a wall. It never does damage, but it can blow
  you off its roof (no fall damage) or well across the zone's edge. Anyone it blows sees "💨 Whoosh! Blown by the pigeon!".
- **Scaring it off:** shots, shotgun pellets, rockets (their blast counts from the nearest bit
  of it) and flames all scare it. It takes 400 (`PIGEON_HP`): about 5 s of SMG fire alone, or 5
  sniper shots, much less with friends. Each hit ruffles its feathers, puffs a few loose ones
  out, pops your damage number up, and plays your usual hit sound. It's a cylinder 3.2 wide
  (`PIGEON_RADIUS`) and 9 tall to shots, checked back in time like people, and it stops shots
  like a wall, so it shields anyone behind it.
- **Panicking:** once it's scared enough it squawks, bursts into a cloud of feathers, and flaps
  off forward and up over 4 s (`PIGEON_LEAVE`). Everyone sees "🐦 The pigeon panicked and
  dropped its loot!". A pile of 6 pickups (`PIGEON_LOOT`) lands on the ground just below the
  edge it sat on: health, shield, armor or a weapon, picked at random (`PIGEON_LOOT_KINDS`:
  health 3, shield 3, armor 2, and shotgun, sniper and RPG 1 each, and bubble gun 0.7, out of 11.7). They last 60 s like other drops.
  Nobody gets a knockout for it.
- **Leaving by itself:** if nobody scares it off, it flies away 60 s after landing
  (`PIGEON_STAYS`), with a few calm wingbeats and "🐦 The pigeon flew away", and drops nothing.
- **Flying:** while it swoops in it can be shot and scared like it's sitting; once it's
  leaving, shots pass through it.
- **Others:** if UFOs come in the same game, the aliens ignore it and their lasers fly through it.

### The pirate ship

A surprise visitor in about **1 Island game in 3** (`PIRATE_CHANCE`). Other maps never have one.
Whether it comes and when are picked at random when the map is built (`pirateMoment` in
`pirates.ts`).

- **When:** at a random moment between 30 s and 120 s into the fight (`PIRATE_WINDOW`), while
  the beach is still mostly inside the zone.
- **Heads-up:** everyone hears a short sea-shanty sting and sees "🏴‍☠️ Pirate ship ahoy! Watch
  out for cannonballs!". While it's circling, a dark "🏴‍☠️ Pirates!" label shows under the zone
  timer, and the minimap shows it as a little brown boat with a black flag and a pulsing white
  ring (pulled in to the map's edge, since it's out past it).
- **Sailing:** it sails in from 340 out (`SHIP_FAR`) over 8 s (`SHIP_ARRIVE`), circles the
  island 235 from the middle (`SHIP_ORBIT`; the shore is at 200), going round at 0.05 radians a
  second (`SHIP_TURN`, about 12 units a second, half way round in its minute), for 60 s
  (`SHIP_STAYS`), then rings its bell ("🏴‍☠️ The pirate ship is sailing away") and sails back out
  over 8 s (`SHIP_LEAVE`). It's always out at sea: nobody can reach it, and shots don't touch it.
- **Looks:** a cartoon pirate ship about 22 long, rocking on the waves: a round wooden hull with
  a gold stripe, a cabin at the back with glowing windows, two masts with billowing cream sails,
  three cannons a side, and a black flag with a white skull and crossbones that flaps at the top.
- **Cannons:** while it circles, it fires a broadside every 1.5–2.5 s (`CANNON_EVERY`): 3 to 5
  cannonballs at once (`CANNON_VOLLEY`), each with a puff of smoke from the side facing where it's
  going, so about 100 come down in the minute it stays. They can land anywhere on the island, not
  just the shore. The first of each broadside goes at someone within 20 of the treasure chest
  (`CHEST_GUARD`), if anyone is. Otherwise each one goes at someone, wherever they are, 6 times in
  10 (`CANNON_AIMED`), landing up to 4 from where they stood (`CANNON_MISS`), and the rest land at
  random open spots spread evenly over the whole island. With nobody to aim at, they all land at
  random. Nowhere is safe while it's here.
- **Cannonballs:** each one flies for 2.6 s (`CANNON_FLIGHT`) in a high arc (`CANNON_ARC`, 22
  above a straight line, plus `CANNON_LOFT`, 0.2 for every unit it travels, so shots across the
  island go about 110 up), and a red ring with a cross shows where it will land the whole time,
  filling in from the middle out and pulsing faster as it comes down. The fill gets to the ring as the
  ball lands. The ring is the blast's true size, measured along the flat, and all of it follows the
  ground, up hills and down gullies. Landing on a roof or another raised thing, it's flat. It lands with a whistle, a blast like a small
  rocket's and a spray of water and sand. The blast reaches 5 (`CANNON_BLAST`), doing 40
  (`CANNON_DAMAGE`) right underneath and 40% of that at the edge, taken by shield and armor first
  like any hit, and not through walls. Step out of the marker in time and it can't hurt you. A
  knockout shows as "Knocked out by a cannonball 🏴‍☠️" and "🏴‍☠️ A cannonball got …", and nobody
  gets a knockout for it.
- **Treasure:** when it reaches its circle, it leaves a treasure chest on the sand, 172 from
  the middle (`CHEST_RING`), on the side of the island nearest where the zone is heading, just
  off where the ship arrives. Everyone sees "💰 The pirates left a treasure chest on the beach!".
  It's a wooden chest with gold bands and coins peeking out, with a tall gold beam above it and
  gold sparkles, and a gold box on the minimap. Walk into it to open it: you get a sniper or RPG
  (`CHEST_WEAPONS`; one you haven't got, if there is one, and you switch to it) and
  armor topped up to 50 (`CHEST_ARMOR`). You hear a sparkly chime and see "💰 Treasure! You got
  the Sniper and armor!"; everyone else sees "💰 Lobster grabbed the treasure!". It stays until
  someone opens it, even after the ship has gone. The cannons aim at anyone near it, so grabbing
  it while the ship is there is risky.
- **Never decides the game:** it never counts as standing, and leaving doesn't end anything. A
  cannonball can knock someone out, like the zone can.
- **Others:** if UFOs come in the same game, their aliens ignore the ship and the cannonballs
  don't hurt them.

### The tsunami

A surprise in about **1 Island game in 3** (`TSUNAMI_CHANCE`). Other maps never have one. Whether
it comes and when are picked at random when the map is built (`tsunamiMoment` in `tsunami.ts`),
and so is the side it comes from, anywhere round the island (`tsunamiSide`).

- **When:** at a random moment between 30 s and 150 s into the fight (`TSUNAMI_WINDOW`). It can
  come in the same game as the pirate ship; the ship just rides it out.
- **Heads-up:** a cartoon siren wails up and down three times over a wash of surf, everyone sees
  "🌊 Tsunami warning! Get to high ground!", and a big wave rises out of the sea on the horizon,
  340 out (`TSUNAMI_FAR`). While it's coming in and rolling over the land, a blue "🌊 Tsunami!"
  label shows under the zone timer, and the minimap shows its front as a thick blue line with a
  pulsing white edge, the flood shaded behind it (pulled in to the map's edge while it's out at
  sea).
- **The wave:** its front is a straight line right across the island. It comes in steadily over
  the sea and reaches the shore 10 s after the siren (`TSUNAMI_WARNING`, so 14 a second), with a
  deep roaring whoosh. Then it sweeps right across the whole island at the same speed, slowing
  to a stop over its last 40 (`TSUNAMI_SLOW`) on the far beach, 20 in from the far shore
  (`TSUNAMI_STOP`, so 180 past the middle, `TSUNAMI_END`). Crossing the land takes about 30 s
  (`TSUNAMI_LAND`). Nowhere low down is safe: it's faster than you can run (walking is 9 a
  second), so the warning is the time to get to high ground. Then the water drains away over 4 s
  (`TSUNAMI_DRAIN`). (Before, it stopped 75 past the shore, 125 from the middle.)
- **Washed away:** anyone whose feet are lower than 2 (`TSUNAMI_DEPTH`) when the front reaches
  them is caught, with a big bubbly sploosh and "🌊 Whoa! Washed away by the wave!". The wave
  carries them along just ahead of its front (`TSUNAMI_RIDE`, 0.8): they can't walk or jump, but
  they can still look about and shoot. Their view bobs, and others see them sway. Snagged on a
  hut, a rock or a tree trunk and left more than 3 behind the front (`TSUNAMI_LOSE`), the wave lets
  them go. When it stops, everyone it's still carrying is dumped where it stopped: thrown up a
  little (`TSUNAMI_POP`, 5 a second) and tumbling for 1.2 s (`TSUNAMI_TUMBLE`), unable to walk or
  jump while their view rolls about. A bounce pad throwing you up also gets you out of it. Carried
  all the way, you end up on the far beach, which may be outside the zone.
- **No damage:** it never hurts anyone, knocks anyone out or ends the game. It's chaos, not a
  kill. Its flood behind the front is shallow: stepping into it after the front has passed is safe.
- **Staying dry:** high ground is the way to stay dry. Anything with your feet 2 or more up
  keeps you dry: the hills (anywhere the ground is 2 or more up), big rocks, hut roofs and the
  lighthouse. Crates (1.5) and small rocks aren't high enough. Anyone or anything the wave
  carries up a hill (people, drops and the chest) is let go once the ground there is 2 up: the
  water can't climb any higher.
- **Loose things:** drops lying on the ground (what knocked-out people leave, and anything else
  dropped) get washed along too, and pop up and fall back down when it lets go. So does the
  pirates' treasure chest, if it's still on the beach: it ends up at the nearest open spot to
  where it stopped. The map's own pickups stay where they are.
- **Others:** aliens (UFOs can come on any map) aren't washed along: it only moves people, drops
  and the chest.

### The kraken

A surprise in about **1 Island game in 3** (`KRAKEN_CHANCE`). Other maps never have one. Whether
it comes and when are picked at random when the map is built (`krakenMoment` in `kraken.ts`),
and so are where its tentacles come up (`wake`).

- **When:** at a random moment between 30 s and 120 s into the fight (`KRAKEN_WINDOW`), while the
  beach is still mostly inside the zone. It stays awake for 60 s (`KRAKEN_LASTS`). It can come in
  the same game as the pirate ship or the tsunami.
- **Heads-up:** everyone hears a deep, bubbly groan from under the sea and sees "🐙 The kraken is
  awake! Watch out for tentacles!". While it's awake, a purple "🐙 Kraken! 0:45"
  label counts down under the zone timer, and the minimap shows each tentacle that's up as a
  purple blob with a pulsing ring on the shore, and a little red circle where one is about to
  slam.
- **Tentacles:** 4 of them (`KRAKEN_ARMS`), spread round the island a little unevenly, each
  coming up 203 from the middle (`KRAKEN_OUT`), just off the shore (the shore is at 200). They
  burst up out of the water one after another, 0.7 s apart (`KRAKEN_STAGGER`), each taking 1.2 s
  to rise (`KRAKEN_RISE`), with a gush of water.
- **Looks:** big cartoon tentacles, purple with pink suckers down their inside, about 40 tall
  (`KRAKEN_HEIGHT`), with a ring of white foam round them where they come out of the water. They
  sway about, curling in over the beach, and arch high over the island when they slam. No gore: it's all wobbly and rubbery.
- **Slams:** each tentacle sways for 1.5–3.5 s (`KRAKEN_EVERY`), then picks where to slam: on
  someone low down within 180 of where it comes up (`KRAKEN_REACH`), so nearly the whole island, up to 1 off (`KRAKEN_MISS`),
  or, with nobody in reach, a random spot within reach, toward the middle and never up a hill. It arches over any hill on the way (`slamArc`). It rears
  back for 1.4 s (`KRAKEN_WARN`), shaking harder and harder, while a red ring with a cross marks
  its shadow on the sand, filling in and pulsing faster. Then it slaps down onto the sand with a
  wet, rubbery splat, a thud and a spray of water and sand, and lies there 1.2 s
  (`KRAKEN_DOWN`) before lifting back up. Walking is 9 a second, so there's plenty of time to step
  out of the shadow.
- **Getting slammed:** anyone within 3 of where it lands (`KRAKEN_SLAM_RADIUS`) with their feet
  lower than 2.5 (`KRAKEN_SLAM_HIGH`) takes 30 (`KRAKEN_DAMAGE`), shield and armor first like any
  hit, and is knocked back away from it (`KRAKEN_SHOVE`, 16 a second, dying away like the
  sasquatch's, and 6 a second up, `KRAKEN_SHOVE_UP`). They see "🐙 Splat! Slammed by a
  tentacle!". A knockout shows as "Knocked out by the kraken 🐙" and "🐙 The kraken got …", and
  nobody gets a knockout for it. Standing on a big rock keeps you out of its way.
- **Fighting back:** shots, rockets and flames stop on a tentacle while it's up out of the
  water, including its tip while it lies on the sand. Each one takes 150 (`KRAKEN_HP`, about 2 s
  of SMG, or two sniper shots or rockets) before it pulls back under the water with a slurp and a
  bloop, canceling a slam it was about to make. It stays under for 12 s (`KRAKEN_HIDE`) after it
  has sunk (1 s, `KRAKEN_SINK`), then comes up again, whole. Hits show as damage numbers and
  hit markers, like shooting the pigeon.
- **Reach:** a slam never lands more than 180 from where its tentacle comes up, so only the very middle of the island (within about 20 of the center) is out of reach.
- **Going back to sleep:** after its 60 s every tentacle sinks back under, everyone hears a
  sleepy blub-blub-bloop and sees "🐙 The kraken went back to sleep", and it doesn't come back.
- **Others:** slams only hurt people. Aliens (UFOs can come on any map) aren't hurt or chased by it.

### The gnome uprising

A surprise in about **1 Suburbs game in 3** (`GNOME_CHANCE`). Other maps never have one. Whether
it comes and when are picked at random when the map is built (`gnomeMoment` in `gnomes.ts`).

- **When:** at a random moment between 30 s and 200 s into the fight (`GNOME_WINDOW`).
- **Who wakes:** 6 to 10 of the lawn gnomes (`GNOME_COUNT`), picked by taking turns: each
  person still in gets the nearest gnome to them that's inside the safe circle and at least 12
  units from everyone (`GNOME_AWAY`), so nobody is popped the moment it starts. If that isn't
  enough, the rest come from anywhere in the circle, nearest its middle (`wakeGnomes`).
- **Heads-up:** everyone hears a chorus of squeaky giggles and a bouncy little march, and sees
  "🍄 The garden gnomes have come alive!". While any are up, a red "🍄 7 gnomes" label shows
  under the zone timer, counting down as they pop, and the minimap shows each one as a little red
  pointy hat.
- **Looks:** a cartoon garden gnome about 0.95 tall (`GNOME_HEIGHT`): a tall red pointy hat, a
  pink face with a button nose, a big white beard, a blue coat with a belt, and brown boots. They
  wiggle and hop off their spots over 1.2 s (`GNOME_WAKE`, `GNOME_HOP`), then waddle, rocking
  side to side. The ornament they came from is gone from its lawn for the rest of the game.
- **Waddling:** each goes after the nearest person who has landed, within 80 units
  (`GNOME_SIGHT`); anyone further off, it stands and waits. They walk at half a person's speed
  (`GNOME_SPEED`), so you can always walk away, and find their way round houses and hop fences
  with the same `findWay` as bots. They don't pile up on top of each other (`spreadOut`).
- **Boop:** a gnome whose middle gets within 1.2 units of yours (`GNOME_REACH`) pops in a burst of
  confetti with a squeaky boop, for 15 damage (`GNOME_DAMAGE`; shield and armor take it as usual)
  and a small knock back of about 1.6 units, away from it and a little up (`GNOME_SHOVE`,
  `GNOME_SHOVE_UP`). You see "🎉 Boop! A gnome got you!". The gnome is gone.
- **Shooting them:** anything pops them: bullets, pellets, sniper shots, rockets (and their blast)
  and flames. Each takes 15 (`GNOME_HP`): two SMG hits, or one shotgun blast or sniper shot. To
  shots it's a cylinder 0.55 wide (`GNOME_HIT_RADIUS`, generous because they're small) and 0.95
  tall, checked back in time like people. It pops in confetti with the same boop, your damage
  number and the knockout marker show, and 4 in 10 times (`GNOME_DROP_CHANCE`) it leaves a small
  pickup where it stood: health, shield or armor (`GNOME_DROP_KINDS`: 3, 3 and 2 out of 8). It
  lasts 60 s like other drops. Popping a gnome isn't a knockout.
- **Freezing:** 45 s after they wake (`GNOME_LASTS`), the rest give up and freeze back into lawn
  ornaments where they stand, with a stony clunk and "🍄 The gnomes froze back into lawn
  ornaments". Frozen gnomes stay there for the rest of the game, just for show: they don't move,
  pop on anyone, or stop shots.
- **Knockouts:** someone a gnome knocks out shows in the feed as "🍄 A garden gnome got …", and
  their screen says "Knocked out by a garden gnome 🍄!". Nobody gets a knockout for it. It never
  ends the game by itself.
- **Others:** the zone doesn't hurt gnomes, and aliens and gnomes ignore each other.

### The chicken rain

A surprise in about **1 game in 4** (`CHICKEN_CHANCE`), on any map. Whether it comes and when are
picked at random when the map is built (`chickenMoment` in `chickens.ts`), after all the other
surprises, so adding it didn't change their rolls.

- **When:** at a random moment between 40 s and 220 s into the fight (`CHICKEN_WINDOW`). It rains
  chickens for 20 s (`CHICKEN_RAIN`), and the last of them vanish 45 s after it started
  (`CHICKEN_LASTS`).
- **Heads-up:** everyone hears a racket of clucking from all over with a flurry of flapping wings,
  and sees "🐔 It's raining chickens! Look out for their eggs!". While it lasts, an orange
  "🐔 Chickens! 0:32" label shows under the zone timer, counting down to when they vanish. The
  chickens are everywhere, so they aren't on the minimap, but their eggs are (see below).
- **Coming down:** one chicken every 0.65 s (`CHICKEN_EVERY`), about 30 in all, at most 32 at once
  (`CHICKEN_MOST`). Each appears 28 up (`CHICKEN_FROM`) and flaps down at 6 a second
  (`CHICKEN_FALL`), wings beating, so it takes about 4.7 s to land. 6 in 10 (`CHICKEN_NEAR_SHARE`)
  come down 5–30 from someone who has landed (`CHICKEN_NEAR`), so everyone sees some; the rest
  land anywhere in the safe circle on the map. They always land inside the safe circle, on open
  ground (`dropChicken`).
- **Looks:** a cartoon chicken about 0.6 tall (`CHICKEN_HEIGHT`): a plump white body with a perky
  tail, a red comb and wattle, a yellow beak, little black eyes and thin yellow legs, with two
  wings that flap. Strutting, its head bobs with each step; standing still, it pecks at the
  ground now and then.
- **Strutting about:** once down, each struts off a different way every 1–3 s at 0.3 of walking
  speed (`CHICKEN_STRUT`), or stands and pecks for a bit (3 times in 10), turning away from walls.
  A chicken landing near you clucks.
- **Bumping one:** walking within 1.1 of a chicken (`CHICKEN_BUMP`) sends it flapping off away
  from you for 0.9 s (`CHICKEN_FLAP`) at 1.1 times walking speed (`CHICKEN_FLEE`) with a little
  hop (`CHICKEN_HOP`), squawking and losing a few feathers. It does nothing to you: no damage, no
  push. A rocket blast or an egg popping nearby startles chickens the same way.
- **Shooting:** chickens can't be hurt. Shots, rockets and flames go straight through them.
- **Eggs:** 35 in 100 chickens (`EGG_CHANCE`) lay one egg, 3–8 s after landing (`EGG_AFTER`),
  where they stand, and never another. At most 8 are wobbling at once (`EGG_MOST`). An egg is a
  grenade: it sits there wobbling for 2.5 s (`EGG_FUSE`), wobbling harder and flashing red as it
  gets close, with a red ring round it on the ground showing how far its pop reaches, and a
  little white egg in a red ring on the minimap. Then it pops with a crack, a small flash and
  a burst of shell and yolk.
- **The pop:** like a weak rocket. Anyone within 3.5 of it (`EGG_BLAST`), and not behind a wall
  from it, takes up to 25 (`EGG_DAMAGE`) right on top of it, down to 10 at the edge (shield and
  armor first, as usual). They see "🥚 Splat! An egg went off!". Eggs only hurt people.
- **Vanishing:** 45 s after it started, the chickens vanish one by one over 3 s
  (`CHICKEN_GOING`), each in a puff of feathers with a last little cluck, and everyone sees
  "🐔 The chickens have flown the coop". Eggs still wobbling pop as usual.
- **Knockouts:** someone an egg knocks out shows in the feed as "🥚 An egg got …", and their
  screen says "Knocked out by an egg 🥚!". Nobody gets a knockout for it. The rain itself never
  ends the game.
- **Others:** the zone and other surprises don't touch chickens or eggs, and low gravity and the
  tsunami don't move them.

### The disco storm

A surprise party in about **1 game in 5** (`DISCO_CHANCE`), on any map. Whether it comes, and
which zone stage it takes over, are picked at random when the map is built (`discoStage` in
`disco.ts`). For that one stage the zone stops hurting and heals instead, so it's worth running
out into.

- **When:** for one whole zone stage: a stage is the wait after the circle stops shrinking, then
  its next shrink. It takes over the 2nd stage (105–180 s) or the 3rd (180–248 s)
  (`DISCO_STAGES`), at random: from when the circle stops shrinking until it next stops. It never
  takes the first stage (the circle covers the whole map until 60 s) or the last (so it never
  holds up the end of the game). It comes at most once a game.
- **What it does:** while it's on, anyone outside the safe circle gains 5 health and 3 shield a
  second (`DISCO_HEAL`, `DISCO_SHIELD`), up to full (100 and 50). Nobody outside is hurt, and
  neither are aliens. Inside the circle nothing changes. It doesn't touch armor.
- **The circle:** it doesn't move or grow, and keeps shrinking on time. When the stage ends, the
  zone goes back to normal and hurts again at that stage's next rate.
- **Heads-up:** everyone hears a funky rising sweep and a bright chord, and sees "🪩 Disco storm!
  The zone heals you. Go dance in it!". While it's on, a rainbow "🪩 Disco! 0:45" label under the
  zone timer counts down how long is left; it turns red for the last 10 s (`DISCO_WARN`). At 10 s
  left everyone hears three falling beeps and sees "🪩 The disco ends in 10 s. Get back in the
  circle!". When it ends there's a record scratch and "🪩 The disco is over. The zone hurts
  again!".
- **Looks:** the zone's wall cycles through the rainbow, and a giant mirror ball, about 12 across,
  hangs 55 up over the middle of the safe circle (`DISCO_BALL_HEIGHT` in `client.ts`), spinning,
  with six rainbow beams of light sweeping round under it. Out in the storm, the screen's edge
  glows a different color on every beat instead of the zone's purple. On the minimap the
  outside of the circle and its edge cycle through the rainbow, and a silver disco ball with a
  pulsing rainbow ring marks the middle of the circle.
- **Dancing:** anyone out in the storm dances: standing, their feet and hips do the Charleston from a recording, a kick forward and a step back every four beats
  (`GROOVE_BEATS`), each person on a step of their own. On the run they dip on every beat. They wave their gun from side to side (120 beats a minute, `DISCO_BPM`). Your own
  gun dances too. Walking and shooting still work as usual.
- **Music:** dance music plays while it's on (see "Sounds"), loudest out in the storm.
- **Kid-friendly and fair:** it never counts as standing and never hurts anyone.

### Low gravity

A surprise in about **1 game in 3** (`LOW_GRAVITY_CHANCE`), on any map. Whether it comes and when
are picked at random when the map is built (`gravityMoment` in `gravity.ts`).

- **When:** at a random moment between 30 s and 200 s into the fight (`LOW_GRAVITY_WINDOW`), for
  30 s (`LOW_GRAVITY_LASTS`). At most once a game.
- **Heads-up:** everyone hears a dreamy, floaty swoop with twinkly bells and sees "🌙 Low gravity!
  Jump!". While it's on, an indigo "🌙 Low gravity 23s" label under the zone timer counts down.
  It has no place, so it isn't on the minimap. When it ends everyone hears a heavy thunk and sees
  "🌍 Gravity is back!".
- **What it does:** gravity drops to a third (`LOW_GRAVITY`), easing down over 1 s and back over
  1 s at the end (`LOW_GRAVITY_EASE`) so nobody lurches.
  - **Jumping:** the same push off the ground goes about 3 times as high (about 4.8 instead of
    1.6) and stays up about 3 times as long (about 2.2 s), so you can hop onto cars, sheds and low
    roofs, and float over fences.
  - **Bounce pads** throw you about twice as high as usual, about 54 up (`LOW_PAD_TOP`).
    The parachute opens near the top as usual, and you glide down for about 8 s.
  - **Rockets** fired while it's on fly 1.5 times as far (`LOW_ROCKET_REACH`), 300 instead of 200,
    before they blow up by themselves.
  - **Drops** from someone knocked out float down slowly and land further out.
  - Walking speed, the parachute's fall speed (7 a second), shots and damage don't change. The
    sasquatch, aliens and cannonballs aren't affected.
- **Never hurts:** landing never hurts, so it ending mid-jump or mid-bounce just brings you down
  faster. It never counts toward winning and doesn't end anything.
- **No rubber-banding:** your own browser predicts your jumps with the same gravity as the server,
  changing at the same moment (see "How it's built").
- **Others:** it can come in the same game as any other surprise.

### The escaped zoo animals

A surprise in about **1 Suburbs or City game in 4** (`ZOO_CHANCE`). Other maps never have it.
Whether it comes and when are picked at random when the map is built (`zooMoment` in `zoo.ts`),
after all the other surprises, so adding it didn't change their rolls. It can come in the same
game as any other surprise.

- **When:** at a random moment between 30 s and 200 s into the fight (`ZOO_WINDOW`). They're on
  the loose for 60 s (`ZOO_LASTS`).
- **Who:** three animals (`ZOO_KINDS`): an ostrich, a kangaroo and a gorilla.
- **Where:** they burst in together at an open spot inside the safe zone, as far from everyone as
  it can find, and at least 30 units away if there's room (`ZOO_AWAY`), then fan out, each its own
  way. They stand there for 1.2 s first (`ZOO_BURST`): the ostrich flaps, the kangaroo looks
  about, and the gorilla stands up and beats its chest.
- **Heads-up:** everyone hears an alarm whoop, an ostrich's deep boom, a gorilla drumming its
  chest and a jungly hoot, and sees "🦍 Zoo animals on the loose! Watch out for bumps!". While
  they're out, a green "🦍 Zoo escape! 0:45" label under the zone timer counts down, and the
  minimap shows each animal the whole time as a round face in its own color with a pulsing ring:
  black with a pink dot for the ostrich, sandy for the kangaroo, dark gray with a silver ring for
  the gorilla.
- **Looks:** cartoon animals made of simple shapes, with googly eyes like everyone else. No gore.
  - **The ostrich**, 2.4 tall: a round black body with fluffy white wing tips and tail, a long
    pink neck, a little head with an orange beak, and long pink legs. Its neck bobs as it runs.
  - **The kangaroo**, 2 tall: sandy brown with a pale belly, tall ears, little arms, big feet and
    a thick tail. Its legs stretch out behind it in each hop.
  - **The gorilla**, 2.3 tall: dark and furry with a silver back, a gray chest and face, long
    strong arms and short legs. It leans forward onto its knuckles to run.
- **Running about:** they don't chase anyone. Each heads its own way, and every 3–6 s
  (`ZOO_TURN_EVERY`) turns somewhere new, mostly onward and now and then right round. They find
  their way round houses, buildings and cars with the same `findWay` as bots, and anything that
  makes one go round keeps it going that way. Further than 4 units outside the safe circle
  (`ZOO_ZONE_SLACK`) they head back to the middle of the next one, so they stay in the action.
  Each moves its own way (`ANIMALS` in `zoo.ts`; people walk at 9 a second and sprint at 13.5):
  - **The ostrich** is fast, 1.6 times walking (14.4 a second), and zig-zags, swerving 0.6
    radians to one side then the other every 0.45 s (`OSTRICH_ZIG`, `OSTRICH_ZIG_EVERY`). That
    still gets it along at about 12 a second, faster than you can sprint for long.
  - **The kangaroo** bounds along at about walking speed (1.05), hopping every time it lands
    (`KANGAROO_HOP`, 10 a second up, about 2 high). It goes straight over fences, hedges, cars
    and anything else it can clear, and only goes round houses and walls.
  - **The gorilla** is slow, 0.6 of walking, so it's easy to get out of its way.
- **Bumps:** they don't attack, but anyone they run into (their middle within the animal's
  width plus a person's, 0.15 to spare) gets knocked back, away from it and up, with a soft
  springy thud and a puff of dust. The same animal can't bump the same person again for 1.2 s
  (`ZOO_BUMP_AGAIN`). Shield and armor take the damage first, as usual.

  | Animal | Damage | Knock back | Up | What you see |
  |---|---|---|---|---|
  | Ostrich | 4 | 10 a second (about 2 units) | 3 | "🪶 Oof! Bumped by the ostrich!" |
  | Kangaroo | 6 | 13 a second (about 2.6 units) | 4 | "🦘 Boing! Kicked by the kangaroo!" |
  | Gorilla | 10 | 16 a second (about 3.2 units) | 10 (about 2 high) | "🦍 Whoa! Tossed by the gorilla!" |

  The knock back fades like the sasquatch's. The gorilla throws its arms up as it tosses you.
- **Never a knockout:** a bump never takes anyone below 1 health (`ZOO_LEAVES`), so the animals
  never knock anyone out or end the game. They never count as standing either.
- **Can't be hurt:** bullets, shotgun pellets, sniper shots and rockets stop on them (so they
  shield anyone behind them) and do nothing, and so do flames. A rocket's blast within 5 of one
  counts too. Each hit makes it flinch and bolt: it runs off away from whoever shot it (or the
  rocket's blast), a little to one side, 1.5 times as fast (`ZOO_SPOOK_PACE`) for 2 s
  (`ZOO_SPOOK_FOR`). The shooter hears a startled honk and sees "Spooked!" by their crosshair.
  To shots, each is a cylinder its height tall and as wide as it is (0.6 across for the ostrich
  and the kangaroo, 0.95 for the gorilla), checked back in time like people.
- **Rounded up:** 60 s after they burst in, the zookeepers round them up: they vanish in a puff
  of dust, everyone hears two blasts on a whistle and sees "🦍 The zookeepers rounded up the
  animals". They don't come back.
- **Others:** the zone doesn't bother them, aliens and gnomes ignore them and the aliens' lasers
  fly through them, and low gravity doesn't change how they run or hop.

### Nightfall

A surprise in about **1 Forest game in 3** (`NIGHT_CHANCE`). Other maps never have it. Whether it
comes and when are picked at random when the map is built (`nightMoment` in `nightfall.ts`),
after all the other surprises, so adding it didn't change their rolls. It can come in the same
game as the sasquatch and any of the any-map surprises.

- **When:** dusk starts at a random moment between 30 s and 200 s into the fight
  (`NIGHT_WINDOW`) and takes 10 s (`DUSK`): the sky turns orange, then deep blue. After that it's
  night **for the rest of the game**, the end screen too. It never comes back to day.
- **Heads-up:** as dusk starts, everyone hears a soft owl's "hoo, hoo-hoooo" over a chorus of
  crickets, and sees "🌙 Night is falling…".
- **Looks** (`night.ts`, and `night` in `world.ts`): dark blue and cozy, never black.
  - **The sky:** over the first third of dusk an orange-pink sunset sky fades in over the day's
    (`sunsetAt`), then a deep blue night sky over that (`NIGHT` in `world.ts`), with 500 stars and
    a soft pale moon. The plain sky's sun sets. The clouds go pink, then dim to dark gray-blue.
  - **The light:** the sun goes orange, then hands over to a dim blue moonlight (0.55, from 2.4),
    still casting shadows. The light from the sky all round turns blue and a little stronger
    (0.95), so everything up close can still be made out. Shiny things reflect a quarter as much
    sky, and the gun in your hands is lit a cooler, dimmer blue. The fog turns deep blue and
    closes in, from 35–170 to 22–135 units, so far things fade into the dark.
  - **Fireflies** drift in clusters through the trees and clearings: 90 clusters of 9 spread over
    the Forest from its seed (`FIREFLY_CLUSTERS`, `FIREFLIES_EACH`), 0.5–3 up, each blinking on
    its own and wandering a couple of units round its cluster. They're soft yellow-green points
    and fade out between 60 and 110 units away (`FIREFLY_FADE`). Under each cluster a soft
    yellow-green glow lies on the ground, over every fold of it, out to 70 units from you
    (`POOL_RANGE`). None of it is a real light. **At Low** the glow on the ground is left out;
    the fireflies and the night stay.
  - **People** have no light of their own: they're dark shapes lit by the moon, like everything
    else, so you can sneak about. Name tags are drawn the same as by day, so they stay readable.
  - **Muzzle flashes** are 1.8 times as big at night, and (with `fireLights`, High) their real
    light is twice as bright, reaches half as far again and lasts a little longer, so shooting
    gives you away. Your own shot's light in front of you is brighter too.
  - **Things that already glow** stand out: pickups' rings, the zone's wall, bounce pads' rings,
    UFO lights and the disco storm are unlit, so they keep their color in the dark. The
    sasquatch's eyes glow yellow.
  - **The minimap** works as normal.
- **Bots** see less far at night: they notice people and aliens within 70% of the usual 75 units
  (`NIGHT_SIGHT`), so about 52, easing down through dusk. Closer than that they see you as well
  as by day.
- **Fair:** it never hurts anyone, never counts toward winning and never ends the game.

### The magic mushroom ring

A surprise in about **1 Forest game in 3** (`MUSHROOM_CHANCE`). Other maps never have it. Whether
it comes and when are picked at random when the map is built (`mushroomMoment` in
`mushrooms.ts`), after all the other surprises, so adding it didn't change their rolls. It can
come in the same game as the sasquatch, nightfall and any of the any-map surprises. "Magic"
here is the fairy-tale kind: a fairy ring of bouncy, glowing toadstools, nothing more.

- **When:** at a random moment between 30 s and 200 s into the fight (`MUSHROOM_WINDOW`). They
  take 1 s to pop up (`MUSHROOM_SPROUT`), stay 90 s from sprouting (`MUSHROOM_LASTS`), then take
  2 s to shrink back into the ground (`MUSHROOM_SHRINK`). They don't come back.
- **Where:** one fairy ring, 9 units across from the middle to each mushroom (`RING_RADIUS`), in a
  clearing inside the safe zone. The server tries 60 spots and picks the one where the most
  mushrooms have room (nothing solid within 1.2, and ground no steeper than 0.4, `RING_STEEP`), then the one furthest from
  people, up to 25 units (`RING_AWAY`). Any mushroom that would still land on a trunk or a wall is left out.
  Round the ring, 6 big mushrooms and 6 small ones take turns (`CAP_COUNT`, `SMALL_COUNT`).
- **Heads-up:** everyone hears a run of soft pops, low to high, under a twinkle of bells, and
  sees "🍄 Mushrooms are sprouting!" and a sparkle over each one. While they're up, a purple
  "🍄 Mushrooms! 1:20" label under the zone timer counts down, and the minimap shows each big one
  as a red dot and each small one as a little gold dot, under a pulsing purple ring.
- **Looks:** cartoon toadstools: a chunky cream stem under a round cap in a bright color (red,
  purple, blue, orange, green or yellow) with white spots, and a pale underside. They pop up with
  a springy overshoot. The caps glow a little by day and brightly at night (nightfall), with a slow
  shimmer, so the ring is a beacon in the dark. The small ones bob and turn slowly.
- **Big mushrooms (bounce caps):** 3.6 across (`CAP_RADIUS`, 1.8, is where they bounce from the
  middle) and 1.4 high (`CAP_TOP`). Walk into one, or fall onto one (under a parachute too), and
  it springs you up off its top at 26 a second (`CAP_LAUNCH`), about 14 units over the cap: over
  the treetops, so you can spot people, but half as high as a bounce pad. Then your parachute
  opens and you float down, as after a pad. Floating straight back down onto a cap bounces you
  again, like a trampoline, until you steer off it. In low gravity they throw you higher, like
  pads. The cap squashes and wobbles, and you hear a softer, rounder boing than a pad's (others'
  bounces within 70 units too). They only bounce while fully up, not while popping up or
  shrinking. Cap bounces count toward the bounce award.
- **Small mushrooms:** about knee high. Walk over one (within 1.6, `EAT_REACH`, and not floating
  down) and you eat it: it vanishes in a sparkle and grows back 20 s later (`SMALL_REGROW`) while
  the ring lasts. It makes you **tiny** or **giant**, half and half, for 15 s (`SIZE_LASTS`).
  Eating another while you're tiny or giant rolls again and starts the 15 s over.
  - **Tiny** (half size): your hit box is half as tall and half as wide, so you're much harder to
    hit (a level shot at someone's chest goes over you), and you're a bit faster (1.15 times, for
    walking, sprinting and sliding). But your shots do 60% of their damage to people
    (`SIZE_DEALS`). You hear a quick rising "bloop" and see "🍄 Bloop! You're tiny! Harder to hit
    and quicker, but your shots are weaker".
  - **Giant** (double size): your hit box is twice as tall and twice as wide, so you're easier to
    hit, but you take half damage from shots, rockets, flames, and the sasquatch, the zoo animals
    and every other surprise (`SIZE_TAKES`; the zone still hurts you the same). You take bigger
    steps (1.1 times as fast) and look silly. You hear a deep, wobbly "boing" and see "🍄 Boing!
    You're a giant! Tougher, but easier to hit".
  - **Everyone sees it:** your body grows or shrinks with a springy wobble (your name stays the
    same size, just above your head), and your own view drops or rises to your new eye height,
    which is also where your shots start. A pink "🐭 Tiny 12s" or "🦣 Giant 12s" label under the
    zone timer counts down. When it wears off you hear a little pop and see "🍄 Pop! Back to your
    normal size". Being knocked out puts you back to normal at once.
  - Only your size, speed and damage change: you bump into walls and trees, jump and pick things
    up the same as ever (`SIZE_SCALE`, `SIZE_SPEED`, `SIZE_DEALS`, `SIZE_TAKES` in `mushrooms.ts`).
- **Shrinking away:** 90 s after sprouting they shrink back into the ground with a soft falling
  slide and a puff, and everyone sees "🍄 The mushrooms shrank back into the ground". Anyone tiny
  or giant stays that way until their 15 s runs out.
- **Bots** eat small mushrooms within 20 units (`MUSHROOM_GRAB`) when there's no gear they want,
  and each time they pick somewhere new to wander, 35% of the time (`CAP_CHANCE`) they head for a
  cap within 35 (`CAP_REACH`) instead and bounce off it.
- **Fair:** it never hurts anyone, never counts toward winning and never ends the game. Neither
  size is always best: tiny is hard to hit but hits softly, giant is tough but an easy target.

## Test options (beta only)

On the beta site the server has test tools on (`TEST_TOOLS=1`, see "Deploy" in the README), and
the host sees a **🧪 Test options** panel in Bonk Royale Z's details panel, above Play. Nobody else
sees it, and on play.laserlobster.com it isn't there and the server ignores any test options a
browser sends. The options are in `src/manifest.ts`; `testPicks` in `match.ts` reads them.

Map comes first. The events that only happen on some maps (Sasquatch, Nightfall, Mushrooms, Giant pigeon,
Pirate ship, Gnome uprising, Tsunami, Kraken and Zoo animals) are hidden until one of their maps is picked, so
with Normal vote only Map, Storm, UFOs, Chicken rain, Disco storm and Low gravity show. Switching to another map hides them again and
leaves them out of the game, and the server ignores them too (`needs` in the manifest).

| Option | Choices | What it does |
|---|---|---|
| Map | Normal vote (default), City, Island, Suburbs, Forest | Anything but Normal skips the vote and drops straight in on that map. |
| Storm | Normal (default), Off, and no time limit | Off turns off the storm and the 360 s limit, on any map, so a match goes on as long as you want to test (see "With the storm off"). |
| UFOs | Random (default), Never, Always with 1, 2 or 3 UFOs | Always brings that many UFOs `TEST_SOON` (10 s) into the fight. Never means no invasion. |
| Sasquatch | Random (default), Never, Always | Always brings it out `TEST_SOON` (10 s) into the fight, only shown with the Forest as the map. Never keeps it away. |
| Nightfall | Random (default), Never, Always | Always starts dusk `TEST_SOON` (10 s) into the fight (full night 10 s later), only shown with the Forest as the map. Never keeps it day. |
| Mushrooms | Random (default), Never, Always | Always sprouts the mushroom ring `TEST_SOON` (10 s) into the fight (fully up 1 s later), only shown with the Forest as the map. Never keeps it away. |
| Pirate ship | Random (default), Never, Always | Always has it sail in `TEST_SOON` (10 s) into the fight (it reaches its circle and leaves the chest 8 s later), only shown with the Island as the map. Never keeps it away. |
| Giant pigeon | Random (default), Never, Always | Always has it swoop in `TEST_SOON` (10 s) into the fight (it lands 4 s later), only shown with the City as the map. Never keeps it away. |
| Gnome uprising | Random (default), Never, Always | Always wakes the gnomes `TEST_SOON` (10 s) into the fight, only shown with the Suburbs as the map. Never keeps them asleep. |
| Tsunami | Random (default), Never, Always | Always sounds its siren `TEST_SOON` (10 s) into the fight (it hits the beach 10 s later), only shown with the Island as the map. Never keeps it away. |
| Kraken | Random (default), Never, Always | Always wakes it `TEST_SOON` (10 s) into the fight (its first tentacle comes up at once), only shown with the Island as the map. Never keeps it away. |
| Zoo animals | Random (default), Never, Always | Always lets them out `TEST_SOON` (10 s) into the fight, only shown with the Suburbs or the City as the map. Never keeps them away. |
| Chicken rain | Random (default), Never, Always | Always starts it `TEST_SOON` (10 s) into the fight, on any map (the first chickens land about 5 s later). Never keeps it away. |
| Disco storm | Random (default), Never, Always | Always starts it `TEST_SOON` (10 s) into the fight, on any map, and it lasts the rest of the 1st zone stage (until 105 s). Until 60 s the circle covers the whole map, so there's nowhere outside it to dance until the zone starts closing. With the storm off it lasts as long (95 s, `DISCO_LASTS`) and heals everyone. Never keeps it away. |
| Low gravity | Random (default), Never, Always | Always starts it `TEST_SOON` (10 s) into the fight, on any map. Never keeps it away. |

- **Defaults** play exactly like prod: the same random rolls, in the same order.
- **Everything else** plays normally: damage, the zone, bots and who wins.
- **A forced game** shows a small orange "🧪 test" note under the HUD's status, for everyone,
  so it isn't mistaken for a normal game (`test` in the state).

### With the storm off

With **Storm** set to Off, and no time limit (`stormOff` in `match.ts`):

- **No storm:** there's no safe circle, so nobody is hurt by it anywhere, corners and sea included. Its wall, its edge on the little map,
  its timer, its warnings and "Stay inside the zone" are gone, and a small "Storm off" label shows where the timer goes.
- **No time limit:** the 360 s (`GAME_SECONDS`) don't end it either.
- **When it ends:** when every real person is out, however many bots are left. Being the last one (or the last team) standing
  doesn't end it, so you can look around once the bots are gone. Someone knocked down with a teammate standing, even a bot, is still in.
  Bots left standing at the end win as they would if time ran out. The host can end it sooner with the **End game** button, as in any game.
- **Events** come as their own options say, at most once each, and pick their places from the whole map.
- **A disco storm** is everywhere: it heals everyone, wherever they are, and everyone dances. Its mirror ball hangs over the middle of the map, and the
  whole little map cycles through the rainbow. Forced, it lasts 95 s (`DISCO_LASTS` in `disco.ts`); one that comes by chance keeps its usual times.
- **Bots** have nowhere to run to. They fight and grab gear as always, and with nothing better to do they walk or drive to a spot
  anywhere on the map, corners and all, with time to get there.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

### Normal

- **Keyboard:** WASD or arrows move. Hold Left Shift to sprint (or double-tap W or ↑ and keep
  holding it), and press C while sprinting to slide, and C again to cancel it (see "Sliding"). Space jumps, F or Enter fires, R reloads, holding G opens a loot box or gets you into a vehicle (see "The Use button"), T turns you into the disguise you carry (see "Disguises"), 1–6 pick a weapon (1 is the mallet, 6 the bubble gun), and
  Q and E swap through the ones you have. V switches between 1st and 3rd person, and X swaps
  which shoulder the 3rd-person camera looks over (see "View").
  B opens the dance wheel, then 1–4 picks a dance (see "Dance emotes"); B again closes it.
- **Mouse:** click the game to lock the pointer, then move to aim and hold the left button to
  fire. The right button (or Z) zooms with the sniper, and you can fire while zoomed; with any
  other weapon in 3rd person, it moves the camera in over your shoulder (see "View"). The wheel swaps weapons. Escape lets go of
  the pointer. If the browser won't lock it, dragging aims instead.
- **Touch:** drag on the left half for a joystick that appears under your thumb, and drag
  anywhere else to aim. Fire (hold), Jump and Swap buttons are on screen, and you can tap the
  weapon slots. Tapping your ammo, by the Fire button, reloads. Next to a loot box an Open button shows, and next to a vehicle a Drive button: hold it. With a disguise, a Hide button shows. Pushing the joystick right out to the edge of its circle sprints; ease back to
  walk. While you sprint a Slide button shows: tap it to slide, and tap it again to cancel. The 💃 button opens the dance wheel, and tapping a dance starts it; it only shows
  while you can dance. Aiming gets a little help: the view tilts up or down toward someone near the
  crosshair.
- **Game controller** (`gamepad.ts`), laid out like a console battle royale on a PlayStation
  pad. Plug one in or pair it and press any button; no setup.
  - Left stick moves, right stick aims (gently at small pushes, faster at full tilt; slower
    while zoomed). Clicking the left stick (L3) sprints, and it stays on until you stop moving,
    fire, aim or the bar runs out. Clicking the right stick (R3), or ○, while sprinting slides (see "Sliding"):
    let go and it carries on, press again to cancel it and sprint on.
  - R2 fires (hold). L2 (hold) aims: the gun comes up, you walk at half speed and shoot
    steadier (see "Weapons"), and with the sniper it zooms.
  - ✕ jumps. □ reloads, or, held next to a loot box or a vehicle, opens it or gets you in. △ switches between 1st and 3rd person. R3 doesn't swap shoulders on a controller; it slides.
  - Share (Create on newer pads, View or Back on Xbox) steps the Quality setting on: Auto, Low,
    Medium, High (see "Quality levels"), with a note saying which.
  - Options (Menu on Xbox) switches to Auto quality, only while "Running slow? Try Auto quality" shows (see "Quality"). Otherwise it does nothing.
  - L1 and R1, or the d-pad's left and right, swap weapons.
  - D-pad ↓ turns you into the disguise you carry, unless the dance wheel is open.
  - D-pad ↑ opens the dance wheel; then ↑, →, ↓ or ← picks dance 1 to 4 (L1 and R1 pick 4 and
    2 too, while it's open).
  - In the map vote, L1 and R1 (or the d-pad) move along the maps and ✕ votes.
  - Xbox and other pads work too, by the browser's standard layout: A is ✕, X is □, LB/RB are
    L1/R1 and LT/RT are L2/R2. Several pads on one device count as one.
  - While a controller was the last thing used, aim gets the same help as touch (the view tilts
    toward someone near the crosshair), the help text shows the controller buttons, and the
    mouse hint hides.
  - The controller rumbles (`rumble.ts`) when you're hit by anything, even when your shield or
    armor soaks it all and you lose no health: a short light buzz for a small hit like an SMG
    bullet, up to a hard 0.35 s shake for a sniper shot, a rocket or a sasquatch swipe. Being
    blown by the giant pigeon's gust or caught by the tsunami or in a bubble, which don't hurt, rumble too. So does
    your own mallet landing on something, with a short thunk, launching someone with a vehicle, and crashing one hard.
    Only while a controller was the last thing used, and only on pads and browsers that can
    rumble; the zone doesn't.

### Easy controls

For younger players on laptops. Switch them on with the button in the bottom-left corner, and
the device remembers it in `localStorage` (`bonk-royale-z-easy-controls`).

- **Moving:** up and down move, and left and right turn.
- **Sprinting:** double-tap up and keep holding it (or hold Shift). C while sprinting slides.
- **Firing:** Enter.
- **Opening a loot box, or getting in or out of a vehicle:** hold G.
- **Driving:** up goes, down brakes and backs up, left and right steer, and Space honks.
- **Hiding in a disguise:** T.
- **Aim help:** stronger aim help, which also turns you toward anyone within about 17° of the
  crosshair who isn't behind a wall. With nobody there, the view levels itself out.
- **The mouse** isn't used, so it never locks.

### Driving

| | Keyboard and mouse | Easy controls | Touch | Controller |
|---|---|---|---|---|
| Get in or out | hold G | hold G | hold Drive or Hop in, or Get out | hold □ |
| Take the wheel, once the driver's gone | hold G | hold G | hold Take over | hold □ |
| Steer | A and D, or ← and → | left and right | left thumb, left and right | left stick |
| Go | W or ↑ | up | left thumb up | R2, or left stick up |
| Brake, then back up | S or ↓ | down | left thumb down | L2, or left stick down |
| Look about | mouse | — | drag on the right | right stick |
| Honk | Space | Space | Honk (the Jump button) | ✕ |

The triggers win over the stick. The help text in the corner says all this for whatever you're using. The Fire, Swap, dance and weapon buttons are hidden while you drive.

Passengers look, aim, fire, reload and swap with the usual controls, and moving does nothing (with easy controls, left and right still turn). On a controller a tap of □ reloads, and holding it gets you out.

### Sprint

| | Keyboard and mouse | Easy controls | Touch | Controller |
|---|---|---|---|---|
| Sprint | hold Left Shift, or double-tap W or ↑ and hold it | double-tap up and hold it | push the move thumb right out to the edge of its circle; ease back to walk | click the left stick (L3): it stays on until you stop moving, fire, aim or the bar runs out |
| Slide (while sprinting) | press C (again to cancel) | press C | tap the Slide button, which shows while you sprint (again to cancel) | click R3 or press ○ (again to cancel) |

- **Slide keys:** C only. Ctrl isn't one, because with W held, Ctrl+W closes the browser tab, and
  Shift is already sprint (and floating down, for a ghost). On a controller R3 slides and doesn't swap shoulders. On touch it's
  a button rather than a swipe, so it can't be mistaken for aiming down.
- **Shift** still floats a ghost down: a player still in uses it to sprint, and a ghost uses it
  to float down. C floats a ghost down too.
- **Double-tap:** two presses of forward within 0.3 s (`DOUBLE_TAP_MS` in `controls.ts`).
- **Touch:** the thumb counts as at the edge once it's 0.95 of the way out (`TOUCH_SPRINT_EDGE`).
- **On screen:** the help text while you float down off the pigeon says how to sprint with whatever you're using.

### View

You can play in 3rd person (the default), from over your right shoulder, seeing your own
body, or in 1st person, looking out of your own eyes with your gun in your hands. Switch any time, even
mid-fight, with V on the keyboard, △ (Y on Xbox) on a controller, or the "View: 1st person" /
"View: 3rd person" button beside "Easy controls" in the bottom-left corner, which is also how to
switch on a touch screen. V and △ pop up a note saying which view you're in (the button says so
itself), and the device remembers it in `localStorage` (`VIEW_KEY` in `client.ts`). Someone who
has never picked a view starts in 3rd person; someone who has keeps the one they picked. It's only how you see the game: moving is the same either way, and
the server works out hits the same way for both (in 3rd person you aim at what the crosshair is
on; see below).

- **The camera** (`camera.ts`) sits 3.2 units behind your eyes (`THIRD_BACK`), 1 unit over your
  right shoulder (`THIRD_SIDE`) and 0.7 up (`THIRD_UP`), and looks the same way you aim. Those
  are measured along, across and up the view, so it turns round you with your aim: looking down
  lifts it up and over you, looking up drops it low behind you, and you stay in the same spot on
  the screen, left of the middle and in the lower part, clear of the crosshair. (#198 put the
  camera 1.3 above your eyes to look over your head; over the shoulder it doesn't need to, so
  it's 0.7: still high enough to see the ground and pickups ahead and over cover your eyes can
  only just see over, but low enough to read as over the shoulder.)
- **The crosshair is where you shoot.** It's always the middle of the screen. Each frame the
  browser casts a ray from the camera through it (`crosshairAim`), starting level with your
  eyes so nothing behind you counts, to the first wall, ground, person, alien, gnome or
  anything else a shot can hit, or a spot 400 units out (`CROSSHAIR_FAR`) if there's nothing.
  You aim from your eyes at that spot, and that's the way the browser tells the server, so the
  shot lands on the crosshair at any range.
- **Blocked shots:** shots still come from your eyes, so if something between your eyes and the
  crosshair's spot is in the way (you're behind cover the camera sees over), the shot hits the
  cover. The crosshair turns red while that would happen (`blockedShot`, `.nr-cross.is-blocked`).
- **Aiming over the shoulder:** holding L2, the right mouse button or Z (with any weapon but the
  sniper) moves the camera in to 1.9 behind your eyes (`AIM_BACK`), 0.8 across (`AIM_SIDE`) and
  0.45 up (`AIM_UP`), easing in and out, and narrows the view a little (`AIM_FOV`, as L2 already
  did). It stays 3rd person. Only L2 also slows your walk and steadies your shots (see
  "Weapons"); the mouse and Z just move the camera.
- **Swap shoulders:** X on the keyboard, swings the camera over
  to your left shoulder (and back), for peeking round the left side of cover, with a note saying
  which. Every match starts over the right; touch screens and controllers don't have a button for it.
- **Walls and the ground:** when something's behind you, the camera pulls in to 0.3 units in
  front of it (`THIRD_GAP`) at once, so it never sees through a wall, roof, hill, tree trunk or
  overhang, and eases back out after (smoothly, never in and out again, as you walk out from
  under a roof).
  Pulled in nearer than 0.9 units (`THIRD_INSIDE`), your body isn't drawn, so it doesn't fill the
  screen.
- **Your body** is drawn like everyone else's, holding the weapon you've picked, without a name
  over it. Your tracers, flashes and flamethrower come out of its gun, and the tracer goes to
  where the shot from your eyes lands.
- **The sniper's scope** still looks out of your own eyes while you zoom, and goes back behind
  you when you let go.
- **Easy controls, touch and the mouse** all work the same in either view. The aim help for
  touch, controllers and easy controls steers the crosshair from where the camera is, so it
  lands on the person it's helping you aim at.

### Quality

The "Quality: Auto" button beside "View" and "Easy controls" in the bottom-left corner steps
through Auto, Low, Medium and High, by mouse, touch, or Share on a controller. Auto is the
default, and on Auto the button says where it stands, such as "Quality: Auto (High)". The
device remembers the choice in `localStorage` (`bonk-royale-z-quality`). What each level draws is
in "Quality levels".

**"Running slow? Try Auto quality"** comes up when Medium or High was picked by hand and the game is slow, with a
"Use Auto" button that switches to Auto (see "Picking the level" for when). It's only a suggestion: left alone, it goes away
after 8 s and nothing changes. `stills/slow.jpg` shows it on a computer and on a phone both ways up.

- **Taking it:** click or tap the button, or press Y on the keyboard (a locked mouse can't click) or Options on a controller
  (Menu on Xbox). The button says which key it is for what you're using. Y and Options do nothing at any other time.
- **Where it is:** the top-left corner, over the list of who got whom, which moves down for it. On a phone on its side it's
  beside the count of who's left, or on a small one (up to 700 wide) between that and the little map. On a phone held upright
  it's a strip across the top, and the count, the list and the map move down for it. It's never near the crosshair,
  the health bars or the Fire, Jump, Swap and Use buttons, and a drag can start on any of it but the button.

### Teams

Nothing new to press. Stand beside a teammate who's down for 3 s to get them up. Knocked down yourself, you can still look around (the mouse, a drag, the right
stick, or left and right with easy controls), and the Fire, Jump and Swap buttons are hidden on a touch screen.

### Watching

When you're out, the camera follows whoever knocked you out from behind, or else someone still
in. Space, Fire or Swap (✕, R2 or R1 on a controller) moves on to the next person. In the 1.5 s
before you come back as a ghost, the camera stays on whoever knocked you out and doesn't cycle.
Ghosts don't watch at all (see "Ghosts" below).

### Ghosts

| | Keyboard and mouse | Easy controls | Touch | Controller |
|---|---|---|---|---|
| Float | WASD or arrows | up and down float, left and right turn | left thumb | left stick |
| Look | mouse | — | right thumb | right stick |
| Up | hold Space | tap Space (floats up about 3) | hold Up (the Jump button) | hold ✕ |
| Down | hold C or Shift | hold Space (or C or Shift) | hold Down | hold ○ |
| Slime someone | fly into them | fly into them | fly into them | fly into them |
| Drop a gift | G (or R) | G | 🎁 Gift | □ |

- **On screen:** the help text in the corner shows the ghost's controls for whatever you're
  using. On touch screens, Jump becomes Up, Swap and Fire are hidden, and Down
  and 🎁 Gift buttons appear, only while you're floating.
- **Easy controls:** a tap of Space (under 0.25 s, `EASY_TAP`) floats up for 0.3 s
  (`EASY_TAP_RISE`), and holding it longer sinks.
- **The mouse** stays locked when you're knocked out in a game with others, since you'll be a
  ghost in a moment.

## Bots

Bots grab gear, keep inside the zone, and fight, but they're built to be fun rather than mean:

- **Jumping off the pigeon:** each bot has its own share of the ride to jump in, so they go one by one, all along it, and it's not the
  same one first every game. Each picks a place 15 to 65 units off to one side, by a gun if there's one within 25 of it, and steers down to it.
- **First shot (or swing):** they wait 15–25 seconds into the fight, so everyone can grab some gear. That's
  the same at every skill.
- **Skill:** the host picks **Bot skill** in the game's details panel, on every site, and everyone
  else in the lobby sees the pick. It's Normal unless the host changes it, for all the bots in the
  round. It changes three things (`BOT_SKILLS` in `bot.ts`), and never a bot's health, damage, how
  long its bursts are, how far it sees or where it goes:

  | | Easy | Normal | Hard |
  |---|---|---|---|
  | Sees you this long before shooting (`reaction`) | 1.2–2.2 s | 0.5–1.1 s | 0.25–0.55 s |
  | Rests between bursts (`rest`) | 1.8–3.2 s | 0.8–1.8 s | 0.35–0.8 s |
  | How far off its aim starts (`wobbleStart`) | 0.25 rad | 0.13 rad | 0.08 rad |
  | How far off it still is once settled (`wobbleBest`) | 0.11 rad | 0.045 rad | 0.025 rad |

  Easy is meant for a young kid's first game, and Hard should make a good player work for a win.
  Normal is exactly how the bots were before there was a choice.
- **On a team** (see "Teams"): bots never aim at teammates, and aren't fooled by a teammate's disguise.
  - **Who they follow:** the nearest person on their team who's standing, or with only bots, the first one on the list.
  - **Jumping off the pigeon:** they wait for whoever they follow to jump, go 0.25–1.1 s after them (`FOLLOW_JUMP`), and land about 9 away from them (`FOLLOW_LAND`).
  - **Staying near:** once they have a gun they go back when they're over 40 away (`TEAM_FAR`), and wander within 16 (`TEAM_WANDER`). Finding a gun, and the zone, come first.
  - **Helping:** they go to a teammate who's down within 90 (`HELP_FROM`), before anything else, sprinting 90% of the time, if they can get there in time and nobody they can
    see is within 26 of either of them (`HELP_ALONE`). Once beside them they stand still until it's done, shooting if they have to, unless someone comes within 9 (`HELP_BRAVE`).
    One bot goes at a time, the nearest. They only go out into the zone for someone with health to spare. They come out of a disguise to help.
- **Dancing:** after knocking someone out, a bot with nobody else within 30 (`BOT_DANCE_SAFE`)
  dances 35% of the time (`BOT_DANCE_KO`), a random dance for 2–4 s (`BOT_DANCE_SECONDS`),
  standing still and not shooting; getting hit stops it like anyone's. A bot that wins dances
  80% of the time (`BOT_DANCE_WIN`) on the end-of-round screen.
- **Sprinting:** bots sprint, on the same bar, when they're in a hurry: back into the zone (80% of
  the time, `SPRINT_CHANCE` in `bot.ts`), running from danger such as the sasquatch, a gnome, an
  egg, a cannonball, a tentacle or the tsunami (70%), or closing in on someone more than 12
  further than they like (`CHASE_GAP`, 40%, only between bursts). They decide once each time they
  get into a hurry. Running away or back to the zone, they turn to face where they're going and
  stop shooting. They only start with at least 0.35 of a bar (`SPRINT_MIN`), and let go when it
  runs out, so they sprint again once it's refilled a bit.
- **Sliding:** sprinting back to the zone or away from danger (never while chasing), a bot slides
  now and then: a 2.5% chance each tick (`SLIDE_CHANCE` in `bot.ts`, about once every 2 s of
  sprinting), a tap of crouch that the slide then runs on from, and only with enough bar to sprint on after
  (0.55). It keeps holding sprint through the slide, so it sprints on afterwards.
- **Ghosts:** knocked-out bots don't come back as ghosts. Bots ignore ghosts. A ghost's gift
  always does them some good, so whatever their health they take a short detour for one within
  30 units (`GIFT_DETOUR` in `bot.ts`), if nothing else they want is nearer. Badly hurt (under
  50 health, `BADLY_HURT`), they go for a real health pack first.
- **Reacting:** they watch someone for 0.5–1.1 s before shooting.
- **Bursts:** they fire for 0.8–1.8 s, then rest for 0.8–1.8 s.
- **Aim:** it wobbles, starting 0.13 radians off and settling to 0.045 the longer they track
  someone.
- **Weapons:** they swap to whatever they have that suits the distance: the flamethrower
  (under 14 units) or shotgun up close, the SMG or RPG in the middle, and the sniper far away.
- **The bubble gun:** they get it out for anyone 8 to 26 units away (`BUBBLE_MIDDLE`) that a bubble can catch right now, person or
  alien, while it's loaded, and stand about 15 off (`BUBBLE_STAND`). Bubbles are slow, so they aim 75% of the way ahead of someone
  running (`BUBBLE_LEAD`). Once it has caught someone, or in the 3 s after, they go back to another gun. It doesn't count as a gun to fight with, so with only that and the mallet they
  still look for another. They don't dodge bubbles.
- **People in bubbles:** they leave them until last, and only pop 15% of the bubbles they could (`BUBBLE_POP_CHANCE`, decided once for
  each). Caught in one themselves, they just look about until it pops.
- **Disguises:** a bot walks right past someone in disguise unless it knows who it is. It does if it saw them change: they were in sight and within
  about 70° of the way it was facing (`BOT_SAW`), or it was already after them. It also does once it's within 6 units (`DISGUISE_NOTICE`) with nothing in between.
  Then it knows until they come out. It aims at the middle of short things.
- **Bots in disguise:** they pick one up if they have none, and keep it. With nobody in sight, nothing better to do and the zone not closing, a bot hides
  30% of the times it would have wandered off somewhere new (`BOT_HIDE_CHANCE`), and sooner when it's badly hurt (`BOT_HIDE_HURT`). It keeps dead still for 8–20 s
  (`BOT_HIDE_SECONDS`), and comes out fighting if anyone it can see comes within 9 units (`BOT_POUNCE`), or when it has to leave for the zone.
- **Saving ammo** (limited ammo only): they don't shoot at anyone further than 50 with the SMG, 28 with the bubble gun or 24 with the
  shotgun (`SAVE_AMMO`), or while their aim is more than 1.2 units off to the side (`AIM_CLOSE`), so they waste
  fewer shots. They only shoot at the pigeon and tentacles with more than one full load left (`KEEP_LOADS`).
- **Reloading** (limited ammo only): an empty gun reloads by itself, but with someone in sight they swap to another that's
  loaded and reaches. Resting between bursts with the target over 12 away (`RELOAD_ROOM`), they top up a gun under 40% full (`REST_RELOAD`).
  With nobody in sight they reload everything they carry, one gun at a time.
- **Finding ammo** (limited ammo only): under two full loads over all their guns (`LOW_LOADS`), the nearest ammo box or gun within
  90 (`AMMO_REACH`) comes before other gear, unless they're badly hurt. Under five (`ENOUGH`) they pick up boxes like
  other gear. With nothing left at all they act as if they had only the mallet.
- **Loot boxes:** once they have a gun (or there's no gun to go for), one within 45 units (`BOX_REACH`) comes before other gear, but not before the zone, treasure or ammo they
  badly need. They leave it if it's outside where the zone is heading, or anyone they can see is within 30 of it or of them
  (`BOX_ALONE`). They stand by it and hold Use, unless they're fighting or running from something. If a hit stops them they try again, and they
  give up on one they can't get to after 15 s (`BOX_GIVE_UP`).
- **Vehicles:** they run out of the way of one going faster than 4 and heading for them, off to whichever side of its path they're on, once it's within
  14 units (`VEHICLE_DODGE`), or 6 if it's coming up behind them (`VEHICLE_BEHIND`). They don't always make it. They don't bother with a teammate's.
- **Driving** (`chauffeur.ts` turns the wheel, `bot.ts` decides when and where): out of the zone with at least 25 to go (`RIDE_TRIP`), 3 times in 4 (`RIDE_CHANCE`) they take an empty vehicle within 45
  (`RIDE_REACH`), if nobody they can see is within 18, and drive it in. With nothing else to do they sometimes go for a spin (`SPIN_CHANCE`). It comes to a trip or two a game. They
  get out once they're 10 inside the next circle (`RIDE_IN`), or where they were going, or after 35 s.
- **Not getting stuck:** they look 15 ahead for a clear way. If they've hardly moved in 1.6 s they back up for a second, and the next time they get out, walk, and leave that one alone for 40 s (`RIDE_SKIP`).
- **Riding along:** they hop in with a teammate who's driving within 16 (`HOP_REACH`) and has slowed down, and shoot from there. They get out to help someone up, after 6 s going nowhere
  (`HOP_BORED`), or when the driver goes, unless they're out of the zone: then they take the wheel. They only ride with teammates.
- **Finding a gun:** with only the mallet, the nearest gun within 120 units (`GUN_REACH`), or the
  pirates' treasure, comes before everything but the zone. On the way they only stop to fight
  someone within 10 (`MALLET_FIGHT`). They leave the giant pigeon and the kraken's tentacles alone
  until they have a gun.
- **The mallet:** they swap to it when whoever they're after is within 4 (`MALLET_CLOSE`), or when
  it's all they have, and back to a gun when they aren't. They walk right up, swing once they're in reach, and
  rest between swings for as long as their skill rests between bursts. They ignore anyone more than 2.5 above
  or below them (`MALLET_LEVEL`), and hold their ground against a garden gnome so they can bonk it first.
- **Getting around:** they head for the zone first, then for pickups they need within 60 units,
  then wander inside the next circle. They strafe while fighting, step around anything in the
  way, hop over low things, and jump and sidestep when stuck.
- **Bounce pads:** when where they're heading (the zone, a pickup, or a wander spot) is more
  than 45 units away (`PAD_GOAL`), they take a pad within 35 units (`PAD_REACH`) that's no more
  than 10 units out of their way (`PAD_DETOUR`), then glide on toward it. That gets them back
  into the zone or across to a fight over whatever's in the way. While fighting they strafe
  instead. In bot games, each map sees a handful of bounces.
- **Aliens:** they shoot whichever is nearest, a person or an alien. They notice about 60% of
  the alien lasers coming at them (`DODGE_SHARE`) from within 14 units, and step sideways out
  of the way.
- **The sasquatch:** they never shoot it. Within 20 units of it (`FLEE_REACH`) they run
  straight away from it, weaving a little, before anything else except dodging lasers.
- **The giant pigeon:** they use it. Once it's in and they're within 90 units
  (`PIGEON_WATCH`), and nothing more urgent (the zone, pickups they need) is going on, they head
  for the street in front of it, 8 units past where its loot will land (`PIGEON_WATCH_FROM`), so
  its roof's edge doesn't hide it. With no person or alien in sight, they shoot it, and once it
  panics they go for the loot like any other pickup. In bot games it's usually scared off within
  15–30 s of landing.
- **The pirate ship:** they dodge its cannonballs and use its treasure. They notice about 6
  cannonball markers in 10 (`CANNON_NOTICE`), and when one they notice is within 7.5 of them
  (`CANNON_DODGE`, the blast plus 2.5), they run straight away from it, before anything else. With the chest within 110 (`CHEST_HUNT`) and inside the zone, they
  head for it before any other pickup, cannons or not. They miss the ones they don't notice, so
  the cannons still knock bots out now and then, wherever they are.
- **Garden gnomes:** they shoot them, and keep out of their reach. A gnome within 30 units that
  they can see (`GNOME_SHOOT`) counts as a target like a person or an alien, whichever is
  nearest; they aim at its middle. Any gnome within 5 units (`GNOME_BACK_OFF`) and they back
  straight away from it, weaving a little; they walk twice as fast, so it never catches them
  unless they're cornered or stuck.
- **The tsunami:** they head for high ground. From the siren until it stops, a bot on the
  ground within 8 (`TSUNAMI_MARGIN`) of where the wave will stop, and ahead of its front (or less
  than 8 behind it), heads for the nearest hill at least 3 high whose middle it can reach before
  the wave does (`highGround` in `bot.ts`), before anything else but dodging cannonballs. Once
  the ground under it is 2.5 up (`HIGH_ENOUGH`, 0.5 above the water) it stands still there until
  the wave has gone by, still shooting. With no such hill it runs straight away from the wave.
  A bot already up on something high that isn't a hill (a rock, a roof) carries on as usual. In
  tests a bot climbs the near hill and stays dry.
- **The kraken:** they shoot it and dodge its slams. Its tentacles reach almost
  everywhere, so bots don't try to stay out of reach. One within 5.5 of a slam's shadow (`SLAM_DODGE`, the slam plus 2.5) runs
  straight out of it, before anything else but the tsunami. With no person, alien, gnome or
  pigeon in sight, they shoot a tentacle they can see within 45, aiming 3 up, to make it pull
  back.
- **The chicken rain:** they run from eggs. A bot within 6 of a wobbling egg (`EGG_DODGE`, the
  pop plus 2.5) runs straight away from it, before anything else but the kraken and the tsunami.
  They ignore the chickens, which are harmless, and never shoot them.
- **The disco storm:** they use it. While it's on, being outside the circle counts as safe as
  long as the time left is more than 1.5 times what they need to walk back in, plus 5 s
  (`DISCO_HURRY`). When they're down 10 health or 5 shield, they go and dance 10 units out past
  the circle's edge (`DISCO_DIP`) until they're healed (on the map, never in the water). When
  the time gets short they head back in like they would from the zone. In bot games a stranded
  bot or two is sometimes just outside when it ends, but gets back in.
- **The zoo animals:** they get out of the way, and never shoot them. An animal within 8 units
  (`ZOO_DODGE`) running at them (heading within 0.8 radians of them), or any within 3
  (`ZOO_BACK_OFF`), and they step off to the side of its path, the side they're already on (or
  straight away from it, that close), before anything else but dodging lasers, cannonballs, eggs
  and slams. In tests a bot standing in a gorilla's path steps aside, and whole Suburbs and City
  bot games with the animals play to the end.
- **Low gravity:** they use it. While fighting they jump each time they switch which way they
  strafe, floating about so they're harder to hit. They also take bounce pads for shorter trips:
  a pad within 50 units (`LOW_PAD_REACH`) when where they're heading is more than 25 away
  (`LOW_PAD_GOAL`).

- **The magic mushroom ring:** they eat a small mushroom within 20 units (`MUSHROOM_GRAB`) when
  there's no gear they want, and when picking somewhere new to wander they go for a bounce on a
  cap within 35 (`CAP_REACH`) 35% of the time (`CAP_CHANCE`). They aim at a tiny or giant
  person's chest at their size. In tests a bot eats one 10 units away, and whole Forest bot games
  with the ring forced play to the end, with bots bouncing and eating.
- **Nightfall:** they see less far in the dark: 70% as far (`NIGHT_SIGHT`, about 52 units
  instead of 75), so they're fair, not blind. In tests a bot ignores someone 60 away at night
  and still spots someone 40 away, and a whole Forest bot game at night plays to the end.

With 8 Normal bots, a game usually ends after 2–4 minutes of fighting. In a few bot games, Easy ones
took about 4 to 4½ minutes and Hard ones about 1½. With the skills mixed (before the mallet), a Hard bot
won every time. In the nine bot games played with the mallet (#430), every bot steered its parachute down to a
gun and had one as the fight started, so bots bonk each other only now and then.

In eight more bot games with 8 bots (#431, rules only, no drawing), limited ammo didn't change how long games take: 137–240 s with Normal
bots, against 194 and 229 s with endless ammo. Bots fired 540–820 shots instead of 940–1900, reloaded 60–165 times a game between
them, took 5–17 ammo boxes, and never ran out: they pick up several guns, and carried about 11–16 full loads over all of them.

In 24 bot games with 8 Normal bots (#432, 6 on each map, rules only), about 8 of the 12 loot boxes were opened in each, and games took 182 s on average
instead of 161 s in the same games without boxes.

## Sounds

All sounds are made by the synth, so there are no audio files. `cues.ts` compares one state with
the next to work out what happened:

- setting off on the giant pigeon, landing, the start, and the countdown
- with teams: a woozy slide down and tweeting birds as you're knocked down, two honks and an "uh-oh" when a teammate is, and a springy
  pop and a climb when someone's helped up (you, a teammate or anyone near)
- each award card at the end: a little pop and a ding as it pops in (played by your browser when
  the card comes up, not from `cues.ts`)
- ghosts: a wobbly rising "woooo" as you come back as one, a sparkly chime when a gift is dropped
  (yours, or a ghost's within 70 units), a sparkly "ta-da" (a quick note, a bright chord and a
  shimmer) when a gift pops open (yours, one you opened, or one within 70 units), a happy little swooping whoosh when your ghost slimes
  someone, a wet, gooey squelch when you're slimed or someone within 70 units is, and a soft ding
  when your slime is ready again (played by your browser, not from `cues.ts`)
- the mallet: a whoosh as anyone within 20 units swings and misses (`WHOOSH_EARSHOT`; your own plays
  as you swing, from your browser), and a hollow thunk with a dog-toy squeak when a swing lands on
  or near you, or is yours. It takes the place of the tick your shots make when they hit
- reloading: clicks, clacks and clunks that match each gun's act (`RELOAD_SOUNDS` in `reload.ts`): the
  magazine in and out, a hollow pop for each shell, a clink for each round, a pump, a bolt, a slap that makes the RPG
  ring like a pan, and a cork's pop, a plug and three glugs for the bubble gun. Yours are full volume, and others' are quieter and only within 18 units (`RELOAD_EARSHOT`; played by
  your browser, not from `cues.ts`)
- loot boxes: a soft two-note hum within 24 units of the nearest one (`HUM_EARSHOT`; played by your browser, not from `cues.ts`), which climbs and
  flutters as you open it, then a cork's "pock", a rattle and a happy run up as one bursts open, yours or within 70 units
- the bubble gun: a round, rising bloop as a bubble lets go (yours as you fire, or a quieter one within 70 units), a deep, wobbly bwoooop that climbs as one
  catches you, someone you fired at, or anyone within 70 units, a big, loud, wet pop with droplets pattering after it as that bursts, and a little pop as one that caught
  nobody bursts within 30 units (`FIZZLE_EARSHOT`)
- something a rocket destroyed within 70 units: a crack and a clatter of pieces, or for a tree a creak, a swish of leaves and a thud as it lands (played by your browser as it takes them off the map, not from `cues.ts`)
- vehicles: a door and an engine coughing into life as you get in, and a door as you get out; a big silly boing with a slide whistle as one launches someone, you, by you or near you; a
  crunch and a hubcap rolling away for a hard crash near you; and a splutter and a long sagging puff as one breaks down. Horns are heard up to 90 units away
  (`HONK_EARSHOT`): the go-kart goes meep-meep, the golf cart boops, the car goes ba-doo, the tricycle rings its bell, the bathtub quacks and the shopping cart beeps like a checkout. Yours honks as you press it
- engines (played by your browser every frame, not from `cues.ts`): the loudest one near you, up to 55 units away (`ENGINE_EARSHOT`), or your own. The go-kart buzzes, the golf cart whines and the car rumbles. The others have no engine: the tricycle squeaks, the bathtub gurgles and the shopping cart rattles, over a quiet hum
  (`ENGINE_PITCH`), higher the faster it goes, and tires squeal while it skids
- disguises: a swish of cloth and four tiptoeing notes as you find one, a soft puff with a slide down as you or anyone within 20 units turns into something, and the same puff with a
  slide up and a "ta!" as they come out
- finding ammo: a jingly handful of shells. A gun running out for good: a dry click and a droopy "aw"
- your hits landing, getting hurt, knocking someone out, and being knocked out
- sprinting: quick soft footsteps while you sprint on the ground, and a short puff of breath when
  your bar runs out (played by your browser, not from `cues.ts`)
- sliding: a low scrape along the ground that fades over about half a second, with a little
  whoosh on top, when you start a slide or someone within 30 units does (`SLIDE_EARSHOT`; played
  by your browser, not from `cues.ts`)
- a dance starting (yours, or anyone's within 40 units, `DANCE_EARSHOT`): a bouncy four-note
  square-wave tune with a cymbal tap
- pickups
- rocket blasts (quieter far away) and other people's shots nearby
- the zone starting to shrink
- the end: a fanfare if you won
- UFOs arriving (once, however many come; a spooky wobbling whistle over a low hum, heard by everyone) and leaving
  (a rising whistle and whoosh)
- alien lasers fired within 45 units (a "pew"), and aliens popping nearby or by your hand
  (a cartoon bloop)
- the sasquatch coming out (a deep, rumbling howl, heard by everyone), its swipes when they hit
  you or land within 70 units (a whoosh and a heavy thump), and your own shots bouncing off it
  (a dull thud)
- the sasquatch growling as it hunts (see below)
- other people bouncing on a pad within 70 units: a springy "boing" that swoops up and wobbles
- the giant pigeon landing (big wingbeats and a loud coo, heard by everyone), its flaps when
  they blow you or happen within 70 units (a deep whump and a rush of wind), panicking (a
  startled squawk and a frantic flutter, heard by everyone), and leaving by itself (a few calm
  wingbeats, heard by everyone)
- the giant pigeon cooing while it sits (see below)
- the pirate ship sailing in (a jaunty sea-shanty sting on a squeezebox over an oom-pah bass,
  heard by everyone) and sailing away (two rings of a ship's bell, heard by everyone)
- its cannons firing, when the ship is within 150 units (`CANNON_EARSHOT`; a deep boom across
  the water)
- a cannonball coming down within 40 units of you (`WHISTLE_EARSHOT`): a long falling whistle,
  louder as it drops, lasting its whole flight; then its landing within 70 units is a blast
  with a watery, sandy splash on top
- opening the treasure chest yourself: a bright, sparkly chime
- the garden gnomes coming alive (a chorus of squeaky giggles and a bouncy little march, heard by
  everyone), one popping by your hand, on you, or within 70 units (a squeaky rubber-toy boop and
  a papery burst), and the rest freezing (a falling slide and a stony clunk, heard by everyone)
- the tsunami's siren (a cartoon siren wailing up and down three times over a wash of surf,
  heard by everyone) and its wave crashing onto the beach (a long, deep, roaring whoosh, heard by
  everyone). Both play when the state's `at` passes the moment, like low gravity. It catching you
  or anyone within 70 units is a big bubbly sploosh with a little run of bloops.
- the kraken waking (a deep, slow, bubbly groan with a rumble under it, heard by everyone) and
  going back to sleep (a sleepy falling blub-blub-bloop, heard by everyone); a tentacle bursting
  up within 70 units (a whooshing gush of water); one slamming within 70 units or on you (a big,
  wet, rubbery splat and a thud); and one pulling back under within 70 units or after you shot it
  (a quick slurp and a bloop)
- the chicken rain starting (a racket of clucking from all over and a flurry of flapping wings,
  heard by everyone); a chicken landing within 30 units (`CHICKEN_EARSHOT`; a little bok-bok-bok
  cluck); one being bumped or startled within 30 (an indignant squawk and a flutter); an egg
  popping within 70 or on you (a sharp crack and a soft, splatty pop); and chickens vanishing
  within 30 (a soft, feathery poof and a last little cluck)
- the zoo animals bursting in (an alarm whoop, an ostrich's deep boom, a gorilla drumming its
  chest and a jungly hoot, heard by everyone) and being rounded up (two blasts on a whistle,
  heard by everyone); one bumping you or anyone within 70 units (a soft, springy thud); and your
  own shots spooking one (a startled honk and a scamper, no more than about three a second)
- the disco storm starting (a funky rising sweep and a bright chord), 10 s before it ends (three
  falling beeps), and ending (a record scratch), all heard by everyone
- low gravity starting (a dreamy swoop up with twinkly bells, heard by everyone) and ending (a
  deep, heavy thunk, heard by everyone). Both play when the state's `at` passes the moment,
  so they're on time for everyone.
- nightfall starting (a soft owl's "hoo, hoo-hoooo" over a chorus of chirping crickets, heard by
  everyone)
- the magic mushroom ring popping up (a run of soft pops, low to high, under a twinkle of bells)
  and shrinking away (a soft falling slide and one last sparkle), both heard by everyone; someone
  else bouncing off a cap within 70 units (a softer, rounder boing than a pad's; your own plays
  the moment your browser bounces you); eating a small mushroom, for you and anyone within 70
  units (a quick rising "bloop" for tiny, a deep wobbly "boing" for giant); and your size wearing
  off (a little pop)

Some sounds come from elsewhere:

- **Your own shots** play the moment you fire, from `sounds.ts`.
- **Your own bounce** boings the moment your browser throws you up, not when the server hears
  about it. Landing after it plays the usual landing thud.
- **The pigeon ride** (`sounds.ts`: `ride` and `wind`, called every frame): a soft whump each time its wings come down, timed from
  the same clock that moves them (`whumpsBy` in `ride.ts`), three coos (`RIDE_COOS`: setting off, halfway and goodbye), and
  wind that rises and falls. The pigeon is heard from up to 110 units away (`RIDE_EARSHOT`), so also as it flies off without you. The wind goes on more quietly as you
  float down, and dies away near the ground. Jumping off is a falling "wheee" and the whump of your parachute, the moment you press Jump.
- **The flamethrower** is a roar that's loudest when it's yours, and quieter for anyone else
  flaming within 40 units.
- **The sasquatch's growl** warns you it's near, from `sounds.ts` (`growl`), called every frame
  with how far it is from you across the ground. It starts once it's done roaring, and stops
  when you're knocked out, the fight ends, or it's gone. Each growl is a low, muffled buzz with
  a rattling flutter and a breathy rasp, picked from 4 variations (never the same twice in a
  row) at a slightly different pitch each time, separate from its roar.
  - **Over 60 units** (`GROWL_EARSHOT`): silent.
  - **40–60** (`GROWL_FAR`): a faint growl (volume 0.05) about every 10 s.
  - **10–40:** louder and more often as it gets closer, from volume 0.1 every 6 s at 40 to
    0.5 every 1.6 s at 10 (`GROWL_CLOSE`), and the same within 10.
  - Each gap is 30% longer or shorter at random (`GROWL_JITTER`), and shrinks at once if it
    closes in mid-gap.
  - **Within 5** (`SNARL_REACH`), about to swipe: heavy breathing or a short snarl between growls,
    about every 0.8 s (`SNARL_GAP`).
  - It doesn't pan left and right, because no sounds in the game do.
- **The giant pigeon's coo** comes from `sounds.ts` (`coo`), called every frame with how far it
  is from you across the ground, while it sits on its roof (not while it flies) and you're in
  the fight. Each coo is "hroo-roo-roooo": three round, warbling hoots, pitched low because it's
  enormous, a little differently each time.
  - **Over 110 units** (`COO_EARSHOT`): silent.
  - **Closer:** louder the closer it is, from volume 0.04 at 110 to 0.4 within 15
    (`COO_CLOSE`, `COO_VOLUME`).
  - About every 2.6 s (`COO_GAP`), each gap 35% longer or shorter at random (`COO_JITTER`).

- **The disco storm's dance music** comes from `sounds.ts` (`music`), called every frame with how
  loud it should be. It's our own four-bar loop at 120 beats a minute (`DISCO_BPM`): a kick on
  every beat, open hi-hats on the offbeats, claps on 2 and 4, an octave-jumping bass and short
  chord stabs. Each eighth note is set up a little ahead on the audio clock, so a slow frame
  never drags the beat. It's full volume out in the storm, fading to 0.3 of that 80 units inside
  the circle, and 0.22 of the game's volume at most. It stops when the disco ends.

## Slanted roofs

Houses (Suburbs), cabins (Forest) and huts (Island) have pitched roofs: houses and cabins a
ridge along the longer side, huts a four-sided point. (On a slope the whole building is higher up, on
its foundation: see "Hills".) They're solid, and the same shape for
what you see, where you stand and what stops shots (`ROOFS` and `Roof` in `arena.ts`).

- **Walls** are solid up to `h` (houses 4, cabins 4, huts 3.4). The roof sits on top, rising
  2.6 (houses), 2.2 (cabins) or 2.6 (huts) and hanging out past the walls by 0.6, 0.7 or 0.9.
- **Standing:** your feet are on the slope, wherever you are on it (`floorAt`). You can walk up
  it (a step lifts you up to 0.6, `ROOF_STEP`), and walking down follows it instead of hopping
  (`roofBelow`, used by `stepWalk`). Off the edge you fall. The server and your own browser
  (`self.ts`) run the same `stepWalk`, so they agree.
- **Shooting:** a roof is a solid wedge from the wall top up to the slope, so a shot hits it
  where it's drawn (`rayHit`). The eave's underside is open: shots pass under it.
- **Drawing:** the shingles are drawn from both sides, so no roof is ever see-through.

## Tree tops

Every tree has a flat round top you can land on from above (`crownTop` and `crownRadius` in
`arena.ts`, beside `trunkRadius` and `trunkHeight`). It's sized to the tree models in `world.ts`
(the fractal ones keep to the same outline),
so you stand on the leaves, and scales with the tree's size. At size 1:

| Tree | Top (up from its foot) | Radius |
|---|---|---|
| Leafy | 6.2 (the top of the big crown ball) | 1.6 |
| Pine | 6.5 (the top tier, below the point) | 1.0 |
| Palm | 6.1 (the middle of the fronds) | 1.5 |

- **Landing:** come down onto a top (from the pigeon's parachute, a pad's glide, or falling off
  something higher) and you stop on it, the same as a box's top or a roof. Landing packs the
  parachute away, with no damage.
- **Only from above:** a top only catches you once you're already at or above it (within 0.3, as
  box tops). Walking into a tree or jumping beside one still only meets the trunk.
- **Up there** you can walk, turn, aim, shoot, sprint, slide and jump. Once your middle goes past
  the top's radius you fall to the ground (no fall damage, no ledge-grab). A slide off the edge
  carries you off like a slide off a roof, and you can jump from tree to tree if you can make it.
- **People only:** tree tops are a floor for players and bots (`floorAt(..., crowns)`, passed by
  `stepFlight` and people's `isGrounded`). Chickens, gnomes, aliens, the sasquatch, zoo animals and
  dropped loot fall straight through the leaves to the ground, so loot never sticks out of reach.
- **Bots** don't aim for trees. One that lands on a tree walks off it the way it walks off a roof:
  `findWay` looks at head height, above the trunk, so the trunk below never blocks it.
- **Shots:** leaves still don't stop bullets (`rayHit` only knows trunks), so someone up a tree
  can be seen (`canSee`) and shot as usual, and can shoot back.
- **The tsunami** doesn't reach a tree top: it's well above the water.
- **Rockets** can bring a tree down, and whoever's up it. See "What rockets destroy".

## Quality levels

How much the game draws (`quality.ts`), so it looks its best on a strong computer and still runs
smoothly on a Chromebook or a phone. Everything else (the rules, the server, the bots, the sounds,
the controls and the camera) is the same at every level.

### The ladder

The graphics are a ladder of steps (`LADDER` in `quality.ts`), each one thing that can be
switched off on its own. Low has none, Medium is the first 7 (plain Bonk Royale on a computer
before the merge, with the lighter high-poly models, materials and rough hills), and High has them all (everything Bonk Royale HD had). From the bottom,
which is dropped last, to the top, which is dropped first:

| Step | What it adds | Level |
|---|---|---|
| `sharp` | up to 1.75 pixels per screen pixel, not 1 | Medium |
| `models` | the lighter high-poly models and maps, and simple ones far off (see "High-poly models") | Medium |
| `tufts` | grass tufts on the lawns, out to 70 units | Medium |
| `clouds` | 16 plain clouds | Medium |
| `shadows` | the sun casts shadows: a 2048×2048 map over 110 units | Medium |
| `materials` | people, weapons, creatures, vehicles, events, pickups and the maps look like what they're made of, with pictures 256 pixels across, up to 512 for walls with windows (see "Materials" and "The maps' surfaces") | Medium |
| `roughHills` | the big hills' rough ground, with corners down to half a unit apart, out to about 45 units (see "Rough ground") | Medium |
| `sharpest` | up to 2 pixels per screen pixel | High |
| `litClouds` | 30 rounder clouds lit by the sun, so their undersides are gray | High |
| `hdSky` | the sky drawn per pixel, with a thin bright band along the horizon, a warm haze round the sun and a sun bright enough to glow | High |
| `wind` | tree tops and grass tufts sway in the wind, a tree's twigs more than its limbs, and its leaves flutter | High |
| `sea` | the Island's sea gets a second, smaller set of ripples, and foam where the waves meet the sand | High |
| `thickGrass` | grass over twice as thick, drawn out to 95 units | High |
| `bigTextures` | what's still painted on canvases at twice the pixels: the sea's waves and foam, and grass tufts, with as much anisotropic filtering as the graphics card allows. The roads, walls and lawns go by `fullMaterials` | High |
| `fireLights` | 4 real lights from muzzle flashes, blasts, your own gun and dropped gifts | High |
| `fullModels` | the full high-poly models and maps up close | High |
| `fullMaterials` | those pictures at twice the pixels, with worn edges, mud on boots, a sheen on cloth and fur, a clear coat on car paint and wet skin, finer relief on what's close up, and reflections of the walls round you | High |
| `fineHills` | the big hills' rough ground down to an eighth of a unit, out to about 100 units | High |
| `bigShadows` | a 4096×4096 shadow map over 160 units | High |
| `finish` | the high-range picture with 4-sample edge smoothing, then tone mapping, grading and a vignette | High |
| `bloom` | the brightest parts glow: the sun, flashes, blasts, fire, tracers and lasers | High |

- **Low** (a Chromebook, a phone): 1 pixel per screen pixel, no edge smoothing, no shadows, no
  grass tufts, no clouds, no finishing pass, Bonk Royale's own simple models in flat colors, and simpler lighting (see "Low's lighting").
- **Medium:** edge smoothing by the screen itself, 1.75 pixels, shadows, tufts, clouds, the lighter models and materials, and the big hills' rough ground, less of it and closer in.
- **High:** all of the table. The edge smoothing is done by the finishing pass.

### Low's lighting

Since 1.20.0 (issue #592), to run faster on the Chromebook in "Picking the level". `stills/low.jpg` shows all four maps and a night at Low, before and after.

- **What it is** (`lighting.ts`): without the `materials` step, everything that takes light is lit as three.js's `MeshLambertMaterial` is. That's how much sun and sky falls on each pixel, and little else, in
  place of the realistic lighting of a `MeshStandardMaterial`. It goes with `materials`, so the rungs between Low and Medium have it too. Medium and High are as they were.
- **How it changes over:** they're the same materials either way, made with `litMaterial`, which has to be used in place of `new THREE.MeshStandardMaterial` (a test checks). Each one puts itself right just before it's drawn, so what's
  hidden, kept for later or not made yet is never wrong. three.js keeps both shaders, so only the first change to a level builds any, as before. The steps in both shaders have the same names, so other changes to them (`face`, `sway`, `fades`) go on either.
  Anything that sets `onBeforeCompile` has to call the one that was there first.
- **Matching the look:** everything has a slight pale sheen (`PALE`), as it had with the realistic lighting. Things that are smooth or metal, such as the sea, car windows and gun barrels (`SHINY`), still have the sun's glint and some sky in them, worked out more roughly.
  In the pictures each map is within 2% as bright as it was, and the night within 5%.
- **Bumps** on the surfaces are painted into their pictures when the map's built (`relief` in `textures.ts`), as if the sun was always from the same side. Before, the graphics chip worked them out again for every pixel, which took three more looks at the picture.
  The windows' shine in those pictures is gone. Bumps are a bit softer on tree tops and house walls than they were.

### What High adds, from Bonk Royale HD

- **Finishing each frame** (`finish.ts`, `finish` and `bloom`): the world and the gun in your
  hands are drawn into a high-range picture, with each edge smoothed by 4 samples
  (`EDGE_SAMPLES`), so anything brighter than white keeps its brightness. Then the brightest
  parts glow (bloom), ACES tone mapping brings it down to the screen, and the corners darken a
  touch (`VIGNETTE`). The same last step gives colors a little more richness and contrast
  (`SATURATION`, `CONTRAST`), leans the light parts warm and the dark parts cool (`WARMTH`), and
  adds half a shade of noise so the sky's gradient doesn't show steps. Without `finish`, the
  world is drawn straight to the screen, with tone mapping done in each material, as plain Bonk
  Royale always did; the finishing pass is only made while it's on.
- **Glow:** with bloom on, flashes, fire and tracers are 4 times brighter than white (`GLOW` in
  `createEffects`), music notes 3 times (`NOTE_GLOW`), so they glow. Without bloom they're plain,
  as they'd only look washed out. The glints in a ghost's eyes are always 3 times brighter than
  white (`GLINT` in `spooks.ts`); they're white either way.
- **Light from fire** (`fireLights`): muzzle flashes and blasts light up what's round them with
  real lights, and so does your own gun when it fires; a dropped gift lights the ground round it
  in a soft purple for half a second. There are always 4 of these lights, switched off between
  flashes, so the graphics card never has to rebuild its shaders mid-fight. They're only made
  when the step is on, and switching the step off hides them (one rebuild).
- **Shadows** (`bigShadows`): a 4096×4096 map covering 160 units round you, softer at the edges
  (radius 4). Below it, 2048×2048 over 110 (radius 3). Both use three.js's PCF shadows.
- **Sky** (`hdSky`, `createHdSky` in `world.ts`): see the table. The same sky lights the world
  and shows in shiny things. Without it, the sky is a gradient on a sphere's corners with a soft
  glowing disc for the sun (`createPlainSky`).
- **Surfaces** (`fullMaterials`): their pictures are twice the pixels Medium has, so roads and floors stay sharp at a slant
  (see "The maps' surfaces"). `bigTextures` does the same for what's still painted on canvases (`setTextureScale` in `textures.ts`).
- **Grass** (`thickGrass`): tufts are over twice as thick on the lawns and the Island, and drawn
  out to 95 units (`TUFT_RANGE`; 70 without, `THIN_TUFT_RANGE`). With wind on they're lit from
  above like the lawn they grow on, so a tuft with the sun behind it is green, not a dark smudge.
- **Wind** (`wind`, `sway` in `world.ts`, added to HD for issue #169): tree tops and grass tufts
  sway, the tips the most, neighbors together, with slow gusts rolling across the map. It's done
  on the graphics card, and tree shadows sway with them.
- **The sea** (`sea`): a second, smaller set of ripples drifts across the first, so the water
  doesn't look tiled, and white foam (`foam()` in `textures.ts`) washes in and out where the
  waves meet the sand.

### Picking the level

- **Where Auto starts** (`startingLevel`): Low on Chromebooks (`CrOS` in the user agent), with
  a phone-class graphics chip (Mali, Adreno, PowerVR, Apple GPU, Immortalis, Vivante, VideoCore
  or Tegra in `WEBGL_debug_renderer_info`), on phones and tablets (a touch screen as the main
  pointer, or Android, iPhone, iPad or Mobile in the user agent), and with 2 or fewer cores.
  High everywhere else. The Lenovo Chromebook M from issue #210 (MediaTek Kompanio 540, Mali-G57
  MC2, 8 cores) is caught by `CrOS` and by its Mali.
- **Stepping down while playing** (`easeOff` in `client.ts`):
  only on Auto, and only 6 s after the map is built (`SETTLE_MS`), while the graphics card
  builds its shaders. Each frame slower than 1/38 s adds its length to a count, and each faster
  one takes its length away (`addSlowness`); frames over 0.2 s (`HITCH`) are one-off hitches and
  don't count. When the count reaches 3 s (`SLOW_FOR`), the step at the top of what's still on
  is switched off, and the count starts again. On the kind of graphics chip in that Chromebook,
  the full-screen passes and the big shadow map cost far more than the pixel count, so they go
  first, and the pixels last. `bigTextures` only changes when the next map is built, so it goes
  along with the step under it (`stepDown`), and every step makes a difference straight away.
  Below Low, it draws 0.75 as many pixels across each time (`SHARPNESS_STEP`), down to 0.6 per
  screen pixel (`LEAST_SHARPNESS`).
- **Remembering it:** where Auto settled is saved in `localStorage` (`bonk-royale-z-settled`,
  `settle`) when it steps down and when the round ends, so the next round starts there instead
  of stuttering first. It never starts above where this kind of device starts. After 3 rounds in
  a row without stepping down (`CALM_MAPS`), it starts one step higher, to see if there's room,
  so one slow moment can't hold a fast computer down for good. A Chromebook or phone never
  climbs above Low this way.
- **Picked by hand:** Low, Medium or High starts there and stays there, whatever the device,
  with no stepping down. Picking one mid-round switches straight away. Picking Auto starts again
  from where the device starts and forgets where it settled.
- **Suggesting Auto** (`tip.ts`, issue #593): on Medium or High picked by hand, slow frames are counted just as on Auto, from
  6 s after the map is built and not on the pigeon ride (`canJudge`). When the count reaches 3 s, "Running slow? Try Auto quality"
  shows for 8 s (`TIP_LASTS`), at most once in a round, and only during the fight, not over the awards. Its button is the same as picking
  Auto by hand. It never shows on Low or Auto.
  - **Ignored twice:** when the 8 s run out it counts as ignored, saved in `localStorage` (`bonk-royale-z-tip-ignored`).
    After two in a row (`TIP_IGNORES`) it isn't shown again until Quality is changed, which sets the count back to 0. Rounds where it
    never came up don't count either way, and neither does one that ended before the 8 s were up.
- **What can't change mid-round:** the screen's own edge smoothing is chosen when the game
  starts (on unless the round starts at Low), and anything the map was built without (bigger
  textures, the map's high-poly things, grass tufts or thick grass, wind, the sea's extras) waits for the next map. Shadows,
  the materials, the sky, clouds, fire lights, the finishing pass and the pixel count follow the level straight
  away (`setRung` in `world.ts`, `applyRung` in `client.ts`), and switching anything off always
  works straight away.
- **On the beta site's frame counter** (the platform's frames-per-second counter in the top bar,
  only with test tools on): the game adds a line with `ctx.stats()` (`showStats` in
  `client.ts`) saying the level, the rung and the pixels per screen pixel, such as
  "Auto (Medium) · step 6/19 · 1.75× px". It changes whenever the level, rung or pixels do.

### Quality tuning

| File | Name | Value |
|---|---|---|
| `quality.ts` | `LEVELS` | Low 0 steps / Medium 7 / High all 21 |
| `quality.ts` | `mostSharpness` | Low 1 / Medium 1.75 / High 2 pixels per screen pixel |
| `quality.ts` | `LEAST_SHARPNESS` / `SHARPNESS_STEP` | 0.6 / 0.75, below Low |
| `quality.ts` | `SLOW_FRAME` / `SLOW_FOR` / `HITCH` / `SETTLE_MS` | 1/38 s / 3 s / 0.2 s / 6000 ms |
| `quality.ts` | `CALM_MAPS` | 3 calm rounds before Auto tries a step up |
| `tip.ts` | `TIP_LASTS` / `TIP_IGNORES` | 8 s / ignored 2 times in a row, and it stops |
| `lighting.ts` | `PALE` | at Low, the share of the sky's light and the sun's that everything reflects without coloring it: 0.045 / 0.02 |
| `lighting.ts` | `SHINY` | at Low, smoother than 0.5 or more of a metal than 0.2 and it still shines a bit |
| `textures.ts` | `SKY` / `SUN` / `DIM` | the light the surfaces' bumps are painted by at Low: the sky is 0.17 as bright as the sun / where the sun is over the ground and on walls / 0.96 as bright overall |
| `finish.ts` | `EDGE_SAMPLES` | 4 |
| `finish.ts` | `BLOOM_THRESHOLD` / `BLOOM_STRENGTH` / `BLOOM_RADIUS` | 2.2 / 0.55 / 0.45 |
| `finish.ts` | `VIGNETTE` | 0.28 |
| `finish.ts` | `SATURATION` / `CONTRAST` / `WARMTH` | 1.12 / 1.06 / 0.025 |
| `world.ts` | `SHADOWS` / `BIG_SHADOWS` | 2048 over ±55 / 4096 over ±80 |
| `world.ts` | `TUFT_RANGE` / `THIN_TUFT_RANGE` / `THIN_TUFTS` | 95 / 70 / 0.42 of the thick tufts, when thick grass is dropped mid-round |
| `world.ts` | `LEAF_SWAY` / `GRASS_SWAY` (units at the tips) | 0.16 / 0.08 |
| `world.ts` | `FOAM_WASH` (share of the foam's width) | 0.12 |
| `textures.ts` | `BIG_TEXTURE_SCALE` | 2 |
| `client.ts` | `GLOW` (in `createEffects`) / `NOTE_GLOW` | 4 / 3 |
| `materials.ts` | `PICTURE_SIZE` | each material's pictures: 256 pixels across at Medium / 512 at High |
| `materials.ts` | `DRAWN` / `SHARED` | each material's width, depth, sheen, wear, mud, clear coat and how much of a mirror it is (see "Materials") |
| `surfaces.ts` | `RECIPES` | each surface's pixels at High (half at Medium), repeats, depth, brightness, cells, drift and grit (see "The maps' surfaces") |
| `skyline.ts` | `SKYLINE_SIZE` / `REACH` / `LOWEST` / `EYES` / `WALLS` | 256 spots across the map / 50 / 2.3 / 1.3 / the color of what's in the way of the sky on each map |
| `world.ts` | `WET_SAND` | damp from 200 units out (`SHORE`), soaked from 206 |
| `detail.ts` | `FULL_RANGE` / `LIGHTER_RANGE` / `DETAIL_HOLD` | full models within 5 units / lighter ones within 32 / a version that's on stays on for 1.15 times as far |
| `detail.ts` | `POSE_LESS` | people further than 40 units off are posed at most 30 times a second / further than 80, 15 |
| `detail.ts` | `SQUARE_FULL_RANGE` / `SQUARE_LIGHTER_RANGE` | the map's squares: full within 5 units of a square's edge / lighter within 42 |
| `detail.ts` | `TREE_FULL_FADE` / `TREE_LIGHTER_FADE` | trees, one by one: full up to 17 units off, melting into the lighter version by 23 / lighter up to 42, melting into the simple one by 52 |
| `fractal.ts` | `VARIETIES` / `LEAFY` / `PINE` / `PALM` | 4 different trees of each kind / how each kind grows (see "Fractal trees") |
| `world.ts` | `LEAF_SWAY` / `LEAF_FLUTTER` | tree tops sway up to 0.16 / high-poly leaves flutter 0.22 of that on top |
| `detail.ts` | `PEOPLE_FULL` / `CROWD_FULL` / `CROWD_MOST` | 2 people in full at once / 3 of a crowd / 200,000 triangles for a whole crowd, shadows and all |
| `client.ts` | `BIG` / `GNOME_STEP` | how many times as far off each big thing keeps its detail: sasquatch 2.2, zoo animals 1.3, City pigeon 5, ride pigeon 7, UFOs, ship and kraken 8, disco ball 6, vehicles 1.4 / 1.5 units (lawn gnomes are picked again) |
| `squares.ts` | `SQUARE` / `HIGH_UP` | 35 units wide / past 12 up, everything counts as further away |
| `spooks.ts` | `ARM_FROM` / `ARM_LONG` / `HAUNT_LEAN` | where a ghost's arms join on / 0.15 along to their middle / 0.6 of the recorded lean shows |
| `spooks.ts` | `GLINT` | the glints in a ghost's eyes: 3 × as bright as white |

## Tuning

| Where | Setting | Value |
|---|---|---|
| `teams.ts` | `DOWN_SECONDS` / `HELP_SECONDS` / `HELP_HP` | out after 20 s down without help / 3 s to get someone up / with 30 health |
| `teams.ts` | `HELP_REACH` / `HELP_LEVEL` / `TEAM_GIFT` | beside someone is within 2.5 across / 2 up or down / a gift is worth 2 times as much to the ghost's own team |
| `mates.ts` | `CLOSE` / `CLOSE_FADE` / `EDGE` / `LANDING` | names fade within 5 / to 0.45 / this close to the screen's edge (0.06 of it) counts as off it / the landing ring is about 5 across |
| `bot.ts` | `TEAM_FAR` / `TEAM_WANDER` / `FOLLOW_JUMP` / `FOLLOW_LAND` | 40 / 16 / 0.25–1.1 s / 9 |
| `bot.ts` | `HELP_FROM` / `HELP_ALONE` / `HELP_BRAVE` / `HELP_STAND` | 90 / 26 / 9 / 1.6 |
| `arena.ts` | `HALF` / `SHORE` / `INLAND` | 210 (maps are 420 across) / 200 / 162 |
| `arena.ts` | `PICKUP_COUNT` / `SMG_COUNT` / `AMMO_COUNT` / `PICKUP_SPREAD` | 160 / 50 more / 45 more with limited ammo / 9 apart |
| `arena.ts` | `BUBBLE_GUN_COUNT` | 20 |
| `arena.ts` | `DISGUISES_ON` / `DISGUISE_COUNT` | two for each map / 28, half of each |
| `arena.ts` | `BUSH_COUNT` / `BUSH_SHARE` / `TRASHCAN_COUNT` | 130 in the Forest / 0.55 of Suburbs houses / 110 in the City |
| `disguise.ts` | `DISGUISE_AGAIN` / `DISGUISE_NOTICE` / `DISGUISE_NUDGE` / `DISGUISE_EARSHOT` | 3 s / 6 / 0.05 / 20 |
| `disguise.ts` | `TREE_SIZE` / `PALM_SIZE` / `CRATE_SIZE` / `BUSH` / `TRASHCAN` | 1.2 / 1.1 / 1.5 / 0.85 wide, 1.15 high / 0.42 wide, 1.15 high |
| `disguise.ts` | `BITS` / `DISGUISE_LOOKS` | what shots can hit of each / its icon and name, and where your camera sits |
| `disguise.ts` | `BOT_HIDE_CHANCE` / `BOT_HIDE_HURT` / `BOT_HIDE_SECONDS` / `BOT_POUNCE` / `BOT_SAW` | 0.3 / 0.12 a think / 8–20 s / 9 / 1.2 |
| `awards.ts` | `DISGUISE_HIDDEN` | 5 s |
| `bubble.ts` | `BUBBLE_SPEED` / `BUBBLE_RADIUS` / `BUBBLE_WOBBLE` | 18 a second / 0.5 / 0.45 to the side, 0.25 up and down |
| `bubble.ts` | `CATCH_RADIUS` / `CATCH_SECONDS` / `CATCH_HEIGHT` / `CATCH_AGAIN` | 1.4 / 3 s / 12 up / 3 s |
| `bubble.ts` | `leavesReach` (× the tree's size) | pine 1.9, leafy 2.2, palm 1.6 |
| `shared.ts` | `SPECS.bubble` | one a second, up to 20 damage from the fall, 40 reach |
| `bot.ts` | `BUBBLE_MIDDLE` / `BUBBLE_STAND` / `BUBBLE_LEAD` / `BUBBLE_POP_CHANCE` | 8–26 / 15 / 0.75 / 0.15 |
| `arena.ts` | `LOOT_COUNT` / `LOOT_SPREAD` / `LOOT_ROOM` | 12 / 55 / 2 |
| `loot.ts` | `LOOT_OPEN_SECONDS` / `LOOT_OPEN_REACH` / `LOOT_THINGS` | 1 s / 2.4 / 3 |
| `loot.ts` | `LOOT_WEIGHTS` | shotgun, health, shield, armor 3 each; SMG, sniper, RPG, bubble gun 2 each |
| `loot.ts` | `LOOT_AMMO` | a big ammo box gives 2 times an ordinary one |
| `loot.ts` | `LOOT_TOSS` / `LOOT_POP` / `LOOT_FROM` / `LOOT_WAIT` | 3.2 out / 6 up / from 0.8 high / 0.6 s |
| `vehicles.ts` | `VEHICLES` | each one's health, top speed, gas, turning, grip, bounce, wobble, downhill speed, size, seats and weight: see "Vehicles" |
| `vehicles.ts` | `DRIVE_BRAKE` / `DRIVE_COAST` / `DRIVE_EMPTY` | 30 / 6 / 14 a second, each second |
| `vehicles.ts` | `GAS_FULL` / `SKID_SPEED` | 0.55 of the way / sliding sideways over 3.2 |
| `vehicles.ts` | `VEHICLE_LAUNCH` / `VEHICLE_LAUNCH_ON` | 22 up / at least 8 on |
| `vehicles.ts` | `CRASH_SPEED` / `CRASH_HURTS` | 9 / 1.5 for each unit a second over |
| `vehicles.ts` | `RAM_SPEED` / `RAM_DAMAGE` / `RAM_FULL` / `RAM_AGAIN` / `RAM_CREDIT` | 6 / 10–30 / 19 / 2 s / 3 s |
| `vehicles.ts` | `RAM_SHOVE` / `RAM_UP` | 14 and 1.1 of its speed across / 6 and 0.3 of its speed up |
| `vehicles.ts` | `TIP_SECONDS` / `TIP_BLAST` / `BLAST_SHOVE` / `DRIVER_SHOVE` | 1.3 s / 2 / 13 / 0.45 |
| `vehicles.ts` | `STUCK_REACH` / `STUCK_SECONDS` | under 1.2 / for 2.5 s |
| `vehicles.ts` | `ENTER_REACH` / `ENTER_SECONDS` / `HOP_OFF_SECONDS` / `ENTER_SPEED` / `HONK_EVERY` | 2.9 / 0.25 s / 0.5 s / 4 / 0.35 s |
| `vehicles.ts` | `HILL_DRAG` / `HILL_SLOWEST` / `HILL_STEEP` / `WOBBLE_EVERY` | 1.1 / 0.6 / 1 in 7 / 7 |
| `vehicles.ts` | `SEATED` / `SEATED_EYE` | 1.25 tall / 1.05 up, from the seat |
| `camera.ts` | `SEAT_BACK` / `SEAT_UP` | 1.9 / 0.6 further than on foot |
| `arena.ts` | `VEHICLES_ON` / `VEHICLE_SPREAD` / `VEHICLE_ROOM` / `VEHICLE_AHEAD` | 16 a map / 45 / 1.6 / 14 |
| `match.ts` | `HOP_OUT` / `HOP_BROKEN` / `WASH_SPIN` | 3 up / 7 up / 1.6 radians a second |
| `bodywork.ts` | `CHASE` / `CHASE_PITCH` / `CHASE_TURN` / `CHASE_WAIT` / `CHASE_FOV` | 5.2–7.4 back and 1.7–2.2 up / -0.2 / 4.5 / 1.2 s / 9 degrees |
| `garage.ts` | `SHOW` / `DETAIL` / `ARROW_SHOW` | 170 / 60 / 130 |
| `bot.ts` | `VEHICLE_FAST` / `VEHICLE_DODGE` / `VEHICLE_BEHIND` / `VEHICLE_CLEAR` | 4 / 14 / 6 / 1.6 |
| `bot.ts` | `RIDE_CHANCE` / `RIDE_TRIP` / `RIDE_REACH` / `RIDE_ALONE` / `SPIN_CHANCE` | 0.75 / 25 / 45 / 18 / 0.2 |
| `bot.ts` | `RIDE_LASTS` / `RIDE_THERE` / `RIDE_FIGHT` / `RIDE_IN` / `RIDE_SOUND` / `BOARD_GIVE_UP` / `RIDE_SKIP` | 35 s / 9 / 25 / 10 / 0.3 / 12 s / 40 s |
| `bot.ts` | `HOP_REACH` / `HOP_BORED` / `HOP_AGAIN` | 16 / 6 s / 12 s |
| `chauffeur.ts` | `LOOK` / `CHECK_EVERY` / `CHECK_FAR` / `BACK_UP` | 15 / 1.6 s / 2.2 / 1 s |
| `cues.ts` | `ENGINE_EARSHOT` / `ENGINE_VOLUME` / `ENGINE_PITCH` / `HONK_EARSHOT` | 55 / 0.13 near, 0.07 yours / 42–340 Hz / 90 |
| `rumble.ts` | `RUMBLE_RAM` / `RUMBLE_CRASH` | 160 ms / 220 ms |
| `use.ts` | `USE_LEVEL` | 2 (nothing further above or below you can be used) |
| `cues.ts` | `HUM_EARSHOT` / `HUM_VOLUME` | 24 / 0.07 |
| `client.ts` / `models.ts` | `LOOT_DETAIL` / `LOOT_BEAM` | 80 (further off, only the beam is drawn) / 0.24 |
| `bot.ts` | `BOX_REACH` / `BOX_ALONE` / `BOX_STAND` / `BOX_GIVE_UP` | 45 / 30 / 1.6 / 15 s |
| `ammo.ts` | `AMMO` | loaded, spare, reload time and box for each gun: see "Ammo and reloading" |
| `ammo.ts` | `SWITCH_AFTER` / `TIME_TO_RELOAD` / `NEARLY_OUT` | 0.3 s / a third of a load / half a load |
| `reload.ts` | `SHELLS` / `ROUNDS` / `RELOAD_EARSHOT` | 4 / 4, just for show / 18 |
| `arena.ts` | `ROOFS` (rise / overhang) | house 2.6 / 0.6, cabin 2.2 / 0.7, hut 2.6 / 0.9 |
| `arena.ts` | `ROOF_STEP` | 0.6 |
| `arena.ts` | `crownTop` / `crownRadius` (× the tree's size) | leafy 6.2 / 1.6, pine 6.5 / 1.0, palm 6.1 / 1.5 |
| `arena.ts` | `HILLS` (how many / big ones / the others' radius) | Island 9 / 3 / 26–50, Forest 16 / 5 / 26–58; the City and the Suburbs have `RISES` |
| `arena.ts` | `RISES` (how many / radius / how high) / `RISE_STEEP` | City and Suburbs up to 8 / 60–110 / 1.5–4 / never steeper than 0.06 |
| `arena.ts` | `MAIN_RISE` / `RISE_APART` / `RISE_EDGE` | the first is at least 80 in radius and 2.8 high, and a street climbs 2 on it / middles at least 0.45 of their radii added together apart / 12 inside the map's edge |
| `arena.ts` | `RISE_FELT` / `PAD_TILT` / `PAD_TILT_RISE` | vehicles feel a quarter of a rise's slope / a pad's ground is within 0.2 of level on a map with hills, and 0.4 on one with rises |
| `arena.ts` | `HILL_STEEP` / `HILL_APART` | height is 0.1–0.19 of the radius / middles at least 0.7 of their radii added together apart |
| `arena.ts` | `HILL_BEACH` / `HILL_EDGE` | 8 inside the Island's grass / 12 inside the Forest's edge |
| `arena.ts` | `BIG_APART` / `BIG_CLEARING` | big hills' middles at least 0.8 of their radii added together apart / 16 clear in the middle of the Forest |
| `arena.ts` | `TREE_STEEP` / `PICKUP_STEEP` / `VEHICLE_BANK` / `CLEARING_TILT` | 0.5 / 0.45 rise over run / 1.2 across 4 / 3 across a clearing |
| `arena.ts` | `GROUND_STEP` / `GROUND_STEEPEST` | shots check the ground every 0.75 close to it / never steeper than 1 |
| `hills.ts` | `BIG_TALLEST` / `BIG_HEIGHT` / `BIG_STEEP` | the tallest 22.5–25, the others 16–18.5 before gullies are cut / at most 0.67 rise over run (34 degrees) |
| `hills.ts` | `RIDGES` / `EASY_STEEP` / `RIDGE_STEEP` / `SHOULDER_CHANCE` | 3–5 / 0.37–0.41 / 0.4–0.48 / 0.65 |
| `hills.ts` | `GULLIES` / `GULLY_DEEP` / `GULLY_STEEP` / `GULLY_SIDES` | up to 3 / 2.2–3.4 / floor at most 0.58 steep / sides at least 0.32 |
| `valleys.ts` | `VALLEYS` (deep / long / half how wide the floor is / how steep) | the main one 11.6–13.2 / 128–172 / 5.5–8.5 / 0.54–0.645, another 7.6–9.3 / 98–134 / 7.5–11 / 0.45–0.61, a third 7.6–8.4 / 94–104 / 7.5–9 / 0.52–0.58 |
| `valleys.ts` | `THIRD_CHANCE` / `EASY_WAY` / `WIND` / `BENDS` | 0.75, if it fits / 0.345 rise over run / winds 0.42–0.7 rad either side / 0.9–1.4 bends |
| `valleys.ts` | `SHELF_CHANCE` / `SHELF_DOWN` / `SHELF_WIDE` / `SHELF_LONG` | 0.75, and always on one side / 0.42–0.6 of how deep it is / half as wide as 3–4.2 / 22–38 |
| `valleys.ts` | `BITES` / `BITE_DOWN` / `GULLY_SIDES` / `GULLY_WIDE` | 3–5 / 1.8–4.2 down / 0.5 / 3 either side of its middle |
| `valleys.ts` | `FOOT` / `BLEND` / `RIM` | how rounded: 4 / 2 / 4 |
| `arena.ts` | `VALLEY_CLEARING` / `VALLEY_APART` | 26 from the very middle / ordinary hills' middles at least 0.72 of their radius from anywhere that's dug out |
| `arena.ts` | `VALLEY_ROCKS` / `VALLEY_LOGS` / `VALLEY_TREES` | 3–5 / 2–3 / 6–10 on each floor first |
| `hills.ts` | `FLAT_TOP` / `CREST` / `BLEND` / `FOOT` | 16–23 across / 3 / 3 / 3 |
| `bumps.ts` | `BUMP` | the rough ground goes at most 0.2 up or down |
| `bumps.ts` | `BUMP_WIDE` / `BUMP_PIXELS` / `PATCH_WIDE` / `PATCHES` | one picture is 14 units wide / 1024 pixels across at High, 512 at Medium / laid from another of 3 parts over blotches in a picture 149 units wide |
| `bumps.ts` | `FOOT` | none where a big hill is under 1 high, all of it from 3.5 |
| `bumps.ts` | `CLEAR` / `EASE` | clear round boxes 0.6, clearings 0.5, pads 3, pickups 1.1, loot boxes 1.6, vehicles 2.4, trunks 0.15, bushes 0.9 (and up to 1.4 more, so it's certain) / back over 1.6 |
| `bumps.ts` | `REACH` | how close each level comes in: 105 / 52 / 24 / 9 units at High (corners 1, 0.5, 0.25 and 0.125 apart), 46 / 20 at Medium (1 and 0.5) |
| `bumps.ts` | `MELT` / `SINK` | a level melts into the next over 0.7–0.95 of its reach / the bumps sink away over 0.5–0.95 of the furthest |
| `world.ts` | `HILL_LOOK` | bare earth from 0.42 steep, all of it by 0.66 / 0.1 shows through the fog, from 3 up to 20 high / in a valley, bare from 0.33 to 0.55 steep, and mossy from 3 to 8 deep |
| `arena.ts` | `SLOPE_STEP` / `BOX_TILT` | 1 (most a step downhill follows the ground) / 0.8 (or half its height) |
| `arena.ts` | `LEDGE` | you step up 0.3 by yourself, which is more than any leaning top rises in a step |
| `arena.ts` | `RAISE` / `BARE` / `CROSSING` | drawn over the plain ground: lawns 0.005, sand and paths 0.01, roads 0.02, sidewalks 0.04 / which is itself 0.02 under 0 where it's flat, sand on the beach too / where two roads cross, one is 0.004 higher |
| `ground.ts` | `STANDS` | how each kind of thing stands, how big its foot is, and how much higher one side of its ground can be: 2.5 for office buildings, 1.5 for houses, 0.8 for fountains, 3 for fences, 1.2 for hedges, and `BOX_TILT` for the rest |
| `lean.ts` | `RUN_STEP` | a fence or a hedge follows the ground in steps of at most 2.5 |
| `world.ts` | `GROUND_CELL` / `RISE_CELL` / `PAINT_RAISE` / `EDGE_DEEP` | the Forest's ground has corners every 2 units / the City's and the Suburbs' every 2.5 / paint is 0.016 over its road / the low wall round the map goes 0.05 into the ground |
| `world.ts` | `LAP` / `NUDGE` | on a rise, the ground under a road or a lawn isn't drawn, except 0.05 in from its edges / how many of the depth buffer's steps each layer is nudged, so none flickers through another |
| `lean.ts` | `LOOK` / `PRESSED` / `MESH` | the ground's looked at every 0.3 under something / everything leaning is pressed 0.02 into it / and as deep as a crest 1.1 out either way could be cut off |
| `arena.ts` | `FLOOR_ROUND` / `FLOOR_CLEAR` / `FOOT_DEEP` | a building stands 0.02 clear of the highest ground within 0.75 of its walls / its foundation goes 0.3 into the ground |
| `world.ts` | `FOUNDATION` | a cabin's stones 0.62 by 0.3, a hut's boards 0.42 wide / 0.2 and 0.16 out past the walls |
| `models.ts` | `MARKER_CELL` / `MARKER_LIFT` | a target circle's corners are 0.28 apart / it lies 0.06 clear of the ground |
| `scorch.ts` | `SCORCH_NEAR` / `SCORCH_MOST` / `SCORCH_SIZE` | a rocket marks what's within 0.95 / the server keeps the newest 60 marks / how far one reaches from its middle: 2.1 on the ground, 1.6 on flat things, 1.1 round a trunk or a log |
| `scorch.ts` | `LIFT` / `ROUGH` / `MADE_OF` | a mark is 0.03 over the ground as it's drawn / stones and roots up to 0.15 over it don't show through / what flies off each kind of thing, and how far what's drawn on it stands out |
| `scorches.ts` | `SCORCHES_AT` / `SCORCH_FADE` / `SCORCH_FADING` | 12 marks at Low, 30 at Medium, 60 at High / the oldest fades over 1.5 s / at most 4 fading at once on top of those |
| `scorches.ts` | `SCORCH_CELLS` / `SCORCH_PIXELS` / `NEARER` | 6 squares across at Low, 8 above, where a mark bends / each picture is 64 pixels at Low, 128 above / a mark's drawn 0.002 nearer for each unit it's off |
| `scorches.ts` | `BITS_AT` / `BITS_MOST` / `BITS` / `BIT_LASTS` | 10, 20 and 32 bits a rocket / 128 at once / each kind's colors, shape, size and how fast it falls / 1.1–1.9 s |
| `smash.ts` | `ROCKETS` / `BIG_TREE` / `TREE_LEAN` | how many rockets each kind of thing takes (see "What rockets destroy") / trees of 1.2 and up take two / after the first, one leans 0.13 across for each unit up |
| `rubble.ts` | `PIECES_AT` / `PIECES_MOST` / `PIECE_LASTS` / `STUFF` | 5, 10 and 16 pieces from something small, 10, 20 and 32 from a tree or a shed / 360 at once / 1.6–2.7 s / each kind's colors, size and how fast it falls |
| `rubble.ts` | `FALL_SECONDS` / `LEAN_SECONDS` / `FALL_SHORT` / `FALL_LONG` | a tree of size 1 takes 1.1 s to fall, longer if it's bigger / 0.45 s to start leaning / it stops 0.16 rad short of the ground / 5 units of it, for its size, can catch on a wall |
| `world.ts` | `STUMP` / `SCORCHED_LEAVES` | a stump is 0.3 high, for its tree's size / the color a scorched tree's leaves go most of the way to |
| `cracks.ts` | `DAMAGED` / `WRECKED` / `HIT_NEAR` | 2 rockets / 5 / one counts within 1.5 |
| `cracks.ts` | `CRACK_SIZE` / `CRACK_FULL` / `SAME` | cracks reach 3 from a hit, and 3.8 once it's badly damaged, 0.35 more for each extra rocket in the same place / down to 0.68 of that on a building less than 9 wide / within 1.6 is the same place |
| `cracks.ts` | `WINDOWS_NEAR` / `WINDOWS_MOST` / `TRIM_GONE` | windows within 2.8 break, then 4.2 / 16 in a building / trim's gone for 0.75 round a hit, then 1.05 (twice that for an office block's) |
| `cracks.ts` | `RUBBLE_HIGH` / `RUBBLE_OUT` | no piece is higher than 0.34 / up to about 2.5 from the wall |
| `crackwork.ts` | `RUBBLE_AT` / `SMOKE_AT` / `CRACK_PIXELS` | 6, 16 and 28 pieces a building / 0, 4 and 8 trails at once / each picture is 256 pixels at Low, 512 above |
| `crackwork.ts` | `SMOKE` / `SMOKE_HOLD` | 16 puffs a trail, 7 s each, rising 9 units, from buildings within 130 / one that's smoking counts as 0.75 as far off |
| `world.ts` | `LOOSE` / `LOOSE_LEAST` | the trim an office block can lose / at least the 2 nearest pieces to each hit |
| `arena.ts` | `PAD_COUNT` / `PAD_SPREAD` / `PAD_ROOM` / `PAD_RADIUS` | 10 / 50 / 7 / 1.7 |
| `physics.ts` | `LAUNCH` / `CHUTE_OPENS` / `PAD_COOLDOWN` | 36 a second (tops out about 27 up) / 3 a second / 1 s |
| `match.ts` | `PICK_SECONDS` / the ride / `GAME_SECONDS` | 12 / 15 (`RIDE_SECONDS` in `ride.ts`) / 360 s |
| `shared.ts` | `DONE_SECONDS` / `AWARDS_READ` | 7 s / 5 s more with awards |
| `shared.ts` | `AWARDS_AFTER` / `AWARD_POP` | 0.4 s / 0.15 s |
| `awards.ts` | `AWARDS_MOST` / `AWARDS_FEWEST` | 5 / 3 |
| `awards.ts` | `SHARP_RANGE` / `GLIDER_AIR` / `TANK_TAKEN` / `ARMORED_GEAR` / `MARATHON_WALK` | 30 m / 4 s / 60 / 50 / 80 m |
| `awards.ts` | `PACIFIST_LASTED` / `PACIFIST_SHOTS` | 40 s (and half the fight) / 30 |
| `match.ts` | `PICKUP_BACK_AFTER` / `DROP_LASTS` / `PICKUP_REACH` | 30 s / 60 s / 1.7 |
| `match.ts` | `HIT_RADIUS` / `MAX_REWIND` | 0.75 / 0.35 s (also limits how far in the past others are drawn) |
| `playback.ts` | `DELAY_MS` / `SPARE_MS` | 100 ms, the delay when steady and the least it is / 30 ms to spare at its longest |
| `playback.ts` | `LATE_ROOM` / `LATE_FADE` | 1.5 times how late updates are / 0.97 of it kept after each |
| `playback.ts` | `GROW` / `SHRINK` / `SHRINK_FAST` | 150 / 30 / 150 ms a second (the last when the round trip gets longer) |
| `playback.ts` | `DRIFT` / `MOST_DRIFT` | each late update moves the browser's idea of the server's clock by 1% of how late it was / 0.5 ms at most, so a stall hardly counts |
| `playback.ts` | `SKIP` / `AFRESH` | 300 ms behind skips ahead / 1,000 ms out starts the timing afresh |
| `client.ts` | `DELAY_MOVED` | 10 ms: while firing, tells the server each time the delay changes by this |
| `match.ts` | `ZONE_START` / `ZONE_STAGES` / `ZONE_DRIFT` | 305 / see the zone table / 74 |
| `match.ts` | `WHOLE_MAP` | a circle of 430 round the middle: the "zone" with the storm off, wide enough that places picked in the middle 0.6 of it still reach the corners |
| `disco.ts` | `DISCO_LASTS` | 95 s: a forced disco storm with the storm off, the same as the rest of the 1st zone stage |
| `ride.ts` | `RIDE_SECONDS` / `RIDE_BOARD` / `RIDE_LEAVES` | 15 / 1 / 8 s |
| `ride.ts` | `RIDE_HEIGHT` / `RIDE_REACH` / `RIDE_DRIFT` | 70 up / sets off and ends 180 from the middle / passes within 45 of it |
| `ride.ts` | `SEAT_WIDE` / `SEAT_GAP` | 1.5 across / 1.75 front to back |
| `ride.ts` | `FLAP_EVERY` / `FLAP_BEATS` / `FLAP_ROUND` / `RIDE_COOS` | a beat every 0.9 s / 4 beats / then a glide, 5.4 s in all / coos at 1.4, 7.8 and 14.4 s |
| `camera.ts` | `RIDE_BACK` / `RIDE_UP` / `RIDE_PITCH` | 15 / 5.5 / starts looking down 0.42 rad |
| `client.ts` | `LEAP_EASE` / `PICKUP_DETAIL` | 0.8 s / 62 (further off, only a pickup's ring is drawn) |
| `world.ts` | `FOG_HIGH` | the fog reaches 300 from up on the pigeon |
| `bot.ts` | `LAND_OUT` / `LAND_GUN` / `LAND_EDGE` | 15–65 to one side / 25 / 15 in from the edge |
| `match.ts` | `TEST_SOON` | 10 s: when forced UFOs, a forced sasquatch, a forced pigeon, a forced pirate ship, a forced gnome uprising, a forced tsunami, a forced kraken, forced chicken rain, a forced disco storm, forced low gravity, forced zoo animals, forced nightfall or a forced mushroom ring turn up (beta test options) |
| `match.ts` | `SHOVE_STEP` | 0.5: a knock back that moves you further than this in a tick is split into steps this long, so it can't carry you through a wall |
| `shared.ts` | `SPECS` | see the weapons table |
| `mallet.ts` | `MALLET_WIDE` / `MALLET_TALL` | 0.6 rad either side / 0.8 rad above or below |
| `mallet.ts` | `MALLET_SHOVE` / `MALLET_SHOVE_UP` | 30 a second (about 6 units in all) / 7 up |
| `mallet.ts` | `SWING_LASTS` / `STRIKE` | 0.55 s, just for show: it lands at once / it's seen to come down 0.15 s in |
| `mallet.ts` | `CHOP_RAISED` / `CHOP_LANDS` | how far through the recorded chop it's raised right up / and lands: 0.375 / 0.75 |
| `shared.ts` | `MAX_HP` / `MAX_SHIELD` / `MAX_ARMOR` / `ARMOR_SOAKS` | 100 / 50 / 50 / 0.5 |
| `shared.ts` | `ROCKET_SPEED` / `BLAST_RADIUS` / `BOOST` | 45 / 5.5 / health 40, shield 25, armor 25 |
| `physics.ts` | `WALK_SPEED` / `JUMP` / `GRAVITY` / `GLIDE_FALL` | 9 / 8.8 / 24 / 7 |
| `bot.ts` | `FIRST_SHOT` / `BURST` | 15–25 / 0.8–1.8 s |
| `bot.ts` | `BOT_SKILLS` | reactions, rests and aim for Easy, Normal and Hard: see the table in "Bots" |
| `bot.ts` | `SIGHT` / `LOOT_REACH` | 75 / 60 |
| `bot.ts` | `GUN_REACH` / `MALLET_FIGHT` | 120 / 10 |
| `bot.ts` | `LOW_LOADS` / `ENOUGH` / `KEEP_LOADS` / `AMMO_REACH` | 2 / 5 / 1 full loads / 90 |
| `bot.ts` | `SAVE_AMMO` / `AIM_CLOSE` | SMG 50, shotgun 24 / 1.2 |
| `bot.ts` | `REST_RELOAD` / `RELOAD_ROOM` | 0.4 of a load / 12 |
| `bot.ts` | `MALLET_CLOSE` / `MALLET_STAND` / `MALLET_SWING` / `MALLET_LEVEL` | 4 / 2 / 3.4 / 2.5 up or down |
| `bot.ts` | `GNOME_BONK_BACK_OFF` | 1.7 |
| `bot.ts` | `DODGE_REACH` / `DODGE_SHARE` | 14 / 0.6 of lasers |
| `invasion.ts` | `UFO_CHANCE` / `UFO_WINDOW` | 1 in 3 / 30–180 s into the fight |
| `invasion.ts` | `UFO_COUNTS` / `UFO_APART` | 1 UFO 50%, 2 35%, 3 15% / 40 units apart |
| `invasion.ts` | `UFO_HEIGHT` / `UFO_ARRIVE` / `UFO_STAYS` / `UFO_LEAVE` | 45 / 5 s / 60 s / 5 s |
| `invasion.ts` | `UFO_SPOT` / `BEAM_EVERY` / `BEAM_SPEED` | 0.6 of the next circle / 0.6 s / 14 a second |
| `invasion.ts` | `alienCount` | 4, 5 from 3 people, 6 from 6 people, for one UFO |
| `invasion.ts` | `EXTRA_UFO_ALIENS` / `ALIEN_CAP` | each extra UFO adds 0.6 of one UFO's aliens / 12 in all |
| `invasion.ts` | `ALIEN_HP` / `ALIEN_HEIGHT` / `ALIEN_GUN` / `ALIEN_SPEED` / `ALIEN_KEEP` | 60 / 1.5 / 0.7 / 0.65 of walking / 9 |
| `invasion.ts` | `ALIEN_SIGHT` / `ALIEN_REACTION` / `ALIEN_EVERY` / `ALIEN_WOBBLE` / `ALIEN_LEAD` | 50 / 0.8–1.4 s / 1–1.6 s / 0.05 rad / 0.6 |
| `invasion.ts` | `LASER_DAMAGE` / `LASER_SPEED` / `LASER_LASTS` | 10 / 26 / 2.2 s |
| `invasion.ts` | `ALIEN_DROPS` | health 30%, shield 30%, armor 20%, weapon 20% |
| `sasquatch.ts` | `SQUATCH_CHANCE` / `SQUATCH_WINDOW` / `SQUATCH_AWAY` / `SQUATCH_ROAR` | 1 in 2 Forest games / 30–200 s into the fight / 40 / 1.5 s |
| `sasquatch.ts` | `SQUATCH_HEIGHT` / `SQUATCH_RADIUS` / `SQUATCH_SPEED` | 3.9 / 1.1 / 0.85 of walking |
| `sasquatch.ts` | `SQUATCH_REACH` / `SQUATCH_DAMAGE` / `SQUATCH_SWIPE_EVERY` | 2.7 / 45 / 1.5 s |
| `sasquatch.ts` | `SQUATCH_SHOVE` / `SQUATCH_SHOVE_UP` / `SQUATCH_SHOVE_FADE` | 14 a second / 5 up / fades at 5 (about 2.8 units) |
| `sasquatch.ts` | `SQUATCH_BORED_AFTER` / `SQUATCH_BORED_FOR` / `SQUATCH_ZONE_SLACK` | 12 s / 10 s / 8 |
| `pigeon.ts` | `PIGEON_CHANCE` / `PIGEON_WINDOW` / `PIGEON_ROOFS` / `PIGEON_NEAR` | 1 in 3 City games / 30–200 s into the fight / roofs 6–32 tall / 70 |
| `pigeon.ts` | `PIGEON_ARRIVE` / `PIGEON_LEAVE` / `PIGEON_FLY_FROM` / `PIGEON_FLY_UP` / `PIGEON_STAYS` | 4 s / 4 s / 120 / 50 up / 60 s after landing |
| `pigeon.ts` | `PIGEON_HEIGHT` / `PIGEON_RADIUS` / `PIGEON_HP` | 9 / 3.2 / 400 |
| `pigeon.ts` | `PIGEON_FLAP_EVERY` / `PIGEON_FLAP_WARN` / `PIGEON_FLAP_LASTS` | 4–7 s / 0.6 s / 1.4 s |
| `pigeon.ts` | `PIGEON_GUST_REACH` / `PIGEON_GUST` | 32 / 60 a second up close, fading to nothing at 32 (about 12 units up close, 4–6 at 15–20 away) |
| `pigeon.ts` | `PIGEON_LOOT` / `PIGEON_LOOT_KINDS` / `LOOT_OUT` | 6 / health 3, shield 3, armor 2, shotgun, sniper and RPG 1 each, bubble gun 0.7 / lands 3 out from the wall |
| `cues.ts` | `COO_EARSHOT` / `COO_CLOSE` / `COO_VOLUME` / `COO_GAP` / `COO_JITTER` | 110 / 15 / 0.04 to 0.4 / 2.6 s / ±35% |
| `bot.ts` | `PIGEON_WATCH` / `PIGEON_WATCH_FROM` | 90 / 8 past where the loot lands |
| `pirates.ts` | `PIRATE_CHANCE` / `PIRATE_WINDOW` | 1 in 3 Island games / 30–120 s into the fight |
| `pirates.ts` | `SHIP_ORBIT` / `SHIP_FAR` / `SHIP_ARRIVE` / `SHIP_LEAVE` / `SHIP_STAYS` / `SHIP_TURN` | 235 / 340 / 8 s / 8 s / 60 s / 0.05 radians a second |
| `pirates.ts` | `CANNON_EVERY` / `CANNON_VOLLEY` / `CANNON_AIMED` / `CANNON_MISS` / `CHEST_GUARD` | 1.5–2.5 s / 3–5 a broadside / 6 in 10 at someone / up to 4 / 20 from the chest |
| `pirates.ts` | `CANNON_FLIGHT` / `CANNON_ARC` / `CANNON_LOFT` / `CANNON_BLAST` / `CANNON_DAMAGE` | 2.6 s / 22 / 0.2 a unit traveled / 5 / 40, down to 40% at the edge |
| `pirates.ts` | `CHEST_RING` / `CHEST_WEAPONS` / `CHEST_ARMOR` | 172 from the middle / sniper, RPG / 50 |
| `cues.ts` | `CANNON_EARSHOT` / `WHISTLE_EARSHOT` | 150 from the ship / 40 from where it lands |
| `bot.ts` | `CHEST_HUNT` / `CANNON_DODGE` / `CANNON_NOTICE` | 110 / 7.5 / 6 in 10 |
| `arena.ts` | `GNOME_SHARE` | 0.55 of Suburbs houses try for a lawn gnome (6 in 10 out front, the rest out back) |
| `gnomes.ts` | `GNOME_CHANCE` / `GNOME_WINDOW` / `GNOME_COUNT` / `GNOME_AWAY` | 1 in 3 Suburbs games / 30–200 s into the fight / 6–10 / 12 from everyone |
| `gnomes.ts` | `GNOME_WAKE` / `GNOME_HOP` / `GNOME_SPEED` / `GNOME_SIGHT` / `GNOME_LASTS` | 1.2 s / 5 a second up / 0.5 of walking / 80 / 45 s, then they freeze |
| `gnomes.ts` | `GNOME_HEIGHT` / `GNOME_RADIUS` / `GNOME_HIT_RADIUS` / `GNOME_HP` | 0.95 / 0.35 / 0.55 to shots / 15 |
| `gnomes.ts` | `GNOME_REACH` / `GNOME_DAMAGE` / `GNOME_SHOVE` / `GNOME_SHOVE_UP` | 1.2 / 15 / 8 a second (about 1.6 units) / 3 a second |
| `gnomes.ts` | `GNOME_DROP_CHANCE` / `GNOME_DROP_KINDS` | 4 in 10 / health 3, shield 3, armor 2 |
| `bot.ts` | `GNOME_SHOOT` / `GNOME_BACK_OFF` | 30 / 5 |
| `client.ts` | `GNOME_SHOW` / `CONFETTI` | 70 (lawn gnomes further off aren't drawn) / six bright colors |
| `tsunami.ts` | `TSUNAMI_CHANCE` / `TSUNAMI_WINDOW` | 1 in 3 Island games / 30–150 s into the fight |
| `tsunami.ts` | `TSUNAMI_FAR` / `TSUNAMI_WARNING` / `TSUNAMI_DRAIN` | 340 / 10 s to the shore (`TSUNAMI_SPEED` 14 a second, the same across the land) / 4 s |
| `tsunami.ts` | `TSUNAMI_STOP` / `TSUNAMI_SLOW` | stops 20 in from the far shore (`TSUNAMI_END` −180, `TSUNAMI_REACH` 380 over the land) / slows to a stop over its last 40 (`TSUNAMI_LAND` 30 s, steady for the first `TSUNAMI_STEADY` 24.3 s) |
| `tsunami.ts` | `TSUNAMI_DEPTH` / `TSUNAMI_RIDE` / `TSUNAMI_LOSE` / `TSUNAMI_POP` / `TSUNAMI_TUMBLE` | feet 2 up stay dry / 0.8 ahead of the front / let go 3 behind / 5 a second up / 1.2 s |
| `bot.ts` | `TSUNAMI_MARGIN` / `HIGH_ENOUGH` | 8 / 0.5 (stops climbing once the ground is 2.5 up; only hills at least 3 high count) |
| `kraken.ts` | `KRAKEN_CHANCE` / `KRAKEN_WINDOW` / `KRAKEN_LASTS` | 1 in 3 Island games / 30–120 s into the fight / 60 s |
| `kraken.ts` | `KRAKEN_ARMS` / `KRAKEN_OUT` / `KRAKEN_STAGGER` / `KRAKEN_RISE` / `KRAKEN_SINK` | 4 / 203 from the middle / 0.7 s / 1.2 s / 1 s |
| `kraken.ts` | `KRAKEN_EVERY` / `KRAKEN_WARN` / `KRAKEN_DOWN` | 1.5–3.5 s / 1.4 s / 1.2 s |
| `kraken.ts` | `KRAKEN_REACH` / `KRAKEN_MISS` / `KRAKEN_SLAM_RADIUS` / `KRAKEN_SLAM_HIGH` | 180 / 1 / 3 / feet under 2.5 |
| `kraken.ts` | `KRAKEN_DAMAGE` / `KRAKEN_SHOVE` / `KRAKEN_SHOVE_UP` | 30 / 16 a second / 6 a second up |
| `kraken.ts` | `KRAKEN_HP` / `KRAKEN_HIDE` | 150 / 12 s under |
| `kraken.ts` | `KRAKEN_HEIGHT` / `KRAKEN_RADIUS` / `KRAKEN_TIP_HEIGHT` / `KRAKEN_BOTTOM` | 40 / 3 / 1.6 / 1 under the water |
| `bot.ts` | `SLAM_DODGE` | 5.5 |
| `client.ts` | `ARM_BALLS` / `ARM_SUCKERS` | 60 balls / 20 suckers a tentacle |
| `client.ts` | `WAVE_WIDTH` | 460 (the island and a bit) |
| `chickens.ts` | `CHICKEN_CHANCE` / `CHICKEN_WINDOW` / `CHICKEN_RAIN` / `CHICKEN_LASTS` / `CHICKEN_GOING` | 1 in 4 games, any map / 40–220 s into the fight / 20 s / 45 s / over the last 3 s |
| `chickens.ts` | `CHICKEN_EVERY` / `CHICKEN_MOST` / `CHICKEN_FROM` / `CHICKEN_FALL` | 0.65 s (about 30) / 32 at once / 28 up / 6 a second |
| `chickens.ts` | `CHICKEN_NEAR_SHARE` / `CHICKEN_NEAR` | 6 in 10 / 5–30 from someone |
| `chickens.ts` | `CHICKEN_STRUT` / `CHICKEN_FLEE` / `CHICKEN_BUMP` / `CHICKEN_FLAP` / `CHICKEN_HOP` | 0.3 / 1.1 of walking speed / 1.1 / 0.9 s / 4 a second up |
| `chickens.ts` | `CHICKEN_HEIGHT` / `CHICKEN_RADIUS` | 0.6 / 0.3 |
| `chickens.ts` | `EGG_CHANCE` / `EGG_AFTER` / `EGG_FUSE` / `EGG_MOST` | 35 in 100 / 3–8 s after landing / 2.5 s / 8 at once |
| `chickens.ts` | `EGG_DAMAGE` / `EGG_BLAST` | 25, down to 10 at the edge / 3.5 |
| `bot.ts` | `EGG_DODGE` | 6 |
| `cues.ts` | `CHICKEN_EARSHOT` | 30 |
| `disco.ts` | `DISCO_CHANCE` / `DISCO_STAGES` | 1 in 5 games, any map / the 2nd or 3rd zone stage |
| `disco.ts` | `DISCO_HEAL` / `DISCO_SHIELD` / `DISCO_WARN` / `DISCO_BPM` | 5 health / 3 shield a second / 10 s / 120 |
| `bot.ts` | `DISCO_DIP` / `DISCO_HURRY` | 10 / 5 s |
| `client.ts` | `DISCO_BALL_HEIGHT` / `DISCO_GLOWS` | 55 / six rainbow colors |
| `gravity.ts` | `LOW_GRAVITY_CHANCE` / `LOW_GRAVITY_WINDOW` / `LOW_GRAVITY_LASTS` | 1 in 3 games, any map / 30–200 s into the fight / 30 s |
| `gravity.ts` | `LOW_GRAVITY` / `LOW_GRAVITY_EASE` / `LOW_GRAVITY_NOTICE` | a third of normal / 1 s each way / told to browsers 1 s ahead |
| `gravity.ts` | `LOW_ROCKET_REACH` | 1.5 (rockets fly 300) |
| `nightfall.ts` | `NIGHT_CHANCE` / `NIGHT_WINDOW` / `DUSK` | 1 in 3 Forest games / 30–200 s into the fight / 10 s |
| `nightfall.ts` | `NIGHT_SIGHT` | 0.7 (bots notice people about 52 away, not 75) |
| `mushrooms.ts` | `MUSHROOM_CHANCE` / `MUSHROOM_WINDOW` | 1 in 3 Forest games / 30–200 s into the fight |
| `mushrooms.ts` | `MUSHROOM_SPROUT` / `MUSHROOM_LASTS` / `MUSHROOM_SHRINK` | 1 s to pop up / 90 s from sprouting / 2 s to shrink away |
| `mushrooms.ts` | `RING_RADIUS` / `CAP_COUNT` / `SMALL_COUNT` / `RING_AWAY` | 9 / 6 big / 6 small / 25 from people if there's room |
| `mushrooms.ts` | `CAP_RADIUS` / `CAP_TOP` / `CAP_LAUNCH` | 1.8 / 1.4 high / 26 a second (about 14 up; a pad's is 36, about 27 up) |
| `mushrooms.ts` | `EAT_REACH` / `SMALL_REGROW` / `SIZE_LASTS` | 1.6 / 20 s / 15 s |
| `mushrooms.ts` | `SIZE_SCALE` | tiny 0.5 / giant 2 (hit box height and width, and eye height) |
| `mushrooms.ts` | `SIZE_SPEED` | tiny 1.15 / giant 1.1 |
| `mushrooms.ts` | `SIZE_DEALS` / `SIZE_TAKES` | tiny's shots do 0.6 to people / giants take 0.5 |
| `bot.ts` | `MUSHROOM_GRAB` / `CAP_CHANCE` / `CAP_REACH` | 20 / 35% / 35 |
| `models.ts` | `MUSHROOM_COLORS` | red, purple, blue, orange, green, yellow |
| `night.ts` | `FIREFLY_CLUSTERS` / `FIREFLIES_EACH` / `FIREFLY_SPREAD` / `FIREFLY_HEIGHT` | 90 / 9 / 3.5 / 0.5–3 up |
| `night.ts` | `FIREFLY_SIZE` / `FIREFLY_FADE` / `FIREFLY_COLOR` | 0.7 / 60–110 away / yellow-green |
| `night.ts` | `POOL_SIZE` / `POOL_STRENGTH` / `POOL_RANGE` / `POOL_LIFT` / `POOL_CELL` | 8 across / 0.28 / out to 70 / 0.06 over the ground / corners 1 apart |
| `world.ts` | `NIGHT` | the night's colors, fog (22–135), moonlight and sky light |
| `client.ts` | `NIGHT_FLASH` / `NIGHT_FLASH_LIGHT` | flashes 1.8× as big / their light 2× as bright at night |
| `physics.ts` | `LOW_PAD_TOP` | 2 (a pad tops out about 54 up) |
| `zoo.ts` | `ZOO_CHANCE` / `ZOO_MAPS` / `ZOO_WINDOW` / `ZOO_LASTS` | 1 in 4 games / Suburbs and City / 30–200 s into the fight / 60 s |
| `zoo.ts` | `ZOO_AWAY` / `ZOO_BURST` / `ZOO_TURN_EVERY` / `ZOO_ZONE_SLACK` | 30 / 1.2 s / 3–6 s / 4 |
| `zoo.ts` | `ZOO_SPOOK_PACE` / `ZOO_SPOOK_FOR` / `ZOO_BUMP_AGAIN` / `ZOO_LEAVES` | 1.5 × / 2 s / 1.2 s / 1 health |
| `zoo.ts` | `ANIMALS` (height / radius / speed / damage / knock back / up) | ostrich 2.4 / 0.6 / 1.6 / 4 / 10 / 3, kangaroo 2 / 0.6 / 1.05 / 6 / 13 / 4, gorilla 2.3 / 0.95 / 0.6 / 10 / 16 / 10 |
| `zoo.ts` | `OSTRICH_ZIG` / `OSTRICH_ZIG_EVERY` / `KANGAROO_HOP` | 0.6 radians / 0.45 s / 10 a second up |
| `bot.ts` | `ZOO_DODGE` / `ZOO_BACK_OFF` | 8 / 3 |
| `match.ts` | `DROP_TOSS` / `DROP_POP` | 2 a second sideways / 4 a second up |
| `bot.ts` | `LOW_PAD_REACH` / `LOW_PAD_GOAL` | 50 / 25 |
| `cues.ts` | `GROWL_EARSHOT` / `GROWL_FAR` / `GROWL_CLOSE` / `SNARL_REACH` | 60 / 40 / 10 / 5 |
| `cues.ts` | `GROWL_VOLUME` / `GROWL_GAP` / `GROWL_JITTER` / `SNARL_GAP` | faint 0.05, far 0.1, close 0.5 / faint 10 s, far 6 s, close 1.6 s / ±30% / 0.8 s |
| `bot.ts` | `FLEE_REACH` | 20 |
| `bot.ts` | `PAD_GOAL` / `PAD_REACH` / `PAD_DETOUR` | 45 / 35 / 10 |
| `incoming.ts` | `INCOMING_RANGE` / `INCOMING_HOLD` / `INCOMING_FADE` / `INCOMING_MOST` | 60 / 0.25 s / 1.2 s / 6 arcs |
| `incoming.ts` | `INCOMING_COLORS` | hit `#ff2b2b`, near miss `#ffcf70` |
| `client.ts` | `MOUSE_TURN` / `TOUCH_TURN` | 0.0022 / 0.006 radians a pixel |
| `client.ts` | `PAD_TURN` / `PAD_TILT` | 3.2 / 2.2 radians a second at full tilt, curved (squared) and scaled by zoom |
| `gamepad.ts` | `DEADZONE` / `TRIGGER` | 0.15 of a stick's travel / 0.3 of a trigger's |
| `rumble.ts` | `RUMBLE_TAP` / `RUMBLE_HEAVY` / `RUMBLE_FULL_HIT` | a hit rumbles strong 0.25, weak 0.45 for 90 ms at 0 damage, up to 1, 1 for 350 ms at 60 damage or more |
| `rumble.ts` | `RUMBLE_BONK` | your mallet landing: 0.6, 0.4 for 130 ms |
| `rumble.ts` | `RUMBLE_GUST` / `RUMBLE_WASH` | the pigeon's gust: 0.5, 0.8 for 300 ms; the tsunami: 0.8, 1 for 600 ms |
| `client.ts` | `EASY_TURN` / `FOV` / `ZOOM_FOV` | 2.2 radians a second / 75° (88° on tall screens) / 22° |
| `shared.ts` | `AIM_WALK` / `AIM_STEADY` | aiming with L2: 0.5 of walking speed / 0.4 of the spread and kick |
| `client.ts` | `AIM_FOV` | aiming with L2 narrows the view to 0.8 of it |
| `client.ts` | `OFF_ARM`, `OFF_ARM_LENGTH` | which way your left forearm runs back from the gun's front while aiming (down, left and toward you), and how long it is (0.5) |
| `camera.ts` | `THIRD_BACK` / `THIRD_SIDE` / `THIRD_UP` | the 3rd-person camera: 3.2 behind your eyes / 1 over your shoulder / 0.7 up, along, across and up the view |
| `camera.ts` | `AIM_BACK` / `AIM_SIDE` / `AIM_UP` | aiming over the shoulder: 1.9 behind / 0.8 across / 0.45 up |
| `camera.ts` | `CROSSHAIR_FAR` / `BLOCKED_SLACK` | the crosshair's ray looks 400 out / a shot stopping 0.25 short of its spot counts as blocked |
| `camera.ts` | `THIRD_GAP` / `THIRD_INSIDE` | stays 0.3 off walls / hides your body nearer than 0.9 |
| `client.ts` | `LABEL_RANGE` / `PICKUP_SHOW` | 60 / 110 |
| `client.ts` | `PAD_DETAIL` / `PAD_WOBBLE` | 70 (past it, only a pad's beam is drawn) / 0.7 s |
| `world.ts` | `CHUNK` | 105 (grass tuft ranges are in "Quality tuning") |
| `sprint.ts` | `SPRINT_SPEED` / `SPRINT_LASTS` / `SPRINT_REST` / `SPRINT_REFILL` | 13.5 a second / a full bar lasts 4 s / refills 0.75 s after you stop / empty to full in 6 s |
| `sprint.ts` | `SPRINT_FORWARD` / `SPRINT_MOVING` | sprint counts within about 55° of where you face (cosine 0.57) / with the stick pushed 0.3 |
| `gait.ts` | `BOB` / `BODY_SPEED` / `TELEPORT_SPEED` | the weapon and body nod by up to 0.035 / full size at 9 a second, 1.5 times sprinting / faster than 40 a second is a teleport, not a run |
| `gait.ts` | `LEG_TURN` | going diagonally the legs turn up to 0.6 (about 34°) toward the way you go, or away from it going backward; not at all straight ahead, back or sideways |
| `gait.ts` | `SIDE_SHORT` / `BACK_SHORT` / `SHORT_REACH` | strides are 22% shorter (and quicker) sideways / 10% backing up / and feet go 1.4 times that much less far on the ground |
| `gait.ts` | `TURN_FAR` / `TURN_NEAR` / `TURN_WAIT` / `TURN_STEP` / `TURN_MOST` | turning on the spot, a foot steps round once it's 0.6 rad behind / or 0.12, 0.3 s after they stop turning / in 0.24 s, quicker the faster they spin / feet never point further than 1.1 rad off |
| `gait.ts` | `RUN_CADENCE_SLOW` / `RUN_CADENCE` / `RUN_CADENCE_SPEED` / `RUN_CADENCE_TOP` | running forward, strides (two steps) a second, before `SIDE_SHORT` and `BACK_SHORT`: 1.2 setting off / 2.4 flat out / about two thirds of the way there at 5 a second (2.2 jogging, 2.3 sprinting) / never over 3.2 |
| `gait.ts` | `RUN_REACH` / `RUN_REACH_GAIN` / `RUN_REACH_TOP` / `RUN_REACH_STEEP` / `RUN_DOWN_TOP` | a foot goes back 0.62 under them while it's down / and 0.043 more for each unit a second / at most 1.02 / 65% less for each unit a slope rises over one along / down for at most 0.46 of a stride (about 0.24 jogging, 0.17 sprinting) |
| `gait.ts` | `OWN_STRIDE` / `REST` | people's strides are up to 5% shorter or longer than each other's / they stand another way after standing still 0.5 s and then running |
| `recorded.ts` | `STANDS` / `SETTLE_IN` | the ways of standing, in order / settled into one after 0.6 s |
| `recorded.ts` | `OWN_SWAGGER` / `OWN_LEAN` | up to 30% more or less bounce and turning than recorded, running / leaning up to 0.05 rad more or less |
| `recorded.ts` | `JOG_AT` / `SPRINT_AT` | the jogging clip is all that plays at 9 a second / the sprinting one at 13.5, and a mix between |
| `recorded.ts` | `SHOULDERS` / `HIPS_ROUND` / `LIFT` | 0.55 of the recorded shoulder turn shows / the hips turn 0.6 of the way to where they're going / feet swing 1.2 times as high as recorded |
| `recorded.ts` | `WALK_LIFT` / `PAST` / `TIPTOE` / `BACK_TIPTOE` | backing up and sidestepping, feet lift 0.13 more than recorded, as people only walked / sidestepping, the foot that passes goes 0.1 further round behind / heels come up by 0.5 of the slope's angle facing uphill / 1.4 of it backing down |
| `recorded.ts` | `ROUND_LIFT` / `ROUND_TIP` / `ROUND_HIPS` / `ROUND_SHIFT` | stepping round, a foot lifts 0.09 / with its toe 0.35 down / the hips are 0.6 of the way back to the feet / and shift 0.035 over the other foot |
| `acting.ts` | `AIR_OFF` / `AIR_JUMP` / `AIR_RISE` / `AIR_ON` | in the air 0.55 off the ground / or 0.05 when going up faster than 2 a second / landed 0.06 from it |
| `acting.ts` | `DROP_SOFT` / `DROP_HARD` / `LAND_SOFT` / `LAND_HARD` / `LAND_RUNNING` | a drop of 1.8 or less lands softly (a jump is 1.6) / 9 or more as hard as it gets / straightening up takes 0.4 s / 0.85 s / on the run they sink 0.55 as far |
| `acting.ts` | `FLINCH_MOST` / `FLINCH_FULL` / `FLINCH_LEAST` / `FLINCH_KICK` / `FLINCH_SPRING` / `FLINCH_DRAG` / `FLINCH_PUSH` | a hit knocks the chest up to 0.5 rad over / as hard as it gets at 40 damage / never less than 0.3 of that / how hard, how springy and how soon it settles / the hips are pushed 0.28 for each rad |
| `acting.ts` | `THROWN_TIP` / `THROWN_FLUNG` / `THROWN_SOON` | thrown, they tip 0.42 rad the way they fly / with 0.75 of the fall's flung legs going backward / if they've left the ground within 0.35 s, and longer by as much as the delay is over 0.1 s |
| `acting.ts` | `FALL_SECONDS` / `SIT_UP_SECONDS` / `OUT_SECONDS` / `UP_SECONDS` / `UP_HURRY` | falling over takes 0.8 s / then sitting up 1 s / knocked out, they're gone after 1.15 s / getting up takes 0.7 s / skipped going faster than 2.5 a second |
| `acting.ts` | `CHOP_BEND` / `CHOP_KNEES` | swinging the mallet, all of the recorded bend shows / and the hips sink 0.05 more as it lands |
| `acting.ts` | `SAT` / `HELPED` | they wait 0.44 of the way through getting up / and being helped gets them to 0.68 |
| `recorded.ts` | `SPRINT_LEAN` / `START_LEAN` / `STOP_LEAN` / `HILL_LEAN` / `STOP_SINK` | leaning 0.15 rad more sprinting / up to 0.22 setting off / 0.16 back stopping / 0.22 for each unit a hill rises over one along / the hips dip 0.05 stopping |
| `recorded.ts` | `FORWARD` / `UPHILL` / `TIPTOE` / `PUSH_OFF` / `SINKING` | feet land 0.07 further ahead than recorded / 0.22 more for each unit a hill rises over one along / heels come up by half the slope's angle / a foot tips up to 0.6 rad further over its toes to reach / the hips sink for a foot within 0.12 of a stride of it being down |
| `people.ts` | `BLEND` / `DANCE_BLEND` / `GROOVE_CHEST` / `ELBOW_SWING` / `ELBOW_OUT` | moves blend into each other in 0.16 s / recorded dances in 0.28 / the chest does 0.7 of the disco groove / elbows swing 0.4 as much as the recorded arms / and are held 1.3 times further out |
| `client.ts` | `LEAN_REACH` | the slope under someone is felt 0.5 either side of them |
| `controls.ts` | `DOUBLE_TAP_MS` / `TOUCH_SPRINT_EDGE` | a double-tap of forward is within 300 ms / the touch thumb sprints 0.95 of the way out |
| `client.ts` | `SPRINT_FOV` / `SPRINT_STEP` | sprinting widens the view 6° / a footstep and a puff of dust every 0.24 s |
| `slide.ts` | `SLIDE_SPEED` / `SLIDE_FRICTION` / `SLIDE_PULL` / `SLIDE_TOP` | a slide starts at 16 a second / slows 4.7 a second on the flat (about 1.5 s to walking speed) / a slope pulls it 60 × its steepness a second / never past 22 |
| `slide.ts` | `SLIDE_LONGEST` / `SLIDE_COOLDOWN` / `SLIDE_COST` | a slide ends after 4 s at most / 1 s before the next / takes 0.2 of the sprint bar, and needs it |
| `slide.ts` | `SLIDE_STEER` / `SLIDE_STUCK` | steering turns it 0.9 radians a second at most / it's hit something when it moves under 0.4 of the way it should |
| `slide.ts` | `SLIDE_HEIGHT` / `SLIDE_EYE` | 0.95 tall while sliding / eyes 0.75 up |
| `client.ts` | `SLIDE_DUST` / `SLIDE_ROLL` / `SLIDE_EARSHOT` | a puff of dust every 0.07 s while sliding / the view tilts 0.06 radians / others' slides are heard within 30 |
| `bot.ts` | `SLIDE_CHANCE` | bots sprinting into the zone or from danger slide 2.5% of ticks |
| `client.ts` | `CROUCH_TAP_MS` | a tap of crouch counts as held for 60 ms, so the server hears it |
| `bot.ts` | `SPRINT_CHANCE` / `SPRINT_MIN` / `CHASE_GAP` | bots sprint into the zone 80%, from danger 70%, to close in 40% of the time / with 0.35 of a bar / 12 past their liked distance |
| `ghost.ts` | `GHOST_DELAY` / `GHOST_SPEED` / `GHOST_RISE` | 1.5 s / 1.1 × `SPRINT_SPEED` (about 14.85 a second, just above sprinting) / 10 a second |
| `ghost.ts` | `GHOST_LOW` / `GHOST_HIGH` / `GHOST_SEA` / `GHOST_EYE` | 1 / 40 over the ground / 20 past the Island's shore / 1.2 |
| `ghost.ts` | `GIFT_COOLDOWN` / `GIFT_HEAL` | a gift every 20 s / a gift gives someone hurt 20 health |
| `ghost.ts` | `GIFT_SHIELD` / `GIFT_ARMOR` / `GIFT_RUSH` | at full health a gift gives 20 shield / then 20 armor / then a 5 s sugar rush of free sprinting |
| `ghost.ts` | `GIFT_ROOM` | a gift lands on a spot with 0.6 of room round it, clear of walls and trunks |
| `bot.ts` | `GIFT_DETOUR` / `BADLY_HURT` | bots go for a gift within 30 units at any health / under 50 health a health pack comes first |
| `ghost.ts` | `SLIME_COOLDOWN` / `SLIME_AGAIN` | a ghost slimes again after 5 s / nobody slimed again for 8 s |
| `ghost.ts` | `SLIME_SPLAT` / `SLIME_DRIP` | slime on your screen for 1.5 s / a slimed body drips for 2 s |
| `ghost.ts` | `GHOST_RADIUS` / `GHOST_TALL` | a ghost's body for touching: 0.6 round, 1.6 tall |
| `client.ts` | `EASY_TAP` / `EASY_TAP_RISE` | easy controls: a tap is under 0.25 s, and floats up for 0.3 s |
| `dances.ts` | `DANCE_LOOP` / `DANCE_STOP_MOVE` / `DANCE_EARSHOT` | a dance loops every 2 s / the stick past 0.2 stops it / heard within 40 |
| `dances.ts` | `GROOVE_BEATS` / `CHEER_LOOP` / `CHEER_AFTER` | the disco groove comes round every 4 beats / the winner's cheer every 2.3 s / after standing still for 0.5 s |
| `people.ts` | `ARM_REST` | a robot's arm hangs 0.3 rad out from the body at rest |
| `skeleton.ts` | `AT` / `UPPER_ARM` / `FOREARM` | where every joint is (shoulders 0.24 out and 1.36 up) / 0.27 / 0.25 long |
| `people.ts` | `GUN_HELD` / `STANCE` / `CHEST_NOD` | the gun is 0.04 left, 0.1 down and 0.32 out from the shoulders / they stand 0.42 rad side on to hold it / 16% of looking up and down is done with the chest |
| `people.ts` | `BLINK` / `BLINK_EVERY` | a blink lasts 0.14 s / every 1.8 to 5.5 s |
| `dances.ts` | `BOT_DANCE_KO` / `BOT_DANCE_SAFE` / `BOT_DANCE_WIN` / `BOT_DANCE_SECONDS` | bots dance after 35% of knockouts with nobody within 30, after 80% of wins, for 2–4 s |
| `client.ts` | `WHEEL_LASTS` / `DANCE_CONFIRM` | the dance wheel closes after 4 s / a dance the server hasn't confirmed in 1.2 s didn't happen |
| `client.ts` | `NOTE_POOL` / `NOTE_LASTS` / `NOTE_EVERY` | up to 40 music notes at once / each lasts 1.3 s / a dancer puffs one out every 0.5 s |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly.
- **Keeping the tests quick** (under 3 minutes in all): building a map takes up to a fifth of a second and drawing one up to a second, so tests in a file share them. `test/maps.ts` has `mapOf` for a map to look at, `ownMap` for one to
  change and `DRAWN` for which maps to draw at which levels, and a test that draws imports `test/canvas.ts`. Never build one at the top of a file. What's true of every map goes in `test/layout.test.ts`, when a surprise comes in
  `test/surprises.test.ts`, and what's true of every whole game with bots in `test/games.test.ts`, which look at the same few for everything.
- **The pigeon ride** (`ride.ts`): `planRide` picks the line, and `rideAt` and `seatAt` say where the pigeon and each seat on it are at any
  moment. States carry `ride` (the line, and when it set off in `at` units) until it's out of sight, so browsers work out the same place
  from the clock. While a player is `riding`, the server keeps them on their seat, with `gliding` on too, so nothing treats them as
  on the ground. `{ press: 'jump', view }` says what time the player's screen was showing, and they leave the pigeon where they saw it (up to
  0.35 s back, as for shots). `letGo` lets them off, then and at the end. In `ready` the server also runs `moveDrops`, `useThings` and `grabPickups`.
- **Awards:** `Match` adds to each player's `Tally` as things happen, and calls `pickAwards`
  (`awards.ts`) as the fight ends. The `done` phase lasts `doneSeconds(count)` (`shared.ts`).
  Browsers work out how many cards are up from the state's `clock` (`awardsShown`), and draw
  them as plain HTML cards inside the result banner (`.nr-awards` in `style.css`), wrapping and
  sized with `vmin`, so they fit a phone and a TV.
  Bots are marked with `Match.bots` (set by `server.ts`), so people win ties.
- **Bot skill:** the manifest's `options` has `botSkill`, with Normal listed first because the
  first choice is the default. `server.ts` reads it with `botSkillOf` (`bot.ts`) from `ctx.options`
  and gives it to each `Bot`.
- **Teams** (`teams.ts`): `server.ts` reads the choice with `teamModeOf` and hands it to `Match` with the bots' ids, and `Match` draws the teams as it's made
  (`Fighter.team`, -1 without any). With no teams it rolls nothing, so the rest of the round's rolls are as they were. `hurt`, `swing`, `fire`, `moveRockets`, `explode` and `bubbleTouches` all skip teammates
  (`areMates`). `fell` decides between `knockDown` and `knockOut`. Someone down isn't `alive`, so everything that looks for people to hit, chase or push already leaves them
  be; `Fighter.down` tells them from someone who's out. `helpUp` runs the help and the 20 s each tick, and `teamOut` settles a whole team's place. States carry `teams`, `downs` and `ups`, and each player's `team`, `down`, `helper` and `help`.
  `view` sends teammates in disguise as they are, with `as` naming the thing in `props` they've turned into.
- **The bubble gun** (`bubble.ts`): `Match.bubbles` are the ones in the air. `moveBubbles` moves each along its line plus its wobble (`bubbleAt`), with a ray so walls stop it, and
  `bubbleTouches` says what it hit. `Fighter.caught` and `Alien.caught` are the bubble they're in, and `falling` is who fired it and how high they were when it popped. `moveFighter` hands over to
  `floatUp` while you're in one. `hurt` and `hurtAlien` pop it (`burst`) instead of hurting, and ignore anything else that lands on the same tick (`burstAt`), which is how the rest
  of a shotgun blast is stopped. `shapesOf` makes the bubble what shots, rockets and swings hit. `fallOut` does the damage on landing. States carry `bubbles`, `catches` and `bursts`, and an alien
  in one has mode 3. `lastsFor` can tell how long it'll last at once because people go straight up and nothing solid moves.
- **Disguises** (`disguise.ts`): `Fighter.disguise` is the one they carry, and `hiding` is the `Prop` they are while they hide. `Match.hide` starts it if `canHide`, and `unhide` ends it: from
  `moveFighter` when they stir (`isStirring`) or end up somewhere else, and from `hurt`, `catchPlayer`, `haunt`, `dance` and `knockOut`. `forms` keeps what they were on each recent tick, so shots
  are checked against what the shooter saw, and a whole shotgun blast hits the thing even though the first pellet ends it. `shapesOf` gives every bit of it, and `hitShape` knows about square ones.
- **What the server says about someone hiding:** each player is sent their own state (`Match.view(viewer)`). In everyone else's, a hiding player is `hidden`, still in, and all zeros: no place, health, weapon or
  timers (`hiddenView`). What they've turned into is in `props`, with an id made up for it and no word of whose it is, in the order they were made. `changes` are the puffs. Only you get `disguise`, with
  which of the `props` is you. A browser has to be told what to draw, so someone reading the messages could work out that a bush which isn't on the map is somebody, but not who.
- **Test options:** `server.ts` passes `ctx.testOptions` through `testPicks` to `Match`. The
  lobby server only fills it in when test tools are on, and only with the manifest's own
  choices. A forced map is built as the match is made, so it starts in `ready`. Forced events
  are applied after the normal random rolls, so the defaults change nothing.
- **The storm off:** `zone()` gives everything on the server that asks a circle bigger than the map (`WHOLE_MAP`), so nowhere is outside it and events
  pick from all of it. The state says `stormOff`, with no `zone` for browsers to draw, and its `clock` stops at 0.
- **Ticks:** the server runs one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from
  the game SDK. It checks every 10 ms and runs each tick when it's due, then sends the state to
  everyone, stamped with `at`, the time the tick was due.
- **Firing:** the browser sends what it's holding down as `{ move, aim, fire, aiming, sprint, crouch, n, view }`,
  at most every 50 ms and at least every 400 ms while moving or firing. The server fires on its
  own clock while `fire` is held. Shots never save up while you're not firing. While `aiming`
  (L2) is held, the server scales `move` by `AIM_WALK` and the spread by `AIM_STEADY`
  (`spreadOf` in `shared.ts`), and the browser scales its own predicted walk the same way.
- **Sprinting:** `sprint` only says the player is asking to sprint (Shift, the L3 toggle, or the
  touch thumb at the edge; the browser works out the toggle). Each tick the server runs
  `stepSprint` (`sprint.ts`), which decides whether they're sprinting and drains or refills the
  bar, and scales `move` by `SPRINT_PACE`. Each player's view has `sprinting` and `sprint` (the
  bar, 0 to 1), for others' strides and dust.
- **Sliding:** `crouch` only says the player is holding crouch (C, R3, ○ or the Slide button). Each
  tick, after any jump, the server runs `stepSlide` (`slide.ts`) before the sprint: it starts a
  slide on a fresh press while the last tick was a sprint, cancels one on another fresh press (letting go does nothing), ends it at its longest or when blocked, and while sliding (or in a
  slide-jump) gives the move to make instead of walking, and holds the sprint bar still
  (`holdSprint`). After the move, `slideAfter` slows it (or speeds it up downhill, from how far
  the step rose or fell) and ends it at walking speed or against a wall. `jumpOut` turns a slide
  into a slide-jump. Each player's `past` positions have a matching `lows`, so a shot checked back
  in time uses the height they were then (`heightWas`), and `heightOf` and `eyeOf` (`match.ts`)
  give the low height and eyes for rockets, lasers, ghosts and a slider's own shots. The view has
  `sliding`, for others' pose, dust and sound, and for the browser's own guess at hits.
- **Fast moves are split up:** a move of more than 0.5 (`MOST_STEP` in `physics.ts`) in a tick,
  such as a sprint, a slide or a strong shove, is taken in pieces (`stepsFor`), so it can't carry
  anyone through a wall. Your own browser splits its moves the same way, so its jumps land on the
  same tick as the server's.
- **Hits** are rays: against the map's boxes, tree trunks and the ground (`rayHit` in
  `arena.ts`), and against each person (`hitPerson` in `match.ts`). Leaves don't stop shots.
  A ray only checks things that are near its path, so the big maps stay quick. On a map with
  hills, the ground check (`groundHit`) only looks where the ray is over a hill and low enough to touch it. It steps along
  0.75 apart close to the ground, and further the higher above it the ray is (no ground is steeper than `GROUND_STEEPEST`, so it
  can't miss any), then narrows down where it went in; bots finding their way (`findWay`) leave the
  ground out, so a slope isn't a wall to them.
- **The ground** is `groundAt` (`arena.ts`): 0, plus each hill close enough. A big hill's shape is worked out once, when the map is
  built (`hills.ts`): ridge lines with ground falling away either side, joined by a smooth "highest of", then gullies cut by a smooth
  "lowest of". Neither makes ground steeper than the pieces, which is what keeps every hill under `BIG_STEEP`. It's written
  down as heights on a grid one unit apart (`BigShape`), so looking one up stays quick. Everything made with `Math.sin` or
  `Math.cos`, which can differ by a hair between browsers, is rounded (`exact`), so the server and every browser get
  exactly the same ground. `floorAt` starts
  from it, and walking down a hill follows it (`slopeBelow`, used by `stepWalk`, vehicles, the sasquatch, the zoo animals
  and the chickens) rather than hopping off every step. Every box has a `y`, where its walls
  start, and its `h` is still measured from y = 0, so a box's top is the same number for
  standing, bumping and shots as before.
- **Valleys** (`valleys.ts`): each is a shape in the air that the ground can't be above: a floor along a winding line, rising to both ends, with sides that climb from it and never stop, and more lines like it for the gullies,
  shelves and bites. The ground is the smooth "lowest of" that and the land, so it's never steeper than either. `planValley` makes one from the valleys' own random numbers, `planValleys` in `arena.ts` tries them until they fit between the big
  hills, then the ordinary hills go in what's left, and `digValley` writes down how much is dug out, as a grid like a big hill's. It's the last of `arena.hills`, with `valley` set and an `h` below 0, so `groundAt` adds it up like any hill, and
  `dugAt` is that part on its own. Neon's canyon only needs to be dug at the corners it's folded at, so `digFlat` finds where its edge would be, and works out the rest as it's asked.
- **Building a map quickly** (issue #607): everyone waits for it when a round starts, so nothing that's asked thousands of times looks at the whole map. Each of these gives exactly the answer that looking at everything would:
  - **What's nearby** (`nearby.ts`): `Nearby` sorts things into the squares of a grid. `groundAt` only adds up the hills that reach the square you ask about, all through a match too. `buildArena` sorts them (`sortHills`), so **a map's `hills` can't be changed once
    it's built**. A copied map's aren't sorted, and are all gone through. While a map's being built, `Site` (`arena.ts`) keeps its boxes and trees sorted the same way. What's built on goes in with `addBox` and `addTree`, and there's room if its `isClear` says so.
  - **Valleys and big hills** are worked out a square at a time. First it finds which pieces could count anywhere in the square (`squareAt` in `valleys.ts`, `besideWithin` in `hills.ts`), from the lowest and highest each could be there. `thatMatter` then drops any that the others
    always beat by more than they're blended over. Most squares have nothing in them and are skipped. `shapeOver` uses the same squares to tell whether a new valley runs into one that's there.
  - **Foundations** (`groundRound` in `arena.ts`) skip ahead to where the ground could next be lower or higher than any so far, going by how steep the hills there get.
  - **Keeping maps the same:** `test/same-maps.test.ts` has a fingerprint of everything in ten maps, and fails if one number in them changes in its last digit. When a map's meant to change, copy the new fingerprints from what the test says.

  | Average of seeds 1–10, on one machine | 1.21.0 | 1.22.0 |
  |---|---|---|
  | Forest | 327 ms | 141 ms |
  | City | 51 ms | 21 ms |
  | Suburbs | 58 ms | 21 ms |
  | Island | 68 ms | 22 ms |
  | Neon | 269 ms | 87 ms |

  The Forest and Neon take longest because their valleys are tried in hundreds of places until they fit, and then all of their land is worked out a spot at a time.
- **Below 0:** the ground was never lower than 0 until the valleys. `arena.deepest` is as low as it gets, 0 on every other map. What had counted on 0: shots (`groundHit`) go on down to that, "there's nothing here" is `NOWHERE` (`lean.ts`)
  and not -1, the big flat sheet round the map has a hole where the map is, or it'd be a lid, and the browser keeps people and creatures above `lowAt`, not 0. Anything new should ask `groundAt`, and never take 0 for the ground.
- **Standing on the ground** (`ground.ts`): `GroundItem` names every kind of thing that touches the ground, and `STANDS` has to have each, or it doesn't typecheck. `box` in `arena.ts` stands what's solid by it, and
  `standAt` the rest. In the browser `standOn` and `drawnRest` (`drape.ts`) add how high the surface is drawn there (`raiseAt` and `raiseUnder` in `arena.ts`), and `bumpUnder` (`client.ts`) does for people, creatures and vehicles.
  **To add something that touches the ground,** name it in `GroundItem`, say in `STANDS` how it stands, and put it down with one of those. `test/ground.test.ts` goes over every kind, on every map and with made-up hills under the City
  and the Suburbs (`buildArena`'s `land`). It fails for a list in `Arena` or a field in `State` that nobody has said is or isn't on the ground, for a kind that never gets checked on a slope, and for code that puts something at height 0.
- **Following the ground** (`lean.ts`): `runOn` works out how high a fence's foot is at each step. A box that follows the ground has `run`: those heights and how tall it is. `y` is then the lowest of them, and `h` as high as its top gets.
  `floorAt`, `roofBelow` and `pushOut` use `runFoot`, and `rayHit` uses `runHit`. `alongGround` in `world.ts` draws each step tipped with upright posts. High-poly fences are made of 2.5-unit pieces there (`fencePiece`).
- **Leaning things** (`lean.ts`): `restOn` fits a plane to the ground under a foot and lowers it until no part of the foot is off the ground, and `restAt` (`arena.ts`) does
  that on a map. A box that leans has `lean`: the middle of its foot, its size and which way its sides point. `y` is then the middle of its foot and `h` is that plus how tall it is, and
  its `x0` to `z1` are still where it would be standing level, so finding room for things goes as it always did and maps come out the same.
  `floorAt` and `roofBelow` use `leanTop`, `rayHit` uses `leanHit`, and `pushOut` uses `leanOut`, which keeps people off the outline of whatever part of it is beside them. Boxes only need
  sums and square roots, so the server and every browser agree. Someone in disguise has `up` in their `Prop` if they lean, sent as two more numbers in `props`, and `hitShape` turns a shot round
  to where the thing would be upright. A leaning mushroom's cap bounces you where it's drawn (`capTopAt` in `mushrooms.ts`), on foot and in a vehicle.
- **Making up for delay:** `view` is the server time the shooter's screen was showing other
  people at. The server keeps everyone's last few positions and checks the shot against where
  they were then, up to 0.35 s back.
- **Ammo:** `server.ts` reads the pick with `ammoModeOf` (`ammo.ts`) and gives it to `Match`, whose `limited`
  says whether any of it applies. Each `Fighter` has `ammo` (loaded and spare for each weapon) and `reloadAt`. After
  shooting each tick, `loadUp` finishes a reload, starts one for an empty gun, or switches weapon when
  there's nothing left. A drop's `rounds` is what's in a gun someone left. States carry `limited`, and each player's
  `ammo` and `reload` (seconds left), for everyone, so browsers can draw others reloading. A browser asks with
  `{ reload: true }`. It builds its map with or without ammo boxes from `limited`.
- **Using things:** browsers send `use: true` with their input while Use is held, wherever they are, and repeat it so it doesn't lapse.
  Each tick `useThings` finds the nearest thing in reach (`usables` lists them, `usableNear` in `use.ts` picks), counts how long it's been held
  in the fighter's `using`, and does it. `useSpent` makes them let go in between. To make something else usable, add its kind to
  `USE_KINDS`, its words to `VERBS`, and it to `usables`, `useThings` and the browser's list. Each player's `using` is in states for everyone.
- **Loot boxes:** they're in the arena's `loot`, which every browser builds from the seed. States carry `lootOpened` (which
  are gone) and `unboxed` (who opened which this tick). What pops out are ordinary drops, with a `takeAfter`.
- **Vehicles** (`vehicles.ts`): where they start is in the arena's `vehicles`, which every browser builds from the seed. `moveVehicles` in `match.ts` runs `stepDrive` for each every
  tick, before anyone moves, then bumps them apart (`collide`) and launches people (`runOver`). To the walls each is two or three circles in a row, so it slides off corners. One standing still with nobody driving is
  `asleep` and costs nothing. Browsers send `drive: [right, gas]` with their input. States carry `vehicles` (only those that anything has happened to), `broken`, and this tick's
  `rams`, `crashes`, `breakdowns` and `honks`; `vehiclesIn` puts those together with the map's. Each player's `driving` is which one they're driving, or -1, and `passenger` which one they're riding in. A vehicle's view ends with both their ids. A knockout by one has `RUN_OVER` (-2) as its weapon.
  Shots at them are checked back in time like shots at people. A passenger's own shots start from where their screen had them, back in time too (`eyeFrom`), as they're being carried along.
- **The mallet:** firing with it calls `swing` instead of `fire` (`match.ts`), which tries `malletHit`
  (`mallet.ts`) on every person and thing, checked back in time like shots. Each state carries
  `swings` (who swung) and `bonks` ([by, on, x, y, z] for each thing hit); the damage is in `hits`
  as usual, with weapon 0 in `outs`. Swings aren't in `shots`, so they draw no tracers. Your browser
  starts your own swing and whoosh at once and waits for the server to say what it bonked. When
  you're the one bonked, it pops you up off the ground itself (`Self.pop`), because the server's
  answers only correct where you are across the ground.
- **Each state** carries what happened that tick (`shots`, `hits`, `booms`, `outs`, `pops`), so
  browsers can draw tracers, blasts, green puffs and the feed of who knocked out whom. Each
  blast in `booms` says whose rocket it was, so your own don't show as incoming fire.
- **Scorch marks** (`scorch.ts`): `explode` asks `scorchOn` what's nearest to where a rocket went off, and adds a mark to `scorches`: an id, the spot, and a number for the side of the box, the tree or the ground it's on (`sideOf`). Every state
  carries all of them, oldest first, so there's nothing more to send someone who rejoins. 60 are under 2 KB, next to about 5 KB for the rest of a state with 8 players. Nothing else on the server looks at them.
- **What rockets destroy** (`smash.ts`): last of all, `explode` asks `blastThings` what the blast gets to. Everything that could ever break has a number, its id: the map's boxes, then its trees, bushes, trash cans and gnomes, in the order they're built.
  `ruin` then leaves the arena's `boxes` and `trees` with only what's still standing, and keeps the whole lists in `wreck`, so everything that asks about the map (steps, shots, sight, bots, driving) goes by what's there without knowing anything about it. Anything that
  counts places in those lists, like marks do, goes by `builtOf`.
  - **What's sent:** never a map, only ids, in `smashed`, and the leaning trees with which way each leans, in `singed`. Every state has all of them, so someone who rejoins has the map as it is. An id is two letters. Once there are more than that's
    good for, it's a yes or no for every id instead, six to a letter (`packIds`), so `smashed` is never more than about 250 letters. With 100 things gone a state is 100 to 200 letters longer, on top of about 5,350 with 8 players; with everything in the Forest gone, 254. A leaning tree is three letters.
  - **In the browser** `Rubble.show` runs `ruin` on its own arena with each new state, before anything else looks at it, so your own steps are worked out on the same map as the server's.
- **Damaged buildings** (`cracks.ts`): `explode` asks `hitBuildings` which buildings a rocket hit, and it keeps where each of the first five went off. Nothing else on the server looks at that, and no box is ever changed. Every state has the buildings that look any different, in
  `cracked`: two letters for which one, one for how many rockets, and three for where each hit (63 steps from one side of it to the other, each way). So it's 9 letters for a building that's just been damaged and never more than 18. Twenty badly damaged ones are 360, next to about 5,350 for a state with 8 players.
- **The invasion** is all on the server: `invasion.ts` has the UFOs' flight and the aliens'
  minds, and `Match` runs them each tick, moves the laser bolts, and does the damage. Each alien
  remembers which UFO brought it (`ufo`), goes back up to that one, and only that UFO's aliens
  decide when it leaves. Each state carries `ufos` (with ids, so browsers can tell them apart),
  `aliens` and `lasers`. In `hits` and `outs`, a laser shows up as `by: 'alien'`;
  a hit on an alien shows up as `on: 'alien:<id>'`. Shots at aliens are checked back in time
  like shots at people. Aliens and bots find their way with the same `findWay` (`physics.ts`).
- **The sasquatch** is all on the server too: `sasquatch.ts` has where it comes out and its
  mind, and `Match` brings it out, runs it each tick (`prowl`), stops shots on it, and does the
  damage. It's never in `players` or `aliens`, so it can't count toward winning, and aliens
  never see it. A swipe sets the victim's `shove`, a knock back that `moveFighter` adds to their
  walking until it fades. Each state carries `squatch` (or null), `swipes` (who it hit this
  tick) and `shrugs` (who hit it, and where, for the fur puffs). In `hits` and `outs` it shows
  up as `by: 'sasquatch'`. Your browser doesn't know about the knock back, so it's corrected
  in from the server's answer like any other surprise.
- **The giant pigeon** is all on the server too: `pigeon.ts` has where it lands (`perchFor`),
  its flight and flaps (`movePigeon`), how hard a gust pushes (`gustAt`) and its loot, and
  `Match` brings it in, runs it each tick (`roost`), sends out the gusts, stops shots on it and
  counts how scared it is (`hurtPigeon`). It's never in `players` or `aliens`, so it can't count
  toward winning. A gust adds to each person's `shove`, the same fading knock back as a sasquatch
  swipe; your browser doesn't know about it, so it's corrected in from the server's answer.
  Each state carries `pigeon` ([x, y, z, yaw, stage, hp], or null), `flapped` (a gust went out
  this tick) and `gusts` (who it blew). In `hits`, shots on it show up as `on: 'pigeon'`.
- **The pirate ship** is all on the server too: `pirates.ts` has its sailing (`sailIn`,
  `moveShip`), how many each broadside fires (`volleySize`), where each cannonball aims (`aimCannon`), each cannonball's arc (`moveCannonball`),
  the blast (`cannonDamage`), where the chest lands (`chestSpot`) and what's in it
  (`chestWeapon`). `Match` brings it in, runs it each tick (`sail`), lands the cannonballs
  (`splash`) and opens the chest when someone walks into it (`openChest`). It's never in
  `players`, so it can't count toward winning. Each state carries `ship` ([x, z, yaw, stage], or
  null), `cannonballs` ([id, x, y, z, landing x, y and z, seconds left]: the landing spot is the
  marker), `chest` ([x, z], or null) and `looted` (who opened it this tick, and the weapon). A
  landing is a blast in `booms` by `'pirates'`, and its damage shows in `hits` and `outs` by
  `'pirates'`, so it isn't anyone's knockout.
- **The tsunami** is all on the server too: `tsunami.ts` has when it comes (`tsunamiMoment`),
  where its front is any moment after the siren (`frontAt`, with `tsunamiStage`), who it catches
  (`isCaught`: low down and within a few units of the front) and the carry (`carry`, which moves
  something up to the front a little at a time, pushing it out of walls as it goes, and says when
  it's snagged). `Match` sounds the siren, then each tick (`flood`) catches and carries people,
  drops and the chest, and dumps them when it stops (`dump`, `release`). Each fighter has `washed`
  (0 dry, 1 carried, 2 tumbling until `tumbleUntil`); unless it's 0, `moveFighter` ignores their
  walking and jumping. Each state carries `tsunami` ([when the siren sounded, in `at` units, its
  side], from the siren until it has drained, or null), `washes` (who it caught this tick), and
  each player's `washed`. Everything else about it follows from those two numbers, the same way
  in every browser.
- **The kraken** is all on the server too: `kraken.ts` has when it comes (`krakenMoment`), where
  its tentacles come up (`wake`), each tentacle's mind (`moveTentacle`: 0 under the water, 1
  rising, 2 swaying, 3 rearing, 4 lying on the sand, 5 sinking), where a slam lands (`aimSlam`),
  who it hits (`isSlammed`), and the bits of a tentacle that stop shots (`partsOf`: a standing
  cylinder where it comes up, half as tall plus its tip on the sand while it's lying down).
  `Match` wakes it, runs it each tick (`lurk`), hurts and shoves whoever a slam lands on, stops
  shots, rockets, blasts and flames on tentacles (`hurtTentacle`, which sends one under with
  `retreat`), and puts it to sleep after `KRAKEN_LASTS`. Tentacles stand still, so shots on them
  aren't checked back in time. Each state carries `kraken` (seconds left, 0 while it sinks away,
  or null), `tentacles` ([id, x, z, mode, seconds into the mode, slam x, slam z] for each one out
  of the water) and `slams` ([x, z] this tick). Its damage shows in `hits` and `outs` by
  `'kraken'`, so it isn't anyone's knockout, and hits on a tentacle show as `'tentacle:<id>'`.
- **The zoo animals** are all on the server too: `zoo.ts` has when they come (`zooMoment`),
  where they burst in (`breakOut`), how each runs and who it bumps (`moveAnimal`: mode 0 bursting
  in, 1 running about, 2 spooked) and `spook`. `Match` lets them out, runs them, knocks back
  whoever they bump and rounds them up (`stampede`), and spooks them when shots, flames or a
  rocket's blast hit them (`spookAnimal`); shots and rockets stop on them like on the sasquatch,
  checked back in time. A bump goes through `hurt` with a floor of `ZOO_LEAVES` health, by
  `'zoo'` in `hits`, so it can never be a knockout. Each state carries `zoo` (seconds left, or
  null), `animals` ([id, x, y, z, yaw, mode], where id indexes `ZOO_KINDS`), `bumps` ([animal id,
  who] this tick) and `spooks` ([animal id, by] this tick).
- **The chicken rain** is all on the server too: `chickens.ts` has when it comes
  (`chickenMoment`), where each chicken comes down (`dropChicken`), their minds (`moveChicken`: 0
  flapping down, 1 strutting, 2 flapping off), `scare`, `layEgg` and `eggDamage`. `Match` starts
  it, brings chickens down and runs them each tick (`rain`), pops eggs (`crack`, by `'chicken'`
  in `hits` and `outs`, so it isn't anyone's knockout), and startles chickens near a rocket blast
  or an egg (`startle`). Chickens aren't in shots' way at all. Each state carries `chickenRain`
  (seconds left until they vanish, 0 while eggs are still to pop, or null), `chickens` ([id, x,
  y, z, yaw, mode]), `eggs` ([id, x, y, z, seconds until it pops]), `cracks` ([x, y, z] of eggs
  that popped this tick) and `puffs` ([x, y, z] of chickens that vanished this tick). Chickens
  move every tick, so they glide between updates like aliens; `findWay` (a few ray checks) only
  runs when one changes its mind, so 32 of them stay cheap.
- **The gnome uprising** is all on the server too: the lawn gnomes are in the arena (`gnomes`,
  placed by `placeGnomes` in `arena.ts` after everything else, so adding them moved nothing),
  and `gnomes.ts` has when it comes (`gnomeMoment`), who wakes (`wakeGnomes`), their minds
  (`moveGnome`), `spreadOut`, `freeze` and what they drop (`gnomeDrop`). `Match` wakes them, runs
  them each tick (`uprising`), stops shots on them, and pops them (`hurtGnome`, or on reaching
  someone). They're never in `players` or `aliens`, so they can't count toward winning. A pop
  adds to the victim's `shove`, like a sasquatch swipe. Each state carries `gnomes` ([id, x, y,
  z, yaw, mode]; the id is the index of the lawn spot it came from; mode 0 hopping off, 1
  waddling, 2 frozen), `gnomeSpots` (every spot whose gnome woke, so browsers stop drawing those
  ornaments) and `confetti` ([by, x, y, z] for each pop this tick; `by` is the shooter, or
  `'gnome'` when it popped on someone). In `hits`, shots on one show up as `on: 'gnome:<id>'`,
  and its pop on someone as `by: 'gnome'`, which is also how its knockouts show in `outs`.
- **The disco storm** is on the server too: `disco.ts` has whether it comes and which stage
  (`discoStage`), when a stage ends (`stageEnds`) and the healing (`discoHeal`). `Match` keeps
  `discoAt` and `discoEnds` (seconds into the fight), and `hurtOutsideZone` heals instead of
  hurting between them. The zone itself (`zone()`) never knows about it. Each state carries
  `disco`: seconds left, or null. Browsers work out who is outside and dancing from that and the
  zone (`dancing` in `cues.ts`), so nothing more crosses the network. Healing a point at a time
  doesn't play the pickup sound.
- **Low gravity** is in `gravity.ts`: when it comes (`gravityMoment`) and how strong gravity is
  any moment into it (`gravityAt`, with the eases). `Match.gravity()` passes it to `stepFlight`
  for everyone, to the drops as they fall (`moveDrops`) and to rockets as they're fired. Each
  state carries `lowGravity`: when it starts, in `at` units, from 1 s before it starts
  (`LOW_GRAVITY_NOTICE`) until just after it's over, or null. The start and end toasts and sounds
  play when `at` passes the start, and the start plus `LOW_GRAVITY_LASTS`.
- **The magic mushroom ring** is in `mushrooms.ts`: when it comes (`mushroomMoment`, Forest
  only), where (`sproutRing`), how far up it is (`grownAt`, `areUp`) and the sizes' tuning.
  `Match.sprout()` sprouts it, lets people eat the small ones, grows them back, wears sizes off
  and clears the ring away. The caps go to `stepFlight` in `physics.ts` (as `Cap`s, only while
  `areUp`), which bounces anyone walking or falling into one off its top with `capSpeed`
  (`CAP_LAUNCH`, scaled for low gravity like a pad's) and returns `CAP_HIT` plus the cap's id.
  Each fighter carries `size` (0, 1 tiny, 2 giant) and `sizeUntil`. `heightOf` and `eyeOf` scale
  by `SIZE_SCALE`, and so does the hit radius everywhere a person can be hit (shots, flames,
  rockets and their blasts, lasers, ghosts' slime). `moveFighter` scales the move by `SIZE_SPEED`
  and `hurt` scales damage by `SIZE_TAKES` and, for a shooter's weapon, `SIZE_DEALS`. Each state
  carries `mushrooms` (when it sprouted, in `at` units, until it's gone, or null), `shrooms`
  ([id, kind, x, y, z], leaving out eaten ones), `munches` (who ate which, and the size it gave
  them), `boings` (who a cap bounced) and `shrunk` (whose size wore off), and each player
  `size` and `sizeLeft`.
- **Nightfall** is in `nightfall.ts`: when it comes (`nightMoment`, Forest only), how dark it is
  any moment into it (`darkAt`, easing over `DUSK`, then 1 for good) and how orange the sky is
  (`sunsetAt`). `Match.darkness()` gives bots how dark it is now (`sightOf` in `bot.ts` scales how
  far they see by it); it stays 1 on the end screen. Each state carries `night`: when dusk began,
  in `at` units, from then to the end of the game, or null. Browsers work out how dark it is from
  that on their own clock, so it's smooth and the same for everyone; the toast and the owl play
  when it first shows up.
- **Drops** carry a speed and fall until they land (`moveDrops`), then stay put.
- **Bounce pads** are in the arena (`pads`, with `padAt` in `arena.ts`). The bounce itself is
  `stepFlight` in `physics.ts`, shared by the server and your browser: it walks you, packs the
  parachute away on landing, opens it near the top of a bounce, and throws you off a pad. Each
  fighter carries a `Flight`: `gliding`, `rising` (thrown up, parachute not open yet), and
  `padReady` (when a pad can throw them next). Each state carries `bounces` (who a pad threw
  this tick, and which pad), for the boing and the squash.

- **Ghosts:** `knockOut` sets `ghostAt`, `GHOST_DELAY` on (Infinity for bots, which `server.ts`
  puts in `noGhosts`, and in solo games). `haunt` turns them into ghosts when it's time, and slimes: each ghost whose
  `slimeAt` has come slimes the first player still in it `touches` (`ghost.ts`) whose `slimeSafe`
  has passed, then sets its own `slimeAt` (`SLIME_COOLDOWN` on) and their `slimeSafe`
  (`SLIME_AGAIN` on). A ghost stays `alive: false`, so everything that checks `alive` (damage, the zone,
  pickups, bots, the surprises, who wins) leaves it alone. Its input carries `rise` (-1 to 1) as
  well as `move`, and `floatGhost` (`ghost.ts`) moves it. A gift arrives as `{ gift: true }`, and
  is a drop of kind `gift` (the last in `PICKUPS`). Each player's view has `ghost`, `gift` and
  `slime` (seconds until a ghost's next gift and slime) and `slimed` (seconds until someone still
  in can be slimed again), and each state has `slimes` ([ghost, who] this tick) and `gifts`
  (ghosts who dropped one since the last tick). A gift's drop remembers its ghost (`from`), and
  `moveDrops` drops it to `groundAt` rather than `floorAt`, so roofs don't catch it. Walking over
  one calls `openGift` (never `take`), which always opens it, and each state's `opened` lists the
  gifts opened that tick ([who, ghost, what was inside, x, y, z]), for the confetti, toasts and
  "ta-da". A sugar rush sets the fighter's `rushUntil`; each player's view has `rush` (seconds
  left), and `stepSprint` takes `free` so the bar doesn't drain. Your browser passes `free` too
  while your view's `rush` is above 0.

### Your own player

- **Prediction:** you move at once in your browser (`self.ts`), before the server hears about
  it. Your aim is yours alone, so it never waits for the server.
- **Corrections:** the server's answer is compared with where you were back then, and any
  difference is blended in gently.
- **Jumping off the pigeon** is predicted too: your browser starts your `Self` from your seat, as drawn, the moment you press Jump, and pays no
  attention to the server's answers until they say you're off (or for 1.5 s, `LEAP_CONFIRM`: if the server never let you go, you're back on).
  Dropped off at the end, you carry on from where the pigeon was on your screen.
- **Sprinting** is predicted too: each step your browser runs the same `stepSprint` on its own
  bar (`Self.sprintStep`) with the same blocks, before walking. The server's bar is compared with
  ours back then, and if they're more than 0.1 apart, ours is moved by the difference.
- **Sliding** is predicted too: each step your browser runs the same `stepSlide` (`Self.slideStep`)
  before the sprint, and `slideAfter` after the move, and a jump calls `jumpOut`, so your slide
  starts the moment you press crouch. The browser keeps a quick tap of crouch held for 60 ms (`CROUCH_TAP_MS`) so the server's next tick hears it. Your view drops to the slide's eye height, eased in and out.
- **Driving** is predicted too: your browser runs the same `stepDrive` (`DriveSelf` in `self.ts`) with the same stick, bounces off the other vehicles as it draws them, and blends in the server's answer, turning and all. While it's washed along or on
  its side (`mode` isn't 0) nobody's driving, so `hold` puts it where the server has it instead, the camera gliding over, and `correct` waits. On foot, `pushFrom` keeps you out of vehicles just as the server does.
- **Riding along** isn't predicted: a passenger sits wherever the vehicle is drawn, a moment behind the server like everyone else.
- **Bounces** are predicted too, with the same `stepFlight`, so you fly up the moment you step
  on a pad. The server's "landed" only packs your parachute away once you're near the ground in
  your own browser as well, because during a bounce the server's news is a little behind yours.
- **Floating up in a bubble** is predicted too. `caught` on each player says when it caught them, how high they were and how long it lasts, and your browser works out
  the same `floatAt` at the server's time for that step (like low gravity's), so you go up smoothly and start to fall when the server says you do. If someone
  pops it early, you hear a moment later, and fall from there.
- **Coming out of a disguise** is predicted: the moment you move, jump, fire or use something, your browser shows you again with a puff (`shed` in `client.ts`), and leaves out the thing you were until the
  server agrees. Going in waits for the server. Others are drawn a little in the past, so someone hiding is still drawn as themselves until their puff.
- **Mushroom caps and your size** are predicted too. Your browser passes the caps to the same
  `stepFlight` while the ring is up at the server's time for that step (`capsNow`, worked out like
  low gravity's), so a cap throws you the moment you reach it, with a boing and a squash. It walks
  you at your size's speed (`SIZE_SPEED`) and puts your eyes at your size's height, eased, as soon
  as the server says what size you are.
- **Low gravity** is predicted too. Your browser works out the server's time for the step it's
  taking (its clock, less the offset, plus the lag) and uses the same `gravityAt` against the
  state's `lowGravity` start, so it changes gravity at the same moment as the server. Because the
  start is sent 1 s ahead, a jump that crosses the start (or the end) lands where the server says.
- **The tsunami** is predicted too, once the server says it's carrying you: each step your
  browser runs the same `carry` against `frontAt` at the server's time for that step (worked out
  like low gravity's), and while you're carried or tumbling it doesn't walk you or let you jump.
  Being caught shows up a moment late (when the server's answer arrives), and is blended in like
  any other correction.
- **Your shots** are drawn at once in your browser (tracers, sparks, flash, kick and sound),
  checked against the map and against where you see everyone. Damage only comes from the
  server. The shot, its tracer and its spark land where the crosshair pointed *before* that
  shot's kick; the kick only moves the view afterwards. The browser also tells the server that
  un-kicked pitch (`aimedPitch` in `camera.ts`: the view's pitch minus what's still kicked), so
  the server's hit goes the same way, and bots, which don't kick, agree. The tracer starts at the
  end of the gun you're holding: in 1st person, the gun model's own `muzzle` point as drawn in
  your hand, moved across and up by `lensScale` so it lines up through the view's lens (the hand
  is drawn through a 62° lens); in 3rd person, your body's gun; and looking through the sniper's
  scope, `SCOPE_MUZZLE`, just below the middle of the scope (the real barrel would be well off
  to the side in that narrow view). The tracer and flash start from where the barrel is when you
  fire, before the kick.
- **Your ghost** is predicted too (`GhostSelf` in `self.ts`), with the same `floatGhost`, and
  corrected the same way, up and down included. Your browser keeps the gift's and slime's countdowns from the
  server's `gift` and `slime`, and after sending a gift it waits for the server before sending
  another. Being slimed shows `.nr-slime` over the screen, sliding down as it fades (`--drip`), and
  blurs the game's canvas with a CSS filter, for 1.5 s.
- **Your dance** starts the moment you pick it (`myDance` in `client.ts`), so your body,
  camera and gun react at once; the browser sends `{ dance }` and stops firing. It stops itself
  the moment you move or jump, like the server does, and takes the server's word otherwise: if the
  server says you've stopped (you were hit), or hasn't said you're dancing within 1.2 s
  (`DANCE_CONFIRM`), you aren't.
- **3rd person** (`camera.ts`, `moveCamera` in `client.ts`): the camera is put behind your
  eyes with `shoulderOffset` (eased toward the aiming spot by `shoulderZoom`, and across to the
  other shoulder by `shoulderSide`), and `rayHit` from your eyes out to it finds how much room
  there is; `pullOut` pulls it in or eases it out. It's turned the same way as your view.
  `takeAim` then works out `aim` each frame with `crosshairAim`, using `shotReach` (the same
  test your own shots' tracers use) from where the camera is (`shoulderSpot`), and checks
  `blockedShot` against the map. `aim` is what `sendInput` sends and what your own shots go
  along; in 1st person, as a ghost and through the scope it's just the view's aim.
  Your own body is shown with the others' instead of the gun in your hands (that little scene
  isn't drawn), and `handMuzzle` gives your body's barrel for where your tracers start. Shots
  still go from your eyes along the aim the browser sends, so the server, bots and 1st person
  need nothing new.

### Everything else

- **Spacing updates:** the browser spaces updates by their `at` stamps, not by when they
  arrive.
- **Other players** are drawn a little in the past, gliding between updates: 100 ms on a steady connection, and
  longer on a bumpy one (below). If an update is later than that allows for, they keep going in a straight line for up to one tick, then stop until it comes (`around` in `moment.ts`).
- **A delay that stretches** (`Playback` in `playback.ts`, the same as Bonk Royale's but its own copy): for each update, the browser works out how much later than usual it came. It remembers the worst of
  that with half as much again for room, fading 3% an update, and the delay heads for one tick more than it, but never less than 100 ms. So updates up to about
  30 ms late change nothing. It gets longer by at most 150 ms a second and shorter by 30, so time on screen runs at most 15% slow or 3% fast, and never jumps or goes backward.
  Only after a long stall (more than 300 ms behind) does it skip ahead, as everything had stopped anyway.
- **The most the delay can be** depends on your own round trip, so a good shot never misses because of it. The server checks a shot against where things were on your screen, but
  looks back 0.35 s at most (`MAX_REWIND` in `match.ts`). So the delay stops at 0.35 s less the round trip, less 30 ms to spare: about 280 ms on home Wi-Fi, and always 100 ms once the round trip is about 0.22 s.
  The round trip is from sending an input to the tick that used it, less the half a tick inputs wait on average, plus an update's usual trip back (`answer`). How late that update itself came is left out, as it doesn't
  change how far back the server has to look. When the round trip gets longer, a delay that's now too long shrinks at 150 ms a second.
- **Everything uses that one delay** (`playback` in `client.ts`): players, vehicles, creatures, rockets, drops, the ride, the events that run on the server's clock, and the `view` sent
  with shots and jumps. A new drop shows up when the time on screen gets to it. While you hold fire without moving your aim, the browser sends `view`
  again each time the delay has changed by 10 ms. Your own player moves straight away.
- **How people move goes with where they're drawn** (`posed` in `moment.ts`):
  - Strides and turns are worked out from how far they're drawn to go each frame, so they run slow or fast with the time on screen and feet stay put.
  - Sliding, sprinting and parachutes are as they were at the moment on screen.
  - Falling down and being helped up, sitting in a vehicle or on the giant pigeon, starting to dance, and tumbling in the tsunami start 0.1 s before the moment on screen gets there (`leadOf`), as they always have on a steady connection. So on a longer delay nobody lies down or sits while they're still drawn running.
  - Someone thrown has that much longer to leave the ground (`wait` in `throwBack`), and flinches away from where the blow was to where they really stood.
- **What shows the moment the news arrives**, whatever the delay: sounds, tracers, hits, flinches, puffs, bubbles round people, people being knocked out for good, and everything rockets destroy or mark. Someone drawn on a crate
  that's just gone is in the air straight away (`loseFooting` in `acting.ts`), and drops when the time on screen gets to it: drawing them lower any sooner would put them where shots don't hit.
- **Dances:** the server keeps each player's `dance` (`Match.dance`), stops it in `moveFighter`
  (moving, jumping, washed), `hurt`, `knockOut` and on being slimed, and skips `shoot` while it's
  on. It sends `dance` on each player and `dances` (who started one this tick) in the state.
  Each browser poses dancers with `danceMoves` (`dances.ts`), timed from when it saw the dance
  start, which `createPerson`'s `pose` takes as `emote`: either which recording to play and how far through it (`clip`), or, for the robot, how to turn each joint. It
  puts the gun (the aim pivot) away and shakes the eyes by the dance's `wobble`. Music notes are a pool of 40 sprites
  (`notes` in `createEffects`).
- **Ghosts** (`createGhost` in `spooks.ts`) are one shared sheet with folds and a scalloped hem, stubby arms with mittens, a few small shapes for the face and
  their name, see-through and glowing in their color; each is made the first time that player
  is a ghost. Ready to slime, it glows a brighter slime green (`ready`). A slimed player's body
  has a green see-through coat (`slimeCoat` in `createActor`), and green specks drip off it.
- **Drops**, rockets, aliens, laser bolts, the UFOs, the sasquatch, the giant pigeon, the pirate ship and its cannonballs, and garden gnomes glide between updates the same way.

### Drawing

- **The map** is merged meshes (`world.ts`), one for each kind of surface: road,
  paving, lawn, sand, gravel, brick with windows, shop fronts, siding, shingles, boards, hedges,
  crates, car paint, glass, lamps, rocks, logs and tires. Trees and grass tufts are instanced.
  At High and Medium, high-poly things are drawn on top of it near you, and the simple ones they
  take the place of are left out (see "The maps' things" under "High-poly models").
- **Chunks:** the map is cut into squares 105 units wide (`CHUNK`), each with its own meshes.
  That lets the browser skip chunks behind you, outside the sun's shadows, or past the fog.
  Anything that stops shots is drawn out to the fog, so cover is never invisible, even through
  the scope. Grass tufts stop being drawn 70 units away (95 with thick grass), and pickups at 110.
- **Surfaces** are drawn in code when the map loads, so the game downloads no pictures: at High and Medium by
  `surfaces.ts` (see "The maps' surfaces"), and at Low on canvases (`textures.ts`), as follows. Most are pale and take their color from the faces they're on, so one brick
  texture serves every building. The light and shade on its bumps is painted in too (see "Low's lighting"). Behind the window glass there's sometimes a
  curtain, a plant, a light on, or a cat.
- **Hills:** on the Forest the map is a grid of 2-unit squares raised to the ground's height,
  over the flat ground round it; on the Island the grass is a disc of rings raised the same way.
  Roads, lawns and clearings on hills are cut out of the same triangles the ground's mesh is made of (`draped` in `world.ts`), so they're the same distance over it everywhere and
  neither shows through the other. There's no rough ground under them (`CLEAR` in `bumps.ts`). Boxes are drawn as if on
  flat ground and then lifted to where they stand, or tipped if they lean (`tip` in `world.ts`), and tree trunks go down to the lowest ground
  round them so none float. `standLoot`, `standPad`, `standOn` and `layRing` (`drape.ts`) do the same for what isn't part of the map's own meshes, and raise
  rings clear of the ground as it's drawn.
- **The City's and the Suburbs' rises** are drawn as one plain mesh at every quality level, as there's no rough ground on them. Nearly all of it is under a road, a sidewalk or a lawn, so what's hidden isn't
  drawn, and neither is the lawn under a road, apart from a little way in from each edge, so there's never a crack between two of them (`LAP`). Where two roads cross, one stops at the other. Each layer is also nudged toward you a step or
  two of what the depth buffer can tell apart (`NUDGE`), so nothing flickers through the layer over it however far off it is. Before, lawns flickered from the air. At Low a whole map is about 155,000 triangles more than when it was flat: 376,000 in the City
  and 671,000 in the Suburbs, against the Forest's 775,000. Most of that's the ground, and the rest is foundations.
- **Scorch marks** are laid by `layScorch` (`scorch.ts`, plain math from the map and the state, so it's the same in every browser) and drawn by `createScorches` (`scorches.ts`).
  - **Lying on things:** on the ground a mark is a sheet of 8 by 8 squares (6 by 6 at Low), every corner at the height the ground's drawn there, rough ground too (`World.lies`), and a bit more along a ridge so it never cuts through. On a wall or a roof
    it's a flat square cut off at the surface's edges. Round trunks, logs and the lighthouse it bends, and on a rock it's on the rock as it's drawn (`World.rockOf`), not on the box that stops shots. It's only worked out when a mark's made, or the quality changes what's under it
    (`World.painted`), which takes 0.2 to 0.4 ms (measured in Node, not on a phone).
  - **No flicker, and nothing sticking through:** a shader puts each mark a little nearer to you, but only for what hides what (`stands`: 0.03 on the ground, up to 0.45 on a hut's thatch). So it goes over window frames and round logs as if it was painted on them, and it's still right on the wall, with
    nothing to see from the side.
  - **Pictures:** 4 dips and 4 burns on one sheet, painted in code (`scorchPicture`). The dips are all lit from where the sun is.
  - **What it takes:** every mark is in one mesh, so they're 1 draw however many there are, and none while there aren't any. All of them on the ground, which takes the most, are 864 triangles at Low, 3,840 at Medium and 7,680 at High, and up to 4 more that are fading add 288, 512 and 512.
    One on a wall is usually 2 to 8. The bits are 1 more draw while any are flying, of 20 triangles each. They cast no shadows.
  - **Ready before the first rocket:** the mesh, its room for every mark, the pictures and the bits are made when the round opens, and both are drawn for 3 frames with nothing to see (`WARM_FRAMES`) when the map is built and whenever the quality changes, so the graphics card has made its shaders.
- **Things breaking** are drawn by `createRubble` (`rubble.ts`).
  - **Taking something off the map** builds nothing again. As the map's built, `createWorld` notes which corners of the big merged meshes each thing that can break has, and which copies of the high-poly ones. `World.remove` moves those corners to one spot, so they
    cover nothing, and shrinks the copies to nothing, and only those few numbers go to the graphics card. It stays gone whichever version is drawn.
  - **Trees** are copies already, so `World.setTree` only changes one copy's place and color, each frame while it falls. The grove (`grove.ts`) leaves out the ones that are gone.
  - **Ready before the first rocket:** the pieces are one mesh with room for 360, and the stumps another with room for one from every tree. Both are made with the map, and drawn for 3 frames with nothing to see, like the scorch marks. So they're 2 more draws at most, and none until something breaks. A
    piece is 12 triangles and a stump 55. The pieces cast no shadows.
  - **The minimap** keeps a picture of the bare ground, and paints only the little patches where things stood again.
  - **How long it takes:** the most one rocket was found to break is 6 things, in a clump in the Forest or a back yard in the Suburbs. In a headless browser that took 1 to 10 ms of the page's own work, all told, over two frames, at Low and at High, even as the
    very first rocket of a match. Slowed down 6 times it was 4 ms at Low and 14 ms at High. None of that's from a real slow device.
- **Damaged buildings** are drawn by `createCrackwork` (`crackwork.ts`), from what `layCracks` and `layRubble` (`cracks.ts`, plain math, the same in every browser) work out. Nothing of the map is built again.
  - **Cracks** are painted over the walls, like scorch marks and under them: each place that was hit puts a picture on every face within reach, cut off at the face's edges and the ground, with the same trick to show over frames and logs (`stands`). There are
    16 pictures on one sheet, painted in code: for stone, boards and roofs, two damaged and two badly damaged each, and four broken windows. Places within 1.6 of each other count as one, a bit bigger, so they don't pile up. Broken windows go right over the real panes, behind their frames (`windowsOf` has to match where they're drawn).
  - **Missing trim:** an office block's trim is lots of copies, so `World.strip` shrinks the nearest to nothing. A house, a hut or a cabin has just one piece of trim for all its walls, so its material leaves out what's near a hit instead (`bites.ts`). Where that is comes from a small picture with a row for each building, so it's only a few numbers to change.
  - **Ready before the first rocket:** the pictures, and one mesh each for the cracks, the rubble and the smoke, are made when the map is, and drawn for 3 frames with nothing to see.
  - **What it takes,** with 20 badly damaged buildings in view, over what the same view takes when they're whole:

    | | Draws | Triangles in the City | Triangles in the Suburbs |
    |---|---|---|---|
    | Low | 2 more, on 171 and 182 | 1,834 more, on 275,000 | 3,008 more, on 501,000 |
    | Medium | 3 more, on 269 and 292 | 4,856 more, on 491,000 | 5,896 more, on 733,000 |
    | High | 3 more, on 307 and 334 | 7,864 more, on 636,000 | 8,904 more, on 922,000 |

  - **How long a change of look takes:** the page's own work is 0.1 to 1.1 ms on average and 2.9 ms at most. Slowed down 6 times it's 1 to 5 ms on average, and 13 ms at most, for the first one at Low. That's in a headless browser on a server, not a real slow device, and leaves out the graphics card.
- **Light:** the sun and its soft shadows, plus light from the whole sky (`environment()`),
  which also shows up as reflections in glass, car paint, water and gun metal. Then ACES tone
  mapping (with bloom and a vignette at High, see "Quality levels"), and fog that suits each map.
- **Sky:** a gradient with a glowing sun and puffy clouds that drift slowly round (drawn per
  pixel at High).
- **Wind and waves** (High) move on the graphics card: tree tops and grass tufts are bent in
  their shaders (`sway` in `world.ts`, with a matching shadow material for tree tops), and the
  sea's shader mixes in a second, smaller drift of its ripples. Switching them off mid-round sets
  their strength to 0 without rebuilding shaders. The shore's foam is one ring 7 units wide whose
  see-through pattern slides in and out with the waves.
- **Silly bits:** rubber ducks sit on some rooftop air conditioners, some car roofs and every
  fountain.
- **People** (`people.ts`, hats in `hats.ts`, hands in `hands.ts`): see "High-poly models". Everyone has googly eyes whose pupils
  fall to the bottom and rattle about when they run or get hit, eyelids that blink, and a hat in their color, by
  their place in the lobby: a helmet with goggles, a propeller beanie (it spins), a party hat,
  a viking helmet, a cowboy hat or a chef's hat. Hats are only for show and don't change hits.
- **Moving about** is clips of recordings: standing, running every way, jumping, landing, falling over, getting up, swinging a mallet and dancing. See "Motion capture". Each browser keeps a
  `Gait` (`gait.ts`: strides, which way, stepping round) and an `Acting` (`acting.ts`: whole moves) for every person it draws, and steps both each frame in `createActor`.
  `bodyPose` in `gait.ts` still works out how the weapon nods and sways with the steps.
- **Guns** (`weapons.ts`) are metal with bright toy-colored bits: orange tips, grips and stripes.
- **Aliens and the UFOs** (`createAlien` and `createUfo` in `models.ts`) are built from simple
  shapes too. The UFO's lights and beam ignore the fog, so it's easy to spot from far away.
  Three UFO models are built up front and shared out to the UFOs that come; their bulbs share
  one material per color. Alien and laser models are kept and reused rather than built for each one.
- **The sasquatch** (`createSasquatch` in `models.ts`) is about 45 simple shapes in shared
  materials, built the first time it comes out. Its swing, roll, swipe and roar are worked out
  from how far it's moved and what the server says it's doing.
- **The magic mushroom ring** (`createMushroom` in `models.ts`, `createMushroomRing` in
  `client.ts`) is made the first time it sprouts: three shapes a mushroom (a stem, a half-ball cap
  and one merged shape for all its spots), so the ring is about 36 meshes, with one shared
  material per cap color whose glow (`glowMushrooms`) is set once a frame from how dark it is.
  At High the bloom makes them glow at night. A person's size is their body's scale (everything
  but their name), eased with a little spring.
- **Nightfall** (`night.ts`, and `night` in `world.ts`) changes no meshes in the world: two
  extra sky domes (the sunset's and the night's), the stars (one cloud of 500 points) and the
  moon are made the first time dusk comes, and the sun, the sky light, the fog, the clouds and the
  reflections fade every frame from how dark it is. The fireflies are one cloud of 810 points,
  made with the Forest, drawn by a small shader that moves and blinks them on the graphics card;
  the glows on the ground are one mesh of 90 squares, each laid over the ground in 1-unit cells like a target circle and faded by distance.
  No real lights are added, so nothing changes the shaders mid-fight.
- **The giant pigeon** (`createPigeon` in `models.ts`) is, at Low, about 27 simple shapes in shared
  materials, built 1 tall and scaled up, the first time it comes. Its wings, tucked feet and
  cooing are worked out from its stage: beating while it flies (faster when it panics), lifting
  slowly and beating down once for a flap, and puffing and bobbing while it sits. Feathers are
  a few particles from the same pool as smoke.
- **The pirate ship** (`createShip`, `createChest`, `createCannonball` and `createTargetMarker`
  in `models.ts`, run by `createPirates` in `client.ts`) is made the first time it comes. The
  ship is, at Low, about 40 simple shapes in shared materials, floating at the water's level and rocking
  and bobbing, with its flag swinging. Cannonballs and their markers come from a small pool and
  are reused. A marker's ring, fill and cross are fine meshes, and `layDown` (`drape.ts`) puts every corner
  at the ground's height there, plus a small lift and the most the ground could be drawn above that spot
  (`World.over`: the rough ground, or a fold the plain ground's corners are too far apart to follow). That
  takes about 0.7 ms (measured in Node, not on a phone) and is only done when a marker is placed, or the quality changes. The fill is
  always laid right out to the ring, and the graphics card leaves out what isn't filled yet, so each frame only sets one number.
  `test/drape.test.ts` checks that nothing pokes through, at Low and High, and the foundations. Cannon smoke, the splash and the chest's sparkles are particles from the same
  pools as smoke and sparks.
- **Garden gnomes** (`createGnomeGeometry` in `models.ts`, run by `createGnomes` in `client.ts`)
  are, at Low, one merged shape of about 1,900 triangles with the colors painted on its corners, so they
  all share one material. The lawn ornaments are one instanced mesh, holding only those within
  70 units of you (`GNOME_SHOW`, worked out again every few steps you take), so the 110–130 on a
  map cost one draw. Live and frozen gnomes are a second instanced mesh of up to 10; their waddle
  (a side to side rock and bob) and their wake-up wiggle are worked out from how far each has
  moved. Confetti is particles from a third pool, like smoke but solid.
- **The tsunami** (`createTsunami` in `client.ts`) is three meshes, made the first time there's
  one: the wave (a curling side-on outline extruded 460 wide, see-through blue), a white foam
  roll along its lip, and a flat see-through sheet of flood water behind it, stretched back past
  the shore. It's drawn at the server's time, like everyone in it. It grows from 2.5 tall on the
  horizon to 7.5 as it hits the beach, settles to 6 as it crosses the island, shrinks to 2.5 as
  it slows on the far beach, and collapses as the flood drains and fades. Hills stick up through
  the wave and the flood sheet. While it rolls over the land, a splash of white spray is thrown up at its
  foot near you every 0.15 s, from the same particle pool as the cannonball splash.
- **The kraken** (`createKraken` in `client.ts`) is, at Low, two instanced meshes for all 4 tentacles,
  made the first time there's one: 16 purple balls a tentacle (`ARM_BALLS`), shrinking from 1.5
  across to 0.3 along a curve from under the water to its tip, and 7 small pink suckers
  (`ARM_SUCKERS`) on the side facing the island (underneath when it's lying down). Each tentacle
  also has a white foam ring and a target marker for its shadow. The curve's middle and tip are
  worked out from its mode and how far into it it is (rising and sinking just move it up and
  down), and ease toward that, quickly for a slam. A tentacle that's shot wiggles. Splashes
  come from the cannonball splash's particles. Shots you fire stop on tentacles in your browser
  too.
- **The zoo animals** (`createOstrich`, `createKangaroo` and `createGorilla` in `models.ts`,
  run by `createZooActors` in `client.ts`) are about 20 simple shapes each in shared materials,
  made the first time they break out, so about 60 meshes in all while they're out. They glide
  between updates like the gnomes, and each is posed every frame from how far it has gone, how
  high it is off the ground (the kangaroo's hops), whether it just bumped someone and whether
  it's still bursting in. Shots you fire stop on them in your browser too.
- **The chicken rain** (`createChickens` in `client.ts`) is three instanced meshes made the first
  time there's one: every chicken's body (`createChickenGeometry` in `models.ts`, one shape with
  its colors painted on), their wings (`createWingGeometry`, two instances a chicken, hinged at
  the shoulder and mirrored for the left), and the eggs (`createEggGeometry`, colored per egg so
  they can flash red). That's 3 draws for up to 32 chickens and 8 eggs, plus a pooled target
  marker for each egg. Egg pops and feather puffs come from the shared particle pools.
- **The disco ball** (`createDiscoBall` in `models.ts`) is a faceted mirror sphere, a chain and six
  see-through additive cones that ignore the fog: 8 meshes, made the first time there's a disco
  storm and hidden afterwards. The rainbow zone wall is the same wall with its color changed.
  The screen's colored edge is a CSS variable changed twice a second.
- **Bubbles** (`createBubble` in `models.ts`, run by `createBubbles` in `client.ts`) are one ball shape and one small shader (`soapFilm`) shared by them all: clearer in the middle, brighter toward the
  edge, with bands of color that swim with `swirlSoap`. They're the same at every quality level, dimmer at night, and kept to be used again. The droplets come from the shared particle pools.
- **Bushes, trash cans and disguises** are drawn in `world.ts`: `costumes` has each thing's shapes and materials, and both the real ones and the disguises are instanced copies of the same ones, with the same
  shadows and wind, drawn as far as the fog. A disguise is drawn in the same version as the square it's in (`versionAt`). So they match at every quality level and from any distance. `setProps` says what to draw. Garden gnomes are drawn with the lawn ornaments (`createGnomes` in `client.ts`), out to the same distance.
- **Your gun** is drawn in its own little scene on top of the world, so it never pokes through
  walls.
- **The zone** is a striped wall that glows at the ground and fades higher up. It's faint from
  far away and strong near the edge, and the screen goes purple while you're outside it.
- **Names** over heads show within 60 units, and walls hide them, so they never give away
  where someone is hiding.
- **Incoming fire:** `IncomingFire` (`incoming.ts`) is fed every state, compares it with the
  one before, and keeps one marker per shooter with where they fired from. It remembers where
  each alien laser started, so a laser hit can point back at it. Each frame, `drawIncoming` in
  `client.ts` turns up to 6 pooled arcs round the crosshair (`.nr-incoming-arc`, a circle with
  only its top border showing) with a CSS rotation and opacity, so it costs almost nothing.
- **Your team on screen** (`mates.ts`): the list, the names, the landing lines, the arrows, the sign and the ring are all HTML over the 3D view, so
  they show through walls. The game only gives it `project`, which says where a spot in the world is on the screen. Teammates don't get the usual 3D name.
  The stars over someone who's down are `createStars` in `models.ts`, and they go round wherever the head is once they've sat up (`isSat` in `acting.ts`).
- **The minimap** is drawn at 320 pixels, so small things on the big maps stay sharp. Nobody
  else shows on it, except your teammates (see "Teams"), the pigeon you all ride in on and its line, the UFOs, the sasquatch, the giant pigeon, the pirate ship and its
  treasure chest, the tsunami's front, the kraken's tentacles and where they're about to slam, eggs from the chicken rain, the disco ball, garden gnomes that are up and about, escaped zoo animals, and vehicles nobody's in. Bounce pads are pink dots on it. Hills are shaded lighter the higher they go.
- **Bounce pads** (`createPad` in `models.ts`) are a handful of simple shapes each at Low and two meshes otherwise, 10 a map.
  Past 70 units (`PAD_DETAIL`) only the beam is drawn, one cheap see-through cylinder, so they
  add at most about 10 draws from far away. The mat squashes and springs back for 0.7 s after a
  bounce (`PAD_WOBBLE`), and the ring pulses.
- **The pigeon everyone rides in on** (`createRidePigeon` in `models.ts`) is simple shapes joined into 8 meshes, one for each part that moves: the body, the head,
  two scarf ends and two-part wings. Except at High each passenger is one
  still shape (`statueOf`), painted on its corners. When people were dozens of shapes each, in a headless browser that took the ride at Low from about 680 draws to 330 at most in the City, with everyone aboard.
- **From up high:** The fog moves further out the higher the camera is (`rise` in `world.ts`), to 300 units (at Low it only thins, so there's no more map to draw), and beyond 62 units
  a pickup is only its ring (`PICKUP_DETAIL`). Auto doesn't step down during the ride, since it says nothing about how the fight will run.
- **Vehicles** (`garage.ts`, from the shapes in `bodywork.ts`): each one's body is a single mesh with its colors painted on its corners, so one up close is about 6 draws. The bathtub's bubbles are bits from the same pool as smoke and dust. Past 60 units it's only the body, and past 170
  nothing. `Rig` leans, bounces, tilts, skids and tips each one, just for show. The arrows are drawn all at once. It's the same at every quality level.
- **Loot boxes:** the crate and its lid are only drawn within 80 units. Further off it's just the beam, which fades as you walk up so it
  isn't in your way.
- **Where things are** (`places.ts`, at every quality level): before each frame three.js would work out where every single thing in the scene is, most of them standing still or hidden. Here each thing is compared with where
  it was last time (`placeAll`), and it's only worked out again if it, or what it's on, has moved. Nothing under something hidden is looked at until it shows. Nobody has to say that they've moved something, so there's nothing to forget.
  Measured with 7 bots at Low, all over 3 runs of 300 frames, in a headless browser on a server, so it's the page's own work and says nothing of the graphics chip or a real Chromebook:

  | | Forest, before | Forest, after | Suburbs, before | Suburbs, after |
  |---|---|---|---|---|
  | The game's own work, a frame | 3.2 ms | 2.7 ms | 3.5 ms | 2.6 ms |
  | Working out where things are | 0.82 ms (26%) | 0.26 ms (10%) | 1.06 ms (31%) | 0.28 ms (11%) |
  | Things placed again, of all there are | 4,545 | 161 | 4,609 | 166 |
  | Draws | 107 | 107 | 82 | 82 |
  | Triangles | 216,000 | 216,000 | 111,000 | 111,000 |

- **Slow devices:** see "Quality levels". Chromebooks, phones, tablets and 2-core devices start
  at Low; any device on Auto that can't keep up switches things off as it goes.

### High-poly models

Everything is modeled in code with a small set of tools.

**The three versions** (`detail.ts`). Every one of these models comes in three:

| Version | What it is | Where it's drawn |
|---|---|---|
| `full` | everything modeled: stitches, laces, screws, fingernails | High, within 5 units (`FULL_RANGE`), and the gun and arms in your own hands |
| `lighter` | the same model with fewer sides and without the smallest bits | High past that and Medium, within 32 units (`LIGHTER_RANGE`) |
| `simple` | Bonk Royale's own shapes, joined into one | Low, and further away at any level |

- `bestDetail(rung)` is the best a quality level gets, from the `models` and `fullModels` steps of
  the ladder. `detailAt(rung, away, was, zoom)` picks for a distance. A version that's on stays on
  a little further out (`DETAIL_HOLD`), so nothing flickers at the edge, and looking through the
  scope counts as being closer.
- Each model has a `detail(version)` to switch it. A version is made the first time it's asked for,
  and everyone shares it: only the colors on each person's body and hat are their own.
- Weapons lying about as pickups are the lighter version at High and Medium, and the simple one at Low.
- The maps' things go by the square instead of one at a time, with ranges of their own (see "The maps' things" below).

**The tools** (`sculpt.ts`):

- **`Clay`** collects the bits of a model and joins them into one shape, with the color, roughness,
  metal and glow of each bit on its corners (`coat`), and what it's made of (`of`, see "Materials"). Everything made of it shares one material
  (`clayMaterial`), so a whole person's body is one draw. The same code makes both the full
  and the lighter version: `Clay` gives curves and bevels fewer sides in the lighter one, and
  `clay.fine` is false there, for leaving out what's too small to see.
- **`body`** is a smooth curved body through a list of slices (height, width, depth), and `onBody`
  finds a spot on its skin, for sewing on seams, pockets and buttons.
- **`box`**, **`rod`**, **`turn`** (a lathe) and **`plate`** (a flat outline, for stocks and
  triggers) have beveled edges. **`sweep`** runs a cord, strap or horn along a curve. **`surface`** is
  any other smooth shape, from a formula. `add` takes any three.js shape.
- **Named colors:** a coat can have a name (`'team'`, `'skin'`) instead of a color, filled in for
  each person by `tinted`.
- `cost(model)` counts the triangles and draws it takes.

**Materials** (`materials.ts` makes them, `cladding.ts` lays them on). At High and Medium, people, weapons, hats, hands,
parachutes, creatures, vehicles, the events' pieces, pickups and the maps' high-poly things look like what they're made of. Each coat names its material as well as its color, such as
`of('leather', 0x2f2822, 0.62)`. A plain `coat(...)` is `plain`: only its color and shine, which is all Low ever shows.

| Material | What it's like | Where it is |
|---|---|---|
| `skin` | smooth, with faint pores, pinker patches and a few freckles | faces, fingers, nails |
| `cloth` | fine weave, a little crumpled | shirts, trousers, sleeves, the beanie and chef's hat |
| `quilt` | padded, stitched down in diamonds | the vest and shoulders |
| `canvas` | coarse weave, matte | backpack, pouches, rolled-up mat |
| `webbing` | ribbed nylon | belt, straps, laces, parachute cords |
| `leather` | pebbled and creased, a bit shiny | gloves, patches, hat bands, chin strap |
| `boot` | smoother leather with scuffs, and mud near the ground | boots |
| `rubber` | dull and dimpled, rubbed smooth in places | grips, pads, soles, goggle frames |
| `plastic` | smooth and shiny, with hair-thin scratches | googly eyes, teeth, orange tips, the bubble gun, the mallet's head, the party hat |
| `metal` | brushed, scratched and a little grubby | barrels, bolts, buckles, buttons, brass |
| `gunmetal` | dark and finely grained, bright where its edges are rubbed | the bodies of guns |
| `paint` | painted metal, chipped to steel here and there and most at its edges | the RPG, rocket, flamethrower tank, sniper stock, helmets |
| `wood` | grain and pores under varnish | stocks, the pump, the mallet's handle |
| `hair` | strands | hair, brows, lashes |
| `felt` | fuzzy wool | the cowboy hat, pompoms, the mallet's cushions |
| `ripstop` | thin nylon with a grid of stronger threads | parachutes |
| `glass` | very shiny, with faint smears; reflects five times what most things do | lenses, goggles, the soap bottle, panes, car windows and lamps, the shield potion |
| `timber` | sawn boards, bare or painted over | crates, doors, window frames, shutters, fences, benches, sheds, loot boxes |
| `stone` | pitted and speckled, with hairline cracks | rocks, ledges, steps, chimneys, the fountain, and the maps' plain flat bits |
| `bark` | deep furrows | logs, a cabin's walls |
| `feather` | overlapping feathers, each with a shaft, slanting barbs and a split here and there | the pigeons, the chickens and the ostrich |
| `slick` | wet skin with bumps, folds and dark mottles, under a film of water | the kraken and its suckers, mouths |

These share another's pictures, so they take no more memory. They're a different size, shine or wear (`like` in `materials.ts`):

| Material | Whose pictures | What it's like | Where it is |
|---|---|---|---|
| `fur` | `hair` | strands from root to tip of each lock, with a soft sheen | the sasquatch, kangaroo and gorilla, gnomes' beards, lashes |
| `hide` | `leather` | bare, finely creased skin | faces, palms, tummies, the ostrich's neck and legs |
| `scales` | `leather` | the same but smaller | birds' feet and combs, orange peel |
| `damp` | `skin` | smooth, freckled and moist, like a frog's | aliens |
| `shell` | `skin` | faint pores | eggs, bread, the melon |
| `plume` | `feather` | feathers big enough for the pigeon everyone rides in on | under its modeled feathers |
| `gloss` | `glass` | smooth sprayed paint or china under a clear coat | cars and every vehicle's paint, the bathtub |
| `chrome` | `glass` | polished metal that mirrors what's round it | bumpers, rims, pipes, the shopping cart's wires, the disco ball |
| `tire` | `felt` | dull black rubber | tires |
| `vinyl` | `leather` | soft and a bit shiny | seats |
| `water` | `glass` | clear and shiny, with ripples worked out in the shader (`STRETCHED` in `cladding.ts`) | the tsunami, its flood, the bath |
| `foam` | `felt` | heaps of tiny bubbles | the crest of the wave, suds |
| `sail` | `cloth` | heavy and crumpled | sails and the Jolly Roger |
| `iron` | `stone` | cast, pitted, rubbed bright at its edges | cannons, cannonballs, anchors, hoops |
| `plating` | `plastic` | big smooth panels, bare steel along their edges | the UFOs |

- **Its pictures** are made in code when the game loads, and repeat without a seam: a color variation, creases,
  relief, roughness and bare metal. The relief and the creases both come from one picture of how high the surface is, so
  they always agree. Each color picture averages out at no change, so nobody's color is lighter or darker than it was.
- **One draw:** all the pictures are two stacks (texture arrays) on the graphics card, one layer for each material. Each
  corner says which layer it's from, in the fourth number of `finish` (`stuffCode`), so a person's body is still one draw.
- **No texture coordinates:** the pictures are laid on from the front, the side and above, by where each corner is on the
  model *at rest*, before its bones move it. So they don't stretch, and they stay put as the body bends. The relief is turned along
  with the bones. A material with a `grain` has it run the longest way along each bit, so wood goes along a handle.
- **Fur and feathers** are the exception: a lock lies any which way, so each of its corners says which spot of the picture goes there
  (`spotFor` in `pelt.ts`). Each feather is one whole feather of the picture, and strands always run from root to tip. The spot is in the same
  number as the material (`spotStuff`), so it takes no more memory.
- **A tentacle** is a new shape every frame, so its skin goes by how far along and round it each corner is (`laid`), and never slides about.
- **At High only** (`fullMaterials`): sharp edges wear (found from how fast the surface turns, so no model has to say where), boots
  get mud, cloth has a soft sheen round its edges, and what's really close, like the gun in your hands, gets the same relief again
  four times finer.
- **At Low** none of this is even in the shader, and no pictures are made.
- **What's left without a material, on purpose:** ghosts and bubbles, which are see-through and glow, so there's no surface to see; and lights and flat marks
  (the UFO's beam and bulbs, the disco beams, laser bolts, target rings, foam rings, the zone wall).
- **Still see-through or glowing, as they were:** the UFO's dome is glass and the wave is water, as see-through as before, and mushrooms, lamps, coins and aliens' guns glow just as brightly.
- **To add one:** if another's pictures will do, add a line to `SHARED` (`materials.ts`), which is free. If not, give it a name and a recipe in `DRAWN`, and use the name in an `of`. A recipe's `draw` fills in one
  spot at a time: how high it is (0 to 1), its color, roughness and bare metal. `wide` is how many units one square of it covers,
  and `deep` how strong the relief is. Only use the `noise` it's given and whole numbers of waves, so it repeats; `test/materials.test.ts`
  checks that, and that no bit of a person or weapon is left `plain` (`test/pieces.test.ts` does the same for creatures, vehicles and events). Each one with pictures of its own adds about 2.8 MB at High and 40 ms of loading.
- **On the maps' things** (`scenery.ts`), a bit whose coat doesn't name a material goes by its grain (`Clay.grain`): wood, bark or
  stone. Each copy's pictures are shifted and never stretched, so no two crates look quite the same. A disguise pickup's leaves are the only
  thing left `plain`. Leaves on trees keep the colors on their corners.
- **Turning High down to Medium** halves the pictures it already has, which is quicker than drawing them again.

`stills/people.jpg` and `stills/weapons.jpg` show a person and three weapons before and after, by day and at night.

**What the materials take** (Suburbs, eight people close together, 3rd person, a headless browser):

| | High | Medium | Low |
|---|---|---|---|
| Draws before | 489 | 434 | 261 |
| Draws now | 490 | 434 | 261 |
| Graphics memory for the pictures | 50 MB | 13 MB | none |
| Extra loading, the first time | about 0.8 s | about 0.4 s | none |

The triangles are the same too. The pictures are kept for the next round, so only the first one waits for them.

`stills/creatures.jpg` and `stills/vehicles.jpg` show creatures, vehicles and event pieces before and after their materials.

**Neon** (`neonlook.ts`, issue #595). Nothing that glows is a real light: it's a plain color that takes none, so Low has all of it.

- **The sky** is one shader at every level, in place of the plain and the High skies: the colors, a few stars that keep still, and the sun at one end of the strip with its stripes. There are no clouds. The sun's light falls from the same side but from higher up, so shadows aren't endless.
- **The haze** everything fades into is the color of the mountains past the edge (`createRange`), which are only scenery, so what's far off goes into them and not into a bright sky. Below High fog is mixed in after colors are mapped to the screen, so the sky's haze is worked out backward to match (`unmapped`).
- **The grid** is worked out for each pixel of the ground from where that is, every 4 units. A line that would be thinner than a pixel is drawn as its average instead, so far ones melt away and never shimmer, and they're all gone by three quarters of the way to the thickest fog. One small picture of the whole map, a pixel to a unit, says how light each face is,
  how cyan the lines are there, and where they're quiet round pickups.
- **The ground** has no rough detail at any level, as it's all flat faces. It's in chunks, so what's behind you isn't drawn, and each level square of it 20 wide is a fan of 40 triangles and not 200.
- **Glowing edges** (`Bars`) are ribbons, two triangles each, that the graphics card turns to face you and never draws thinner than about a pixel, only dimmer. All of a chunk's are one draw. Each can be put out by itself, for what rockets do. High draws them again, wider and softer, for a glow in their own colors (`HALO`), as most of them aren't
  bright enough for bloom to pick out.
- **Windows** are worked out in the wall's shader, where the other maps' office windows are, so broken panes and window frames fit them. Which are lit goes by whole numbers (`firstTile`).
- **The wet road** (Medium and High) mirrors the strip: for each pixel it works out where its reflection meets the line of shop fronts on that side, and looks that spot up in a picture of all of them, painted once with the same windows, edges and signs. People, cars and the side streets' buildings aren't in it, and what isn't a shop is the sky. Low's road only shines with the sky.
- **Measured** on seed 5 in a headless browser on a server (20 views at eye height, the same spots for each level; the map alone, with no people or pickups, shadows counted). Loading is the map's own two steps, which says nothing of a real Chromebook:

| | Low | Medium | High |
| --- | --- | --- | --- |
| City, the busiest view | 291,000 triangles, 182 draws | 595,000, 310 | 832,000, 361 |
| Neon, the busiest view | 247,000 triangles, 159 draws | 392,000, 248 | 553,000, 292 |
| City, the middle one | 167,000, 98 | 461,000, 251 | 681,000, 279 |
| Neon, the middle one | 170,000, 125 | 294,000, 194 | 392,000, 258 |
| City, laying it out and making what's drawn | 0.1 + 1.0 s | 0.1 + 1.3 s | 0.1 + 2.4 s |
| Neon, the same | 1.1 + 0.6 s | 1.1 + 0.6 s | 1.1 + 1.3 s |

  Laying Neon out takes as long as the Forest (0.8 s each in Node, the first time), which is mostly finding room for the canyon.

**Rough ground** (`bumps.ts` works it out, `hillside.ts` draws it, issue #540). At Medium and High the big hills' ground is really moved by a picture of
how high it is (displacement mapping), so it has an outline and things stand in front of others, which shading alone can't do.

- **The pictures:** one set for each map, made in code with the same tools as the surfaces (`HILL_RECIPES`): its color and creases, and its lean, how much is bare stone or root, and
  its height. All of them come from the one height, so the light always fits the shape. Moss, grass and earth multiply the ground's own color and keep its blades of grass; stone and root have
  their own color. They take 11 MB of graphics memory at High and 3 MB at Medium.
- **The ground** is cut into 10-unit tiles. The tiles of one level are one draw of a flat grid (up to 5 draws in all), which the graphics card lifts to the real ground,
  from a picture of `groundAt` with a spot for every unit, then pushes in or out. Tiles out of view aren't drawn. Tiles with nothing rough on them are always as coarse as at Low.
- **No cracks or popping:** before a tile changes level, its corners have slid together into the coarser grid's, by how far off each corner is. A corner's place
  depends only on where it is on the map, so tiles of different levels share the same edge exactly. The bumps have sunk away before the coarsest level. From high up, everything counts as further off.
- **Where it shows** is worked out when the map is built (`roughness`), for every unit of the map.
- **Standing on it:** `Bumps` does the same sums as the graphics card, a little softer. `client.ts` (`bumpUnder`) raises or lowers whoever and whatever is on the ground by it, eased so nobody jolts.
  Grass tufts stand on it too. Flat marks, such as where a cannonball will land and the ring under a dropped pickup, lie over the tops of the bumps.
- **At Low** it's the plain ground, the same as before. Dropping `roughHills` partway through a round swaps back to it. Picking a higher level partway through turns it on right away.
- **To change how it looks,** edit the recipes. `test/bumps.test.ts` checks the limit, where it fades out, that the pictures repeat and agree with themselves, that levels meet, and what each quality level draws.

**What it takes** (seed 5, 20 units from the top of the tallest hill looking up it, 640×360 in a headless browser with no graphics card, so the times only compare how much work a frame is):

| | High before → now | Medium before → now | Low |
|---|---|---|---|
| Island | 787,000 → 855,000 triangles, 187 → 191 draws, 2.7 → 4.2 s | 589,000 → 562,000, 151 → 153, 1.9 → 2.0 s | 280,000, 64, 0.46 s, the same |
| Forest | 772,000 → 825,000 triangles, 218 → 232 draws, 2.4 → 3.9 s | 604,000 → 548,000, 178 → 180, 1.7 → 1.9 s | 356,000, 67, 0.41 s, the same |

Medium draws fewer than before because ground you can't see is left out now. The first Forest or Island at High waits about 0.6 to 0.9 s more for the pictures, which are kept for the next.

**The maps' surfaces** (`surfaces.ts` makes them, `facing.ts` lays them on, issue #536). Roads, paving, lawns, sand, gravel, dirt, office
walls, shop fronts, siding, shingles, crates, bark, leaves and boards each have a color picture with the creases in it, and a second
with the relief, roughness and which parts are glass. They go on by the same texture coordinates as the older ones, which are all Low has.

- **As bright as before:** each recipe has the average brightness (`mean`) of the older picture, and makes up for the light its creases take,
  so the sun, sky light, tone mapping and glow didn't need changing. Walls with windows are drawn as they should look.
- **No tiling you can see.** Loose ground (`loose`) is laid in patches from different parts of the picture that melt into each other. Walls, paving and
  boards are cut into `cells`, all different, and each place on the map picks one: so windows have curtains, blinds, a plant, a cat, a lamp or
  a shop's shelves behind them. The color of everything `drift`s a little over tens of units.
- **Glass** has a dim room drawn behind it and reflects the real sky (0.4 seen straight on, where most things are 0.04). The wall's color isn't on it. What's on a shop's
  shelves is dull on purpose, so it's never taken for somebody's vest.
- **Wet sand** along the shore is darker, smoother and shinier (`WET_SAND`).
- **Nothing sparkles far off:** from a distance the relief flattens out and the surface gets rougher instead.
- **At High only,** ground and walls close up get their relief again, five times finer (`grit`).
- **Reflections that suit where you are** (High, `skyline.ts`): there's one picture of the sky for the whole map, so for every spot there's also a note of
  how far up the buildings and trees round it reach, east, west, south and north, worked out from `arena.ts` when the map loads (about 25 ms). Where a reflection would be
  of something below that skyline, it's the color of the walls round here (`WALLS`), as bright as the light is, so it follows nightfall. It costs one
  lookup for each pixel and no draws, and works for windows, cars, people and the gun in your hands.
- **To add one:** give it a recipe in `RECIPES` and an older one for Low in `OLD` (`facing.ts`). `test/surfaces.test.ts` checks that it repeats, agrees with itself, is as bright as it says, and that its cells meet.

`stills/maps.jpg` and `stills/walls.jpg` show each map before and after, and the Forest at night.

**What the maps' surfaces take** (a 1000×600 headless browser with software graphics, three people close by; before → now):

| | High | Medium | Low |
|---|---|---|---|
| Draws, City | 429 → 429 | 388 → 388 | 238 → 238 |
| Draws, Island | 214 → 214 | 175 → 175 | 142 → 142 |
| Draws, Suburbs | 444 → 444 | 398 → 398 | 230 → 230 |
| Draws, Forest | 394 → 394 | 338 → 338 | 188 → 188 |
| Graphics memory for all the materials' pictures (calculated) | 72 MB (Forest) to 97 MB (City) | 18 to 24 MB | none |
| Loading the City, materials and map | 1.19 → 2.36 s | 0.52 → 0.84 s | about the same |
| Loading the Suburbs | 1.38 → 2.41 s | 0.62 → 0.91 s | about the same |

The pictures are kept for the next round, so only the first one on each map waits for them. The older surfaces' own memory (up to about 50 MB at High) isn't
in that "before", and is no longer used there.

**The skeleton** (`skeleton.ts`). A person is one skin over one set of 17 joints: pelvis, spine,
chest, neck and head, and two each of shoulders, elbows, wrists, hips, knees and ankles. Every pose turns the same joints, and
all three versions hang on them. Anything that moves people, such as motion capture (see "Motion capture"), only
has to turn `joints`. At rest they stand straight with their arms down, and every joint is at 0.

- **Helper bones** follow by themselves (`settle`): half-way elbows and knees, which keep a bent
  joint round instead of pinched; the arms' flesh, which stretches when a hand reaches further than the arm
  is long; the fingers, the pupils and the eyelids. Shoulders and hips are balls in sockets, so they never open a gap.
- **Holding a gun:** the weapon is where it always was from their shoulders (`GUN_HELD`), turned to where they aim. Standing and running it
  goes along with the shoulders, so the barrel ends up to about 0.1 from there, or 0.2 sprinting. Then `reach` puts each hand on it: the right on its `grip`, and the left on
  its `fore`, round an upright handle or flat underneath (`HOLDS` in `weapons.ts`). Reloading moves
  the left hand with `reloadPose`. At High and Medium they stand a little side on (`STANCE`) so the left
  hand reaches; the simple version stands square, as it did.

**What people have on:** a shirt with a collar and buttoned cuffs, a quilted vest in their color with
a zip, pouches and pockets, a belt with a buckle, a backpack with a rolled-up mat, trousers with cargo
pockets and knee pads, laced boots, and fingerless gloves. Armor is only a number, so it doesn't show on
anyone, and someone in disguise is drawn as the thing itself (`world.ts`), so neither has anything to model here.

**The maps' things.** The simple map is always built, merged into chunks as before, and at Low it's all
there is, exactly as in Bonk Royale. With the `models` step on, there's a second, high-poly layer:

- **By the square** (`squares.ts`): the map is cut into squares 35 units wide (`SQUARE`), a third of a
  chunk. Those whose nearest edge is within 5 units of you (yours, and any you're close to) draw the full versions, those
  within 42 the lighter ones, and further off it's only the simple map, all the way out to the fog. It doesn't
  go by the scope's zoom: far things look simple through it, as they do in Bonk Royale. From up on the pigeon it's all simple.
- **One draw for each kind in a square:** a square's crates are many copies of one shape. The full and
  lighter versions stand in the same spots, so changing version just swaps the shape. A square's meshes are
  made the first time you come near it, so the map doesn't wait for them.
- **Stand-ins** take a simple thing's place: bushes, hedges, crates, cars, rocks, logs, fences,
  benches, trash cans, rubber ducks, air conditioners, a cabin's logs and a foundation's stones and boards. Every corner in a merged chunk knows which square it's for
  (`owner` in `world.ts`), so the simple ones are left out of the chunk's mesh while a square's stand-ins are
  drawn. Each thing is always drawn once: never both ways, and never not at all.
- **Trim** goes on a wall or roof that's drawn either way: window frames, sills and shutters, doors with
  frames, panels, hinges and handles, steps with thin iron rails, corner boards, gutters, drainpipes, chimneys,
  ridge tiles, shop fronts, roof stones, a hut's bamboo and thatch, a shed's wavy tin roof, and the lighthouse's gallery
  and lamp room. Office windows and shop fronts fit over the painted ones, so they're placed by the same sums
  as the textures (`dressBuilding`). Trim casts no shadow of its own, as the wall does.
- **What you see is still what you hit.** `arena.ts` wasn't changed for any of this. Stand-ins fill the space the simple ones did.
  A fence's pickets are on a solid board and a bench has a dark block under its slats, because
  shots don't go through either. Nothing new is big enough to look like cover: the furthest anything sticks out is a
  pair of low steps, 0.7.
- **Props and trim** are in `scenery.ts`, one function each. They share one material (`mapMaterial`): the color and
  finish are on the corners as in `clayMaterial`, each copy can have a color of its own where it's `dye`d (a car's
  paint, a building's stone), and they're made of the same materials as everything else (see "Materials"). With the materials switched off, wood, bark and stone show a plain grain instead, worked out for each pixel (`Clay.grain`). Most
  boards are `Clay.block`s: a box with its edges cut off, 44 triangles where a rounded one takes at least 108.
- **Trees** don't go by the square: each goes by how far off it is itself (see "Fractal trees").
- **Bushes and hedges** are in `foliage.ts`: folded leaves over dark balls or a box, painted from dark inside to bright at the tips and lit like the ball they
  grow on.
- **Shapes are kept** for the next map, so only the first map with something on it has to model it.

**Fractal trees** (#541). The rules are in `fractal.ts`, which works out where every limb goes, `foliage.ts` makes shapes of them, and `grove.ts` draws the ones near you.
`stills/trees.jpg` shows each kind up close and the Forest, before and after.

- **The rule:** a limb grows smaller limbs, and the same rule is used on each of those. Every one starts on the limb it grows from, and is shorter and thinner by a set share, at a set angle
  with a little randomness. Each kind has its own rule:

| Kind | Rule | Main numbers (`fractal.ts`) |
|---|---|---|
| Leafy (`LEAFY`) | the trunk forks into 5 limbs, each into 3 branches, 4 twigs and 3 smaller twigs, and those have the leaves: 5 splits. One of each few carries on and the others turn aside, a golden turn round from each other | `split` 5, 3, 4, 3; each is `long` 0.67 and `thick` 0.5 of the one before; `turn` 0.78 radians (`onward` 0.35 of that for the one carrying on); `up` 0.16 toward the light; `wobble` 0.22 |
| Pine (`PINE`) | one straight stem with 13 rings of 6 boughs, and each bough is a small pine lying down: 6 pairs of sprays, with smaller sprays on them | `rings` 13, 6; `round` 6, 2; `long` 0.405 of its stem, less toward the end (`taper` 0.85); rings get closer near the top (`closer` 1.35); boughs `hang` at the bottom and `rise` at the top, and nothing hangs in your way under it (`clear` 2.3) |
| Palm (`PALM`) | the trunk never branches. It has 9–11 fronds and 3–5 young ones, each a rib with 14 pairs of leaflets, and each leaflet is a small frond | `fronds`, `young`, `pairs`; a leaflet is at most 0.27 of its frond (`share`), longest before the middle; `droop` 0.09 |

- **What stays the same:** limbs stop at the simple tree's outline (`outlineAt`), so landings, the disguise's hits and what blocks your view are as before, and trunks are as wide as what stops a shot. The top
  of a leafy crown is flatter and fuller than the rest, so there's something under your feet. Further down there are gaps, and no dark ball inside, so you see the limbs.
- **Different trees:** a map grows 4 of each kind (`VARIETIES`) from its seed, so another map has others. Each tree is whichever of the 4 is furthest from it already (`varietiesFor`), so neighbors differ, and they're
  turned and sized as they always were.
- **Versions:** the full one (High, close up) is about 7,000 triangles for a leafy tree, 6,000 for a pine and 6,900 for a palm. The lighter one (Medium, and further off at High) is the same tree without its smallest limbs:
  1,900, 1,500 and 2,700. Twigs are 3-sided. Low, and everything past 52 units, has Bonk Royale's own simple trees. A full tree casts the lighter one's shadow, and a lighter one the shadow of a few
  big leaves (50 to 330 triangles).
- **No pop:** between two versions both are drawn for a stretch, each in the pixels the other leaves out, and their share shifts as you get closer (`fades`). It goes by where you are, so it's the same for shadows.
- **Draws:** wood and leaves are one shape and one material (`woodAndLeaves` in `world.ts`), so all the near trees of one shape are one draw. The ones the camera can't see aren't drawn, and only cast their shadows.
- **Wind:** each corner says how much it moves (`flex`), growing from the trunk to the tips. A limb starts with as much as the one it's on has there, so they stay joined.
- **Disguises:** someone who's a tree or a palm is drawn with the real ones, in whichever of the 4 suits the spot. The disguise pickup is a small one of the same trees.

**Pickups, loot boxes, bounce pads and magic mushrooms** are in `goods.ts`, with their simple versions still in
`models.ts`. They go by their own distance (`goodsDetail` in `client.ts`): full within 5 units at High, and otherwise the
lighter one as far as they're drawn, since that's one draw where the simple one is a handful. Only Low draws the simple ones.
The mushrooms have gills under their caps and a skirt round the stem.

**Creatures, vehicles and events.** Their simple versions are Bonk Royale's own, still in `models.ts`, `bodywork.ts` and
`client.ts`, and all Low ever draws. The high-poly ones hang on the same joints and move the same way:

- **`dress`** (`versions.ts`) gives a model its high-poly versions: one mesh for each part that moves, in place of
  the dozens of simple shapes, so a sasquatch is 7 draws instead of 40.
- **Fur and feathers** (`pelt.ts`) are little locks laid over a curved skin in rows, like roof tiles. The lighter
  version has fewer, bigger ones.
- **Where they're modeled:** sasquatch, ostrich, kangaroo and gorilla in `beasts.ts`; both pigeons, the chickens and eggs in
  `birds.ts`; aliens and garden gnomes in `folk.ts`; vehicle bodies and wheels in `coachwork.ts`; UFOs, ship, chest, cannonballs, disco ball,
  tentacles, tsunami, stars and the vehicles' arrow in `spectacles.ts`.
- **Big things** show their detail from further off (`bigDetailAt`), and stay lighter however far, since that's fewer draws than the simple one.
  Vehicles do go back to simple past about 45 units.
- **Crowds** (gnomes, chickens, eggs: `crowd.ts`; aliens): only the 3 nearest are in full, and `crowdDetail` makes the furthest
  simpler if a crowd would take over 200,000 triangles.
- **The kraken** is one smooth skin for each tentacle, bent every frame along the same curve and as thick as the old chain of balls, with two rows of cupped suckers.
- **Shadows:** a full model casts its lighter version's shadow (`withShadow`, `lightShadow` in `sculpt.ts`), and with the `models` step on,
  the simple trees far off cast the shadow of a few plain lumps. That halved what shadows take at High.
- **Hits** aren't changed: the server works them out from the same shapes as before.

**Still simple, on purpose:** lights and flat marks, which have no shape to model: laser bolts, beams, muzzle flashes, smoke and
sparks, the target rings, foam rings, glows and the zone wall. A bubble is already a smooth ball.

**What the busiest moments take** (Suburbs, eight people close together, 3rd person, a headless browser, shadows and finishing passes counted):

| | | High | Medium | Low |
|---|---|---|---|---|
| 3 UFOs and 12 aliens | Bonk Royale | 1,210,000 triangles, 2,156 draws | 945,000, 2,102 | 454,000, 1,041 |
| | Bonk Royale Z | 1,514,000, 704 | 1,110,000, 651 | 452,000, 559 |
| Chicken rain and 3 vehicles | Bonk Royale | 1,132,000, 1,575 | 852,000, 1,496 | 401,000, 716 |
| | Bonk Royale Z | 1,552,000, 552 | 1,114,000, 491 | 401,000, 237 |

The sasquatch in the Forest with everyone there is 1,478,000 at High in 479 draws. The two tables below are from before shadows were trimmed, so High takes less than they say now.

**What all the materials take in the busiest moments** (Suburbs, all eight people within 7 units, 3rd person, a 480×288 headless browser with software graphics;
1.3.0, before any materials → now):

| | | High | Medium | Low |
|---|---|---|---|---|
| 3 UFOs and 12 aliens | Draws | 706 → 706 | 636 → 636 | 609 → 609 |
| | Triangles | 1,668,000, the same | 1,146,000, the same | 485,000, the same |
| | Time per frame | 1.77 → 3.07 s | 1.00 → 1.53 s | 0.27 → 0.28 s |
| Chicken rain and 3 vehicles | Draws | 509 → 509 | 439 → 439 | 231 → 231 |
| | Triangles | 1,527,000, the same | 1,041,000, the same | 402,000, the same |
| | Time per frame | 1.69 → 2.81 s | 0.94 → 1.41 s | 0.26 → 0.26 s |

- **Those times aren't frame rates.** Without a graphics card the processor works out every pixel, so they only say how much more work a frame is:
  about 1.7 times as much at High and 1.5 at Medium. Nobody has measured it on a real device.
- **Graphics memory** for all the materials' pictures (calculated): 64 MB at High and 16 MB at Medium, and with the map's surfaces 75 MB (Forest) to 100 MB (City) at High and 19 to 25 MB at Medium. Sharing pictures is what kept it there: the 16 new materials only added one picture's worth.
- **Loading a map the first time** (materials and map): the City 0.59 → 2.82 s at High and 0.44 → 1.22 s at Medium, the Suburbs 0.89 → 3.09 s and 0.67 → 1.36 s. Creatures, vehicles and events are
  about 0.1 s of that.
- **Auto** steps down by itself on a slow device as before. `fullMaterials` is the 5th step to go from High, after `fineHills`, and `roughHills` then `materials` the first below Medium.

**What to look at when judging the experiment:**

- Whether High is smooth in those busiest moments on a good graphics card, and Medium on an ordinary laptop. The materials are what costs most now, so if it isn't, compare with
  Bonk Royale at the same level.
- Whether fur, feathers and chrome shimmer or sparkle as they move or you do.
- Whether creatures and events are as easy to spot and to tell apart as they were, by day and at night, and mushrooms still catch the eye in the dark.
- Whether the kraken's wet skin and the tsunami look right in motion, with the sun on them.
- Whether it still feels bright and toy-like, not realistic or dirty.
- How smoothly High and Medium run on a real graphics card in a fight, above all with an event on. Does Auto settle somewhere sensible on a slow device?
- Fur, feathers and wings in motion, and the shading on them: only still frames have been seen.
- Whether things changing version as you walk up to them shows, and any stutter the first time an event starts, when its shapes are made.
- Whether creatures and vehicles still read at a glance, and still look like Bonk Royale.
- Whether it's enough better than Bonk Royale to be worth the extra triangles.

**What the maps take** (the busiest of 40 views at eye height on seed 5 of each map, the map alone, counting shadows but not
the finishing passes, in a headless browser):

| | | High | Medium | Low |
|---|---|---|---|---|
| City | Bonk Royale | 396,000 triangles, 244 draws | 255,000, 223 | 168,000, 167 |
| | Bonk Royale Z | 649,000, 315 | 407,000, 287 | the same |
| Island | Bonk Royale | 792,000, 137 | 592,000, 127 | 388,000, 104 |
| | Bonk Royale Z | 897,000, 190 | 612,000, 168 | the same |
| Suburbs | Bonk Royale | 821,000, 258 | 625,000, 233 | 397,000, 177 |
| | Bonk Royale Z | 1,025,000, 307 | 709,000, 302 | the same |
| Forest | Bonk Royale | 907,000, 161 | 696,000, 138 | 408,000, 86 |
| | Bonk Royale Z | 1,090,000, 247 | 793,000, 226 | the same |

Since the big hills (1.7.0), the ground on the Island and in the Forest is drawn finer, to follow their ridges: 26,000 more triangles on the Island and
49,000 more in the Forest, at every level, Low too.

**What the fractal trees take** (1.9.0; the same 40 views, the map alone, shadows counted, 1.8.0 → 1.9.0; Low is the same as before on every map):

| Busiest view | High | Medium |
|---|---|---|
| Forest | 1,005,000 → 833,000 triangles, 265 → 216 draws | 747,000 → 607,000, 241 → 180 |
| Island | 862,000 → 833,000, 199 → 185 | 572,000 → 550,000, 190 → 167 |
| Suburbs | 917,000 → 898,000, 331 → 309 | 647,000 → 619,000, 311 → 287 |
| City | 689,000, 311, no trees in it | 442,000, 298, no trees in it |

**What the valleys take** (1.18.0 → 1.19.0; seed 5 of the Forest, the map alone, shadows counted, in a headless browser):

| | High | Low |
|---|---|---|
| Busiest of 20 views at eye height | 772,000 → 764,000 triangles, 232 → 215 draws * | 445,000 → 469,000, 83 → 94 |
| The 20 on average | 602,000 → 610,000, 182 → 178 * | 319,000 → 326,000, 55 → 59 |
| From the bottom of the main one (level ground before) | 538,000 → 638,000, 169 → 181 | 267,000 → 275,000, 40 → 43 |
| Working out the map, then building it | 118 → 220 ms, 740 → 829 ms * | 126 → 384 ms, 189 → 201 ms |

\* Measured just before the last change to the rims, which moved things about a little.

The rough ground is what High has more of down there. Finding room for the valleys took about 0.1 to 0.3 s on the server and in every browser, depending on how hard they were to fit. It's quicker since 1.22.0 (see "Building a map quickly").

In the Forest that's less than after #523 too (876,000 triangles in 260 draws), though the ground has taken 100,000 more since. What was saved came from going tree by tree instead of by the square, so far fewer are in full,
and from simpler shadows. Growing the trees adds about 0.1 s to loading the Forest: 3.40 → 3.46 s at High and 1.80 → 1.91 s at Medium, and nothing at Low.

Building one of these maps takes about as long as Bonk Royale's: at High, 283–390 ms for the City (218–323 there), 613–779 for the Island
(634–655), 563–644 for the Suburbs (518–569) and 610–640 for the Forest (619–638). The first map with something new on it is the slowest,
since that's when its shapes are modeled. Medium and Low are within a few milliseconds of Bonk Royale's.

**What people take** (before the maps were in high poly; a 1000×600 headless browser in the Suburbs, all eight people within 9 units of each other, in
3rd person, counting shadows and the finishing passes):

| | High | Medium | Low |
|---|---|---|---|
| Bonk Royale | 1,004,000 triangles, 1,565 draws | 704,000, 1,494 | 350,000, 738 |
| Bonk Royale Z | 1,267,000 triangles, 536 draws | 852,000, 466 | 348,000, 255 |

In 1st person at High the same view is 1,341,000 triangles in 526 draws (961,000 in 1,443). A person
with an SMG is about 78,000 triangles in full, 20,000 lighter and 11,000 simple (11,200 before), in 5 or 6 draws instead of about 66.

### Motion capture

People standing, running every way, jumping, landing, falling over, getting up, swinging the mallet, dancing and celebrating are recordings of real people, and so is the way ghosts wave their arms (#526, #527 and #528, the three stages of #525).
`stills/strides.jpg` shows a stride before and after, `stills/moves.jpg` everything #527 added, and `stills/dances.jpg` everything #528 did. Nothing on the server knows about it.

**Where they're from.** The CMU Graphics Lab Motion Capture Database, in the BVH version by Bruce Hahne (cgspeed.com, 2010), from the copy at
https://github.com/una-dinosauria/cmu-mocap. Neither CMU nor Hahne places restrictions on its use. The acknowledgment CMU asks for:

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

| Clip | Recording | What CMU calls it | Frames | Length |
|---|---|---|---|---|
| `stand` | subject 77, trial 02 | standing | 61 to 841 | 6.5 s |
| `proud` | subject 137, trial 41 | Strong Man Wait | 2230 to 3034 | 6.7 s |
| `loose` | subject 113, trial 21 | Standing Still | 500 to 1036 | 4.5 s |
| `ready` | subject 77, trial 03 | ready stance | 393 to 919 | 4.4 s |
| `jog` | subject 35, trial 22 | run/jog | 10 to 98 | one stride, 0.73 s |
| `sprint` | subject 16, trial 46 | run/jog (about 4.3 m a second, the fastest with clean feet) | 19 to 101 | one stride, 0.68 s |
| `back` | subject 141, trial 31 | Walk Backwards | 103 to 166 | one stride, 0.53 s |
| `left` | subject 141, trial 33 | Walk Sideways, Foot to Foot | 717 to 786 | one stride, 0.58 s |
| `right` | subject 141, trial 33 | Walk Sideways, Foot to Foot | 283 to 345 | one stride, 0.52 s |
| `hop` | subject 16, trial 03 | high jump | 181 to 250 | in the air, 0.58 s |
| `leap` | subject 127, trial 21 | Run Jump Stop Run | 80 to 131 | in the air, 0.43 s |
| `land` | subject 16, trial 03 | high jump | 253 to 321 | 0.57 s |
| `crash` | subject 82, trial 04 | Jump off ledge | 303 to 583 | 2.3 s, played in 0.85 s |
| `fall` | subject 90, trial 18 | RugPullFall | 62 to 170 | 0.9 s, played in 0.8 s |
| `getup` | subject 140, trial 08 | Get Up From Ground Laying on Back | 143 to 662 | 4.3 s, played in pieces |
| `chop` | subject 79, trial 01 | chopping wood | 304 to 368 | 0.53 s, played in 0.27 s |
| `bounce` | subject 22, trial 16 | synchronized jumping jacks | 64 to 198 | 1.1 s, played in 1 s |
| `spin` | subject 5, trial 11 | dance - sideways steps, pirouette | 112 to 428 | 2.6 s, played in 2 s |
| `twist` | subject 141, trial 12 | Dance, Twist | 246 to 408 | 1.35 s, played in 1 s |
| `groove` | subject 93, trial 03 | charleston_01 | 100 to 260 | 1.33 s, played in 2 s |
| `cheer` | subject 79, trial 69 | very happy | 164 to 440 | 2.3 s |
| `haunt` | subject 54, trial 10 | ghost (human subject) | 3762 to 4288 | 4.4 s |

CMU's sidesteps and backward steps were clean enough that nothing from 100STYLE was needed.

**The converter** (`mocap/`) is run by hand, never by the build: `node games/bonk-royale-z/mocap/convert.ts [folder]`. It downloads the recordings into the
folder unless they're there already, and writes `src/clips.ts`. The recordings aren't in the repo.

- `recipes.ts` is the list of clips, standing and running (`RECIPES`), whole moves (`MOVE_RECIPES`) and dances (`LOOP_RECIPES`): the recording, its frames (120 a second; frame 0 is the T-pose, never used), and when each foot lands and leaves the
  ground. **To change a clip or add one**, edit it and run the converter again.
- `bvh.ts` reads a recording and works out where every joint is.
- `convert.ts` turns them to face +z, scales them by how long their legs are, takes out the travel, spreads whatever's different between the end and the start over
  the whole clip so it loops, and keeps 30 frames a second. In a running clip it also times the stride, so the right foot lands at 0 and the left at a half and each is down for a quarter
  (`CONTACT`), and pins a foot that's down so it can't slide or twist. Backing up and sidestepping were only walked, with one foot landing before the other leaves, so there each foot is timed on its own.
  A whole move (`convertMove`) keeps how every joint is turned. One on the ground is raised or lowered so its lowest bit, backpack included, rests on the ground in every frame.
  A dance (`convertLoop`) keeps how every joint is turned and how the head is too, and the last few frames melt into the ones before it started, so it loops. Its feet are on the ground, or as far off it as they were jumped.

**A clip** is 33 numbers a frame (listed at `Clip` in `recorded.ts`), 16 bits each: the hips, the chest, the arms, and for each leg where the *foot* is and which way the knee points, not how
the hip and knee are turned. A whole move is 31, with the legs' joints instead, and a dance 34, with the head as well. All 22 are about 135 KB of `clips.ts`, in the game's own download, so only people who open Bonk Royale Z get them. The limit for all of #525 is about 500 KB.

**Playing them** (`recordedPose` in `recorded.ts`, on plain numbers):

- **The mix:** standing fades into running over the first 4 units a second (`stepping`), and jogging into sprinting from 9 to 13.5. All running clips are timed alike, so they mix without tripping over each other.
- **Every direction** (`waysOf` in `gait.ts`): ahead, back, left and right are mixed by the way they go, always adding up to one. On a diagonal the legs also turn up to 0.6 rad toward it. Both change smoothly
  all the way round, so there's no point to flicker about. Whatever the mix, a foot that's down goes straight back along the way they really go.
- **Turning on the spot** (`stepRound` in `gait.ts`): feet stay where they are until they're left too far behind, then step round one at a time. It's worked out, timed like CMU's recordings of turning in place (69_16).
- **Strides to match the speed** (`runStride` and `downAt` in `gait.ts`): the recorded people ran at about 3.5 and 4.3 m a second, so ours take longer strides, a bit quicker, with less time on the ground.
  The clip is played quicker or slower through each part of the stride to fit.
- **Feet that stay put:** while a foot's down it goes straight back at the speed they go forward, by how far they really went that frame. It rolls from the heel to the toe on whichever end is lower.
  The hip, knee and ankle are worked out from where the foot is, so a knee only ever bends the right way. Pushing off, the foot tips further over its toes to reach, and if a leg's still too short the hips sink.
- **Ways of standing** (`STANDS`): four of them. Everyone starts on their own and takes the next each time they set off after standing about, so it never changes under someone who's standing still. The feet stop where
  they'll stand, and the rest settles into it, so dodging from side to side doesn't show as a twitch.
- **What sets people apart** (`habitsOf` in `gait.ts`), by their place in the lobby: where in their stride they start, strides up to 5% shorter or longer, how much they bounce and turn, how far they lean, and
  where in a way of standing they are. Speeds are the same for everyone, and feet stay put whatever the stride.
- **Slopes:** `leanUnder` in `client.ts` feels how the ground, roof or bumps lean under them, and the feet go on that slope.
- **Size:** someone big or small from a mushroom takes strides to match (`scale` in `stepGait`).

**Whole moves** (`acting.ts`, stepped for each person each frame by what the game does with them):

- **In the air** (`airPose`): a hop on the spot or a running leap, by how fast they were going as they left the ground. How far through it they are goes by how fast they're going up, so it fits any
  jump, drop or gravity. Stairs and kerbs (under 0.55) don't count. The hips stay at standing height, so shots land where the body is.
- **Landing** (`extraOf`): only how the hips sink and the back folds comes from `land` and `crash`, mixed by how far they fell, on top of standing or running. The feet stay planted.
- **Being hit** (`flinch`): the chest is knocked away from whoever or whatever did it and springs back. There's no recording of being hit, so it's worked out. `blowsIn` finds where each hit came from in the state. The zone doesn't count.
- **Losing their footing** (`loseFooting`): when a rocket destroys what someone's drawn standing on, they're in the air from then on, however low it was.
- **Being thrown** (`throwBack`) by a blast, a mallet, a vehicle, the sasquatch, a tentacle or the pigeon's gust: they tip the way they fly, with their legs flung out in front going backward, and land with a thump.
- **Falling over and getting up** (`lyingPose`): knocked down, they fall on their back, sit up and rock about, crouch as they're helped, then stand. Running or jumping skips the rest of standing up. Knocked out for good, they fall
  where they were (dropping to the ground first if they were in the air) and are gone in the puff; there's only the puff for someone in a vehicle, under a parachute, in a bubble, in the tsunami or already down. They lie along the slope they're on.
- **Swinging the mallet** (`swinging`): the lean, the twist and the fold of the back from `chop` are added to standing or running, so the feet do what they were doing. `chopAt` in `mallet.ts` goes by the
  same clock as `swingAt`, which moves the mallet just as it did before. The hit was always the moment you click, on the server.

**Dances** (`loopPose`), the disco groove, the winner's celebration and ghosts:

- **A dance** plays every joint as recorded. The groove does the legs, hips and 0.7 of the back, and fades out as they start to run; the weapon stays on the aim, waving to the beat as before.
- **Ghosts** (`createGhost`) have no legs and no elbows: each stubby arm points from the recorded shoulder to the recorded hand, and the sheet leans with the recorded back. The bobbing is still worked out.

**What still isn't from a recording, and why:**

| Move | Why |
|---|---|
| The Robot dance | CMU's only robot (120_21) is a slow walk round in a circle, with none of the stiff clicks that make the dance |
| Being hit, and the tip of being thrown | nobody was recorded being hit. Being thrown borrows the flung legs of `fall` |
| Sliding | nothing like it was recorded |
| Hanging from a parachute, in a bubble, in the tsunami | the same |
| Sitting on the giant pigeon and in vehicles, and steering | people were recorded sitting down on stools, not sitting still with both legs out in front |
| Turning on the spot | worked out, so feet land just where they need to, but timed like a recording (69_16) |
| Aiming, reloading and holding a weapon | the game decides where people aim. The recordings of people carrying things (111_36, 113_26, 143_10 to 143_13) carry a box, a basket or a toolbox low down, not something they're aiming |
| How the weapon nods and sways, and waves in the disco storm | it was tuned with the aim, which stays as it was |
| A slow walk | nudging a stick gives a small jog |
| Blinking, googly eyes and fingers | the recordings have no faces or fingers |

**On the body** (`play` in `people.ts`): the weapon and the head are turned exactly as they were, and the hips and chest move under them. The weapon goes along with the shoulders without turning, and
the hands stay on it, with the elbows swinging a little like the recorded ones. The other moves are posed as before, then mixed with the recordings by how much of each there is (sliding). A change of
the whole body (jumping, sitting, falling, a dance) blends from how they were a moment ago, and so do the arms when they let go of a weapon or take hold of it. Recorded dances blend a bit slower, and the head comes round too, as they can be facing any way.

**What it takes:** working out the pose of 8 people and every bone's place, for one frame, in Node on a GitHub Actions machine:

| | 1.9.0, before motion capture | 1.11.0 | 1.12.0 |
|---|---|---|---|
| High (2 people in full, 6 lighter), running about | 0.07 ms | 0.13 ms | 0.13 ms |
| Medium (all lighter), running about | 0.08 ms | 0.13 ms | 0.13 ms |
| Low (all simple), running about | 0.07 ms | 0.12 ms | 0.13 ms |
| Any level, all 8 dancing | 0.06 ms | 0.07 ms | 0.11 to 0.12 ms |
| Any level, all 8 more than 40 units off | 0.07 ms | 0.12 to 0.13 ms | 0.06 to 0.07 ms on average |

The level hardly matters, as every version of a body hangs on the same bones. At 60 frames a second a frame is 16.7 ms, so even a device ten times slower would spend about 1.3 ms of it here. Every level gets all of it. People far off
are posed less often (`poseEvery` in `detail.ts`), spread out so they don't all come in the same frame; they still glide along in every frame. Drawing is the same as before: nothing was added to what's drawn. **Not measured:** any real phone, tablet or Chromebook.

**What to look at when judging it:**

- Do people look more alive than in Bonk Royale, or just busier? Is it still goofy?
- Running, sidestepping and backing up at full speed, and setting off and stopping.
- The mallet: does the swing feel as quick as before, and does the big fold forward get in the way of seeing who you hit in 3rd person?
- The dances: is the Happy bounce happy enough as jumping jacks, and is the Wiggle still a wiggle with the arms down? Does the Robot look out of place next to them?
- The Charleston in the disco storm, played at two thirds of the speed it was danced at: does it keep to the music?
- A crowd at the end of the pigeon ride: does anyone still move in step?
- People more than 40 and 80 units off through the sniper's scope and without it: does posing them less often show?
- Low on a slow device: is the frame rate what it was?

**Tests:** `test/recorded.test.ts` (loops without a jump, planted feet in 16 directions, joints, starting, stopping and changing direction, the aim against 1.9.0's numbers, blending, dances looping on their spot with their feet on the ground, what sets people apart, the size of all the clips), `test/dances.test.ts` (each dance is what it says, nothing snaps from one to another or half way through a spin, nothing left over), `test/mallet.test.ts` (the swing's moments against 1.11.0's, the body folding as it lands, feet staying put), `test/gait.test.ts` (the mix of directions,
no flicker going sideways, stepping round), `test/acting.test.ts` (jumps, landings by how far they fell, flinching from the right side, throws, falling and getting up, staying where shots hit, ending in a normal stance), `test/playback.test.ts` (the same walk through steady and jittery updates),
`test/moving.test.ts` (rounds of bots on every map, nobody in the ground or floating) and `test/mocap.test.ts` (reading a recording, the recipes).

## Known issues

These came with the copy, so what was tried or looked at was in Bonk Royale ("both games" is Bonk
Royale and Bonk Royale X). Z itself hasn't been played by a person yet.

- **The delay that stretches** (#585) has tests with made-up arrival times and round trips (steady, jittery, stalls, and a shot dead on at the longest delay), and a walk through jittery updates whose strides keep up with the same walk on a steady connection.
  The real client played rounds with bots in a headless browser through `pnpm lag` on `good`, `bumpy` and `bad` without an error, at about 4 frames a second. Nobody has watched it or played it on a real phone connection. For about the first second a connection turns bumpy, people can still freeze and jump, until the delay has
  grown. On a round trip as long as `bumpy`'s (about 0.16 s) there's only room for about 150 to 200 ms, so a 0.3 s stall still freezes people for a moment; on `bad` there's no room to grow at all.
- **Hanging in the air:** someone standing on a crate (or anything else) that a rocket destroys hangs there until the time on screen gets to their drop: 0.1 s as before, and up to about 0.3 s on a bumpy connection.
- **Shots are checked one tick later than the screen showed.** The server works out how far back to look from the last tick it ran, but checks during the next one, so it looks at a moment 50 ms after
  the one you saw. People are wide enough to a shot (`HIT_RADIUS`) that one dead on someone walking or sprinting still hits.
- **The storm off** (#579) has tests (the corners and the sea for 10 minutes in the City and 7 on the other maps, when it ends, teams, every event, the disco storm, and where bots go), and was watched in a headless browser on the City
  with a disco storm. Nobody has play-tested it. A script ran eight bots for an hour on each map, with nobody ever knocked out: an update was about 6.4 KB in the 5th minute and 7.8 KB in the 60th (the rest is burnt marks, at most 60, and broken trees and small things), and about 310 things on the map both times.
- **Neon** (#595) has tests (`test/neon.test.ts`, on 20 seeds or more: the mountains, the canyon and the town, cover and guns near every landing spot, nobody stuck on foot or in any vehicle, the same land everywhere, bots finishing whole games, its events, the vote, and edges breaking), and goes through every
  test that looks at every map. It was looked at as still frames in a headless browser, and the real client ran the start of rounds there with bots at Low and High without an error, with the vote tried by mouse, keys, touch and a made-up controller. Nobody has seen it move, played on it or run it on a real Chromebook: whether the grid and
  the glowing edges are steady as you walk, whether people are easy enough to see far off, and how bright it is on a real screen are worth a look. The road doesn't mirror people, cars or anything down the side streets.
- **Motion capture** (#526, #527, #528) has tests (see "Motion capture"), and was looked at as still frames in a headless browser. The real client ran a whole round with bots in the City at Low, with a disco storm and
  through to the winner, without an error, at 2 to 5 frames a second. Nobody has watched it move: "What to look at when judging it" there says what to check. Known so far: the feet slide a little for the first few steps, and as someone starts or stops
  dancing, as they blend. Sidestepping at full speed, the legs cross. Everyone falls on their back, whichever side the hit came from. There's no recording for a slow walk, so nudging a stick gives a small jog. Footstep sounds go by their own clock, not by the feet.
  The spin turns round twice where it used to turn once, and the winner's celebration can't be seen by the winner in 1st person.
- **Fractal trees** (#541) have tests (the same tree from the same seed, every limb smaller than the one it's on and joined to it, each kind's rule, outlines, trunks where shots stop, something underfoot on top, gaps in
  leafy crowns, triangles, neighbors that differ, and which version is drawn where). They were looked at as still frames in a headless browser at High and Medium, and the real client ran the start of a Forest round with bots without an error. Nobody has walked among them: whether the melting from one version to the next shows as
  a fine pattern of dots on a screen with big pixels, how the leaves look in the wind, how fast it runs on a real graphics card now there's more see-through edge to work out, and whether crowns you can see through make someone up a tree easier to spot.
- **Big hills** (#539) have tests (how many, how tall and how steep, their ridges and gullies, the same ground everywhere, ways up and off each one, nothing missing, floating or buried,
  shots against a much finer check, the camera, sliding, every vehicle, and everything that flies or floods, over many seeds). Whole rounds of bots play on them, about as long and with as many knockouts as before.
  They were looked at as still frames in a headless browser. Nobody has played on them: how a long slide or a fast drive down one feels, whether whoever holds the top is too strong, whether
  there's enough cover on the way up, how the tops look through the fog as you move, and how the finer ground runs on a slow device.
- **Valleys** (#588) have tests (`test/valleys.test.ts`, over 20 seeds or more: how many, how deep, how steep and how wide, easy ways out, the same ground everywhere, nothing floating or buried, people and every vehicle getting out,
  shots, sight, the camera, creatures at the bottom, and whole games of bots). They were looked at as still frames in a headless browser, by day. Nobody has played in them: whether they're fun to fight in or a trap, how the climb out feels,
  whether the floor is too dark, above all at nightfall, and how they run on a slow device. Low shots from a rim can still be stopped by its rounded edge, as on a hilltop.
- **Rough ground on the big hills** (#540) has tests (see "Rough ground"), and was looked at as still frames in a headless browser at every level, by day and at night. There, looking down on the hills from all over found no gaps,
  the picture changed smoothly as the detail moved, and beads placed by `Bumps` sat on the drawn ground. The real client ran an Island round at Medium and
  the start of a Forest one at High with people on a big hill, without an error, and the tsunami's water
  met the hills cleanly from a little way off.
  Nobody has played on it: frame rates on a real graphics card (a frame filled with a big hill is about 1.5 times the work at High), whether the stones shimmer as you move, and whether feet and wheels look planted while running
  and driving. The two feet stand at one height, so on the edge of a stone one can sink in or float by up to about 0.1. The bumps cast no shadows on each other. Someone in disguise isn't raised with the ground.
- **The maps' surfaces** (#536) have tests (a full set for each, no seams, cells that meet, as bright as before, each quality level's version, the memory they take, every bit of a prop or pickup
  naming a material, and the skyline). They were looked at as still frames in a headless browser: every map at every level, and the Forest at night. People stood out from what's behind them about as much
  as before in those frames (a little less on the wet sand, which is darker). Nobody has walked about in them on a real graphics card: how fast they run, whether roads and brick shimmer as you move
  (more changes from one frame to the next than before, as there's finer detail), and whether reflections change too suddenly round corners. There's a hard line across the sand near the shore, where the beach steps down; it was there before.
- **Creatures', vehicles' and events' materials** (#537) have tests (every bit of each naming one that exists and the right ones, nothing high-poly left a flat color, Low having none, each quality level's
  version, glows and see-through things as they were, and feathers fitting their pictures). They were looked at as still frames in a headless browser at High, most of them on their own on a test page, and the animals and
  vehicles at Medium too. The real client ran a crowded round with the zoo, chickens, gnomes and vehicles out, and switched through every quality level in the middle of it without an error. Nobody has seen
  them move, or measured frame rates on a real device: a frame takes about 1.7 times the work at High that it did before materials. The disco ball and the tsunami weren't seen in a real game.
- **Materials** (#535) have tests (every material repeating without a seam and agreeing with itself, every bit of a person, hat, hand, weapon and parachute
  naming one, one draw for a body, and each quality level's version). They were looked at as still frames in a headless browser, by day and at night, in 1st and
  3rd person. Nobody has seen them move or measured how fast they run on a real graphics card: whether the weave shimmers in the distance, whether
  the quilting is too busy, and whether Auto settles somewhere sensible now there's more to work out for each pixel.
- **High-poly people and weapons** (#521) have tests (the three versions and how many triangles each has,
  outlines close to the old ones, one skeleton, hands on the gun in every pose, knees and elbows that don't pinch,
  shots leaving from the same spot). They were looked at as still frames in a headless browser, in every pose
  and in a game at each quality level. Nobody has watched them move or measured how fast they run on a real
  graphics card, and with everyone crowded within 5 units High goes over the 1.5 million triangles #519 aims for.

- **High-poly creatures, vehicles and events** (#523) have tests (Low taking exactly what it did, outlines, sound shapes, crowds
  staying in their triangles, tentacles as thick as before, one driver's seat for every version). They were looked at as still frames, on their own and some of them
  in a game, in a headless browser. Nobody has seen them move or measured frame rates on a real device. High goes a little over 1.5 million triangles in the busiest moments.
  In that browser High is all white in the middle of the Island, in Bonk Royale too, so there the kraken was only seen at Medium. It hasn't been checked on a real graphics card.

- **High-poly maps** (#522) have tests (Low drawing exactly what it did, the solid shapes being the same, everything that stops a shot being drawn where the shot
  stops in all three versions, each thing drawn once, sizes and outlines, and pickups' versions). They were looked at as still frames in a headless browser. Nobody has played on them or measured how fast they run on a
  real graphics card: whether a square changing version shows as you walk, whether making a square's meshes ever stutters, and how the leaves look in the wind.

- **More vehicles, passengers and bot drivers** (#438) have tests (how each drives, who can ride, what a passenger can and can't do, taking the wheel, the truce, breaking down, the award, and bots driving,
  getting stuck and hopping in). Riding, taking the wheel, driving on and getting out were tried with keys in a headless browser, and the new ones looked at as still frames. Nobody has played it: how
  each one feels and sounds, whether the bathtub slides too much, whether shooting from a moving vehicle is too hard, whether the truce should go, and a real controller, phone and Chromebook are untried.
- **Vehicles** (#437) have tests (where they stand, how each drives, walls, water, hills and pads, getting in and out, launching people and who it counts for, wearing one down, being stuck
  or tipped, every surprise, teammates, your browser agreeing with the server, bots dodging, whole games of bots, the sounds and how they lean). They were driven in a headless browser with keys and
  a pretend thumb, and looked at as still frames. Nobody has played it: how the driving feels, whether a young kid can steer it, whether 10 to 30 health is fair, how the engines, horns and boings sound, and a real controller, phone and Chromebook are untried.
- **Get out on a small phone or window** sits where Drive did, so in a short window it can cover part of the minimap.
- **Teams** (#436) have tests (drawing them, every weapon on a teammate, going down, being helped, running out of time, whole teams, ties and places, someone leaving, ghosts, disguises,
  the sounds, the award, the words on screen, and bots following, helping and playing whole rounds in each kind of team). They were looked at as still frames in a headless browser in both games, on a computer's and a
  phone's size of screen. Nobody has played it: how the sounds are, whether 20 s and 3 s are right, whether the names and signs are too much with four on a team, how
  the drop feels with friends, and a real controller, phone and Chromebook are untried.
- **Everyone vs bots** isn't balanced for the numbers: one person against seven bots who stick together is hard. Bot skill is the way to change it.
- **Disguises** (#435) have tests (where they and the things they match are, swapping, everything that ends one and doesn't, the 3 s after, where you can't, what others are told, what shots can hit,
  the zone, the puffs, creatures, the award, and the bots). They were tried in a headless browser with a key, a pretend controller and a pretend tap, and looked at as still frames next to the real things on all
  four maps, and on a phone's size of screen both ways up. Nobody has played it: how the sounds are, whether a gnome is too hard to hit or a tree too easy, whether bots hide too much, how the camera feels
  over a tree, and a real controller, phone and Chromebook are untried.
- **The bubble gun** (#434) has tests (the shot, the ride up, the fall and who it counts for, popping it early with every weapon, roofs and trees, the 3 s after,
  aliens, what it does nothing to, the end of the fight, the award, the sounds, your browser agreeing with the server, and the bots). It was looked at as still frames in a
  headless browser, in both views and on a phone's size of screen both ways up. Nobody has played it: how the sounds are, whether bubbles are too easy or hard to land, whether 3 s is too long to be stuck, and a real
  controller, phone and Chromebook are untried.
- **The pigeon ride** (#433) has tests (the line, jumping, being dropped off, the reach, landing on the Island, nobody
  being hurt, picking things up, your browser agreeing with the server, and bots spreading out). It was tried in a headless browser with
  keys and pretend touch, and looked at as still frames on all four maps, in both views, and on a phone's size of screen both ways up.
  Nobody has played it: how the wings, wind, coos and the jump sound, how the camera feels as it swoops in, whether 15 s and 70 units up are right, and a real
  controller, phone and Chromebook are untried.
- **Loot boxes and the Use button** (#432) have tests (where boxes go, opening and everything that stops it, what's inside, the prompt, the hum,
  and bots opening them). They were tried in a headless browser with a key, a pretend controller and pretend touch, and looked at as still
  frames, some on a phone's size of screen. Nobody has played it: how they sound, how easy they are to spot and whether
  what's inside is worth it are untried, and so are a real controller and phone.
- **Limited ammo and reloading** (#431) have tests (what each gun holds and how long it takes, every way a reload starts and
  stops, running out, a second gun, ammo boxes, what's left behind, Endless being as it was, the
  acts moving smoothly, and bots saving, reloading and finding ammo). They were tried in a headless browser with keys, a
  pretend controller and touch, and looked at as still frames in both views, on a computer's and a phone's
  size of screen. Nobody has played it: how the reloads sound and feel, whether there's enough ammo about, and a real controller
  and phone are untried.
- **The mallet** (#430) has tests (its damage, timing and reach, walls and fences, the knock back,
  no fall damage off a roof, everything it works on, the sounds and rumble, the award, how near
  guns are to where you land, and bots using it) and was looked at in a headless browser as still
  frames, in both views and in both games, and on a phone's size of screen. It hasn't been played:
  how a swing feels, how it sounds, how the knock back looks to whoever is hit over a real
  network, and whether kids find a gun quickly enough are untried.
- **Bot skill** (#429) has tests (Normal's numbers, each skill's reactions, rests and aim as they
  play out, a hit doing the same damage at every skill, whole Easy and Hard bot games, and the
  server reading the pick), but how Easy feels to a young kid and Hard to a good player hasn't been
  tried by people.
- **Ghost gifts that always open** (#298) have tests (each of the four contents, the sugar rush
  ending after 5 s, landing on the ground below a building, roof or tree top, landing on dry land
  from over the sea, a bot at full health going for one, never staying unopened) but haven't been
  played in a browser. How the purple and gold confetti, the candy sparkles and the "ta-da" look
  and sound, and whether the toasts come at the right moment, are only checked by
  typechecking and the build. A gift dropped over a big building lands beside it, which may be a
  short walk from where the ghost was.

- **Sliding** (#240) has tests (starting only from a fresh press while sprinting, the speed curve
  on the flat, downhill and uphill, carrying on after crouch is let go, a second press canceling into a
  sprint, coming out of one sprinting, R3 being a crouch button, walls, steering, the slide-jump keeping its
  speed, the sprint bar cost and the cooldown, shots at standing height missing a slider and shots
  aimed down hitting, every case where you can't slide, your browser agreeing with the server, and
  bots sliding) but hasn't been seen or played in a browser, on a phone or with a controller. How
  the slide pose looks (the lean back and leg out are first guesses at the angles), the camera's
  dip and tilt, the sound, the dust trail, the touch Slide button's place, and how the speeds feel
  are untried. If the server never hears a quick tap of crouch that your browser slid on (or the
  other way round), your browser's slide isn't put right except by the usual blending of where you
  are.

- **The walk** (#229) has tests (the step rate against speed, planted feet not sliding, backwards
  and sideways) and was looked at in a headless browser as still frames through a stride, from
  the side and from behind, walking, sprinting, backwards, sideways and standing, in both Bonk
  Royale and Bonk Royale X. It hasn't been played: how it looks in motion, on hills, landing, in
  the tsunami and for other players arriving over the network is untried. Strafing, the legs swing
  across each other and can pass through each other for a moment.
- **"Running slow? Try Auto quality"** (#593) has tests (when it shows and doesn't, once in a round, the button, and stopping after
  being ignored twice) and was tried in a headless browser held to about 30 frames a second: a click, Y, a
  controller's Options, a tap with another finger on the joystick, and leaving it alone. It hasn't been seen on a real Chromebook or phone.
- **Quality levels** (#215) have tests (where Auto starts on each kind of device, the levels,
  the step-down order, slow frames and hitches, the saved setting and climbing back up) but
  haven't been seen or played in a browser, or tried on a real Chromebook or phone: the Lenovo
  Chromebook M from #210 will be checked by hand after this merges. How Medium and Low look is
  plain Bonk Royale's look from before the merge; High is HD's, which was only seen in a headless
  browser (the Forest, and the Island's shore). How smooth each step down is mid-round (switching
  shadows, fire lights or the finishing pass rebuilds some shaders once, a short hitch), whether
  the thresholds are right, and whether Auto steps down too eagerly or too lazily on a laptop are
  untried. Bloom strength, how bright flashes and blasts light things up, and the vignette are
  HD's first guesses.
- **A round that starts at Low has no screen edge smoothing** even if you pick Medium or High in
  it, as browsers can't add it later; it comes with the next round.

- **Ghosts** have tests (coming back, bots and solo games, floating speed and height, through
  walls, can't be hurt or win, the gift and its own countdown, sliming by touch, the 5 s recharge
  and 8 s protection, that slime does no damage, the Slime Time award, and the sounds) but haven't
  been seen, heard or played in a browser, on a phone, a Chromebook or with a controller. How the
  ghost and its green glow, the slime on screen and on bodies, and the trick ring look, how the
  blur performs on slow devices, how the ghost speed feels against a sprinter, and the
  easy-controls tap-to-rise are only checked by typechecking and the build.

- **3rd person** has tests (the default, where the camera sits at several pitches, where you
  are on screen, the aiming and swapped spots, the shot landing on the crosshair from 2 to 150
  units away, a wall at your back, shots blocked by low cover, pulling in at walls, trees and
  overhangs, the saved setting, △) but the over-the-shoulder camera hasn't been played in
  a browser, on a phone, a Chromebook or with a controller. On a tall phone screen you're nearer
  the middle and may cover more of it. Because you aim at whatever the crosshair is on, moving
  the crosshair across a near edge (a doorway, a person close by) jumps your aim (and your body's
  facing) a little, and the red blocked crosshair only counts the map, not people in the way. How
  the camera feels up against walls, in tight rooms, under a parachute and when washed about by
  the tsunami is untried.

- **Game controllers** have tests (dead zones, stick directions and curve, triggers, presses,
  several pads, and what rumbles and how hard) but haven't been tried with a real controller in
  a browser, so how the rumble feels is untried. Browsers only offer controllers to secure pages
  (https or localhost), so over plain http on home Wi-Fi a controller may do nothing; the game
  then carries on without it.

- **The tsunami** has tests (when it comes, the test option, the front's timing, who it catches,
  being washed across the island without damage, high ground and hills, drops, snagging, the cues,
  a bot running away and a bot climbing a hill) but hasn't been seen, heard or played in a
  browser, nor tried on a phone or Chromebook. Whether 30 s is a good length for it to cross, and
  how often being dumped on the far beach leaves people outside the zone, are untried. Its spray
  is thrown up at y = 0, so it's hidden where the front crosses a hill.
  The wave's look, the spray, the bobbing and tumbling view and the sounds are only checked by
  typechecking and the build. How it looks where its straight front runs past the round island's
  edge out over the sea hasn't been checked by eye.

- **The kraken** has tests (when it comes, the test option, where its tentacles come up,
  slamming and knocking back, dodging, high ground, where slams land, being shot back under,
  going back to sleep, the middle being out of reach, the cues and bots dodging) but hasn't been seen, heard
  or played in a browser, nor tried on a phone or Chromebook. The tentacles' look and
  animation, the shadows, splashes, the minimap marks and the sounds are only checked by
  typechecking and the build.

- **The chicken rain** has tests (when it comes, on any map, the test option, chickens coming
  down in the circle and vanishing, bumping one, eggs and their pop, an egg knockout being
  nobody's, keeping away being safe, the cues and bots running from eggs) but hasn't been seen,
  heard or played in a browser, nor tried on a phone or Chromebook. The chickens' and eggs' look
  and animation, the feathers, the egg pops, the minimap marks and the sounds are only checked by
  typechecking and the build.

- **The zoo animals** have tests (when they come, only on the Suburbs and the City, the test
  option, bursting in away from everyone and being rounded up, how each moves, the kangaroo
  clearing a fence, bumps and the gorilla's toss, a bump never knocking anyone out, shots
  stopping on them and spooking them, the cues, a bot stepping aside, and whole bot games) but
  haven't been seen, heard or played in a browser, nor tried on a phone or Chromebook. Their look
  and animation, the toasts, the minimap marks and the sounds are only checked by typechecking
  and the build. The animals are about 60 meshes while they're out, fewer than the sasquatch and
  a UFO's aliens together, so they should be fine on phones and Chromebooks, but that's worth
  checking.

- **Bounce pads** have tests (placement, launch height, parachute, steering, landing safely,
  the cooldown, being shot while gliding, the boing cue, and a bot using one) but haven't been
  seen, heard or played in a browser yet, nor tried on a phone or Chromebook. Gliding goes at
  walking speed like the drop off the pigeon, so a bounce is a straight line over everything rather than
  faster across open ground.

- **The big maps** have only been drawn in a headless browser, where the busiest views take
  about 100–210 draws (50–130 without shadows) and up to twice the triangles of the old maps.
  They haven't been tried on a real phone or Chromebook yet.
- **Locking the mouse** hasn't been tried with a real click yet, and neither has firing while
  holding the right button to zoom. The browser reports a second button only as a mouse move,
  so the controls read which buttons are held from every mouse event. Automated testing can't lock
  the pointer, so only keyboard aiming and firing have been checked in a browser.
- **Rockets and the flamethrower** have tests but haven't been checked by eye in a browser.
- **The UFO and aliens** have only been drawn in a headless browser, on a test page that fed
  the real client states from a `Match`. Laser bolts and the green puffs weren't seen there,
  and nothing about the invasion has been heard or tried on a phone or Chromebook. How hard the
  aliens are hasn't been tried by people either: in bot games the bots usually knock all the
  aliens out within 30 s, and the aliens land only about 1 laser in 6. Two or three UFOs at
  once (up to 12 aliens) haven't been drawn in a browser at all yet, nor tried on a phone or
  Chromebook.
- **The sasquatch** hasn't been drawn in a browser, heard, or tried by people, on a phone or a
  Chromebook. Its look, sounds (including how loud and often the growl gets) and swipe animation are only checked by typechecking and the
  build, and its speed, damage and how often it gives up only by tests and bot games. It adds
  one model of about 45 meshes, which should be cheap, but hasn't been measured.
- **The giant pigeon** has only been drawn on its own in a headless browser (perched, flapping
  and flying), not in a real game, and hasn't been heard or tried by people, on a phone or a
  Chromebook. How it swoops and lands, how strong the gusts feel (your browser only learns
  about them from the server, so a strong push may look a little jumpy), the coo, and how hard
  it is to scare off are only checked by tests and bot games. It sits on a roof, so from right
  under its wall you can't see or shoot it; step out into the street. It adds one model of about 27 meshes.
- **The pirate ship** has only been drawn on its own in a headless browser (the ship, chest,
  a cannonball and a marker), not in a real game, and hasn't been heard or tried by people, on a
  phone or a Chromebook. The sea shanty, whistle and bell, and how easy the markers are to see
  and dodge are only checked by typechecking and the build; its
  sailing, aim, blasts, chest and bots only by tests and bot games. It adds a ship of about 40
  meshes, a chest of about 9, and a cannonball and a 4-part marker for each cannonball in the air
  (pooled; with broadsides, usually 5 to 10 at once and up to about 15), which should be cheap
  but hasn't been measured. How chaotic the broadsides feel (about 100 cannonballs a minute over
  the whole island, at 40 damage each) hasn't been played: if it's too much or too little, tune
  `CANNON_EVERY`, `CANNON_VOLLEY` and `CANNON_AIMED`. The cannons are only heard within 150 of the
  ship, so inland you hear the whistles of cannonballs coming down near you but not the booms.
- **The disco storm** has only had its mirror ball and a dancing person drawn on their own in a
  headless browser, not in a real game, and hasn't been heard or tried by people, on a phone or
  a Chromebook. The dance music, its other sounds, the rainbow wall and screen edge, and the
  dancing in motion are only checked by typechecking and the build; the healing, timing, test
  option, cues and bots by tests and bot games. It adds 8 meshes and a few short synth notes a
  beat, which should be cheap but hasn't been measured. How long it lasts (about 70 s) and how
  strongly it heals haven't been tried by people; in bot games most fights end before the 3rd
  stage, so it often comes too late to matter.
- **The gnome uprising** has only had the gnome model drawn on its own in a headless browser,
  not in a real game, and hasn't been heard or tried by people, on a phone or a Chromebook. The
  waddle, confetti, minimap hats and sounds are only checked by typechecking and the build; when
  it comes, who wakes, the chasing, popping, damage, drops, freezing, bots and cues by tests and
  bot games. It adds two instanced draws (the nearby ornaments and the live gnomes), which should
  be cheap but hasn't been measured. Whether 6–10 gnomes at half walking speed are a fun nuisance
  or too easy to ignore hasn't been played: tune `GNOME_COUNT`, `GNOME_SPEED` and `GNOME_DAMAGE`.
  Your browser only learns about a pop's knock back from the server, so it may look a little
  jumpy, like the sasquatch's.
- **Low gravity** has only been checked by tests, typechecking and the build. It hasn't been
  seen, heard or played in a browser, on a phone or a Chromebook. It draws nothing new (just a
  label and a toast), so it should cost nothing, but how floaty it feels, whether 3× jumps make
  some roofs too easy to reach, and the floaty and thunk sounds are untried. Prediction is tested
  against the server's own steps; real lag of more than 1 s could make a jump across the start
  land a little off, which is blended in like any other correction.
- **Nightfall** has been checked by tests, typechecking and the build, and drawn in a headless browser (software graphics) at dusk and at night, which is how its colors were picked. It
  hasn't been played, heard or seen on a real device. The frame rate on a phone or a Chromebook at Low hasn't been measured with the beta FPS counter; the fireflies and their glow are one draw each, and Low already leaves out the glow on the ground. Whether bots seeing 70% as far is
  fair, whether the night is too dark or not dark enough on a dim screen, and the owl and cricket
  sound are untried. People having no glow (#597) was looked at as still frames at every level, in 1st and 3rd person: someone 5 away is plain to see, someone 20 away
  is a dark shape that's easy to miss against trees, and someone 50 away is only given away by their name tag. Whether that's fun in a real fight is untried.
- **The magic mushroom ring** has been checked by tests (when it comes, the test option, sprouting
  and shrinking, the bounce and your browser's matching bounce, eating, both sizes' hit box,
  speed and damage, wearing off, sounds and bots), typechecking and the build. It hasn't been
  seen, heard or played in a browser, on a phone or a Chromebook at Low, so the mushrooms' look,
  how bright they glow at night, how the bounce height feels, whether tiny or giant is too strong,
  and the sounds are untried. Shots are checked against a tiny or giant person at their size now,
  even when checked back in time, so a shot fired just as someone grows or shrinks may count a
  little differently from what the shooter saw. Your own browser doesn't know you've eaten a
  mushroom until the server says so, so your speed and eye height change a moment late.
- **Incoming fire arcs** have only been checked by tests, typechecking and the build. They
  haven't been seen in a browser, on a phone or a Chromebook, so how easy they are to read
  (size, colors, against a bright sky) is untried.
- **Slanted roofs** (houses, cabins, huts) have tests for standing height, walking up and off,
  and shots, but haven't been seen or walked on in a browser yet. The underside of a roof is
  drawn (the shingles show from both sides), but the space under an eave is open: you can walk
  and shoot under it.
- **Hills** have tests (which maps get them, the flat beach and edge, everything standing on the
  ground, walking up and down, shots and sight, bots' way-finding and the tsunami) and have been
  drawn in a headless browser, but haven't been played or tried on a phone or Chromebook. Neither have foundations,
  target circles that follow the ground (1.12.1), things that lean with it (1.12.2) or the one rule for everything on it (1.12.3), which has tests (`ground.test.ts`) and was
  looked at as still frames on all four maps and on made-up hills in the City and the Suburbs, where the real client also ran two minutes of a round on each with bots and events without an error. Leaning has tests (`lean.test.ts`: no gaps and no side deeper, shots, standing, walking into things, bots and a kart
  getting past them, disguises, rings and mushrooms, over 8 seeds of each map), and was looked at as still frames in a headless browser, where the real client also ran the start of a Forest and an Island round with bots and every event without an error. What's solid of a rock is a box and what's drawn is a round stone, often turned another way, so on a slope as on the flat
  the two can be well over 0.1 apart. How
  steep and how many feel right is untried. The zone's wall still starts at y = 0, so its glow at
  the bottom is hidden inside a hill where it crosses one. Bots don't look for high ground on
  purpose, except to get out of the tsunami's way.
- **Rises** in the City and the Suburbs have tests (`rises.test.ts`: how steep and how high, flat edges, nothing moved, what's drawn on top, walking, sliding, every vehicle's speed, the pigeon, the zoo, the gnomes, and bots finishing whole games) and were
  looked at as still frames in a headless browser, where the real client also ran about two minutes of a City round and one and a half of a Suburbs one with bots and events, but haven't been played. Whether they're too much or too little, and how the extra ground runs on a Chromebook or a phone, is untried.
- **Scorch marks** (#569) have tests (`scorch.test.ts`: the thing that was hit, nothing floating, under the ground or over an edge, slopes and rough ground, rocks as they're drawn, the limits, the same for everyone and after a rejoin, and the pictures) and were looked at as still frames in a headless browser at
  Low and High, on every kind of thing, where the real client also fired rockets in the Suburbs and rejoined without an error. Nobody has played with them, and they haven't been run on a slow device: whether the first rocket stutters, and how the marks look as you move, are untried. Known so far: grass tufts
  stand up through a mark, marks are hard to make out on dark wood in the shade, and rocks and logs on a slope can have part of a mark hidden in the ground.
- **What rockets destroy** (#570) has tests (`smash.test.ts`: how many rockets each kind takes, walls in the way, other weapons, walking and shooting through where it was, the same map on the server and in every browser and after a rejoin, falling off, drops and vehicles, disguises,
  gnomes, marks, what's sent, nothing left to see at Low and High, falling trees and stumps, and bots finishing whole games with a third of everything gone). It was looked at as still frames in a headless browser at Low and High, where the real client also had rockets
  fired all round it in the Suburbs at Low and the Forest at High, and rejoined, without an error. Nobody has played it: whether losing cover makes the Forest too open late in a game, whether two rockets for a big tree feels right, how the falling and the two sounds are, and whether
  it stutters on a real slow device. A falling tree goes through other trees, and through the ground a little on a bumpy slope. Shiny things still reflect trees that are gone (`skyline.ts` is only worked out once).
- **Damaged buildings** (#571) have tests (`cracks.test.ts`: how many rockets each look takes, other weapons, the solid shape never changing, the same for everyone and after a rejoin, a whole map next match, what's sent, nothing past an edge or under the ground, rubble, trim, and the limits on
  smoke) and were looked at as still frames in a headless browser: every look on each kind at Low and High, close up, and at night. The real client also took rockets on a house at Low there and rejoined without an error. Nobody has played it, and it hasn't run on a real slow device: how the smoke
  moves, and whether the first change of look stutters, are untried. Known so far: cracks are hard to make out on a dark cabin in the shade, soot can nearly cover a hut, the top of the low wall round an office block's roof isn't cracked, and from far off (or at Low) no trim is missing.
- **Your own tracers** are drawn where you see things, so now and then one looks like a hit
  that the server counts as a miss, or the other way round.
- **The scope's tracer isn't from the barrel.** Looking through the sniper's scope, the tracer
  starts from a spot just below the middle of the view, not from the gun, which isn't drawn
  there. Not play-tested.
- **Low's lighting and where things are** (#592) have tests (`lighting.test.ts`: nothing on any map costly at Low, every change of level and back, things hidden or kept meanwhile, no shader built again for nothing; `places.test.ts`: things that
  start to move, show again, change hands or are moved and put back, people, a parked vehicle driving off, someone in disguise and a falling tree). In a headless browser, two minutes of a round on each map, with bots, events and the quality being changed, had every one of 9 million places
  just where three.js would have it, and Medium was the same to the pixel in the Forest and the Suburbs, and High in the Suburbs. It hasn't been tried on a real Chromebook, so how much faster it is there isn't known: the frame counter on beta shows it.
- **The picture of the sky that lights things is black.** `environment` in `world.ts` has it drawn by something that only sees 100 units (three.js's `fromScene`, unless it's told otherwise), and the sky is 900 away. So glass, metal and water don't reflect the sky as this page says,
  and things in the shade are darker than meant. It was seen at Low, and by the code it's the same at every level. It was so before 1.20.0 and was left alone there, as putting it right would change how every level looks. Low's own lighting leaves the picture out, so it'd need adding in `lighting.ts` too.
