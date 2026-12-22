# Reverse Zoo

The animals run the zoo, and **you're the one behind the glass**. The sign on your living room says what humans
do, and the animals have it hilariously wrong: "Humans dance with their lamps." Act it out, grab the peanuts they
throw, and don't let anyone else have the lamp.

The plan is issue #408, built in three stages. **This is stage 1** (#412): the core game in the living room. Still to
come: bots, the gorilla zookeeper, signs that change, feeding time and the escape (stage 2), then an office, stranger
signs, more animals and music (stage 3).

2 to 8 people, with no bots yet. In the game browser it's tagged Party and Action (`src/manifest.ts`). It's 3D, seen from
the visitors' side of the glass. Its controls, `gamepad.ts`, server loop and the way it hides lag are copied from
[Shadow Tag](../shadow-tag/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it
unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`.

**Keep it about silly modern life.** No cages or chains, nothing about any real culture or people, and never "human
zoo" or "human exhibit": they name a real and racist part of history.

## A game

Everyone's for themselves in one shared room, and the most peanuts wins. The host picks **3 days** (the default) or **5
days** in the lobby (`options` in the manifest).

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (8 s before the first day) | "Day 2 of 3". Everyone stands at their starting spot, empty-handed. The last 3 seconds tick. |
| `play` | 75 s | The day: four signs. The last 5 seconds tick. |
| `scores` | 7 s | "The zoo is closed for the night!", with everyone's peanuts and today's in green. |

After the last day, `over` (10 s) shows the winner and the final scores, then everyone goes back to the lobby. **A tie is
a shared win.** Starting spots move round one each day.

### Signs

- **Everyone acts out the same sign.** Each is up for 15 s, with a 3.5 s gap before it, so there are four a day. The
  next one is never sent to browsers early.
- **Never the same one twice in a game.** A 5-day game uses 20 of the 22.
- **They get stranger:** each sign has a level.

| Level | What it asks for | 3 days | 5 days |
|---|---|---|---|
| 1 | One pose or one prop | Day 1 | Day 1 |
| 2 | A pose with a prop | Day 2 | Days 2 and 3 |
| 3 | Somewhere in the room, with a pose, a prop or both | Day 3 | Days 4 and 5 |

- **What counts as right:** everything the sign asks for at once, kept up for half a second. The server decides. Then a
  check mark shows over your head for as long as you keep it up.
  - **Hold** a prop: it has to be in your own hands.
  - **Close to** a prop ("Humans wave at their toast"): within 1.5 m of one, on the floor or in anyone's hands, yours included.
  - **A place:** standing on the couch or rug, or beside the TV or mailbox. An outline glows on the floor round it.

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
- **Grab** picks up the nearest prop within 1.25 m, favoring one the sign asks for. With something in your hands it puts it
  down in front of you instead. You hold one at a time.
- **Shove** hits the nearest person in front of you within 1.45 m. They slide back about a meter, drop their
  prop and up to 3 of the peanuts they've picked up **today**, and snap out of their pose. They can't do anything for
  0.5 s, and then can't be shoved for 2 s (they're in a bubble). You can shove again after 1.2 s. Two people can
  shove each other at once. A shove is the only way to take something out of someone's hands.

### Props

A lamp, phone, shoe, pillow, toaster, umbrella, banana and rubber duck. There's always at least one of each in the room.

- **When a sign needs one,** there's one for every two players, rounded up, and always at least one fewer than there
  are players: 1 for 2 players, 2 for 3 or 4, 3 for 5 or 6, and 4 for 7 or 8. The extras drop in as the sign goes up, on free
  spots at least 2 m from everybody if there are any.
- **Extras go away** when the next sign goes up, but never out of anyone's hands.
- **Each new day** starts with one of each, on random spots.

### People leaving

They put down what they were holding, and their peanuts go with them. When only one player is left, the game ends and
they win.

## The living room

12 m by 8 m (`room.ts`), as animals imagine it: a couch, a TV showing a fish, a rug with a paw print, a mailbox growing
out of the floor, fish-bone wallpaper, and a framed sandwich. The couch's back, the TV and the mailbox are solid. You can walk on
the couch's seat. All eight players fit at any of the four places at once.

## What you can see

Everyone sees everything (`Match.view()`). The only secret is the next sign, which isn't sent.

- **The camera** (`view.ts`) is on the visitors' side of the glass and never moves during play. It fits the whole room
  between the sign and the animals, whatever the screen's shape, and looks down more steeply the taller that space is.
- **The sign** at the top has a picture for each thing it asks for, then the sentence. A prop to **hold** has a hand
  under it, one to be **close to** is in a dashed ring, and a **place** has a map pin. Each picture turns green once
  you've got that part right. Below the sentence is the next thing to do ("Grab a lamp!", "Dance! (3)"), and a bar for the time left.
  The board flips over for each new sign.
- **The props a sign needs** bounce in a yellow ring. The pose it needs is ringed on the buttons.
- **The players** are ordinary people straight out of bed: striped, spotted or checked pajamas in their player's color, some in
  robes, some in bunny slippers, all with messy hair. Yours has a ring in your color at its feet. Anyone doing the sign right has a
  green ring, a check mark over their name, and a ✔ on their chip.
- **The animals** are a row of heads along the bottom, seen from behind. They have a strip of the screen to themselves, so they
  never cover the players. They turn toward whoever's doing well and bounce. With nothing to watch they turn to each
  other. Now and then one says something ("Peanuts for Sam!", "Is this one broken?"), over the animals and never over the room.
- **"+1"** floats up when you pick up a peanut, and "-3" from anyone who's shoved.
- **The top:** a chip for each player with their peanuts (the best is ringed in gold, with 🗣️ while they talk in voice
  chat), the time left and the day.
- **Phones:** upright, the buttons are under the room and the space beside Grab is for your thumb. Sideways, names go down
  the left and the buttons down the right.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Moving:** WASD or the arrow keys, the left stick (speed follows how far you push), or a thumb joystick that appears where
  you touch the left half of the screen. Up is away from the glass. Letting go stops you dead.
- **Grab or put down:** E, □ (X), or the Grab button, which shows what you're holding.
- **Shove:** F, a mouse click anywhere but a button, R2 (RT) or R1 (RB), or the Shove button.
- **Poses:** 1 sit, 2 jump, 3 dance, 4 wave, 5 lie down (or the number pad); the d-pad's left, ✕ (A), right, up and down; or the
  row of picture buttons. The d-pad doesn't move you here.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the thumb joystick,
  capped at full speed. Browsers only offer controllers on https or localhost.
- **M and T** are left free for voice chat.

## Sounds

`cues.ts` compares one state with the next to work out what happened, and `sounds.ts` makes the sounds with
`@lobster/game-sdk/synth`. There's no music yet (stage 3).

- **Signs:** a whoosh, a clack and two notes as one flips up, and a softer clack as it comes down.
- **Doing it right:** two bright notes when you get it right, or four if you're first. The animals cheer, hoot and honk for
  whoever's first, and mutter now and then when nobody's doing it.
- **Peanuts:** a tap as they land, and a blip when you pick one up.
- **Props:** a rising note to grab, and a falling one to put down or drop.
- **Shoves:** a whoosh (quieter for other people's), a thump when one lands, and a wobbly slide down when it's you.
- **The win jingle** if you win, and a flatter tune otherwise and at the end of each day.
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

Where the furniture, starting spots and prop spots are, and how close counts as being at each place, is in `room.ts`. How
things look is beside the code that draws them, such as the camera's tilt in `view.ts`.

## Adding a sign

Add one line to `signs` in `src/signs.ts`:

```ts
{ id: 'lamp-dance', level: 2, text: 'Humans dance with their lamps.', pose: 'dance', hold: 'lamp' },
```

- **`id`** is its own short name, and **`text`** one short sentence (48 letters at most), starting "Humans".
- **`pose`** is `sit`, `jump`, `dance`, `wave` or `lie`. **`hold`** and **`near`** are one of the props, and **`place`** is `couch`,
  `tv`, `rug` or `mailbox`. Leave out what it doesn't need.
- **`level`:** 1 for just one of those, 2 for a pose with a prop, and 3 for anything with a place.

The rules, the pictures, the hints, the extra props and the tests all come from that line. Run `pnpm test`: it checks that the
sign matches its level and can be done in time, for 2 to 8 players. Keep at least 4 of level 1, and 8 each of levels 2 and 3, so a
5-day game never repeats one.

**A new prop** also needs its name in `PROP_KINDS` (`signs.ts`), a model (`propModels.ts`), a picture (`pictures.ts`) and its
words in `PROP_NAMES` (`client.ts`). **A new place** needs its spot in `places` (`room.ts`), something to look at
(`world.ts`) and a picture.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. `test/match.test.ts` covers poses, props, the half
  second, the burst and trickle, stealing and vanishing peanuts, shoving, days, ties and people leaving. `test/signs.test.ts` has a
  scripted player do every sign for 2 to 8 players, checks each kind right, nearly right and wrong, and checks that none repeats.
- **Whether a sign is right** is `partsOf` in `signs.ts`, which lists each part of it and whether it's done. The browser uses the
  same code for the green pictures and hints, but only the server's `doing` earns anything.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every 10 ms. Each tick is
  sent to everyone, stamped with `at`, the time it was due.
- **Actions:** `{ move: [x, z], n }`, `{ pose }` (null stops jumping), `{ grab: true }` and `{ shove: true }`.
- **Peanuts** are sent with when they were thrown, land and vanish, on the same clock as `at`, so browsers can draw the whole
  throw smoothly.

### Browser

- **Your own player** moves, poses and lunges at once (`self.ts`, `client.ts`), before the server hears about it, and the
  server's answer is blended in. Grabbing, check marks and peanuts wait for the server.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they
  arrive.
- **The layout** is a CSS grid (`style.css`). Two of its boxes are empty: the camera fits the room into `.rz-room`, and the
  animals' heads into `.rz-crowd`. Nothing in the grid changes size with the scores or the sign, so the camera never moves.
- **Drawing:** three.js. People, props and animals are built from simple shapes (`models.ts`, `propModels.ts`, `crowd.ts`), the
  room is in `world.ts`, and all the peanuts are drawn in one go (`peanuts.ts`). The pictures on the signs and buttons are
  SVGs (`pictures.ts`), so they look the same on every device.
- **Slow devices:** Chromebooks and 2-core devices start with fewer pixels and no edge smoothing, and any device that can't keep
  up lowers its pixel count as it goes.

## Known issues

- **Not play-tested yet** by people: the walking speed, how many peanuts there are, the reach and wait of a shove, and the size
  of the room are first guesses. Nobody has listened to the sounds yet.
- **Crowding:** eight people going for the couch or the TV hide each other a bit.
- **Shoves are judged by where people are on the server,** not where the shover's screen showed them, so on a slow connection a
  shove at someone running past can miss.
- **An extra prop someone was holding** when the next sign went up stays until the sign after that.
