# Input Test 2D

A test ground: run around with a machine gun and a sniper rifle, hop in a car, and see every key,
click, touch and controller button you press.

Not really a game. It's a sandbox for trying out keyboards, mice, touch screens and game
controllers, and for feeling out shooting and driving controls before they go into real games.
1 player, no bots, no sound. In the game browser it's tagged Sandbox (`src/manifest.ts`).

It's **only on the beta site**: the manifest sets `testOnly: true`, so the game browser hides it
and the server won't start it unless the server has test tools on (`TEST_TOOLS=1`, see
"Test options on beta" in the README). Locally, run `TEST_TOOLS=1 pnpm dev` to see it.

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A round

There are no phases and no winner. You start on foot in a walled field and play until the host
presses **End game**.

The field (80 by 50 m) has:

- a sandy **firing range** along the top with 6 targets, and 4 more dotted about the field
- a tarmac pad with a **car** and a slalom of orange **cones** to knock about

## Rules

- **Machine gun:** fires 12 bullets a second while the trigger is held. Bullets fly at 70 m/s for
  32 m and wander a little (less while scoped). Each does 1 damage.
- **Sniper rifle:** one shot, then 1.2 s to reload. It hits instantly, out to 90 m, for 6 damage.
  Hip shots wander; scoped shots go dead straight and show a red laser sight.
- **Scoping** pulls the camera back (further for the sniper) and slows you to 45% speed.
- Swapping weapons takes 0.25 s before you can fire.
- **Targets** have 12 health and a health bar. They flash when hit and pop at 0, then come back
  after 3 s. Targets block walking and driving.
- **The car:** walk within 3.2 m and press the car button to get in; press it again to get out on
  the driver's (left) side. You can't shoot from the car. It speeds up to 26 m/s (about 94 km/h),
  brakes, then reverses. It steers harder the faster it goes, up to full lock at 6 m/s, and
  backwards when reversing. The handbrake cuts grip, so it slides and drifts. It bounces off walls
  and targets and sends cones flying. Left empty, it rolls to a stop.
- The top left shows your weapon or speed, and counts shots, hits and targets popped.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

Every device works at once, and the hint line under the counts changes to whichever you used last.

| | Keyboard and mouse | Game controller | Touch |
|---|---|---|---|
| Move | WASD or arrows | Left stick or d-pad | Left thumb (a stick appears where it lands) |
| Aim | Mouse | Right stick | Right thumb (a stick appears where it lands) |
| Fire | Left click or Space | RT or RB | Push the right stick past the red ring |
| Scope | Right click or Shift (hold) | LT or LB | 🔭 (toggles) |
| Swap weapon | Q, wheel, or 1 / 2 to pick | X (Square) | 🔁 |
| Get in or out | E or F | Y (Triangle) | 🚗 |
| Steer | A/D or ←/→ (eases in over about 0.17 s) | Left stick | Left thumb, side to side |
| Gas | W or ↑ | RT (by how far) or A | Left thumb up |
| Brake, then reverse | S or ↓ | LT (by how far) | Left thumb down |
| Handbrake | Space | B (Circle) | 🛑 (hold) |

- Without a mouse or right stick, you face the way you move.
- The touch buttons show on touch screens, or on anything once a finger is used.
- Controllers rumble on shots, pops and bumps if they can; phones buzz on sniper shots, pops and
  bumps.

## The inputs panel

Top right, folding away with its header. It refreshes about 15 times a second and shows:

- the device used last
- every key held, by the name the browser gives it
- the mouse buttons (L, M, R), where the pointer is, and wheel turns
- every finger on the screen, also drawn on the canvas as a numbered ring
- each controller: its name, whether it uses the standard layout, every axis as a bar and a
  number, and every button (half-pressed triggers show how far)
- where you are, which way you face, and the car's speed

Browsers only offer controllers to secure pages (https or localhost); elsewhere the panel says so.
A controller doesn't show up until you press one of its buttons.

## Tuning

| Setting | Value | File |
|---|---|---|
| Field | 80 × 50 m | `src/world.ts` `FIELD` |
| Running speed | 7 m/s, 45% while scoped | `src/world.ts` `PLAYER` |
| Machine gun | 12 shots/s, 70 m/s, 32 m, spread ±0.06 rad (±0.025 scoped), 1 damage | `src/world.ts` `MG` |
| Sniper | 1.2 s reload, 90 m, hip spread ±0.08 rad, 6 damage | `src/world.ts` `SNIPER` |
| Swap time | 0.25 s | `src/world.ts` `SWAP_TIME` |
| Targets | 0.9 m radius, 12 health, back after 3 s | `src/world.ts` `TARGET` |
| Car | top 26 m/s, accel 16, brake 30, reverse 9 up to 8 m/s, turn 2.6 rad/s at full lock from 6 m/s, grip 9 (1.2 on the handbrake), keeps 40% speed off walls | `src/world.ts` `CAR` |
| Camera width | 30 m on foot, 40 scoped MG, 64 scoped sniper, 38 m + 0.6 per m/s in the car | `src/client.ts` `VIEW` |
| Stick deadzone | 0.18 (round, not per axis); triggers ignore the first 0.1 | `src/pad.ts` |
| Touch stick | 60 px; fire past 55% | `src/input.ts` |
| Keyboard steering | 6 per second to full lock | `src/input.ts` `KEY_STEER_RATE` |

## How it's built

- Its name is "Input Test 2D", to tell it from Input Test 3D (`games/input-test-3d`), which is
  the same field seen in first or third person. The id and folder stay `input-test`, so existing
  links and lobbies still find it.

- **It all runs in the browser.** `src/server.ts` only holds the round open; `view()` is empty and
  actions are ignored. That way what you feel is the input, not the network.
- `src/world.ts` is the simulation: one `step(dt, intent)` per animation frame, with frames capped
  at 50 ms. Fire rates carry leftover time forward, so they're right at any frame rate.
- `src/input.ts` turns every device into one `Intent` per frame and keeps what each is doing for
  the panel. `src/pad.ts` reads controllers by the standard layout, as plain numbers so it can be
  tested.
- `src/client.ts` draws on a 2D canvas, with the camera following you and easing its zoom, and
  fills the HUD and inputs panel.
- Tests: `test/world.test.ts` (walking, both weapons, targets, the car) and `test/pad.test.ts`.

## Known issues

- With only one player allowed, the host can't start it while friends are in the lobby.
- A second finger on the same half of the screen doesn't make a second stick; it only shows in
  the panel.
