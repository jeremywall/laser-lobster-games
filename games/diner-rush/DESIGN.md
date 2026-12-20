# Diner Rush

Cook burgers, fries and shakes together before the customers give up!

A co-op cooking game in an American diner, seen from above. Everyone works the same kitchen
against the clock: order tickets come in, and the team grabs ingredients, chops them, cooks them,
plates them and sends them out the serving window before each customer's patience runs out. The
fun is the chaos: too many tickets, a patty burning on the grill while someone's still chopping
lettuce, and everyone shouting who's doing what. 1 to 4 cooks, with bots filling empty spots. In
the game browser it's tagged Party and Action (`src/manifest.ts`).

**Beta only for now:** it's only on the beta site. The manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README). This came from issue #294.

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

The idea came from issue #288.

## A round

| Phase | How long | What happens |
|---|---|---|
| `ready` | 3 s | The kitchen's name and "Opening in 3…", with a tick each second. Nobody moves yet. |
| `shift` | 180 s | Cook! The first ticket comes at once. The clock turns red for the last 20 seconds and ticks through the last 5. |
| `done` | 8 s | The team's stars, total, and how many were served and missed. Then back to the lobby. |

There's one shift per game. It's co-op: with at least one star everyone wins, and with none
nobody does.

## Kitchens

The host picks the kitchen in the game's details panel (a game option, `kitchen`), easiest first.
Each has its own menu, and harder ones have more on it.

| Kitchen | Size | Menu | What makes it hard |
|---|---|---|---|
| Corner Diner (easy) | 13 × 9 | Burger, hot dog, fries, milkshake | Nothing much: everything is round one open room, two small islands to set things on. Easy enough for young kids. |
| Split Counter | 15 × 9 | + cheeseburger, grilled cheese, pancakes, salad | A counter splits the kitchen. Crates, boards and blenders are on the left; grills, fryers, griddles, plates and the window on the right. Food is passed across the counter, or walked round through the one gap at the bottom. |
| Spread Out (hard) | 17 × 9 | + deluxe burger | A long kitchen: crates down the left, the window and plates down the right, cookers spread along the walls, cutting boards on islands in the middle. Lots of walking. |

The layouts are drawn as text in `KITCHENS` in `src/shared.ts`, one character per tile.

## Rules

### Moving and facing

- The kitchen is a grid of tiles. Cooks walk on the floor at 4.2 tiles a second; everything else
  (counters, crates, stations) stops them, and they slide along it. Pushing into a counter also
  eases you toward the middle of your tile, so lining up with a gap is easy.
- Cooks pass through each other.
- You face the way you last moved: up, down, left or right. You work the tile next to yours that
  way, which is outlined in your colour (red when it won't take what you're doing).

### Grab (pick up / put down)

What Grab does depends on what you hold and what you face:

| Holding | Facing | Grab |
|---|---|---|
| Nothing | A crate | Takes a raw ingredient. Crates never run out. |
| Nothing | Clean plates | Takes a clean plate, if there are any. |
| Nothing | The dirty-plate hatch | Takes a dirty plate. |
| Nothing | A counter, board or cooker | Takes what's on it. |
| Anything | An empty counter or cutting board | Puts it down. |
| Food | An empty cooker | Puts it on, if it's that cooker's food (and chopped first, if it needs chopping). |
| A clean plate | Food that's ready | Scoops the food onto the plate. |
| Ready food | A clean plate on a counter | Puts the food on the plate. |
| A plated dish or milkshake | The serving window | Serves it, if a ticket wants it. |
| Food | The trash | Throws it away. |
| A plate | The trash | Empties the plate, but keeps it. |
| A dirty plate | The sink | Puts it in the sink. |
| An empty clean plate | Clean plates | Puts it back. |

Nothing can be put on or taken off a tile that's on fire. Each counter holds one thing.

### Use (hold)

- At a cutting board with something to chop: chops. 2 seconds of holding chops it; you can stop
  and carry on later.
- At the sink with plates in it: washes. 2 seconds a plate, and each clean one goes on the clean
  stack.
- At a fire, holding the extinguisher: sprays. 1.2 seconds puts it out.

### Food

| Ingredient | Crate | Steps | Goes in |
|---|---|---|---|
| Buns 🍞 | Buns | Ready as it is | Burger, hot dog, cheeseburger, deluxe burger |
| Cheese 🧀 | Cheese | Ready as it is | Cheeseburger |
| Patties 🥩 | Patties | Grill | Burgers |
| Hot dogs 🌭 | Hot dogs | Grill | Hot dog |
| Lettuce 🥬 | Lettuce | Chop | Salad, deluxe burger |
| Tomatoes 🍅 | Tomatoes | Chop | Salad, deluxe burger |
| Potatoes 🥔 | Potatoes | Chop, then fryer | Fries |
| Bread & cheese 🥪 | Bread & cheese | Griddle | Grilled cheese |
| Batter 🥣 | Batter | Griddle | Pancakes |
| Ice cream 🍨 | Ice cream | Blender | Milkshake (its own glass: no plate) |

- **Cooking** happens by itself on the right cooker: 6 seconds on the grill, fryer or griddle,
  4 in the blender. A bar shows how far along it is.
- **Burning:** cooked food left on a grill, fryer or griddle burns 8 seconds later (an orange bar
  that starts flashing, with a ⚠️, halfway), and burnt food catches fire 5 seconds after that.
  Burnt food is no good for anything: take it to the trash. A milkshake never burns.
- **Fire:** the food is gone, and the cooker is out of use until someone puts it out with the
  extinguisher 🧯, which starts on a counter in every kitchen. The smoke alarm beeps while
  anything is burning. Fires don't spread.

### Plates and dishes

| Dish | On the plate | Price |
|---|---|---|
| Burger 🍔 | Bun, cooked patty | $8 |
| Hot dog 🌭 | Bun, cooked hot dog | $7 |
| Fries 🍟 | Fried potatoes | $6 |
| Milkshake 🥤 | Blended ice cream, no plate | $5 |
| Cheeseburger | Bun, cooked patty, cheese | $10 |
| Grilled cheese 🥪 | Grilled bread & cheese | $7 |
| Pancakes 🥞 | Cooked batter | $7 |
| Salad 🥗 | Chopped lettuce, chopped tomato | $8 |
| Deluxe burger | Bun, cooked patty, chopped lettuce, chopped tomato | $13 |

- Parts go on a plate in any order. A plate only takes ready food that's still on the way to
  something on this kitchen's menu, and each part once: no raw patties, no burnt food, no cheese
  in the Corner Diner.
- A finished plate shows the dish's picture.
- Plates are limited: 4 in the Corner Diner and Split Counter, 5 in Spread Out. A served plate
  comes back dirty through the hatch beside the window 8 seconds later, and has to be washed in
  the sink before it's used again.

### Tickets and money

- Tickets come in along the top, each with a patience bar (green, then yellow below half, then
  red and wobbling below a quarter). Each shows the dish, its parts and how each part is made
  (🔪 chop, 🔥 grill, 🫕 fryer, 🍳 griddle, 🌀 blender).
- The first ticket of a shift is always the first dish on the menu (a burger). After that they're
  random from the menu, one every 13 seconds for two cooks, faster with more cooks (see
  "Tuning"). No more than 5 wait at once; when full, it checks again every 3 seconds for
  room.
- Customers wait 90 seconds in the Corner Diner, 80 in Split Counter and 85 in Spread Out.
- **Serving** at the window: if a ticket wants that dish (the oldest one, if several do), the team
  earns its price plus a tip of up to half the price for speed (the share of patience left). A
  dish no ticket wants stays in your hands.
- **A ticket that runs out** costs $4, but the total never goes below $0.

### Stars

At the end the team gets stars for its total:

| Kitchen | ★ | ★★ | ★★★ |
|---|---|---|---|
| Corner Diner | $30 | $65 | $105 |
| Split Counter | $30 | $65 | $110 |
| Spread Out | $30 | $65 | $110 |

These are for two cooks. With more cooks the tickets come faster and the goals grow to match,
and with fewer they slow and shrink, by a "busyness" of (cooks + 1) ÷ 3: 0.67 for one cook,
1 for two, 1.33 for three and 1.67 for four. The top bar shows the total and the next goal.

### Leaving

A cook who leaves drops out. A plate they held goes back on its stack (clean or dirty), and the
extinguisher goes back where it started (or the first free counter). Food they held is lost.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** arrow keys or WASD to move. Space or J to pick up or put down. Hold Enter or K to
  use (chop, wash, spray). No mouse or touchpad needed.
- **Touch or mouse:** drag anywhere. A joystick appears under your finger or pointer. The Grab
  button picks up and puts down; hold the Use button to use. Both act the moment they're pressed.
- **Game controller** (PlayStation, Xbox or Switch Pro, on any page the browser offers
  controllers to: https or localhost):
  - Left stick: moves the way you push it, up the screen for up. Speed follows how far you push.
  - D-pad: moves in eight directions at full speed, like the arrow keys.
  - ✕ / A or R1 / RB: pick up or put down, once per press.
  - □ / X or R2 / RT: use, while held.
  - The stick ignores pushes under 0.15 (`DEADZONE` in `gamepad.ts`). With several controllers
    plugged in, any can drive, and their pushes add up, capped at full speed. While the tab is in
    the background the controller is ignored.
- **Together:** the controller's push adds to the keys' or the drag's, capped at full speed. Use
  is held if any input holds it.
- **The help line** at the bottom says what Grab or Use will do on the tile you face, such as
  "Space: grab patties", "Hold Enter to chop", "No ticket wants that" or "Fire! Get the
  extinguisher 🧯", in the words of the input you're using. With nothing to say, it lists the
  controls.
- **Lost connection:** if a player's browser goes quiet for 1.5 s, their cook stops and lets go of
  Use.

## Bots

Bots see the same kitchen everyone does (`src/bot.ts`). Each one thinks every 0.25 s about the
most useful next job, walks there by the shortest way over the floor, turns to face it and
grabs or holds Use. After each grab it pauses 0.8 s, so it helps without carrying the team.

Its jobs, most urgent first:

- **Holding something:** put out a fire with the extinguisher; trash burnt food; take a dirty
  plate to the sink; serve a finished dish or milkshake a ticket wants; scoop useful food onto a
  plate it holds; put ready food on a plate that's on the way to a ticket; take food to a free
  board or its cooker; else put it down on the nearest free counter.
- **Empty hands:** fetch the extinguisher if there's a fire; take burnt food off a cooker; chop
  what's on a board; take cooked food off a cooker when a plate wants it (or when it's 40% of
  the way to burning, plate or not); take a finished milkshake or dish to the window; put loose
  ready food on a plate; fetch a clean plate (or wash one) when tickets need more plates than are
  out; fetch the next ingredient the tickets need, oldest ticket first; else wash up.
- Bots share what they're heading for, so two don't fetch the same thing or use the same spot.
  They count everything already in the kitchen (on counters, cookers, plates and in hands)
  before fetching more.

Two bots on their own get one or two stars in every kitchen (the tests check they serve, earn a
star, don't get three and leave no fire burning). A bot alone still serves.

## Sounds

| Cue | When |
|---|---|
| `tick`, `go` | The countdown, opening, and the last 5 seconds. |
| `bell` | A new ticket: the order bell. |
| `served` | A dish went out: a ding at the window, then a happy jingle. |
| `missed` | A customer gave up: a sad drop. |
| `fire`, `out` | Something caught fire: a whoomph. A fire went out: a hiss. |
| `pickup`, `drop` | You picked something up or put it down: a soft blip. |
| `great`, `good`, `flop` | The end: three stars, one or two, or none. |

And sounds that keep going while something's happening (`loopsFor` in `cues.ts`):

| Loop | While |
|---|---|
| `sizzle` | Food is on a grill or griddle. |
| `bubble` | Food is in a fryer. |
| `blend` | Ice cream is blending. |
| `chop` | Someone holds Use at a board with something to chop. |
| `wash` | Someone holds Use at a sink with plates in it. |
| `spray` | Someone sprays a fire. |
| `alarm` | Anything is on fire: the smoke alarm. |

`cues.ts` works out the cues by comparing one state with the next, and the loops from each state.
`sounds.ts` makes them all with the SDK's synth, and plays each loop's noise every so often
(`EVERY`).

## Tuning

Times are at the top of `src/match.ts`, kitchens (menus, plates, ticket gaps, patience, star
goals) in `KITCHENS` in `src/shared.ts`, and bot skill at the top of `src/bot.ts`.

| Setting | Value |
|---|---|
| `READY` / `SHIFT` / `DONE` | 3 s / 180 s / 8 s |
| `SPEED`, `RADIUS` (in `shared.ts`) | 4.2 tiles a second; cooks are 0.64 tiles across |
| `CHOP_TIME`, `WASH_TIME` | 2 s, 2 s |
| `COOK_TIME` | Grill, fryer, griddle 6 s; blender 4 s |
| `BURN_TIME`, `FIRE_TIME` | 8 s to burn once cooked, then 5 s to catch fire |
| `SPRAY_TIME` | 1.2 s |
| `RETURN_TIME` | 8 s for a served plate to come back dirty |
| `MAX_TICKETS` | 5 |
| `PENALTY` | $4 for a ticket that runs out |
| `TIP` | Up to half the price, by the share of patience left |
| `ticketGap` (per kitchen) | 13 s for two cooks, divided by the busyness |
| `patience` (per kitchen) | 90 s / 80 s / 85 s |
| `stars` (per kitchen) | See "Stars", multiplied by the busyness |
| `plates` (per kitchen) | 4 / 4 / 5 |
| `INPUT_TIMEOUT` | 1.5 s |
| Bot `THINK_EVERY`, `REACT`, `RESCUE_AT` | 0.25 s, 0.8 s, 40% of the way to burnt |
| `DEADZONE` (in `gamepad.ts`) | 0.15 of the stick |

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. Bots are in
  `bot.ts`, and the server runs them before each tick.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK. It
  checks every 10 ms and runs each tick when it's due.
- **Updates:** each tick is sent to everyone, stamped with `at`, the time it was due.
- **Kitchens** are sent as just their id: the browser has the same `KITCHENS` table. Only tiles
  with something on them (an item, a stack of plates, a fire or a wash in progress) are sent.
- **`view()`** is the same for everyone: nothing in the kitchen is secret.
- **Actions:** `{ dir: [x, y], use }` steers and holds Use, and `{ grab: true }` grabs. A steer
  turns the cook at once, so a grab right after a turn reaches the new way.

### Browser

- **Spacing updates:** the browser spaces updates by their `at` stamps, not by when they arrive.
- **Your own cook** moves at once with the same wall sliding as the server (`moveBody` in
  `shared.ts`), then drifts back to the server's answer. Before a grab, the browser sends your
  latest direction, so you grab what you see outlined.
- **Other cooks** are drawn 100 ms in the past, gliding between updates.
- **Drawing** is on a canvas (`draw.ts`): a diner checkerboard floor, mint counters, wooden
  crates, and food, dishes and stations drawn with emoji. Cooked food that keeps its picture (a
  patty, a hot dog, grilled cheese) is browned with a canvas filter; chopped food shows as three
  pieces; burnt food is darkened with smoke. Tickets, the clock, the money and the stars are page
  elements above the canvas.
- **Controls** (`controls.ts`) are Paint Party's, with Grab and a held Use. Game controllers are
  read once a frame with `navigator.getGamepads()` (guarded, since plain-http pages don't have
  it) and turned into a direction, grabs and Use by `gamepad.ts`, which works on plain numbers
  so the tests can run it without a browser.

## Known issues

- On a laggy connection, the tile outlined for you can differ from the one the server uses for
  a moment after you stop, so a grab can reach the tile next to it.
- Cooks walk through each other, so there's no bumping or blocking in a busy kitchen.
- On browsers without canvas filters (Safari before 18), cooked patties, hot dogs and grilled
  cheese look the same as raw; the cooking bar still shows when they're done.
