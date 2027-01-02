# The dogfight engine

The flight engine that Dogfight Club and Neon Aces share. Everything the two do the same is here: flying,
guns, missiles, health, takedowns, the round, bots, the server's loop, online play, the camera, the controls and what's on the screen. The plan is
issue #622.

**Only those two games may import it,** and they never import each other. The engine knows nothing about
either one. The rules and numbers are the same in both, so neither is easier.

Built so far: flying round (stage 1, #623), guns, takedowns and a whole game (stage 2, #624), seeking
missiles (stage 3, #625), and bots (stage 4, #626). Both games are on it (Neon Aces since stage 7, #629). Sounds come in a later stage.

## What a game brings

Two things, and nothing else:

| What | Where it's described | What it is |
|---|---|---|
| **Its world** | `World` in `src/world.ts` | How wide and high it is, how high the ground is anywhere, the obstacles, and where planes start. Plain numbers, as the server reads it too. |
| **Its look** | `Look` in `src/look.ts` | Colors for the words and boxes on the screen, a class (`skin`) if it has a stylesheet of its own for them, what its missiles are called, and a `create` that puts the world in the scene and draws the planes, shots, missiles and events the engine reports. |

It also sets `bots: true` in its manifest, so that the lobby's bots play. Nothing else about them is the game's.

Then its two halves are one line each:

```ts
export const game = createServer(manifest, world); // server.ts, from '@lobster/dogfight/server'
export const game = createClient(world, look);     // client.ts, from '@lobster/dogfight/client'
```

- **Obstacles** are all one shape: everything within `r` of a line from `a` to `b`. That's a post, a beam, the
  leg of an arch, or a ball if both ends are the same. Draw them as big as they are.
- **Hills** should be gentler than about 58°, so planes skim over them instead of into them.
- **Planes** have their nose toward +z and their right wing toward -x, and are about 5 to 6 across. Each comes
  with a ready matrix (`at`), tricks and all. A look never changes how big a target is or how well it flies.
- **Somebody who's out** is still in `planes`, with `plane.out` over 0, where what's left of them is floating down. Draw a parachute, or
  pieces, instead of a plane. `plane.safe` is over 0 while nothing can hurt them.
- **Shots** come with where each is, which way it's going and how long it's been flying. They're all the same size to the engine, however they're drawn.
- **Missiles** come the same way, with `lost` once they've been shaken off. They hit within 4 units of a plane's middle. Draw them about that big, easy to
  tell from a shot, and small right by the camera, as they fly through it on the way to you.
- **Events:** `shot`, `hit` (with where), `launch`, `pop` (a missile's end, with where and whether it hit), `down`, `back` (in a new plane), and `skim`, when a plane touches the ground or an obstacle.

## Flying (`src/flight.ts`)

Point where you want to go, and the plane does the rest. Every number is in `src/tuning.ts`.

| What | Numbers |
|---|---|
| Speed (units a second) | 42 by itself, 72 boosting, 27 braking, and never under 16 |
| Turning | 1.3 radians a second (75°). Braking turns 1.5 times as fast, and boosting 0.75 |
| Climbing and diving | Up to 60°. Let go and it levels out, in under a second from the steepest |
| Banking | It leans up to 63° in a full turn by itself, and it's only for show |
| Boost | A full meter lasts 3.5 s and refills in 9 s. It needs 20 of 100 to start |
| Roll | 0.7 s right round, 13 units to the side, then 0.5 s before another trick |
| Loop | 1.7 s, about 25 units high, with a third of the steering, then 0.8 s before another trick |

- **It never stalls or spins,** and braking wins if you boost too.
- **A loop** ends about where it began, so somebody 25 units behind you ends up in front.
- **The ground and obstacles:** you're pushed out, turned along what you hit and slowed while you touch it.
  Head on, you go round the way you're steering. Each new hit adds to `bumps`, with how fast it was in
  `hit`, for the small bit of damage. Hitting something in a loop ends the loop.
- **The edge:** in the last 120 units before `radius` the plane turns itself back, more strongly the further
  out it is. You can steer freely again once you're heading in. **The ceiling:** in the last 45 units you can
  climb less and less steeply. Loops can go a little over it.
- **Planes fly through each other.** The plan doesn't have them crash.
- **Directions:** `yaw` 0 faces +z, and goes up as you turn left.

## Guns (`src/guns.ts`)

| What | Numbers |
|---|---|
| Shots | 8 a second, 220 units a second however fast you're going, straight for 200 units. The ground and obstacles stop them |
| A hit | Within 3 units of a plane's middle, for 8 of its 100 health |
| Heat | Full after 28 shots, 3.5 s of holding. Then it's too hot to shoot for about 3 s, until it's down to 30%. It cools by 25% a second once you haven't shot for 0.3 s |
| Help with aiming | A shot bends up to 0.05 radians (2.9°), or 0.08 (4.6°) on touch, toward where it'll meet a plane, and only if that's enough to hit it |

- **The mark:** a ring where you should aim to hit the plane nearest to straight ahead, if it's in reach and doesn't turn. It fills in once a shot would hit.
  The cross is where your guns point.
- **How long it takes:** the tests have pretend players chase somebody weaving 50 to 100 units ahead, 60 times each. The middle times, counting only time
  spent shooting:

| How well they aim | To take somebody down |
|---|---|
| Every shot hits | 1.5 s (13 hits) |
| Good: about 1.7° off, 0.1 s late | 2.3 s |
| Fair: about 4.6° off, 0.15 s late | 4.6 s, or 3.1 s with the help touch gets |
| Poor: about 9° off, 0.25 s late | 12.7 s |

## Missiles (`src/missiles.ts`)

| What | Numbers |
|---|---|
| Carried | 2, and one comes back every 12 s, one at a time |
| Locking on | 1 s of somebody within 0.35 radians (20°) of straight ahead, 170 units and sight. 0.4 s without them loses it |
| Speed | 10 more than the plane it leaves, and at least 55, picking up to 95 in about a second |
| Turning | 0.95 radians a second. A plane turns at 1.3, 1.95 braking and 0.98 boosting |
| A hit | Within 4 units of the plane's middle, for 50 of its 100 health. Not in its first 0.35 s |
| Giving up | After 5 s |

- **The lock** is on whoever's nearest to straight ahead. Somebody else has to be less than half as far from the middle to take it over. Each
  launch needs a lock of its own, and a press with no lock does nothing but say so. Nobody can lock on with no missiles left, so nobody's warned for nothing.
- **Getting away.** Any of these makes it lose you. It then flies straight on for 0.8 s, can't hurt anybody, and pops:
  - **A roll** that starts when it's within 0.75 s of you. The screen says "Roll!" just then. Too early does nothing.
  - **A hard turn** that begins when it's within 2 s, kept up for 0.6 s. Hard is steering all the way, braking or not, but not boosting. Going round
    and round already doesn't count.
  - **Something solid** between you and it: an obstacle or a hill. It pops on whatever it flies into.
  - **Getting more than 1.2 radians (69°) to the side of it,** as a loop or a turn close by sometimes does.
- **Who it's after** is the only one it can hit. It loses somebody who's taken down or leaves. It goes on if its launcher's taken down, and is gone if they leave.
- **How often it hits,** in the tests, launched 150 times from 60 to 150 units away on all sides:

| What they do | Hit |
|---|---|
| Nothing | 99% |
| Weave gently | 99% |
| Roll, 0.25 s or 0.5 s after the screen says to | 0% |
| Roll as it's launched | 97% |
| Roll over and over | 33% |
| Brake and turn hard from 2 s away, 0.25 s late | 5% |
| The same from 0.7 s away | 99% |
| Go round and round, braking | 81% |

- **Guns or missiles:** the tests play whole games between pretend players (`test/players.ts`), who chase, shoot, launch and sometimes roll. Guns get most of the
  takedowns: 103 to 15 with six good players, 32 to 6 with six fair ones, and 20 to 12 with eight of all kinds, over 4 games each.
  The pretend players turn hard nearly all the time, so only one missile in 6 to 10 hits. Real players may do better.

## Bots (`src/bot.ts`)

They fill up the game from the lobby, and play by the same rules as everybody. There's nothing to pick. Each has its own skill, spread out evenly from clumsy
to sharp, and a few bots on their own are all nearer the middle (`spreadSkills`). Their numbers are `BOT` in `src/tuning.ts`.

**What they do,** most pressing first:

| What | How |
|---|---|
| **Keep off the edge** | They head for the middle as soon as they're where planes get turned back |
| **Get away from missiles** | They mean to roll (35% of the time for the clumsiest, 65% for the sharpest) or turn hard (20% to 30%), and otherwise miss it. Some rolls come too soon or too late |
| **Shake off somebody behind them** | After 0.6 to 1.6 s of it they loop, brake and turn hard, weave or dash off. If they're chasing somebody themselves, they may risk it |
| **Break off when hurt** | Under 20 to 45 health they fly away from everybody for 5 to 9 s, or until they're back to 70 |
| **Chase somebody** | They aim ahead of them, boost when they're over 95 units behind and brake under 40. They shoot in bursts under 150 units, and launch 0.5 to 2.5 s after locking on, twice that for their last missile, and never at somebody with one after them already |
| **Wander** | With nobody to chase, they head for the middle |

- **Who they chase** is whoever's nearest and most in front, but less so if somebody's after them already, if they've just chased them, if they have few takedowns, or if they're at the edge.
  They leave anybody with 2 others closer behind them. Once somebody's shot down, whoever was chasing them leaves them be for 12 to 20 s, unless they have more takedowns than it does.
- **They give up** after 9 to 18 s, or 4 to 6 s without having them in front. If they've been going round in one place for 7 to 10 s, they fly off for a few seconds first.
- **Round things:** they look 1.7 s ahead along the way they're about to fly, and pick the nearest way to the side or over that's clear. Wedged in between two things, they turn
  hard and climb until they're out.
- **Fair:** they read the same states that browsers get, and hold the same stick and buttons. Their shots go through the same checks, with the help that the keyboard gets. They know only what's on a player's screen: planes up to 420 units away,
  which way planes on the radar are heading, and the warnings. They see others 0.2 to 0.4 s late, move the stick at a thumb's speed, and aim up to 6° off for the sharpest, and 19° for the clumsiest.

**How they do,** in 20 games round Dogfight Club's islands:

| | |
|---|---|
| Takedowns a game, 8 bots | 25 (15 to 33), a third of them by missile. The clumsiest gets 2 and the sharpest 4.5 |
| Their shots that hit, and missiles | 30%, and 39% |
| How long a chase lasts | 4.8 s in the middle, and nine in ten are under 12 s |
| The longest with more than 3 after one plane | 3.4 s |
| The longest that one stayed within 60 units of a place | 12 s |
| The server's time | 7 bots take about 0.06 ms of each 50 ms tick, 0.1%. So does everything else in the match |

**Against people,** one of the tests' pretend players and 7 bots, 20 games each:

| Who | Takedowns | For each bot | Shot down | Where they came |
|---|---|---|---|---|
| Good | 7.3 | 3.2 | 3.6 times | Won 18 of 20 |
| Fair | 3.5 | 3.1 | 3.0 times | Won 3, and about 3rd |
| Poor | 1.0 | 2.8 | 1.6 times | About 6th |
| Only flies about, and never dodges | 0 | 3.8 | 5.0 times | Last. Bots spend half as long chasing them as each other: 81 s a game, and 159 s |

## Health, takedowns and coming back (`src/match.ts`)

- **Health:** 100. It comes back by 6 a second once nobody's hit you for 6 s. Running into something at over 15 units a second takes 0.3 for each unit
  over that, 10 at most, and never your last 1.
- **The takedown** goes to whoever hurt the plane last, within 8 s. Somebody who's left the game doesn't get it.
- **Out for 3 s:** what's left floats down at 5 units a second while the camera goes slowly round it (`drift` in `src/flight.ts`).
- **Coming back:** the starting ring has 16 places. You get the closest that's at least 220 units from everyone, or else the one furthest from anybody, with full
  health, a full boost meter, cool guns and 2 missiles.
- **Safe for 2 s,** or until you shoot or launch. Shots go right through, and nobody can lock on to you.

## A round (`src/match.ts`)

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | 3, 2, 1. Everyone flies straight in toward the middle, from a ring, and can't steer yet |
| `play` | 4 minutes | The fight |
| `done` | 8 s | Who won and everyone's place, while the planes fly on by themselves, then back to the lobby |

Most takedowns wins, and everyone tied for first shares it, even at 0. Leaving takes your score, your shots and your missiles with you.

## Online play

- **The server decides everything.** It moves everyone every 50 ms with `Pace`, and sends every state,
  stamped with when it was due. A state is about 300 bytes a plane and 140 a missile,
  and `news` says what happened in that tick: shots, hits, launches, pops and takedowns, each in one state only.
- **You send** steering, climbing and the buttons held, at most every 50 ms, with a number that the server sends
  back so the browser knows how old its answers are (`src/shared.ts`).
- **Your own plane** (`src/self.ts`) flies straight away in the browser, by the same rules. Each answer from the server
  is flown on from there with everything you've done since, and a fifth of the difference is blended in at a time. If
  only one of the two is well into a trick, or they're over 12 units apart, it takes the server's word, and the
  drawing glides over.
- **Your shots** leave at once in the browser, which sends where each began, which way it went, and the server's time for what was on your screen
  (`SentShot`). The server flies it against where everyone was at that time, so what you see hit is what hits (`carry` in `src/match.ts`). It looks back up to
  600 ms. The cost is that somebody on a slow connection can hit you just after you've turned away.
- **The server checks them:** no more shots than the guns can do, with up to 6 spare for a hiccup in the connection, and only from within 15 units and 0.8 radians
  of where it has the plane. Anything else goes from the plane's own nose instead.
- **Everyone else's shots** are drawn in the past with their planes (`src/tracers.ts`), and the server says when they hit.
- **Missiles are the server's,** locks and all: browsers only ask to launch. Where each is drawn is in `src/tracks.ts`. Your own plane is drawn a little ahead of what
  the server's told you, so a missile after you is flown on to the same moment, and it's as close as it looks: a roll that looks in time is in time. Yours leave from your plane and slip
  back over 1.5 s to the moment everyone else is drawn at. Anybody else's are drawn in the past with the planes.
- **A trick's button, or launch, counts for 0.25 s** after each press (`Presses` in `src/controls.ts`), so a press is never lost between
  messages and your browser and the server always agree that it happened.
- **Everyone else** is drawn about 100 ms in the past, gliding between states by their stamps, and through
  tricks (`src/playback.ts`). On a bumpy connection that grows, up to 350 ms.
- **How close it is:** the tests play 12 s of weaving, boosting, rolls and loops at up to 200 ms each way. Your plane stays within 4
  units of the server's, or 6 with a delay that keeps changing. In 20 s of chasing and shooting at the same delays, the hits on your screen and the server's
  differ by no more than 8% of the shots, or 1.

## The camera (`src/camera.ts`)

Behind the plane and a little above, looking ahead of it. It leans an eighth as far as the plane does, and never
rolls over. In a loop it waits behind where the loop began, a bit further back, and looks up at you going round. It
stays out of the ground and obstacles.

## The screen and controls

- **Controls** are in `src/controls.ts` and `src/gamepad.ts`, the same in both games, and listed in
  [`docs/CONTROLS.md`](../../docs/CONTROLS.md). The setting that turns up and down round is saved on the device as `dogfight-flip`, for both games.
- **On the screen** (`src/client.ts`, `src/finder.ts`, `src/style.css`): the time left, everyone's scores, who took down whom, your health, and the gun heat and boost meters and the missiles you have left (on the Shoot,
  Boost and launch buttons instead on touch), the cross and the mark, names over the planes in view up to 420 units away, with their health once they've lost some, an arrow and a name at the edge for each one that isn't (only the arrow on a phone),
  the radar, and everyone's names and colors with a 🗣️ by whoever's talking.
- **Locking on:** four corners close in on them, and turn into a thick yellow diamond that says "Locked!".
- **Warnings** are in a box over the cross: who's locking on to you and when they have, then which side a missile's on and how many seconds off it is, then "Roll!" with the buttons, and "You got away!".
  A double arrow round the middle of the screen points to each missile after you, or a diamond goes round it if it's in view, and they grow as it gets close. They're diamonds on the radar too.
  Whoever's locking on has a target by their name. It all goes by shape and words as well as color, and none of it flashes.
- **While you're out** it says who got you and how long until you're back. At the end it lists everyone's place.
- **Being hit** turns the edges of the screen red, which comes and goes over a second or so, so it never flashes. The cross turns red while you're hitting somebody.
- **The radar** reaches 320 units, with ahead at the top. Arrowheads show which way each plane is heading, with a small mark above or
  below the ones 18 or more higher or lower than you. Ones further off are smaller, on the rim.
- **On the beta site** the line under the frame counter shows draws, triangles and the game's own milliseconds a frame.

## Tests

`pnpm test` in this folder runs the engine's. `pnpm test --changed` from the root also runs the tests of every game that uses the
engine when it changes, so both games are always tested. `test/bots.ts` plays whole games with bots and measures them. It's exported as
`@lobster/dogfight/test/bots`, so that each game can test them in its own world. The worlds in `test/help.ts` are made up, so nothing here depends on a game.
