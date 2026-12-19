# Input Test 3D

The test ground in 3D: look round in first or third person, shoot targets with a machine gun and a
sniper rifle, jump up a stack of crates, hop in a car, and see every key, mouse movement, touch and
controller button you press.

Not really a game. It's a sandbox for trying out keyboards, mice, touch screens and game
controllers from a 3D point of view, and for feeling out looking, shooting, jumping and driving
before they go into real 3D games. It's the 3D partner of Input Test 2D (`games/input-test`), on
the same field. 1 player, no bots, no sound. In the game browser it's tagged Sandbox
(`src/manifest.ts`).

It's **only on the beta site**: the manifest sets `testOnly: true`, so the game browser hides it
and the server won't start it unless the server has test tools on (`TEST_TOOLS=1`, see
"Test options on beta" in the README). Locally, run `TEST_TOOLS=1 pnpm dev` to see it.

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A round

There are no phases and no winner. You start on foot in a walled field, in first person, and play
until the host presses **End game**.

The field (80 by 50 m, with 1.2 m walls) is the same as Input Test 2D's:

- a sandy **firing range** along the north side with 6 targets, and 4 more dotted about the field
- a tarmac pad with a **car** and a slalom of orange **cones** to knock about
- a **staircase of crates** (1, 2 and 3 high) to jump up, and 3 lone crates

## Rules

- **Looking:** you can turn all the way round and look up or down to 83°. You walk the way you
  face; strafing and walking backwards are the same speed.
- **Sprinting** is 1.6 times as fast, only while heading forward and never while scoped. The view
  widens a little.
- **Jumping** goes about 1.45 m up, enough to get onto a crate (1 m a layer). You can't jump
  again until you land. You walk off edges and fall. The walls are too tall to jump.
- **Machine gun:** fires 12 bullets a second while the trigger is held. Bullets fly at 90 m/s for
  40 m and wander a little (less while scoped). Each does 1 damage.
- **Sniper rifle:** one shot, then 1.2 s to reload. It hits instantly, out to 120 m, for 6 damage.
  Hip shots wander; scoped shots go dead straight.
- **Scoping** zooms in (a little for the machine gun, a lot for the sniper) and slows you to 45%
  speed. The sniper's scope always looks from your eyes, with a black scope ring and a red dot
  that dims while it reloads.
- Swapping weapons takes 0.25 s before you can fire; the new gun dips in from below.
- **Shots** stop at targets, crates, the car, the ground and the walls (shots over the top of a
  wall fly on out).
- **Targets** are round boards on posts that always turn to face you. They have 12 health and a
  health bar, flash when hit, pop at 0 and come back after 3 s. Their posts block walking and
  driving.
- **The car** drives exactly as in Input Test 2D: walk within 3.2 m and press the car button to
  get in, again to get out on the driver's (left) side. You can't shoot from the car. It speeds up
  to 26 m/s (about 94 km/h), brakes, then reverses, steers harder the faster it goes, and the
  handbrake makes it slide. It bounces off walls, targets and crates and sends cones flying.
- The top left shows your weapon or speed and the view, and counts shots, hits, targets popped and
  jumps. The crosshair turns red when a shot lands.

## Views

Press the view button to switch between first and third person, on foot and in the car.

- **First person:** from your eyes, with your gun at the bottom right. It bobs as you walk and
  kicks back when you fire.
- **Third person:** over your right shoulder, 4.2 m back. It pulls in if a crate or wall is in the
  way. Shots leave your gun but aim at whatever is under the crosshair, so it stays true.
- **In the car:** first person is the driver's seat; third person is a chase camera that swings
  round behind the car. Looking round in the car swings the camera, and it eases back 1.2 s after
  you stop.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

Every device works at once, and the hint line under the counts changes to whichever you used last.

| | Keyboard and mouse | Game controller | Touch |
|---|---|---|---|
| Move | WASD or arrows | Left stick or d-pad | Left thumb (a stick appears where it lands) |
| Look | Mouse (click to lock it to the game; Esc lets go) | Right stick | Drag on the right half, or on 🔥 |
| Fire | Left click | RT or RB | 🔥 (hold) |
| Scope | Right click (hold) | LT or LB | 🔭 (toggles) |
| Jump | Space | A (Cross) | ⤒ (hold to keep jumping) |
| Sprint | Shift (hold) | Click the left stick (until you click it again or stop heading forward) | — |
| Swap weapon | Q, wheel, or 1 / 2 to pick | X (Square) | 🔁 |
| Get in or out | E or F | Y (Triangle) | 🚗 |
| First or third person | V | Back (View, Share) | 👁 |
| Steer | A/D or ←/→ (eases in over about 0.17 s) | Left stick | Left thumb, side to side |
| Gas | W or ↑ | RT (by how far) or A | Left thumb up |
| Brake, then reverse | S or ↓ | LT (by how far) | Left thumb down |
| Handbrake | Space | B (Circle) | 🛑 (hold) |
| Look round from the car | Mouse | Right stick | Drag on the right half |

- **Mouse:** the first click locks the pointer to the game, asking the browser for raw,
  unaccelerated movement where it offers it. Until then, dragging with a button held still looks.
  A note at the bottom says to click while the mouse isn't locked. With it locked, press Esc
  before clicking the inputs panel or End game.
- **Right stick:** small pushes turn slowly for fine aim (the push is squared). Every way of
  looking slows to match the zoom while scoped.
- The touch buttons show on touch screens, or on anything once a finger is used.
- Controllers rumble on shots, pops, bumps and landings if they can; phones buzz on sniper shots,
  pops and bumps.

## The inputs panel

Top right, folding away with its header. It refreshes about 15 times a second and shows:

- the device used last
- every key held, by the name the browser gives it
- the mouse buttons (L, M, R), whether it's locked (and raw), where it is if not, how far it moved
  since the panel last refreshed, and wheel turns
- every finger on the screen, also drawn over the view as a numbered ring
- each controller: its name, whether it uses the standard layout, every axis as a bar and a
  number, and every button (half-pressed triggers show how far)
- where you are and how high, which way you face, how far up or down you look, the car's speed,
  and the view

Browsers only offer controllers to secure pages (https or localhost); elsewhere the panel says so.
A controller doesn't show up until you press one of its buttons.

## Tuning

| Setting | Value | File |
|---|---|---|
| Field | 80 × 50 m, walls 1.2 m | `src/world.ts` `FIELD` |
| Walking | 6 m/s, ×1.6 sprinting, ×0.45 scoped; eyes 1.6 m up | `src/world.ts` `PLAYER` |
| Jumping | 8 m/s up, gravity 22 m/s², steps up 0.3 m ledges | `src/world.ts` `PLAYER` |
| Looking up or down | up to 1.45 rad (83°) | `src/world.ts` `PITCH_LIMIT` |
| Machine gun | 12 shots/s, 90 m/s, 40 m, spread ±0.035 rad (±0.012 scoped), 1 damage | `src/world.ts` `MG` |
| Sniper | 1.2 s reload, 120 m, hip spread ±0.05 rad, 6 damage | `src/world.ts` `SNIPER` |
| Swap time | 0.25 s | `src/world.ts` `SWAP_TIME` |
| Targets | 0.8 m board 1.5 m up, post blocks 0.5 m, 12 health, back after 3 s | `src/world.ts` `TARGET` |
| Crates | 1.4 m wide, 1 m a layer | `src/world.ts` `CRATE` |
| Car | top 26 m/s, accel 16, brake 30, reverse 9 up to 8 m/s, turn 2.6 rad/s at full lock from 6 m/s, grip 9 (1.2 on the handbrake), keeps 40% speed off walls | `src/world.ts` `CAR` |
| Camera | 75° tall view (90° on tall screens), ×0.6 scoped MG, ×0.2 scoped sniper, ×1.08 sprinting; third person 4.2 m back, 0.9 m right, 0.45 m up; chase 7 m back, 2.8 m up | `src/client.ts` `VIEW` |
| Mouse and touch looking | 0.0025 and 0.006 rad per pixel | `src/input.ts` `LOOK` |
| Right stick looking | 3.2 rad/s across, 2.2 rad/s up and down at full push, squared | `src/pad.ts` `STICK_LOOK` |
| Stick deadzone | 0.18 (round, not per axis); triggers ignore the first 0.1 | `src/pad.ts` |
| Touch stick | 60 px | `src/input.ts` `STICK_RADIUS` |
| Keyboard steering | 6 per second to full lock | `src/input.ts` `KEY_STEER_RATE` |

## How it's built

- **It all runs in the browser.** `src/server.ts` only holds the round open; `view()` is empty and
  actions are ignored. That way what you feel is the input, not the network.
- `src/world.ts` is the simulation: one `step(dt, intent)` per animation frame, with frames capped
  at 50 ms. The ground is x by y with z up (three.js has y up, so the client swaps them). Shots are
  rays: `cast()` finds the first target (a ball), crate or car (boxes), the ground or a wall. The
  car's driving is the same code as Input Test 2D's. Fire rates carry leftover time forward, so
  they're right at any frame rate.
- `src/input.ts` turns every device into one `Intent` per frame, with looking as an angle to turn
  this frame, and keeps what each device is doing for the panel. `src/pad.ts` reads controllers
  by the standard layout, as plain numbers so it can be tested; it started as a copy of Input Test
  2D's, since games don't import each other.
- `src/client.ts` draws with three.js: the ground is a canvas texture painted like the 2D field,
  with shadows from one sun (off on Chromebooks and 2-core machines). It places the camera for the
  view, tells the world where the camera is in third person (`aimFrom`), and fills the HUD and
  inputs panel. A 2D canvas over the view draws the touch stick and fingers; the crosshair and
  sniper scope are CSS.
- Tests: `test/world.test.ts` (moving, looking, jumping and crates, both weapons, third-person
  aim, the car) and `test/pad.test.ts`.

## Known issues

- With only one player allowed, the host can't start it while friends are in the lobby.
- With the mouse locked, there's no pointer to click the inputs panel or End game; press Esc
  first.
- Clicking to lock the mouse also fires a shot.
- A second finger on the left half doesn't make a second stick; it only shows in the panel.
- Cones and the car stay on the ground; nothing but you jumps.
