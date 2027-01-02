# Neon Wreckers

Glowing cars wreck each other under a striped 1980s sunset. Boost into people, launch off ramps, grab weapons, and get the most wrecks before time runs out.

The plan is issue #599, built in four stages:

1. **Stage 1 (#600), built:** driving, ramming, the arena and a whole game, with the laser blaster.
   The arena was doubled and the bowl opened at the top after it (#609).
2. **Stage 2 (#601), built:** the other weapons, repair kits and turbo refills, and bots.
3. **Stage 3 (#602), built:** synthwave music made live in code, and the sounds.
4. **Stage 4 (#603), built:** six cars, damage you can see, the full look, the ending and quality levels.

1 to 8 players, everyone for themselves. The lobby's bots fill the empty places, and the host picks Easy, Normal or Hard ones (see [Bots](#bots)). It's tagged Action and Racing (`src/manifest.ts`). It's 3D, drawn with
three.js, with the camera behind your car. How it stays smooth online follows [Road Rascals](../road-rascals/DESIGN.md), though games can't import from each other.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`.

It's silly, not violent: a wrecked car bursts into neon bits and bouncing tires, and its driver floats off under a little parachute. Everything in it is our own, with no
real car makes, brands, songs or film characters.

## A game

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | 3, 2, 1, GO! Nobody can move. It says how to play. |
| `play` | 4 minutes | The fight. The clock counts down. |
| `done` | 13 s | Says who won while the cars roll to a stop. After 2 s, the top three and everyone's titles, then back to the lobby. |

- **Most wrecks wins,** and a tie for first shares the win. That includes a tie at 0, so a game with no wrecks is shared by everyone.
- **In the last 30 s wrecks count double.** The clock turns yellow and "Wrecks ×2" shows under it.
- **Leaving** takes your car, your shots and your score out.

### The ending (`src/stage.ts` and `src/titles.ts`)

- **The stage** floats over the arena in front of the sun. The top three cars stand on blocks with their place on them, good as new, while their drivers jump about on top and confetti goes off. People
  with the same score share a place, and the next one down is counted past them: 1, 2, 2, 4. There are only ever three blocks, so a tie for third shows whoever joined first.
- **Everyone gets a silly title,** under the stage with their place and score, and what they did to earn it. Nobody shares one. It goes to whoever did the most of it first, then to somebody who came close, so
  the words say how much they did and not that it was the most.

| Title | For | At least |
|---|---|---|
| Own Worst Enemy | wrecking themselves | 1 |
| Human Battering Ram | big rams, where they brought 30% or more of the crash | 3 |
| Frequent Flyer | time in the air | 8 s |
| Tire Donor | tires lost: 4 every time they're wrecked | 2 wrecks |
| Button Masher | hitting people with weapons | 4 |
| Upside-Down Turtle | time on their roof | 1.5 s |
| Sideways Driver | drifting | 6 s |
| Over the Edge | flights over the rim | 2 |
| Hairspray Tester | slipping | 2 |
| Target Practice | being hit by weapons | 4 |
| Duct Tape Collector | repair kits | 2 |
| Lead Foot | turbo | 15 s |
| Gadget Hoarder | weapons picked up | 3 |
| Sunday Driver | how far they drove | 400 units |
| Just Here for the Music | none of the above. Any number of people can have it. | |

## The six cars (`src/bodies.ts`)

A wedge sports car, a boxy van, a tiny hatchback, a long convertible, a pickup and a square sedan. None is a real make.

- **A random one each game,** in your color. Nobody gets the same one as somebody else until all six are out (`dealCars` in `src/match.ts`, from the same number as the music).
- **They only look different.** They all drive, hit and get hit the same, and share the same four wheels.
- **Pop-up headlights** on the wedge and the convertible come up as the countdown ends. The convertible's driver is out in the open.
- **Damage shows** (`Pose.wear` in `src/cars.ts`): dents and soot build up from 90 health down. Below 50 the back bumper hangs off at one end, and throws sparks as it drags. Smoke and sparks come from the hood as
  before. It all goes again with a repair kit. Then, if they're wrecked, the burst of neon bits, bouncing tires and the driver's parachute.
- **Two ribbons of light** trail behind a car using turbo for 0.75 s (`src/trails.ts`). They're only for show.
- **Adding a car:** add it to `CARS` and raise `KINDS` in `src/shared.ts`.

## Rules

### Driving (`src/physics.ts`)

- **Quick and grippy.** Gas reaches 32 units a second in under 2 seconds. Brake stops hard, then reverses (up to 13). Corners cost little speed.
- **Turbo** pushes you to 46 while you hold it, from a meter that starts half full. It empties in 3.3 s and needs a little in it (8 of 100) to start. It fills slowly by itself (5 a
  second), and faster while you drift (16) or are in the air (20).
- **Drift** turns you 40% quicker and lets the car slide wide. It counts as drifting, for the turbo, once you're sliding sideways at 4 or more.
- **Ramps:** you fly off anything that drops away, such as a ramp's end or the loop road's edge, and off a crest if you'd leave it upward at 11 or more. So at top speed
  the hump launches you, but the ramps up to the loop road don't unless you use turbo. In the air you can turn the car, but not where it's flying. It levels itself, and lands
  without losing speed.
- **Hard to get stuck:** driving at a pillar or the side of a ramp turns your nose along it, and you can always steer a little with the gas down.
- **On its roof:** a crash that closes at 36 or more throws the car that was hit into a tumble. If it comes down on its roof it slides for 0.9 s with no controls, then
  flips itself back with a hop.

### Over the rim (`climb`, `turnDown` and `easeIn` in `src/physics.ts`)

The bowl works like a skate ramp: it gets steeper to the rim, and has no wall at the top.

- **Faster means higher.** Arriving at top speed with the gas down takes you about 6 over the rim (1.4 s in the air), and turbo up to 24 (2.6 s). Gravity pulls in full on the
  bowl, and the engine pushes less the steeper it is, so near the top only your speed carries you.
- **Too slow,** and your nose swings round and you drive back down. You can't sit on the slope with the gas down.
- **An invisible wall you can't feel.** In the air, a car flying out loses its outward speed smoothly over the last 15 units or so and keeps its speed up and round. It can float up to 0.9 past
  the rim on the way up, and it's always back inside by the time it's down. Nobody can leave, however fast they're thrown.
- **Going up at an angle** carries you round the rim, and you come down further on.
- **Landing:** in the air the car turns itself to point where it'll be going, so it comes down nose first on its wheels and keeps at least 80% of its speed. Straight up, it turns the way you're
  steering. Landing anywhere on the slope turns the fall into speed along it. None of this ever hurts you.
- **Turbo** can't be used in the air by the rim: the meter fills there instead, even with the button held.
- **Ramming** works on the slope and over the rim too, along the slope, so a car coming down can hit one going up.

### Ramming (`ramDamage` in `src/match.ts`)

- **The faster you close in, the more it hurts:** 1.2 health for each unit a second above 9. Closing at 9 or less does nothing, so bumps and nudges are free.
- **Who was driving into whom:** each car's share is how much of the closing speed it brought. The car that was hit takes the full damage, the one that did all the driving
  takes 15%, and nose to nose at the same speed both take a bit over half.
- **Turbo** makes your ram hurt 35% more. One crash never takes more than 75 health.
- **The same two cars** can't hurt each other again for 0.4 s, so one crash counts once.
- **The kick** is shared 60 to 40: the one that was hit is thrown further.

### Health, wrecks and coming back

- **100 health.** It doesn't come back by itself (grab a repair kit). Dents build up (see the six cars), cars smoke below 60, and smoke more, darker and with sparks below 30.
- **Who gets the wreck:** whoever hurt the car last, with anything, within 8 s. That's 1 point, or 2 in the last 30 s. The list of wrecks shows what did it.
- **Wrecking yourself** takes 1 off your score, never below 0. That's when your own ram, mine or puddle finishes you off and nobody else has hurt you for 8 s. What you take from a ram only
  counts as the other car's doing if they brought at least 30% of the closing speed.
- **Coming back:** after 3 s, at the start spot furthest from any other car, facing the middle, with full health and at least half a turbo meter.
- **Safe:** you can't be hurt for 2 s, shown by a bubble, or until you attack (use a weapon, or bring 30% or more of a crash). Until then weapons don't aim at you, shove you or drag you, mines don't go off under you and puddles aren't slippery.

### Weapons and pads (`src/weapons.ts`)

- **35 pads** (`PADS` in `src/arena.ts`), spread evenly so there's one about 24 units away on average: in the tunnels, up on the raised roads, on the flat, and up the bowl. Every start spot is 24 to 26
  units from its nearest one. What's on a pad floats over it in a soft column of light: green for weapons, white for a repair kit and blue for a turbo refill. An empty pad is dark, and refills after 6 s.
- **What's on each is random,** and each of the 8 things is as likely as the others, except that there are never more than 6 repair kits and 5 turbo refills out at once. Everyone can see what it is.
- **You hold one weapon at a time.** With one in hand you drive over weapons without taking them. You lose it when you're wrecked.
- **Repair kits (🔧)** give back 50 health and **turbo refills (⚡)** fill the meter. They work at once, whatever you're holding. If you don't need one (full health, or the meter at 90 or more) it stays there.

| Weapon | Uses | What it does | The warning |
|---|---|---|---|
| 🔫 Laser blaster | 14, one every 0.16 s while held | Quick shots straight ahead, 7 health each. They follow the slope you're on, skim up ramps, and stop at pillars, decks and the sides of ramps. They curve up the bowl and off into the sky, and nothing stops them over the rim. Each lasts 1.1 s, about 115 to 165 units. | You see them coming |
| 📼 Mixtape missiles | 3, 0.6 s apart | A cassette that turns gently toward the car nearest to straight ahead, within 110 units and 34° either side. 18 health and a nudge. It follows the ground like a laser and stops at the same things. It gives up on a car it's gone past, flies straight with nobody to chase, and lasts 2.6 s. Never hits whoever fired it. | "Missile coming!", and a yellow arrow if it's out of view |
| 💣 Disco mine | 2, 0.8 s apart | A mirror ball dropped behind you. After 0.8 s it's ready, and blasts the next car within 2.9 units, **yours too**: 52 health at the middle down to 20 at the edge, 8 units out, and everyone in it is thrown away from it. Lasts 30 s. You can have 3 down; a fourth replaces the oldest. | A ring on the floor once it's ready, and "Mine ahead!" |
| 📻 Boombox blast | 2, 1.2 s apart | The boombox shows on your roof for 0.4 s, then a ring of sound spreads 20 units, through anything, and shoves everyone away but you: 30 health close up and 15 at the edge. Being wrecked first stops it. | The boombox, a ring showing how far it'll reach, and "Get clear of Ann!" |
| 🧴 Hairspray slick | 3, 0.7 s apart | A pink puddle 5 units wide each way, dropped behind you. After 0.6 s any car driving onto it, **yours too**, loses its grip, its turbo and most of its gas for 1.3 s, its tail swings, and it loses 18 health. Then it can't slip again for 1.5 s. Flying over is fine. Lasts 15 s, and you can have 4 down. | The puddle, "Slippery ahead!" and "You're slipping!" |
| 🧲 Giant magnet | 1 | Drags the car nearest to straight ahead, within 50 units and 34° either side, toward you at 20 units a second for up to 1.7 s, or until you meet. It doesn't hurt by itself: ramming them does, and while it pulls, the crash counts as all your driving. With nobody in front it isn't used up. | Hoops from the magnet on the puller's roof, and "Ann is pulling you in!" |

- **The hairspray's 18 health isn't in the plan,** which only says it's slippery. Without it, it could never wreck anybody.
- **Dropped things** lie on whatever's under them. Anything dropped on the steep part of the bowl rolls down to its foot, 172 from the middle.
- **Leaving** takes your mines, puddles and missiles with you.
- **Adding a weapon:** its name, icon and numbers go in `WEAPONS`, what using it does goes in `fire` in `src/match.ts`, its shape goes in `PICKUPS` in `src/models.ts`, how to use it goes in `HOW` in `src/words.ts`, and
  when bots use it goes in `wantsToFire` in `src/bot.ts`. Pads pick from it at random, and holding, the button and the screen work from the same list.

### The arena, Sunset Grid (`src/arena.ts`)

It's 368 across. There's nearly always a ramp, a pillar or a raised road within a second's drive.

- **The floor** is flat out to 146 units from the middle. Then it curves up, gently to 174.6 and round a tight arc after that, to a glowing pink rim at 184, 16 up and nearly upright. A cyan line marks where
  it turns steep. Nothing is drawn past the rim but its rounded-off edge.
- **The hump** in the middle has a ramp on each side and a tunnel through it, 10 wide.
- **The loop road** runs round it, 6 up and 11 wide, with no rails. Two ramps go up to it from the inside, straight out of the tunnel's ends, and two from the outside. You can drive under it.
- **The big circuit** goes round 105 from the middle: four raised roads, each with a ramp at both ends, and between them four more humps. Drive round and you go through their tunnels; drive
  out from the middle and you jump them.
- **Sixteen loose ramps.** Twelve point round the arena, and four bigger ones at 127 point straight up the bowl.
- **Cover:** 28 pillars and four wide towers, and the raised roads' legs.
- **Sixteen start spots,** eight nearer the middle (63 and 78) and eight further out (123 and 126), taking turns.
- **Nothing but pads past the flat.** The bowl's driving code doesn't look for walls, and a test checks that.
- **Round the outside** (`src/backdrop.ts`), where nobody can drive: clumps of palms, and six neon signs for places that don't exist, such as Uncle Flick's Tires ("You lose 'em, we sell 'em").
- **The sky:** the striped sun on one side, a skyline with lit windows on the other, two rows of angular mountains between them, and stars higher up. Nothing in it moves.

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

| Action | Keyboard | Controller | Touch |
|---|---|---|---|
| Steer | A and D, or ← and → | Left stick or d-pad | ◀ and ▶ |
| Gas | W or ↑ | R2 (RT) or ✕ (A) | Automatic |
| Brake, then reverse | S or ↓ | L2 (LT) or ○ (B) | Brake button |
| Turbo (hold) | Shift | R1 (RB) | Turbo button |
| Drift (hold while steering) | Space | □ (X) | Drift button |
| Use your weapon (hold to keep firing) | F or Enter | L1 (LB) | Weapon button |
| Music: normal, low or off | N | Click the right stick (R3) | "Music" button, top left |
| Quality: Auto, Low, Medium, High | — | Share (Create; Back or View on Xbox) | "Quality" button, top left |

- **Steering eases** to full lock in 0.17 s and back in 0.11 s (`src/controls.ts`).
- **A quick tap counts:** a button pressed and let go between two messages is still sent, and the server remembers a tap until its next tick.
- **Whichever you used last** is what the help text describes, and the touch buttons only show while you're using touch.
- **Nothing else to aim:** missiles and the magnet pick the car nearest to straight ahead, which has a green diamond on it. Mines and hairspray drop behind you.
- **The music setting** is remembered on the device. It's only the music: the site's mute button turns everything off.
- M and T are left free for voice chat.

## Screen

- **Top left:** the time left, the "Music" and "Quality" buttons, "Wrecks ×2" in the last 30 s, and who wrecked whom, and with what (💥 is a ram), for the last 6 s.
- **Top right:** everyone's score, most first, faded while they're wrecked, with a 🗣️ by anyone talking in voice chat.
- **Bottom:** your health and turbo, and your weapon with the uses it has left. On touch the bars move to the top, or above the buttons on a phone held upright.
- **Middle:** the countdown, who you wrecked or who wrecked you, and who won.
- **Warnings** (`warningText` in `src/words.ts`) show near the top in a red box when something's coming for you, for at least a second each.
- **How your weapon works** shows for 5 s the first two times you hold each one.
- **A green diamond** ahead of the car shows where the laser's pointing while you hold one. With missiles or the magnet it's bigger, on the car they'd go for. A ✕ shows while your weapons are hitting.
- **At the end** everything but those two buttons and who won makes way for the stage and the titles.
- **Nothing flashes.** Glowing edges pulse by 7% every 6 s. The stars and the lit windows stay as they are. The ✕ fades in and out and stays on through a burst of hits.
- **Names** float over the other cars. They show through things, and stay readable from the far side of the arena.
- **Arrows** round the edge of the screen, in each player's color, point at the cars you can't see (`src/finder.ts`). The bottom is behind you, and closer cars have bigger arrows.

## Quality levels (`src/quality.ts`)

Low, Medium, High and Auto, the same way as Bonk Royale and our other 3D games. The game is the same at every level, and so is what you can see: only how it's drawn changes.

| Step | What it adds | From |
|---|---|---|
| `sharp` | up to 1.75 pixels for each screen pixel, not 1 | Medium |
| `bits` | up to 180 sparks, bits and puffs at once, not 90 | Medium |
| `shine` | paint and glass that mirror the sky and the sun | High |
| `sharpest` | up to 2 pixels for each screen pixel | High |
| `smooth` | edge smoothing: drawn through a 4-sample picture (`src/finish.ts`) | High |
| `bloom` | lights glow | High |

- **Auto** starts Chromebooks, phones, tablets and anything with 2 cores or fewer at Low, and the rest at High. After 3 s of mostly slow frames (under 38 a second) it drops the top step, then the next. One frame over 0.2 s is a hitch and doesn't count, but one after another does. Below Low it draws
  fewer pixels, down to 0.6. Where it settled is remembered on the device, and after 3 games without slowing down it tries one step higher.
- **The browser's own edge smoothing** is on unless the game starts at Low. It can't change in the middle of a game.
- **Only lights glow.** At High they're drawn up to 1.3 times as bright as full, and only things brighter than full glow. So pale cars and names don't.

## Bots

Bots (`src/bot.ts`) send the same steering, gas and buttons as a browser, and drive the same car. They don't get any help from the server.

The host's **Bots** option in the lobby is **Easy** (the default), **Normal** or **Hard** (`options` in `src/manifest.ts`, read by `levelOf` in `src/bot.ts`). It changes only how the bots play, never the cars, damage or weapons. Each
bot picks a spot between the best and the worst of its level (`LEVELS` in `src/bot.ts`) and uses it for every number, so some are easier to beat than others. Hard is the same for all of them, with none of these handicaps.

| | Easy, best to worst | Normal, best to worst | Hard |
|---|---|---|---|
| How late they see the other cars | 0.6 to 0.9 s | 0.35 to 0.55 s | 0.25 s |
| How far to one side of somebody they can steer, picked anew each chase. The more it is, the less they allow for where that car is heading | up to 0.1 to 0.3 radians | up to 0.03 to 0.12 | none |
| How far off dead ahead they'll shoot (missiles and magnet never past what those can aim at) | ×2 to 3.5 | ×1.3 to 2 | ×1 |
| Noticing a chance to use a weapon (twice the extra on the gap between two uses) | 0.15 to 0.45 s, and 0.2 to 0.5 s more | and 0.05 to 0.2 s more | 0.15 to 0.45 s |
| Wait after picking up a weapon | 1 to 2.5 s | 0.6 to 1.4 s | none |
| Chases they use turbo in | 15% to 5% | 70% to 40% | all |
| Gives up on a chase after, and leaves them for 6 s (`GIVEN_UP`) | 4 to 2.5 s | 10 to 6 s | never |
| Bots after the same person at once | 2 | 2 | any number |
| Leaves a person who's just back alone for | 6 s | 4 s | no time |

**On Easy and Normal they leave people room.** As well as the last two rows, only one goes for a person who's badly hurt (smoking the most), and each bot picks on people no more often than on other bots, as long as there's
another bot about. They don't shoot at somebody they're leaving alone, either. They tell each other who they're going for, and who's a bot, through `Pack` in `src/bot.ts`. Other bots get no such room.

What they do at every level:

- **What they know** is what `look` gives them, and it's only what a player could see: where the cars are, who's in a bubble, how much each is smoking (not its health, nor its dents), what's on the pads within 130 units,
  mines and puddles that are ready, and whether a missile's after them. They don't know what anybody's holding or how much turbo they have.
- **They're late** seeing what the other cars do, and guess where they've got to since. They overlook some mines and puddles. Nobody steers perfectly straight: they wander by 2 to 6°. In whole games 18% of their lasers hit somebody on Easy, 24% on Normal and 33% on Hard.
- **What they do,** thought over about every 0.7 s:
  - **Hurt** (below 28 to 48 health, each its own): go for a repair kit. With none in sight, get away from everybody, with turbo if somebody's close.
  - **Empty-handed:** fetch a weapon from a nearby pad, or ram somebody close if they have the turbo for it.
  - **Armed:** go for somebody close, ahead or smoking, and use turbo once they're lined up, in as many chases as their level says.
  - **Every 12 to 28 s:** jump a ramp, for the turbo and the fun of it.
- **Weapons:** lasers, missiles and the magnet when somebody's in front and nothing's in the way. The boombox when somebody's within 13. Mines and hairspray when somebody's following, or by a pad if nobody has for 5 to 10 s.
- **Finding the way:** they try nine headings and take the one closest to where they want to go that isn't straight at a wall or a mine. For a pad on a raised road they line up with a ramp and slow
  down at the top, and for one in a tunnel they go in by the nearer end.
- **Stuck** (under 5 units a second for 0.8 s): back off for 0.8 s and turn.

**How the levels compare.** A stand-in for an average player (`test/standin.ts`) played 200 games against 7 bots at each level. It drives about, rams whoever's near, sees everything 0.4 s late and aims poorly. It isn't a real person,
so this only shows how the levels compare. `test/levels.test.ts` plays 40 games at each and checks it loosely; `GAMES=200 node --test test/levels.test.ts` gives these numbers again.

| | Easy | Normal | Hard |
|---|---|---|---|
| The stand-in is in the top three | 71% of games | 24% | 3% |
| Times it's wrecked a game | 3.0 | 4.2 | 5.8 |
| Its score | 3.9 | 3.0 | 2.6 |
| Wrecks a game, everyone's | 20.5 | 30.1 | 41.4 |
| Wrecks that are rams, of those with somebody to thank | 67% | 62% | 64% |
| The longest any bot was nearly stopped (under 4 units a second) | 2.1 s | 2.7 s | 1.9 s |

In 60 games of 8 Hard bots there were 43 wrecks a game. 62% of those with somebody to thank were rams. Of the other 952: magnet 22%, missiles 22%, mine 19%, laser 16%, boombox 15% and hairspray 7%. They wrecked themselves about once in two games, and
nobody was nearly stopped (under 4 units a second) for longer than 1.9 s. A test plays 12 such games and checks all this loosely.

## Sounds

Everything is made live from simple waves and hiss with the browser's Web Audio, through the site's mute button. There are no sound files. What's heard is worked out in
`src/hearing.ts`, and made in `src/sounds.ts`.

- **Closer is louder, and sounds come from their side.** You listen from the camera. Within 16 units is full volume, every 22 further is half as loud, and past 130 is silent.
- **Engines** rise with speed and race in the air. You hear yours and the closest 3 others, with a roar for turbo and a squeal for drifting or slipping.
- **Bumps and crashes** sound as hard as they are. Bumps too gentle to hurt and hitting walls are only heard from your own car. Hard landings thud.
- **Weapons:** each has its own sound, and so does getting hit. A quick high tick says one of yours hit somebody. A mine pings twice when it's ready, and the boombox winds up before it goes.
- **A missile after you** beeps from the side it's on, faster as it gets closer.
- **Pickups, repair kits and turbo refills** each have a little tune. Below 30 health your car beeps twice every 2.4 s.
- **Wrecks** boom, and then tires bounce away. Yours has a sad little tune too. Coming back shimmers.
- **The game:** 3, 2, 1, GO!, three notes as wrecks start to count double, a tick for each of the last 5 s, and a horn at the end.
- **Straight away or a moment late:** your own shots, crashes and landings are heard as they happen on your screen. Other cars are drawn 100 ms in the past, so they're heard then too.
- **In the background** everything fades out, and nothing that was missed is played when you come back.

## Music

Synthwave, and a new tune every game. The server picks a number (`tune` in the state), and every browser makes the same tune from it, in time with the game's clock. So everyone hears the same bar at the
same moment, but with the parts that suit their own fight. All of it is our own: nothing is copied from a real song.

### Making up a tune (`src/tune.ts`)

- **Key:** any of 12 notes, and minor half the time, dorian (a brighter minor) 3 in 10, or major 2 in 10. Every note comes from the key's scale, so none can be out of it.
- **Speed:** 100 to 118 beats a minute. The last 30 s are exactly 13, 14 or 15 bars, which makes them 104, 112 or 120: the same or a touch faster. So they start and end right on a bar line.
- **Sections** are 8 bars, and there's a verse and a chorus, in one of 4 orders. They're counted back from the last 30 s.
- **Chords:** four a section, one a bar, played twice, from a list for each kind of key (`CHORDS`). Each chord is its root down low and three notes spread out above it, one of them a seventh or a
  ninth, and moves as little as it can from the one before.
- **Bass, arpeggio, kick and hi-hats** each take one of a few patterns (`BASSES`, `ARPS`, `KICKS`, `HATS`). The snare is always on 2 and 4, and toms fill the end of every 4 bars.
- **The lead** is a 4-bar phrase, then the same phrase with a new last bar that comes home. The phrase is made of one or two one-bar ideas and an answer, in an order such as a, b, a, answer. Long notes and notes on the
  beat belong to the chord, and quick ones walk between. It never jumps further than 9 half tones, or by 6, which is hard to sing. Dull ones and wild ones are thrown away (`singable`). Every other time a
  section comes round, long notes get a little step at the end.

`stills/tune-5.png` and `stills/tune-7.png` show the notes of 30 s of two tunes.

### Following the fight (`src/mood.ts`)

| When | What plays |
|---|---|
| The countdown, and cruising | Bass and chords |
| Somebody within 34 units, until they're past 45 | Drums and the arpeggio too |
| In the thick of it | The lead too |
| The 8 bars before the last 30 s (16 to 19 s) | The build, for everyone: the bass stays on one note, the snare gets faster and faster, and a hiss climbs |
| The last 30 s | Everything, for everyone, with a second voice under the lead |
| The end | Two bars: a fanfare if you won or shared the win, or soft chords that slow down if you didn't |

- **The thick of it** is a heat from 0 to 3. Each crash and hit, given or taken, adds 1, and a missile or magnet after you adds 0.8 a second. It cools by 0.3 a second. It's on from 2, until it's below 1.
- **Changes only happen on a bar line.** Parts come in at the next one. They go out one at a time, each after 2 calmer bars.
- In games of 8 bots, each car had 13% of its bars cruising, 59% with drums and 28% with the lead before the build, and about 23 changes a game.

### Playing it (`src/music.ts`)

- **Notes are handed to the browser 0.4 s early,** so a slow frame doesn't leave a gap. It leans toward the game's clock by up to 2 ms a step, and jumps only if it's more than 0.15 s off.
- **After a freeze or being in the background** it picks up at the right place in the tune, without playing what it missed.
- **The dip:** the bass, chords and arpeggio drop to 35% with each kick and swell back.
- **The drums** are worked out once as short recordings (`src/drums.ts`), one a frame as the game starts. The snare has a big room that's cut off short, and goes through the same side-to-side echo as the arpeggio and lead.
- **At most 28 notes at once.** The most in 300 tunes was 22. Each note's parts are let go of as it ends.
- **What it costs:** about 0.1 ms a frame, and 2 to 3% of one processor core to make the sound, on the build machine.

## Tuning

Almost every number that changes how it plays is in `src/tuning.ts`, and the weapons' are in `src/weapons.ts`. What bots do is in `src/bot.ts`.

| Setting | Value |
|---|---|
| `READY_SECONDS` / `PLAY_SECONDS` / `DONE_SECONDS` / `DOUBLE_SECONDS` / `STAGE_AFTER` | 4 / 240 / 13 / 30 / 2 |
| `TOP_SPEED` / `TURBO_SPEED` / `REVERSE_SPEED` | 32 / 46 / 13 |
| `GAS` / `TURBO_GAS` / `BRAKE` / `REVERSE_GAS` | 26 / 60 / 55 / 20 per second |
| `TURN_SLOW` / `TURN_FAST` / `DRIFT_TURN` / `AIR_TURN` | 2.7 / 1.8 rad per second / ×1.4 / 1.3 |
| `GRIP` / `DRIFT_GRIP` / `DRIFT_SLIDE` | 9 / 2.2 per second / 4 |
| `GRAVITY` / `SLOPE_PULL` / `LAUNCH` / `STEP_UP` | 30 / 0.5 / 11 / 1 |
| `CLIMB_FADE` / `SLOW_CLIMB` / `SWING` | 1.6 / 15 / 3.5 rad per second |
| `RIM_BRAKE` / `RIM_OVER` / `RIM_IN` | 70 per second / 0.9 / 0.5 |
| `RIM_TURN` / `SLOPE_KEEP` | 7 rad per second / 0.7 |
| `TURBO_FROM` / `TURBO_NEEDED` / `TURBO_USE` | 50 / 8 / 30 per second |
| `TURBO_FILL` / `TURBO_DRIFT_FILL` / `TURBO_AIR_FILL` | 5 / 16 / 20 per second |
| `FLIP_HIT` / `ROOF_SECONDS` / `ROOF_HOP` | 36 / 0.9 s / 7 |
| `CAR_RADIUS` / `CAR_HEIGHT` | 1.7 / 1.6 |
| `GENTLE` / `RAM_DAMAGE` / `RAM_MAX` / `TURBO_RAM` | 9 / 1.2 / 75 / ×1.35 |
| `RAMMER_SHARE` / `CREDIT_SHARE` / `RAM_GAP` | 0.15 / 0.3 / 0.4 s |
| `BOUNCE` / `PART_SPEED` | 0.45 / 4 |
| `BACK_SECONDS` / `SAFE_SECONDS` / `CREDIT_SECONDS` | 3 / 2 / 8 |
| `PAD_REACH` / `PAD_REFILL` | 3.2 / 6 s |
| Laser: uses / gap / damage / speed / life / reach | 14 / 0.16 s / 7 / 105 plus the car's / 1.1 s / 2.2 (`src/weapons.ts`) |
| `BOOSTS`: most repair kits / turbo refills out at once | 6 / 5 (`src/weapons.ts`) |
| `REPAIR` / `TURBO_ENOUGH` | 50 / 90 (`src/weapons.ts`) |
| `MISSILE`: damage / speed / life / turn / range / cone / reach | 18 / 46 plus 0.8 of the car's / 2.6 s / 1.5 rad per second / 110 / 0.6 rad / 2.5 (`src/weapons.ts`) |
| `MINE`: damage / at the edge / radius / trigger / arm / life / most | 52 / 20 / 8 / 2.9 / 0.8 s / 30 s / 3 (`src/weapons.ts`) |
| `BLAST`: windup / speed / radius / damage / push / at the edge | 0.4 s / 50 / 20 / 30 / 34 / ×0.5 (`src/weapons.ts`) |
| `SLICK`: damage / radius / arm / life / most / slip / rest | 18 / 5 / 0.6 s / 15 s / 4 / 1.3 s / 1.5 s (`src/weapons.ts`) |
| `MAGNET`: range / cone / seconds / speed / snap | 50 / 0.6 rad / 1.7 / 20 / 65 (`src/weapons.ts`) |
| `SLIP_GRIP` / `SLIP_GAS` / `SLIP_SWAY` / `SLIP_RATE` / `PULL` | 0.35 per second / ×0.35 / 3.4 rad per second / 9.5 / 110 per second |
| Bots: each level | `LEVELS` (`src/bot.ts`), in the table under [Bots](#bots) |
| Bots: pads in sight / leave somebody they've given up on | 130 / 6 s (`src/bot.ts`) |
| Warnings / how a weapon works | 1 s at least / 5 s, twice (`src/client.ts`) |
| Arena sizes | `src/arena.ts` |
| Music: `MIX` / low / early / most notes / dip | 0.33 / ×0.45 / 0.4 s / 28 / 0.35 (`src/music.ts`) |
| Music: how loud each part is | `LOUD` and `DRUMS` (`src/music.ts`) |
| Music: `PACE` / `FINALE_BARS` / `MOST_LEAP` / `RANGE` | 100 to 118 / 13, 14 or 15 / 9 half tones / each part's lowest and highest note (`src/tune.ts`) |
| Music: `NEAR` / `GONE` / `THICK` / `CHASED` / `COOLS` / `HOTTEST` / `CALM_BARS` | 34 / 45 / 2 / 0.8 and 0.3 a second / 3 / 2 (`src/mood.ts`) |
| Sounds: `CLOSE` / `FADE` / `EARSHOT` / `WIDE` | 16 / 22 / 130 / 0.85 (`src/hearing.ts`) |
| Engines: `IDLE_PITCH` / `PITCH_RISE` | 46 Hz / 2.1 Hz for each unit a second (`src/hearing.ts`) |
| `LOW_HEALTH` / `LOW_EVERY` / `LAST_TICKS` | 30 / 2.4 s / 5 (`src/hearing.ts`) |
| Engines / other sounds at once | 4 / 18 (`src/sounds.ts`) |
| `STEER_IN` / `STEER_OUT` | 6 / 9 per second (`src/controls.ts`) |
| `DEADZONE` / `TRIGGER` | 0.15 / 0.1 (`src/gamepad.ts`) |
| `DELAY_MS` / `MAX_DELAY_MS` | 100 / 350 ms (`src/playback.ts`) |
| `EASE` / `BIG_MISS` / `BIG_KICK` | 0.2 / 4 units / 9 units a second (`src/self.ts`) |
| Camera: back / up / ahead / closest | 9.5 to 12 / 4.1 / 8 / 3.6 (`src/camera.ts`) |
| Camera by the rim: furthest out / extra height going up | 181 / 5 (`src/camera.ts`) |
| Titles: the least that earns each | `TITLES` (`src/titles.ts`) |
| Bits in the air at once: `MOST_BITS` | 180, or half at Low (`src/effects.ts`) |
| `LOOSE_BUMPER` / `FIRST_DENT` | 50 / 90 health (`src/cars.ts`) |
| `TRAIL_LASTS` | 0.75 s (`src/trails.ts`) |
| What's on a pad: `ITEM_FADE` / `ITEM_GONE` | 130 / 150 units off (`src/client.ts`). Its light shows from anywhere. |
| `SLOW_FRAME` / `SLOW_FOR` / `HITCH` / `SETTLE_MS` / `CALM_ROUNDS` | 1/38 s / 3 s / 0.2 s / 6 s / 3 (`src/quality.ts`) |
| `GLOW_FROM` / `GLOW_STRENGTH` / `GLOW_RADIUS` / `EDGE_SAMPLES` | 1.08 / 0.2 / 0.3 / 4 (`src/finish.ts`) |
| `BLAZE` | 1.3 (`src/scene.ts`) |

## How it's built

### Server

- **The rules** are in `Match` (`src/match.ts`), which the tests drive directly. The server decides everything: places, crashes, weapons, pads, health and scores. Bots think once a tick, from the same view players get.
- **Ticks** are every 50 ms, kept on the clock by `Pace` from the game SDK, and each state is stamped with when it was due. Inside a tick, cars, shots and blasts move in three steps.
- **The arena is plain numbers** (`src/arena.ts`): a height for the floor, tilted or flat slabs, raised roads that bend, and pillars. Slabs and pillars are looked up by 16-unit square. `groundAt` is what a car stands on at its height, so cars can
  drive both on and under the loop road. `wallsAt` is what it bumps into, and `solidAt` is what stops shots and the camera.
- **On the bowl, driving is laid out flat.** A car's yaw and speed are turned into what they'd be if the slope were unrolled (`Tip`, `layFlat` and `tipUp` in `src/physics.ts`), driven as
  anywhere else, and tipped back. So straight out means straight up, and on a steep slope use `speedOf` and `flatSpeed` rather than `vx` and `vz`. Crashes, lasers, the camera and the drawing use the same.
- **A browser sends** `{ drive: [steer, gas, held], n }`, with the turbo, drift and fire buttons added together in `held`. The view does hold what others are carrying and their exact health, which the screen doesn't show and bots don't look at.

### Browser

- **Your own car** (`src/self.ts`) is driven straight away with the same `stepCar`. Each answer from the server is driven on from with everything you've done since, and the difference
  is eased in. A big one, such as a ram you couldn't see coming, is taken at once, and the drawn car catches up over a moment. Your car also bumps off the others where they're drawn.
- **Hairspray and the magnet** are in the car's own state (`slip`, `pullX` and `pullZ` in `Body`), so your browser slides and gets dragged the same way the server does, once it's heard.
- **Other cars** (`src/playback.ts`) are drawn 100 ms in the past, gliding between states by their stamps. On a bumpy connection that grows, up to 350 ms.
- **Your own shots** leave your car as soon as you press, drawn by the browser. The server's are the ones that count, so once in a while one looks like a hit and isn't. Your missiles are the server's, drawn a little ahead at first so they leave from your car's nose.
- **Drawing:** the arena is two draws, its middle and as many slices of the rest as are in view (`Arena` in `src/scene.ts`). All the wheels are one, all the bits are one, and so on (`src/crew.ts`).
- **Many shapes in one draw** (`src/assorted.ts`): all six kinds of car are one draw, and so are the eight things on the pads. The corners of every shape are kept in a texture, and each copy looks up its own. Dents, soot, the dangling
  bumper and the headlights are done there too, so a battered car costs the same as a new one. Names are one draw too (`src/names.ts`).
- **What can't be seen isn't drawn:** pads, cars and names out of view are left out.
- **Shapes:** what floats over a pad is the same shape that's used at work: the cassette in flight, the mirror ball on the floor, and the boombox and magnet on a roof. Blasts are drawn from `booms` in the state. Shapes are built in code (`src/shapes.ts`) with flat
  colors baked in, and one small shader (`createPaint` in `src/scene.ts`) draws them with no lights, shadows or textures. It also draws the floor's grid lines.
- **The sky** is one box, with the sunset, the stars, the striped sun, the mountains and the skyline worked out in its shader. It's drawn last so only the part you can see costs anything.
- **The camera** (`src/camera.ts`) comes in closer and higher rather than go through a wall, and stays under tunnel roofs and raised roads.
  By the rim it never goes further out than 181. It looks down on the car on the way up, swings round with it, and goes up over it instead of back through the rim on the way down.
- **On the beta site** the line under the frame counter shows the quality level, pixels for each screen pixel, draws, triangles, notes of music playing and the game's own milliseconds a frame (moving everything and giving it to the graphics chip).

With 8 simple test drivers fighting for 45 s at 1280 by 720, on the same build machine with no graphics chip:

| | Draws | Triangles | The game's own time a frame |
|---|---|---|---|
| Stage 1 | 8 to 19, usually 14 | 10,900 to 12,500, usually 11,700 | usually 0.9 ms |
| Stage 3 | 11 to 27, usually 19 | 18,500 to 23,100, usually 21,300 | usually 1.3 ms |
| Stage 4 at Low | 11 to 19, usually 15 | 5,000 to 17,900, usually 10,700 | usually 1.4 ms |

Stage 1's arena was half as wide, with 9 pads and not 35. Medium costs the same as Low but for its pixels. The glow effect at High adds about 14 draws, each covering some or all of the screen.

## Known issues

- **Nobody has listened to the music or the sounds yet.** The tests check the notes, and their volumes were balanced by measuring them in a browser, not by ear. Worth a listen: whether the tunes are any good, whether
  the music's too loud or too quiet under the engines and crashes, whether your own engine gets tiring, and whether the low-health and missile beeps are annoying.
- **Nobody has played it by hand yet.** It's been played through in a real browser by a script, with keys, touch and a pretend controller, and since stage 2 by bots. Worth trying: how steering and drifting
  feel, how high and how long the flights over the rim are, whether two players find each other fast enough, whether wrecks come too often with 8 players, and whether rams feel fair on a slow connection.
- **Not tried with a real controller, or on a Chromebook or phone.** Auto starts those at Low.
- **The weapons are balanced with bots, not people.** People will aim lasers better and dodge mines more. Worth trying: whether missiles are too easy to shake off or not easy enough, whether the magnet feels fair to whoever's pulled, and whether the warnings come in time.
- **The looks have only been checked in pictures** from a machine with no graphics chip. Worth trying on real ones: whether it's smooth at Low on a Chromebook, and whether the glow at High is too much or too little.
- **Bots don't dodge** lasers or missiles, except by using turbo.
- **The bot levels were set with a stand-in, not people.** Worth trying: whether Easy is easy enough, or too easy, and whether its bots still look lively.
- **Crawling on the steep part of the bowl:** very rarely, a car that's sliding back down sideways after a hit crawls for up to 3 or 4 s even with the gas down. It's in the driving, not the bots, and was seen about once in 100 games.
- **Players who both ram at once on slow connections** each see their own side of it first, and then the server settles it.
