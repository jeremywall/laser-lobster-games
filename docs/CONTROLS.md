# Controls

Every game's controls side by side: for each thing you can do in a game, its keyboard keys, its
game controller buttons and its touch or mouse control. Each game's `DESIGN.md` has the full
detail (tuning numbers, deadzones, how inputs combine); this page is the quick reference. It's
taken from each game's input code (`controls.ts`, `gamepad.ts` or `pad.ts`, `input.ts`, and
`client.ts`), and a change to a game's controls updates this page in the same change.

- **Controller buttons** are read by the browser's "standard" layout, and named here the
  PlayStation way with the Xbox name after, such as "✕ (A)" or "R2 (RT)". A PlayStation pad's
  ✕ ○ □ △ are an Xbox pad's A B X Y. On a Switch Pro controller in Chrome, the buttons sit where
  Xbox ones do, so the labels don't match: B is ✕, A is ○, Y is □ and X is △.
- **Controllers only work on https pages or localhost.** On a plain-http LAN address the browser
  doesn't offer them, and the games don't see them. Press any button once for the browser to
  notice a controller.
- **"—"** means that input can't do that action.
- **Each game's `src/manifest.ts`** has the same list in `controls`, which the game's details
  panel on the site shows. Change both together.

The games players see first:

- [Basketball](#basketball)
- [Bonk Billiards](#bonk-billiards)
- [Bonk Golf](#bonk-golf)
- [Bonk Royale](#bonk-royale)
- [Dodgeball](#dodgeball)
- [Itty Bitty Kitty Dungeon](#itty-bitty-kitty-dungeon)
- [Kitty Catwalk](#kitty-catwalk)
- [Laser Dodge](#laser-dodge)
- [Paint Party](#paint-party)
- [Road Rascals](#road-rascals)

Test tools only (`testOnly`, shown only on the beta site):

- [Bonk City](#bonk-city)
- [Bonk City Hide & Seek](#bonk-city-hide--seek)
- [Bonk Royale X](#bonk-royale-x)
- [Bonk Royale Z](#bonk-royale-z)
- [Boo Patrol](#boo-patrol)
- [Bubble Zap](#bubble-zap)
- [Diner Rush](#diner-rush)
- [Dogfight Club](#dogfight-club)
- [Grandma's Purse](#grandmas-purse)
- [Haunted Burrito](#haunted-burrito)
- [Iceberg Sumo](#iceberg-sumo)
- [Lawn Time Ago](#lawn-time-ago)
- [Neon Wreckers](#neon-wreckers)
- [Paper Pilots](#paper-pilots)
- [Reverse Zoo](#reverse-zoo)
- [Shadow Tag](#shadow-tag)
- [Snack Bombers](#snack-bombers)
- [Statue Sneak](#statue-sneak)
- [Tiny Kaiju](#tiny-kaiju)
- [Turd Toss](#turd-toss)
- [Yesterday's Ghost](#yesterdays-ghost)
- [Input Test 2D](#input-test-2d)
- [Input Test 3D](#input-test-3d)

The site itself: [Voice chat](#voice-chat).

## Basketball

From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Moves are on screen: up is away from
the camera. The same button does different things with the ball and without it (on defense), and
the touch buttons change their names to match. The touch buttons show once you touch the screen
and hide if you press a key or use a controller.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick, or d-pad | Drag on the left half: a joystick appears where you touch |
| Sprint (a bar that refills) | Shift (hold) | L2 (LT) (hold), or click L3: on until you stop moving | Tap the joystick twice and hold it |
| With the ball: shoot (hold, let go at the meter's top) | Space or J | ✕ (A) or R2 (RT) | Shoot button |
| With the ball: pass (to the teammate you face, else the nearest) | K or E | ○ (B) or R1 (RB) | Pass button |
| With the ball: spin move | L | □ (X) | A quick flick on the joystick |
| On defense: steal (a swipe of the hand) | K or E | ○ (B) or R1 (RB) | Steal button |
| On defense: jump and block | Space or J | ✕ (A) | Jump button |
| On defense: switch to the bot teammate nearest the ball | Q | L1 (LB) | — |
| Look around a bit | Mouse: where the pointer is on the game | Right stick | — |
| Quality: Auto, Low, Medium, High | — | — | "Quality" button, top left (bottom middle on touch) |

## Bonk Billiards

From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. You can shoot once your ball's
cooldown is over and it's nearly stopped. You can aim while you wait, and start holding the power
meter too (it fills, dimmed). Let go before your ball is ready and the shot waits, with a ✓ on your
ball's countdown, and goes the moment it's ready, along your aim then. With the mouse, keys or a controller, a line
that just misses or grazes another ball is nudged toward a cleaner hit; the slingshot shoots just
where it's drawn. The help line at the bottom shows the controls for whatever you used last.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Aim | Point with the mouse, or A/D or ← → (hold Shift to turn finely) | Left stick | Drag back from your ball like a slingshot |
| Shoot (hold longer to hit harder: the meter fills and stays full; let go to shoot. Let go before your ball is ready and it shoots the moment it is) | Space or left click (hold) | ✕ (A) or R2 (RT) (hold) | Let go of the slingshot: the drag length is the power |
| Cancel a shot being held, or one waiting for your ball | Escape, or right click | ○ (B) | A second finger (while dragging) |
| Camera: whole table, or behind your ball | C | △ (Y) | Camera button, top left |
| Quality: Auto, Low, Medium, High | — | Share (Create; Back or View on Xbox) | "Quality" button, top left |

- **Aiming, whole-table camera:** your aim points at the spot on the felt under the mouse, or the
  way the left stick is pushed as seen on screen (up is away from you; it needs a firm push).
- **Aiming, behind your ball:** moving the mouse left and right, or the left stick, turns the aim.
  A/D and ← → turn it with either camera.
- **The power meter** fills steadily from empty to full in 1.2 s while you hold, then stays full;
  the shot goes at whatever was on screen when you let go. R2 counts as let go as soon as it comes
  up a little (0.25) from the deepest you pressed it. While you hold, the guide line ends with a
  yellow ring where your ball would stop, if it wouldn't reach anything.
- **The slingshot:** drag from anywhere; the shot goes the opposite way to your drag, measured on
  the felt, and a drag of 170 pixels is full power (less on a small screen: 38% of its shorter
  side). Dragging back to under 14 pixels and letting
  go cancels it. Putting a second finger down cancels it too.

## Bonk Golf

From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. You can only aim and putt while your
ball is at rest. The help line at the bottom shows the controls for whatever you used last.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Aim | Move the mouse, or A/D or ← → | Left stick (left and right) | Drag back from your ball like a slingshot |
| Putt (hold to fill the swinging power meter, let go to putt) | Space or left click (hold) | ✕ (A) or R2 (RT) (hold) | Let go of the slingshot: the drag length is the power |
| Look around | Hold the right mouse button and drag | Right stick | Drag with two fingers |
| Overview of the hole, and back | C | △ (Y) | Map button |
| Quality: Auto, Low, Medium, High | — | Share (Create; Back or View on Xbox) | "Quality" button, top left |

- **The power meter** swings from empty to full and back every 1.6 s while you hold; the putt
  goes at whatever it shows when you let go. A quick tap is a gentle putt.
- **The slingshot:** the putt goes the opposite way to your drag, as seen from the camera when
  you started dragging, and a drag of 170 pixels is full power. Dragging back to under 14 pixels
  and letting go cancels it. Putting a second finger down cancels it too.

## Bonk Royale

From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. T is taken here, so push-to-talk is
only the 🗣️ button in the top bar (see "Voice chat").

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick | Left-half thumb joystick (appears where you touch) |
| Aim | — (mouse) | Right stick (slower while zoomed) | Mouse: click the game to lock the pointer, then move it (Esc lets go; if the browser won't lock, drag). Touch: drag anywhere outside the joystick |
| Fire, or swing the mallet | F or Enter (hold) | R2 (RT) (hold) | Mouse: left button (hold). Touch: Fire button (hold) |
| Zoom (sniper scope; with other weapons in 3rd person, in over your shoulder) | Z (hold) | L2 (LT) (hold) | Mouse: right button (hold). Touch: — |
| Aim steadier (gun up, half-speed walk) | — | L2 (LT) (hold) | — |
| Jump, and jump off the giant pigeon at the start | Space | ✕ (A) | Jump button |
| Sprint | Hold Left Shift, or double-tap W or ↑ and keep holding it | L3 (click left stick); stays on until you stop moving, fire, aim or the bar runs out | Touch: push the joystick right out to the edge of its circle. Mouse: — |
| Slide (while sprinting; again to cancel) | C | R3 (click right stick) or ○ (B) | Touch: Slide button (shows while you sprint). Mouse: — |
| Pick a weapon (1 is the mallet) | 1–6 | — | Tap or click a weapon slot |
| Swap weapon | Q and E | L1 (LB) and R1 (RB), or d-pad ← and → | Mouse: wheel (while locked). Touch: Swap button |
| Reload (with limited ammo; an empty gun does it by itself) | R | □ (X), when you're not next to a loot box or a vehicle (as a passenger, tap it) | Touch: tap your ammo, by the Fire button. Mouse: — |
| Use: open the loot box you're next to | G (hold) | □ (X) (hold) | Touch: Open button (hold; shows while you're next to one). Mouse: — |
| Get in the vehicle you're next to, and out again | G (hold) | □ (X) (hold) | Touch: Drive or Hop in, and Get out buttons (hold; Drive and Hop in show while you're next to one). Mouse: — |
| Passenger: take the wheel, once the driver's gone | G (hold) | □ (X) (hold) | Touch: Take over button (hold). Mouse: — |
| Passenger: look around, shoot, reload and swap | As on foot | As on foot | As on foot |
| Drive: steer, go, and brake or back up | WASD or arrows (W or ↑ goes, S or ↓ brakes and then backs up) | Left stick; or R2 (RT) goes and L2 (LT) brakes and then backs up | Left-half thumb joystick |
| Drive: look around (it swings back behind you) | — (mouse) | Right stick | Mouse (locked) or drag |
| Drive, or passenger: honk | Space | ✕ (A) | Honk button (the Jump button, renamed) |
| Hide: turn into the disguise you carry (stand still) | T | D-pad ↓ | Touch: Hide button (shows while you have a disguise). Mouse: — |
| Get a teammate who's down back up (with teams) | Stand beside them for 3 s | Stand beside them for 3 s | Stand beside them for 3 s |
| 1st or 3rd person view | V | △ (Y) | "View" button, bottom left |
| Swap shoulders (3rd person) | X | — | — |
| Easy controls on or off | — | — | "Easy controls" button, bottom left |
| Quality: Auto, Low, Medium, High | — | Share (Create; Back or View on Xbox) | "Quality" button, bottom left |
| Open or close the dance wheel | B | D-pad ↑ (opens) | 💃 button (shows while you can dance) |
| Pick a dance (wheel open) | 1–4 (Q and E pick 4 and 2) | D-pad ↑ → ↓ ← pick 1 to 4 (L1 and R1 pick 4 and 2) | Tap or click a dance |
| Map vote: move along the maps | ← and →, or Q and E | L1 (LB) and R1 (RB), or d-pad ← and → | — |
| Map vote: vote | Enter or Space for the one picked, or 1–6 for that map | ✕ (A) | Tap or click a map card |
| Watch someone else (knocked out in a solo game) | Space, E, F or Enter | ✕ (A), R1 (RB), d-pad → or R2 (RT) | Jump button, or fire |
| Ghost: float around | WASD or arrows | Left stick | Left-half thumb joystick |
| Ghost: look around | — (mouse) | Right stick | Mouse (locked) or drag |
| Ghost: float up | Space (hold) | ✕ (A) (hold) | Up button (the Jump button, renamed) (hold) |
| Ghost: float down | C or Shift (hold) | ○ (B) (hold) | Down button (hold) |
| Ghost: drop a gift | G or R | □ (X) | 🎁 Gift button |
| Ghost: slime someone | Fly into them | Fly into them | Fly into them |

**Easy controls** (for younger players on a laptop; the button in the bottom-left corner): up
and down move, left and right turn, Enter fires, and aiming helps out more. Double-tap up and
hold it (or hold Shift) to sprint, C slides, holding G opens a loot box or gets
you in or out of a vehicle (up goes, down brakes and backs up, left and right steer, Space honks), and T hides. As a ghost, a tap of Space floats up a little
and holding it floats down. The mouse isn't used, so it never locks.

**Controllers:** while one was the last thing used, aiming gets a little help (as on touch), the
help text shows its buttons, and it rumbles when you're hit, your mallet lands, or you drive into someone or something hard.

## Dodgeball

From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Moves are on screen: up is away from
the camera, which sits behind your own back line looking across the center line. The touch buttons
show once you touch the screen and hide if you press a key or use a controller.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick, or d-pad | Drag on the left half: a joystick appears where you touch |
| Aim (locks onto the opponent nearest your aim) | Mouse | Right stick (at rest: the nearest opponent in front) | Automatic: the nearest opponent in front of you |
| Pick up a ball | Walk over it | Walk over it | Walk over it |
| Throw: tap for a quick throw, hold for a fastball | Left click or Space | R2 (RT) | Throw button |
| Catch (a short window: mistime it and you're open) | Right click or E | L2 (LT) | Catch button |
| Dodge: a quick dive sideways | Shift (the way you're moving) | ○ (B) (the way you're moving) | Swipe sideways on the right half |
| Duck (hold) | C or Ctrl | ✕ (A) | Duck button |
| Glance back at your own half (hold) | Q | Click the right stick (R3) | "Behind" button |
| Quality: Auto, Low, Medium, High | — | Share (View) | "Quality" button, top left (bottom middle on touch) |

## Itty Bitty Kitty Dungeon

From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Walk forward and back | ↑ and ↓, or W and S | Left stick up and down, or d-pad ↑ and ↓ | Drag anywhere (a joystick appears under your finger or pointer), up and down |
| Turn | ← and →, or A and D | Left stick or right stick side to side, or d-pad ← and → | The same joystick, side to side (gentle near the middle) |
| Make your lantern glow | Space or Enter | ✕ (A) | Glow! button |

## Kitty Catwalk

From `src/controls.ts`, `src/gamepad.ts`, `src/focus.ts`, `src/mystery.ts` and
`src/contestScreen.ts`. Everything is a button on screen, so touch and the mouse press them directly. Keys and controllers
move a blue ring from one to the next, which shows once you use them. In Mystery Makeover, after your first pick for a part,
your next part comes up by itself, and after the last one the ring goes to Done!. In a Style Contest you stay on a part until
you move on, and Done! is a Next button until everything's on.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Look through the items | Arrows or WASD (held, they repeat) | D-pad or left stick (held, it repeats) | Just look: they're all on screen |
| Try an item on (you can change it until you're done) | Enter or Space | ✕ (A) | Tap or click its picture |
| Go to another part | Q and E, or up to the row of parts, then left and right | L1 (LB) and R1 (RB), or up to the row of parts | Tap or click the part |
| Say you're done (once all your parts have something on) | Down to Done!, then Enter or Space | Down to Done!, then ✕ (A) | Done! button |
| Style Contest: go to the next empty part | Down to Next, then Enter or Space | Down to Next, then ✕ (A) | Next button |
| Style Contest: change your cat's fur | Q or E to 🎨, then choose like an item | L1 (LB) or R1 (RB) to 🎨, then choose like an item | Tap or click 🎨, then a picture |
| Style Contest: vote for a cat (you can change it until the votes are in) | Arrows or WASD to look at each one, then Enter or Space | D-pad or left stick, then ✕ (A) | Tap or click its picture |

## Laser Dodge

From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Your lobster faces the way it
swims, so a ghost aims by swimming.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Swim | WASD or arrows | Left stick (speed follows the push) or d-pad | Drag anywhere (a joystick appears under your finger or pointer) |
| Ghost: zap | Space | ✕ (A), R1 (RB) or R2 (RT) | Zap! button |

## Paint Party

From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Run | WASD or arrows | Left stick (speed follows the push) or d-pad | Drag anywhere (a joystick appears under your finger or pointer) |
| Dash | Space or Enter | ✕ (A), R1 (RB) or R2 (RT) | Dash! button |

## Road Rascals

From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. On a touch screen the kart drives
itself; the touch buttons show once you touch the screen and hide if you press a key or use a
controller.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Steer | ← and →, or A and D | Left stick, or d-pad ← and → (full lock) | ◀ and ▶ buttons |
| Gas | ↑ or W | ✕ (A), or R2 (RT) by how far it's squeezed | Automatic on touch |
| Brake, then reverse | ↓ or S | ○ (B), or L2 (LT) by how far it's squeezed | 🛑 button |
| Use your item | Space or Enter | L1 (LB) or □ (X) | Tap or click the item box, bottom right |

## Bonk City

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. The controller is
laid out like Bonk Royale's. On a motorcycle the left stick steers, as the move keys do.
Controller pushes add to the keys and the thumb joystick, capped at full speed.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move (relative to the camera) | WASD or arrows | Left stick (speed follows how far you push), or d-pad (full speed, eight directions) | Left-half thumb joystick (appears where you touch) |
| Look around | — | Right stick (up looks up) | Mouse: drag. Touch: drag anywhere outside the joystick |
| Ride a motorcycle, or hop off | E | □ (X) | Ride button |
| Bonk | F | R2 (RT) or R1 (RB) | Mouse: click. Touch: Bonk! button |
| Ride or bonk, whichever makes sense | Enter | — | The action button (easy controls) |
| Jump | Space | ✕ (A) | Jump button |
| 1st or 3rd person | V | △ (Y) | "1st/3rd person" button, bottom left |
| Easy controls on or off | — | — | "Easy controls" button, bottom left |

**Easy controls:** left and right turn you and the camera together, and up walks straight ahead.
One action button (Enter) rides or bonks, and clicks don't bonk.

## Bonk City Hide & Seek

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. The same as Bonk
City, except only seekers can bonk (the Bonk button says Tag! and hiders don't see it), and it
works with a game controller, laid out the same way (the two games share `controls.ts` and
`gamepad.ts`). On a motorcycle the left stick steers, as the move
keys do. Controller pushes add to the keys and the thumb joystick, capped at full speed.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move (relative to the camera) | WASD or arrows | Left stick (speed follows how far you push), or d-pad (full speed, eight directions) | Left-half thumb joystick (appears where you touch) |
| Look around | — | Right stick (up looks up) | Mouse: drag. Touch: drag anywhere outside the joystick |
| Ride a motorcycle, or hop off | E | □ (X) | Ride button |
| Tag (seekers) | F | R2 (RT) or R1 (RB) | Mouse: click. Touch: Tag! button |
| Ride or tag, whichever makes sense | Enter | — | The action button (easy controls) |
| Jump | Space | ✕ (A) | Jump button |
| 1st or 3rd person | V | △ (Y) | "1st/3rd person" button, bottom left |
| Easy controls on or off | — | — | "Easy controls" button, bottom left |

## Bonk Royale X

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. It's archived, so
later changes to Bonk Royale's controls aren't made here. It has no Quality setting. T is taken here
too, so push-to-talk is only the 🗣️ button in the top bar (see "Voice chat").

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick | Left-half thumb joystick (appears where you touch) |
| Aim | — (mouse) | Right stick (slower while zoomed) | Mouse: click the game to lock the pointer, then move it (Esc lets go; if the browser won't lock, drag). Touch: drag anywhere outside the joystick |
| Fire, or swing the mallet | F or Enter (hold) | R2 (RT) (hold) | Mouse: left button (hold). Touch: Fire button (hold) |
| Zoom (sniper scope; with other weapons in 3rd person, in over your shoulder) | Z (hold) | L2 (LT) (hold) | Mouse: right button (hold). Touch: — |
| Aim steadier (gun up, half-speed walk) | — | L2 (LT) (hold) | — |
| Jump, and jump off the giant pigeon at the start | Space | ✕ (A) | Jump button |
| Sprint | Hold Left Shift, or double-tap W or ↑ and keep holding it | L3 (click left stick); stays on until you stop moving, fire, aim or the bar runs out | Touch: push the joystick right out to the edge of its circle. Mouse: — |
| Slide (while sprinting; again to cancel) | C | R3 (click right stick) or ○ (B) | Touch: Slide button (shows while you sprint). Mouse: — |
| Pick a weapon (1 is the mallet) | 1–6 | — | Tap or click a weapon slot |
| Swap weapon | Q and E | L1 (LB) and R1 (RB), or d-pad ← and → | Mouse: wheel (while locked). Touch: Swap button |
| Reload (with limited ammo; an empty gun does it by itself) | R | □ (X), when you're not next to a loot box or a vehicle (as a passenger, tap it) | Touch: tap your ammo, by the Fire button. Mouse: — |
| Use: open the loot box you're next to | G (hold) | □ (X) (hold) | Touch: Open button (hold; shows while you're next to one). Mouse: — |
| Get in the vehicle you're next to, and out again | G (hold) | □ (X) (hold) | Touch: Drive or Hop in, and Get out buttons (hold; Drive and Hop in show while you're next to one). Mouse: — |
| Passenger: take the wheel, once the driver's gone | G (hold) | □ (X) (hold) | Touch: Take over button (hold). Mouse: — |
| Passenger: look around, shoot, reload and swap | As on foot | As on foot | As on foot |
| Drive: steer, go, and brake or back up | WASD or arrows (W or ↑ goes, S or ↓ brakes and then backs up) | Left stick; or R2 (RT) goes and L2 (LT) brakes and then backs up | Left-half thumb joystick |
| Drive: look around (it swings back behind you) | — (mouse) | Right stick | Mouse (locked) or drag |
| Drive, or passenger: honk | Space | ✕ (A) | Honk button (the Jump button, renamed) |
| Hide: turn into the disguise you carry (stand still) | T | D-pad ↓ | Touch: Hide button (shows while you have a disguise). Mouse: — |
| Get a teammate who's down back up (with teams) | Stand beside them for 3 s | Stand beside them for 3 s | Stand beside them for 3 s |
| 1st or 3rd person view | V | △ (Y) | "View" button, bottom left |
| Swap shoulders (3rd person) | X | — | — |
| Easy controls on or off | — | — | "Easy controls" button, bottom left |
| Open or close the dance wheel | B | D-pad ↑ (opens) | 💃 button (shows while you can dance) |
| Pick a dance (wheel open) | 1–4 (Q and E pick 4 and 2) | D-pad ↑ → ↓ ← pick 1 to 4 (L1 and R1 pick 4 and 2) | Tap or click a dance |
| Map vote: move along the maps | ← and →, or Q and E | L1 (LB) and R1 (RB), or d-pad ← and → | — |
| Map vote: vote | Enter or Space for the one picked, or 1–5 for that map | ✕ (A) | Tap or click a map card |
| Watch someone else (knocked out in a solo game) | Space, E, F or Enter | ✕ (A), R1 (RB), d-pad → or R2 (RT) | Jump button, or fire |
| Ghost: float around | WASD or arrows | Left stick | Left-half thumb joystick |
| Ghost: look around | — (mouse) | Right stick | Mouse (locked) or drag |
| Ghost: float up | Space (hold) | ✕ (A) (hold) | Up button (the Jump button, renamed) (hold) |
| Ghost: float down | C or Shift (hold) | ○ (B) (hold) | Down button (hold) |
| Ghost: drop a gift | G or R | □ (X) | 🎁 Gift button |
| Ghost: slime someone | Fly into them | Fly into them | Fly into them |

**Easy controls** (for younger players on a laptop; the button in the bottom-left corner): up
and down move, left and right turn, Enter fires, and aiming helps out more. Double-tap up and
hold it (or hold Shift) to sprint, C slides, holding G opens a loot box or gets
you in or out of a vehicle (up goes, down brakes and backs up, left and right steer, Space honks), and T hides. As a ghost, a tap of Space floats up a little
and holding it floats down. The mouse isn't used, so it never locks.

**Controllers:** while one was the last thing used, aiming gets a little help (as on touch), the
help text shows its buttons, and it rumbles when you're hit, your mallet lands, or you drive into someone or something hard.

## Bonk Royale Z

A high-poly experiment copied from Bonk Royale, with the same controls it had then
(`src/controls.ts`, `src/gamepad.ts`, `src/client.ts`). Later changes to Bonk Royale's controls
aren't made here. T is taken here too, so push-to-talk is only the 🗣️ button in the top bar (see
"Voice chat").

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick | Left-half thumb joystick (appears where you touch) |
| Aim | — (mouse) | Right stick (slower while zoomed) | Mouse: click the game to lock the pointer, then move it (Esc lets go; if the browser won't lock, drag). Touch: drag anywhere outside the joystick |
| Fire, or swing the mallet | F or Enter (hold) | R2 (RT) (hold) | Mouse: left button (hold). Touch: Fire button (hold) |
| Zoom (sniper scope; with other weapons in 3rd person, in over your shoulder) | Z (hold) | L2 (LT) (hold) | Mouse: right button (hold). Touch: — |
| Aim steadier (gun up, half-speed walk) | — | L2 (LT) (hold) | — |
| Jump, and jump off the giant pigeon at the start | Space | ✕ (A) | Jump button |
| Sprint | Hold Left Shift, or double-tap W or ↑ and keep holding it | L3 (click left stick); stays on until you stop moving, fire, aim or the bar runs out | Touch: push the joystick right out to the edge of its circle. Mouse: — |
| Slide (while sprinting; again to cancel) | C | R3 (click right stick) or ○ (B) | Touch: Slide button (shows while you sprint). Mouse: — |
| Pick a weapon (1 is the mallet) | 1–6 | — | Tap or click a weapon slot |
| Swap weapon | Q and E | L1 (LB) and R1 (RB), or d-pad ← and → | Mouse: wheel (while locked). Touch: Swap button |
| Reload (with limited ammo; an empty gun does it by itself) | R | □ (X), when you're not next to a loot box or a vehicle (as a passenger, tap it) | Touch: tap your ammo, by the Fire button. Mouse: — |
| Use: open the loot box you're next to | G (hold) | □ (X) (hold) | Touch: Open button (hold; shows while you're next to one). Mouse: — |
| Get in the vehicle you're next to, and out again | G (hold) | □ (X) (hold) | Touch: Drive or Hop in, and Get out buttons (hold; Drive and Hop in show while you're next to one). Mouse: — |
| Passenger: take the wheel, once the driver's gone | G (hold) | □ (X) (hold) | Touch: Take over button (hold). Mouse: — |
| Passenger: look around, shoot, reload and swap | As on foot | As on foot | As on foot |
| Drive: steer, go, and brake or back up | WASD or arrows (W or ↑ goes, S or ↓ brakes and then backs up) | Left stick; or R2 (RT) goes and L2 (LT) brakes and then backs up | Left-half thumb joystick |
| Drive: look around (it swings back behind you) | — (mouse) | Right stick | Mouse (locked) or drag |
| Drive, or passenger: honk | Space | ✕ (A) | Honk button (the Jump button, renamed) |
| Hide: turn into the disguise you carry (stand still) | T | D-pad ↓ | Touch: Hide button (shows while you have a disguise). Mouse: — |
| Get a teammate who's down back up (with teams) | Stand beside them for 3 s | Stand beside them for 3 s | Stand beside them for 3 s |
| 1st or 3rd person view | V | △ (Y) | "View" button, bottom left |
| Swap shoulders (3rd person) | X | — | — |
| Easy controls on or off | — | — | "Easy controls" button, bottom left |
| Quality: Auto, Low, Medium, High | — | Share (Create; Back or View on Xbox) | "Quality" button, bottom left |
| Switch to Auto quality (only while "Running slow? Try Auto quality" shows) | Y | Options (Menu on Xbox) | "Use Auto" button, at the top |
| Open or close the dance wheel | B | D-pad ↑ (opens) | 💃 button (shows while you can dance) |
| Pick a dance (wheel open) | 1–4 (Q and E pick 4 and 2) | D-pad ↑ → ↓ ← pick 1 to 4 (L1 and R1 pick 4 and 2) | Tap or click a dance |
| Map vote: move along the maps | ← and →, or Q and E | L1 (LB) and R1 (RB), or d-pad ← and → | — |
| Map vote: vote | Enter or Space for the one picked, or 1–6 for that map | ✕ (A) | Tap or click a map card |
| Watch someone else (knocked out in a solo game) | Space, E, F or Enter | ✕ (A), R1 (RB), d-pad → or R2 (RT) | Jump button, or fire |
| Ghost: float around | WASD or arrows | Left stick | Left-half thumb joystick |
| Ghost: look around | — (mouse) | Right stick | Mouse (locked) or drag |
| Ghost: float up | Space (hold) | ✕ (A) (hold) | Up button (the Jump button, renamed) (hold) |
| Ghost: float down | C or Shift (hold) | ○ (B) (hold) | Down button (hold) |
| Ghost: drop a gift | G or R | □ (X) | 🎁 Gift button |
| Ghost: slime someone | Fly into them | Fly into them | Fly into them |

**Easy controls** (for younger players on a laptop; the button in the bottom-left corner): up
and down move, left and right turn, Enter fires, and aiming helps out more. Double-tap up and
hold it (or hold Shift) to sprint, C slides, holding G opens a loot box or gets
you in or out of a vehicle (up goes, down brakes and backs up, left and right steer, Space honks), and T hides. As a ghost, a tap of Space floats up a little
and holding it floats down. The mouse isn't used, so it never locks.

**Controllers:** while one was the last thing used, aiming gets a little help (as on touch), the
help text shows its buttons, and it rumbles when you're hit, your mallet lands, or you drive into someone or something hard.

## Boo Patrol

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Moving is relative to the
camera, and your beam points where you look. Point roughly at a ghost and the beam locks on. While it holds a
ghost and you aren't looking around, the camera turns by itself to keep the ghost in front, so the keyboard
alone will do. There's no beam while you carry a trap, while you're slimed, or while it cools down after
overheating (about 10 seconds of steady use, longer while a teammate's beam is on the same ghost, or a crossed-beams blast). The Use button says what it will do where you're standing. While a ghost
is inside you (8 seconds, or until a teammate blows it out), walking and looking left and right are flipped, on anything
you play with. Looking up and down isn't. The boss on the third floor needs nothing new: hold your beam on him, and use Use to
slide both traps into place. **A trap with room in it opens by itself** when it stops sliding, so setting one takes two presses: pick up, then slide.
Use leaves it alone while it slides and for 1 second after it opens. After that, Use picks it up and shuts it. A shut trap on the floor, such as one
someone dropped by leaving, opens with Use. Controller pushes add to the
keys and the thumb joystick, capped at full speed.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move (relative to the camera) | WASD or arrows | Left stick (speed follows how far you push), or d-pad (full speed, eight directions) | Left-half thumb joystick (appears where you touch) |
| Look around (your beam points where you look) | — | Right stick (up looks up) | Mouse: click the game to lock the pointer, then move it (Esc lets go; if the browser won’t lock, drag). Touch: drag anywhere outside the joystick, or on the Beam button |
| Beam (hold) | F (hold) | R2 (RT) (hold) | Mouse: left button (hold). Touch: Beam button (hold) |
| Use: pick up a trap, slide it (it opens by itself), bank a ghost, or blow slime off (or a ghost out of) a teammate | E | □ (X) | Use button (it says what it will do) |
| Vote for an upgrade, between floors | 1, 2 or 3, or left and right and then E, Enter or Space | Left stick or d-pad to look, □ (X) or ✕ (A) to vote | Tap or click one |

## Bubble Zap

Test tools only. From `src/client.ts`. Every bubble is a real button.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Pick a bubble | Tab | No controller support yet | — |
| Zap a bubble | Enter or Space on the picked bubble | No controller support yet | Tap or click it |

## Diner Rush

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. You work whatever is on the tile
you face (outlined in your color): the way you last moved, up, down, left or right. The line at
the bottom says what Grab or Use will do there.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | Arrows or WASD | Left stick or d-pad | Drag anywhere (a joystick appears under your finger or pointer) |
| Pick up / put down | Space or J | ✕ (A) or R1 (RB) | Grab button |
| Use: chop, wash, spray (hold) | Enter or K (hold) | □ (X) or R2 (RT) (hold) | Use button (hold) |

## Dogfight Club

Test tools only. From the flight engine's `src/controls.ts` and `src/gamepad.ts` in `packages/dogfight`. You're always flying
forward. Your plane banks by itself as you turn, and levels out when you let go. A roll or a loop happens once for each
press, however long you hold it. Up climbs, and a setting turns that round: it's remembered on the device. On a touch
screen the buttons show once you touch it, and hide if you press a key or use a controller. The guns shoot for as long as you
hold them, until they're too hot, and a shot bends a little toward a plane you're nearly aiming at, a bit more on touch. A rubber duck
launches once for each press, and only when you're locked on: keep a plane in front of you for a second first. The Duck button shows how many you
have, and turns yellow when you're locked on.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Fly | WASD or arrow keys | Left stick | Thumb joystick (appears where you touch, on the left) |
| Shoot (hold) | Space | R2 (RT) | Shoot button |
| Launch a duck, once you’re locked on | F or Enter | R1 (RB) | Duck button |
| Boost (hold) | Shift | ✕ (A) | Boost button |
| Brake, to turn tighter (hold) | C | L2 (LT) | Brake button |
| Roll | Q (left) and E (right) | □ (X) (left) and ○ (B) (right) | Roll button, the way you’re steering |
| Loop | R | △ (Y) | Loop button |
| Turn up and down round | I | Share (View) | “Up climbs” button, top left (tap or click it) |

## Grandma's Purse

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Moves are on screen: up
is away from the camera, in both the view from above and the cutaway, and the camera never turns. Controller
pushes add to the keys and the thumb joystick, capped at full speed. Each press is one hop, shove or trick,
however long it's held. Each item has its own trick, and the Trick button shows its picture. The very old phone's
trick sets it off by itself the way it's facing, and it can still be steered. Near someone else's ringing phone the
Shove and Trick buttons don't work, and inside a smaller purse nothing does until it spits you out.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick (speed follows how far you push), or d-pad (full speed, eight directions) | Left-half thumb joystick (appears where you touch) |
| Hop | Space | ✕ (A) | Hop button |
| Shove (the way you’re facing) | F, or click | R2 (RT) or R1 (RB) | Shove button |
| Do your item’s trick | E | □ (X) | Trick button |

## Haunted Burrito

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Left is always left on the screen, even after the
burrito's turned around or turned over, and up is up the screen for ghosts, however far it's tipped. Hop is always away from whatever you're standing on, even when that's
the ceiling. Spilled out on the floor, you run back with Move, and hop close to the end to get in (the button says Hop in!). Controller pushes add to the keys and the thumb joystick,
capped at full speed. Each press is one hop, trick, nudge or chill, however long it's held, but grabbing lasts as long as you hold it (and your grip does).

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Pick your ingredient (before each round) | A and D, or ← and → | Left stick or d-pad, ← and → | Tap or click one |
| Say you’re ready (before each round) | Space | ✕ (A) | Ready! button |
| Move (a ghost floats in any direction) | WASD or arrows | Left stick (speed follows how far you push) or d-pad | Drag anywhere (a joystick appears where you touch) |
| Hop, climb back in, or hop back in off the floor | Space | ✕ (A) | Hop button |
| Grab the tortilla, and whoever’s right in front of you (hold) | F, or hold the left mouse button | R2 (RT) or R1 (RB) | Grab button |
| Your ingredient’s trick (then it needs several seconds) | E | □ (X) | Trick button (named after the trick, above Hop or beside it) |
| Shake off someone who’s grabbed you | Wiggle left and right | Wiggle left and right | Wiggle the joystick left and right |
| Ghost: nudge | F, or the left mouse button | R2 (RT) or R1 (RB) | Nudge button (the Grab button changes its name) |
| Ghost: chill someone, so their grip tires faster | E | □ (X) | Chill button (the Trick button changes its name) |

## Iceberg Sumo

Test tools only. From `src/controls.ts` and `src/client.ts`.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Slide | WASD or arrows | No controller support yet | Drag anywhere (a joystick appears under your finger or pointer) |
| Charge a shove, then let go to shove | Space or Enter (hold, then let go) | No controller support yet | Shove! button (hold, then let go) |

## Lawn Time Ago

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. On a touch screen the
mower goes by itself; the buttons show once you touch the screen and hide if you press a key or use a
controller, except the 🌿 (clippings) and item buttons, which always show what's in them. Mowing needs no button:
driving over something cuts it. For the 10 seconds before the first race, the buttons that spray and use an item
pick your mower and your dad instead. On a small screen, the final screen has a button to turn between the points and
the history book (tap or click it), which also turns by itself.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Pick your mower (before the first race) | F (the next one) | □ (X) (the next one) | Tap or click one |
| Pick your dad (before the first race) | E (the next one) | ○ (B) (the next one) | Tap or click one |
| Steer | A and D, or ← and → | Left stick, or d-pad ← and → (full lock) | Left-half thumb joystick (appears where you touch), side to side |
| Go | W or ↑ | R2 (RT), by how far it’s squeezed | Automatic on touch |
| Brake, then reverse | S or ↓ | L2 (LT), by how far it’s squeezed | Brake button |
| Drift (hold while steering, and let go for a boost) | Space | ✕ (A) or R1 (RB) | Drift button |
| Spray your clippings behind you | F | □ (X) | Mouse: click anywhere. Touch: 🌿 button, which shows how full the bag is |
| Use your item | E | ○ (B) | Item button, which shows what you have (tap or click it) |

## Neon Aces

Test tools only. From the flight engine's `src/controls.ts` and `src/gamepad.ts` in `packages/dogfight`, the same as
[Dogfight Club](#dogfight-club), whose notes all go for this too. The Missile button shows how many you have, and turns yellow when
you're locked on.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Fly | WASD or arrow keys | Left stick | Thumb joystick (appears where you touch, on the left) |
| Shoot (hold) | Space | R2 (RT) | Shoot button |
| Launch a missile, once you’re locked on | F or Enter | R1 (RB) | Missile button |
| Boost (hold) | Shift | ✕ (A) | Boost button |
| Brake, to turn tighter (hold) | C | L2 (LT) | Brake button |
| Roll | Q (left) and E (right) | □ (X) (left) and ○ (B) (right) | Roll button, the way you’re steering |
| Loop | R | △ (Y) | Loop button |
| Turn up and down round | I | Share (View) | “Up climbs” button, top left (tap or click it) |

## Neon Wreckers

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. On a touch screen the car drives itself; the
buttons show once you touch the screen and hide if you press a key or use a controller. The weapon button always shows what
you're holding, and how many uses are left. There's nothing extra to aim: the laser fires straight ahead, missiles and the magnet
go for the car nearest to straight ahead (it has a green diamond on it), mines and hairspray drop behind you, and the boombox goes
off all round you. Repair kits and turbo refills work as you drive over them.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Steer | A and D, or ← and → | Left stick, or d-pad ← and → (full lock) | ◀ and ▶ buttons |
| Gas | W or ↑ | R2 (RT), by how far it’s squeezed, or ✕ (A) | Automatic on touch |
| Brake, then reverse | S or ↓ | L2 (LT), by how far it’s squeezed, or ○ (B) | Brake button |
| Turbo (hold) | Shift | R1 (RB) | Turbo button |
| Drift (hold while steering) | Space | □ (X) | Drift button |
| Use your weapon (hold to keep firing) | F or Enter | L1 (LB) | Weapon button, which shows what you have |
| Music: normal, low or off | N | Click the right stick (R3) | "Music" button, top left |
| Quality: Auto, Low, Medium, High | — | Share (Create; Back or View on Xbox) | "Quality" button, top left |

## Paper Pilots

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. You're always flying forward, and there's
no throttle: pointing your nose down is how you go faster. Up points your nose up unless you flip it. The easy setting
is on by default on phones and tablets and off elsewhere, and keeps you level when you let go. It, the flip, your fold
and your paper are remembered on the device, and the Easy and Up/down buttons always show in a race and while you're picking. The Crumpled Ball has
no nose: up bounces higher, and down bounces less and rolls faster. For the first 0.8 seconds after the throw, nose-down does
nothing, so holding it for the boost is safe. What you throw goes at the nearest plane ahead by itself,
or the nearest behind if there's nobody ahead, so there's nothing to aim. The Throw button always shows in a race, with what
you're holding in it.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Pick your fold (before each race) | A and D, or ← and → (or 1 to 4) | Left stick, or d-pad ← and → | Tap or click one |
| Pick your paper (before each race, just for looks) | W and S, or ↑ and ↓ | Left stick, or d-pad ↑ and ↓ | Tap or click one |
| Steer | A and D, or ← and → | Left stick, or d-pad ← and → | Thumb joystick (appears where you touch), side to side |
| Nose up to climb, and slow down | W or ↑ | Left stick or d-pad ↑ | Thumb joystick, up |
| Nose down to go faster | S or ↓ | Left stick or d-pad ↓ | Thumb joystick, down |
| Throw your sticky note, rubber band or paper clip | Space | ✕ (A) | Throw button (tap or click it) |
| Boost at the start | Point your nose down when the countdown says 1, and hold it | Point your nose down when the countdown says 1, and hold it | Point your nose down when the countdown says 1, and hold it |
| Easy setting on or off | E | △ (Y) | Easy button (tap or click it) |
| Flip up and down | F | □ (X) | Flip button (tap or click it) |

## Reverse Zoo

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Moves are on screen: up
is away from the glass, and the camera never turns. The d-pad strikes poses here instead of moving. Controller
pushes add to the keys and the thumb joystick, capped at full speed. Sitting, dancing, waving and lying down last
until you move or shove, and striking one stops you even with the stick still held: let go or turn it to set off again.
Jumping lasts while it's held, and you can walk while you do it. The number pad's 1 to 5 work too.
At the trough at feeding time, Grab eats for as long as it's held (its button says "Eat (hold)"), and you stay put until you
let go. The gorilla's keys have no button: walk into them to pick them up, and to the door to use them. Nor do partners, on a
sign for two: strike the pose close to someone else who's doing it. The controls are the same in the living room and the office.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick (speed follows how far you push) | Left-half thumb joystick (appears where you touch) |
| Grab or put down | E | □ (X) | Grab button |
| Eat at feeding time (beside the trough) | E (hold) | □ (X) (hold) | Grab button (hold) |
| Shove (the way you’re facing) | F, or click | R2 (RT) or R1 (RB) | Shove button |
| Sit | 1 | D-pad left | Sit picture button |
| Jump (hold) | 2 | ✕ (A) | Jump picture button |
| Dance | 3 | D-pad right | Dance picture button |
| Wave | 4 | D-pad up | Wave picture button |
| Lie down | 5 | D-pad down | Lie down picture button |

## Shadow Tag

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Moves are on screen: up
is away from the camera, which never turns. Controller pushes add to the keys and the thumb joystick,
capped at full speed. A stomp comes down right where you're standing, and each press is one stomp,
however long it's held. Power-ups have no button: walk into one and it works at once.
The controls are the same in all three places. While a cloud hides every shadow you can still stomp, but
there's nothing to land on.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick (speed follows how far you push), or d-pad (full speed, eight directions) | Left-half thumb joystick (appears where you touch) |
| Stomp (where you’re standing) | Space, or click | ✕ (A) or R2 (RT) | Stomp button |

## Snack Bombers

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. You're always gliding forward, so
letting go of everything just flies straight on. Holding flap and dive together goes up. While you're soaked by the
water gun, flapping does nothing for 2 seconds. While you're tangled in a kite string, nothing does anything for 1 second. While you're sitting in a nest, turning turns you on the spot. On a touch screen the
Flap and Dive buttons show once you touch the screen and hide if you press a key or use a controller. The Drop
button always shows, with what you're carrying in it. For the 10 seconds before the first round, the button that
drops picks your hat instead.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Pick your hat (before the first round) | F (the next one) | □ (X) (the next one) | Tap or click one |
| Turn | A and D, or ← and → | Left stick, or d-pad ← and → | Left-half thumb joystick (appears where you touch), side to side |
| Speed up, or slow down for a tighter turn | W and S, or ↑ and ↓ | Left stick, or d-pad ↑ and ↓ | Thumb joystick, up and down |
| Flap up (hold to keep climbing) | Space | ✕ (A) | Flap button |
| Dive (hold) | Shift or E | R2 (RT) | Dive button |
| Steal a snack | By itself, when you fly low through one | By itself, when you fly low through one | By itself, when you fly low through one |
| Drop your snack on somebody (a ring shows where it will land) | F | □ (X) | Drop button, which shows what you have (tap or click it) |
| Rob a nest | By itself, when you fly into someone else’s with nothing in your beak. Space takes off | By itself, when you fly into someone else’s with nothing in your beak. ✕ (A) takes off | By itself, when you fly into someone else’s with nothing in your beak. Flap takes off |

## Statue Sneak

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Laid out like
Bonk City Hide & Seek (the two use copies of the same `controls.ts` and `gamepad.ts`). Moving
is relative to the camera, and letting go stops you dead, so freezing is easy. The guard's
flashlight points where the guard looks. Controller pushes add to the keys and the thumb
joystick, capped at full speed. F, a click, R2 or R1 does what your role does: a statue shoves,
and the guard switches the flashlight off and on. A click is a mouse press that doesn't drag. You can
pick your statue while the next round is announced and on the scores between rounds.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move (relative to the camera) | WASD or arrows | Left stick (speed follows how far you push), or d-pad (full speed, eight directions) | Left-half thumb joystick (appears where you touch) |
| Look around (the guard’s flashlight points where you look) | — | Right stick (up looks up) | Mouse: drag. Touch: drag anywhere outside the joystick |
| Grab or drop the treasure (statues) | E | □ (X) | Grab button |
| Shove the nearest statue (statues) | F, or click | R2 (RT) or R1 (RB) | Shove button |
| Flashlight off or on (the guard) | F, or click | R2 (RT) or R1 (RB) | Light button |
| Pick your statue (between rounds) | Q (the next one) | △ (Y) (the next one) | Tap one in the row at the bottom |

## Tiny Kaiju

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Moves are on screen: up
is away from the camera, which never moves. Controller pushes add to the keys and the thumb joystick, capped at
full speed. Each press is one hop, smash or power, however long it's held. While Dad's looking, using any of them gets
you caught. Before the first round, the same left and right that move you pick your monster instead, one for each push. It's all the same
in each of the three towns. Getting out from under the cat's paw is only walking, and nothing needs pressing at the end, with the toy boxes and awards.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick (speed follows how far you push), or d-pad (full speed, eight directions) | Left-half thumb joystick (appears where you touch) |
| Hop | Space | ✕ (A) | Hop button |
| Smash (the way you’re facing) | F, or click | R2 (RT) or R1 (RB) | Smash button |
| Use your monster’s power (the way you’re facing) | E | □ (X) | Power button |
| Pick your monster (before the first round) | A and D, or left and right arrows | Left stick or d-pad, left and right | Tap or click one |

## Turd Toss

Test tools only. From `src/controls.ts` and `src/client.ts`. The white dots on the ground show
which way you throw.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Walk forward and back | W and S, or ↑ and ↓ | No controller support yet | Drag anywhere (a joystick appears under your finger or pointer), up and down |
| Turn | A and D, or ← and → | No controller support yet | The same joystick, side to side |
| Throw | Space | No controller support yet | 💩 Toss! button |

## Yesterday's Ghost

Test tools only. From `src/controls.ts`, `src/gamepad.ts` and `src/client.ts`. Moves are on screen: up
is away from the camera, which never turns. Controller pushes add to the keys and the thumb joystick,
capped at full speed. A dash goes the way you're moving, or the way you face when you're standing still, and
each press is one dash, however long it's held. The use button works whatever you're next to, and a label over
the thing says what it'll do. Picking up treasure, scoring it and holding down a floor plate have no button: walk over
a piece, walk to your own door, or stand on the plate. It's all the same in each of the four mansions, and nothing
needs pressing in the rewind or the replay at the end.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick (speed follows how far you push), or d-pad (full speed, eight directions) | Left-half thumb joystick (appears where you touch) |
| Dash (the way you’re moving) | Space, or click | ✕ (A) or R2 (RT) | Dash button |
| Use what you’re next to (a lever, rope, bookcase or light switch) | E | □ (X) | Use button |

## Input Test 2D

Test tools only. From `src/input.ts`, `src/pad.ts` and `src/client.ts`. Every device works at
once. The touch buttons show on touch screens, or on anything once a finger is used.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick or d-pad | Left-half thumb stick (appears where it lands) |
| Aim | — | Right stick | Mouse: point. Touch: right-half thumb stick |
| Fire | Space | R2 (RT) or R1 (RB) | Mouse: left click. Touch: push the right stick past the red ring |
| Scope | Shift (hold) | L2 (LT) or L1 (LB) | Mouse: right click (hold). Touch: 🔭 (toggles) |
| Swap weapon | Q, or 1 / 2 to pick | □ (X) | Mouse: wheel. Touch: 🔁 |
| Get in or out of the car | E or F | △ (Y) | 🚗 |
| Car: steer | A and D, or ← and → (eases in) | Left stick or d-pad | Left thumb, side to side |
| Car: gas | W or ↑ | R2 (RT) by how far, or ✕ (A) | Left thumb up |
| Car: brake, then reverse | S or ↓ | L2 (LT) by how far | Left thumb down |
| Car: handbrake | Space | ○ (B) | 🛑 (hold) |

## Input Test 3D

Test tools only. From `src/input.ts`, `src/pad.ts` and `src/client.ts`. Every device works at
once. The touch buttons show on touch screens, or on anything once a finger is used.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Move | WASD or arrows | Left stick or d-pad | Left-half thumb stick (appears where it lands) |
| Look | — | Right stick | Mouse: click to lock it to the game, then move it (Esc lets go; until then, drag). Touch: drag on the right half, or on 🔥 |
| Fire | — | R2 (RT) or R1 (RB) | Mouse: left click. Touch: 🔥 (hold) |
| Scope | — | L2 (LT) or L1 (LB) | Mouse: right click (hold). Touch: 🔭 (toggles) |
| Jump | Space | ✕ (A) | ⤒ (hold to keep jumping) |
| Sprint | Shift (hold) | L3 (click left stick): on until you click again or stop heading forward | — |
| Swap weapon | Q, or 1 / 2 to pick | □ (X) | Mouse: wheel. Touch: 🔁 |
| Get in or out of the car | E or F | △ (Y) | 🚗 |
| 1st or 3rd person | V | Share (Back or View on Xbox) | 👁 |
| Car: steer | A and D, or ← and → (eases in) | Left stick or d-pad | Left thumb, side to side |
| Car: gas | W or ↑ | R2 (RT) by how far, or ✕ (A) | Left thumb up |
| Car: brake, then reverse | S or ↓ | L2 (LT) by how far | Left thumb down |
| Car: handbrake | Space | ○ (B) | 🛑 (hold) |
| Car: look round | — | Right stick | Mouse, or drag on the right half |

## Voice chat

On prod and beta (unless the server has `VOICE=0`). Voice works in the lobby and keeps playing during games. From
`apps/web/src/VoiceControls.tsx`, `GameStage.tsx` and `voice.ts`.

| Action | Keyboard | Controller | Touch / mouse |
|---|---|---|---|
| Turn voice chat on or off for the lobby (host) | — | — | "🎙️ Voice chat: on/off" at the top of the lobby |
| Turn your mic on or off | M (not while typing in a text box), in the lobby and in every game | — | Lobby: "🎙️ Mic off / Mic on" at the top. Games: 🎙️ in the top bar, above the game |
| Push-to-talk on or off (saved on the device) | — | — | "Push-to-talk" checkbox under the lobby code, while voice is on |
| Talk, in push-to-talk mode (hold) | T (hold; not while typing in a text box), in the lobby and in every game but Bonk Royale, Bonk Royale X and Bonk Royale Z | — | Lobby: "🗣️ Hold to talk" beside the mic button. Games: 🗣️ in the top bar, beside 🎙️ |
| Try voice again with a player it couldn't connect to | — | — | Lobby: "Try again" in the message under the lobby code. Games: "⚠️ name" in the top bar |
| Mute a player just for you | — | — | Lobby: 🔇 by their name. Games: tap their name in the top bar's talking list (games that show talkers by their own names, like Bubble Zap, leave muting to the lobby) |
| Mute a player for everyone, or allow their mic again (host) | — | — | "Mute for all" / "Allow mic" by their name in the lobby |

- Voice is off for a new lobby until the host turns it on. Then everyone hears the others, and
  each player's mic stays off until they turn it on, including after a reconnect or reload.
- At most 8 are in a call. A player after that sees "Voice is full (8 players)" and joins by
  themselves when a spot opens.
- In games the voice controls are in the top bar with the sound and Leave buttons, above the
  game, so they never cover a game's own buttons on desktop or touch. The mic button turns red
  and reads "🎙️ Mic on" while your mic is live (just the red 🎙️ on a phone). They only show
  when the host has voice on.
- **M in games:** no game puts anything on M, so M is the mic in every game. A game whose
  `controls` list M would get no mic key (the mic button still works); a test in
  `apps/web/test/gameVoice.test.ts` flags it so it's noted here.
- **Push-to-talk** is off at first (open mic). With it on, the mic button turns the mic on or
  off as before ("🎙️ Mic ready" when it's on), but the mic only sends while you hold T or the
  talk button, and only then does it turn red and read "Mic on". Holding the talk control with
  the mic off turns it on first (asking the browser the first time). Letting go of T counts even
  in a text box, and switching windows lets go too.
- **T in games:** T is push-to-talk in every game but Bonk Royale, Bonk Royale X and Bonk Royale Z, where it
  turns you into your disguise. A game whose `controls` list T gets no talk key (the 🗣️ talk button in the
  top bar still works); a test in `apps/web/test/gameVoice.test.ts` flags any other so it's noted here.
- There's no controller button for voice, and no controller push-to-talk, but the lobby's buttons can be pressed with ✕ (A)
  like any other.
