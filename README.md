# Laser Lobster Games

Multiplayer browser games to play with friends in private lobbies.

## Run it

Needs Node 26 or newer and [pnpm](https://pnpm.io). The servers, the Docker image and CI run the exact Node version in `.nvmrc`.

```
pnpm install
pnpm dev          # then open http://localhost:5173
```

Each browser tab is a separate player, so you can test with several tabs. To
play from phones and tablets on your home Wi-Fi, run `pnpm dev:lan` and open the
"Network" address it prints.

| Command | What it does |
|---|---|
| `pnpm test` | Lobby and game rules tests (see "Tests" below) |
| `pnpm typecheck` | Type checks everything |
| `pnpm build` | Builds the website into `apps/web/dist` |
| `pnpm lag` | Fakes a bad connection, for playing with lag on purpose (see below) |

### Tests

`pnpm test` counts every test first, which takes a few seconds, then runs them side by side. Each
finished test's line says how far along the whole run is:

```
[ 812 of 3200] ✔ bonk-golf: the ball stops at the wall (12 ms)
[ 813 of 3200] ✖ paper-pilots: landing on the floor gets you printed (31 ms)
```

- **Failures** are marked with ✖ as they happen and listed again in full at the end, with the
  totals and how long it took. Skipped and to-do tests are marked with a dash.
- **One package:** run `pnpm test` in its folder, or `pnpm test --filter @lobster/bonk-golf` from
  the root. `--filter` works as it does in `pnpm -r` and can be repeated.
- **What you changed:** `pnpm test --changed` tests the packages changed since `origin/main`,
  committed or not, and the ones that use them. A change to the root setup tests everything, except a new site version
  or a game added to the lockfile.
- **The count is of tests, not time.** Bonk Royale's take far longer than most.
- **If the count is off,** the run says so at the end, with the files it was wrong about, and
  doesn't fail for it. The counter loads each test file with a stand-in for `node:test` that counts
  `test()` calls and runs none of them, so it can't see tests added while another test runs (`t.test()`).

Tests are in each package's `test/*.test.ts` and use `node:test`.

### Playing with lag on purpose

`pnpm lag` sits between browsers and a game server and holds messages up both ways, so you can feel
what a bad connection does to a game and judge a fix for it. Leave `pnpm dev` running, and in
another terminal:

```
pnpm lag          # then open http://localhost:5180, or the Wi-Fi address it prints
pnpm lag bumpy    # start on another profile
pnpm lag --to https://beta.laserlobster.com    # play what's on beta, without pnpm dev
```

Anyone who opens the address it prints gets the lag; anyone on the server's usual address doesn't,
so the two can play in one lobby side by side. Phones and tablets on your Wi-Fi can open it even with
plain `pnpm dev`, and so can anyone else on that Wi-Fi while it runs. It refuses to point at prod.

| Key | Profile | Delay each way | Varies by | Stalls | What it's like |
|---|---|---|---|---|---|
| 1 | `good` | 10 ms | 5 ms | none | Good home internet |
| 2 | `lag` (the default) | 75 ms (150 ms there and back) | 5 ms | none | Steady, but far away |
| 3 | `bumpy` | 40 ms | 60 ms | 0.3 s, about every 5 s | Weak Wi-Fi |
| 4 | `bad` | 100 ms | 100 ms | 0.8 s, about every 8 s | A phone with hardly any signal |

- **Press a key** in the terminal to switch profile while you play. Nobody is disconnected, so you
  can compare before and after. Q stops it.
- **Delay and varies by:** each message takes the delay plus a random extra of up to "varies by", so
  `bumpy` is 40 to 100 ms each way.
- **Stalls:** nothing arrives, either way, and then everything held up arrives together. Each
  browser stalls at its own times.
- **Late, never lost or out of order.** The games use WebSockets, which resend lost data, so that's
  how a bad network really looks to them.
- **Your own numbers,** in milliseconds, go over the profile's: `--delay`, `--vary`, `--stall` (how
  long) and `--every` (how often), such as `pnpm lag bumpy --delay 80`. They get key 5. `--port`
  opens another port.
- **Only the game's own connection is slowed** (`/ws`: the lobby and the games). Pages load at full
  speed, and voice chat goes straight between browsers, so it isn't slowed either.

The profiles are one table in `tools/lag/src/profiles.ts`. It's only a tool: nothing from it goes
into the site or the server.

## What's where

| Folder | What it is |
|---|---|
| `apps/web` | The website: home page, lobby page with the game browser, and the frame games run in |
| `apps/server` | The lobby server: lobbies, codes, players, and running games |
| `packages/game-sdk` | The contract every game follows |
| `packages/protocol` | Messages between the website and the server |
| `packages/dogfight` | The flight engine that Dogfight Club and Neon Aces share. Its [README](packages/dogfight/README.md) says how it works |
| `games/*` | One folder per game, each with a `DESIGN.md` describing it |
| `tools/test-runner` | What `pnpm test` runs |
| `tools/harness-log` | Logs each harness build for [the dashboard](docs/HARNESS.md#the-dashboard) |
| `tools/session-times` | Says where a harness build's time went |
| `tools/lag` | What `pnpm lag` runs: a pretend bad connection |
| `docs/HARNESS.md` | How issues become pull requests: Claude Code works issues labeled `harness:ready` |
| `docs/HARNESS-SEQUENCE.md` | The same as a sequence diagram, from label to beta to prod |
| `docs/CONTROLS.md` | Every game's keyboard, controller and touch controls, side by side |

## Who makes the games

Every game here is dreamed up by a kid and built by Claude, and the site says so:

- **The home page** has a sticky-note banner under the title ("Every game here was dreamed up by
  a kid…", shorter on phones and short screens) linking to the About page. The lobby says
  "Games by …" on the right of the game browser's heading's line (under it, still on the right,
  where both don't fit). Both, and the home page's footer, link to the About page. The home page fits one screen with no scrolling, from a 360 x 640 phone (upright or
  sideways) to a big monitor: the rules in "The home page on smaller screens" in
  `apps/web/src/style.css` size it by the window's height as well as its width.
- **The About page** is at `/about` (a path, since `#` is for lobby codes; the server serves the
  app for it). It tells the story, shows every game players can see with the date it was added,
  and has a **Coming Soon** shelf of ideas not built yet.
- **Coming Soon** comes from the repo's open `ticket:new-game` issues written by the repo owner
  only (`author_association` `OWNER`), so a stranger's text never shows. The server asks GitHub's
  public API, keeps the answer for an hour and serves it at `/coming-soon`; browsers never call
  GitHub. Ideas for games already built are left out, and so are the stages of a game (any
  sub-issue, by GitHub's `parent_issue_url`). Each is cut to the first sentence of its
  "The idea" section (what the new-game template makes) or "Idea" section (what planning issues
  use), or of the whole issue without either, as plain text, about 140 characters. If GitHub
  can't be reached the shelf is left out (and the server tries again after 5 minutes). It's built in
  `apps/server/src/comingSoon.ts`; `COMING_SOON_REPO` picks another repo.
- **The designer's name** is a nickname, never a real name, set once in `DESIGNER` in
  `apps/web/src/designer.ts`. No age, school, location or photos of the kid anywhere.
- **The kid-made look:** on the site's own pages (home, lobby, game browser, About; games keep
  their own look) headings, the banner and buttons' labels are in Patrick Hand (SIL Open Font
  License, bundled with `@fontsource/patrick-hand`, not loaded from Google), drawn 12% bigger
  because it runs small. Body text stays in Nunito. Small marker doodles (`Doodle.tsx`: stars, a
  squiggle, a lobster, a lightning bolt) sit beside headings and, on wide screens, round the
  page edges. They're `aria-hidden`, take no taps, and the banner's wiggle stops for
  `prefers-reduced-motion`.

## Playing with a game controller

A controller (PlayStation, Xbox, or a Switch Pro controller in Chrome) drives the site's own pages
as well as the games that support one, so someone on a couch can get from the lobby into a game
and back without a mouse. Browsers only offer controllers on https or localhost; on a plain-http
LAN address the pages just don't see them.

Which buttons do what in each game is in `docs/CONTROLS.md`.

| Button | On the home page, lobby and game browser |
|---|---|
| D-pad or left stick | Moves focus to the nearest thing that way, like a TV app. Held, it repeats after 0.4 s, then every 0.12 s. The stick needs a firm push (deadzone 0.5). |
| ✕ / A | Presses the focused thing: a button, a color, a game tile (opens its details). On a text box it focuses it, for an on-screen keyboard. |
| ○ / B | Back: closes the game details panel or the remove-player question, else dismisses a toast, else on the About page goes back. It never leaves a lobby. |
| L1 / R1 | Jumps to the previous or next shelf row of the game browser. |
| Start / Options | In the lobby, the host plays the focused game, or the one whose details are open. |

- The first push on a page with nothing focused focuses the main action: "Make a new lobby" (or
  "Join" if a code is typed), the first game tile, or "Play" (else "Back") in a game's details.
- In a text box, up and down move out of it, and left and right move the caret. Typing stays
  keyboard or touch; the nickname is remembered, so after the first time "Make a new lobby" is one
  press. In a pick list (the beta's test options), left and right step through the choices.
- Once the controller is used, `<html>` gets the `using-pad` class and focus gets a big ring.
  The mouse, touch or keyboard takes it away again.
- While a game is on, the game owns the controller and the pages read nothing. When the lobby
  comes back, buttons still held are ignored until they're let go.
- How it's built: `apps/web/src/pad.ts` reads buttons and the stick, `padNav.ts` picks where focus
  goes, and `padPages.ts` does it to the page. It polls only while the page shows, a controller is
  plugged in and no game is on.
- Known issue: the lobby code can't be typed with the controller alone (no letter picker yet).
  An invite link fills it in.

## Voice chat

Friends in a lobby can talk, on prod and beta alike (the Railway variable `VOICE=0` switches it
off; see "Server settings"). The host turns it on with
"🎙️ Voice chat: on/off" (off for a new lobby, and turning it off ends everyone's voice). Then
everyone hears the others, and each player turns on their own mic with the mic button or M; no
mic is ever on by default, even after a reconnect or reload. A player can switch on
**push-to-talk** in the lobby (saved on the device): then their mic only sends while they hold T
or "🗣️ Hold to talk" (in the lobby and in a game's top bar), and the "Mic on" light only shows
then. While anyone else is talking, game sounds duck to 60% of their volume (`setDucked` in
`apps/web/src/audio.ts`) and come back smoothly after. The first time voice comes on, the lobby
shows a tip once ("Playing in the same room? Use headphones, or only one person turns on voice.").
The first time a player turns on their mic, the lobby shows a privacy note once ("Voice isn't
recorded. It goes straight between players' browsers, or through Cloudflare's relay, and others in
the call can see your network address."); both are remembered on the device (`localStorage`). Anyone can mute a player just for
themselves (🔇 by their name), and the host can mute a player for everyone ("Mute for all"), which
keeps their mic off until the host allows it. A 🎧 by a name means they can hear, 🎙️ that their
mic is on, and 🗣️ that they're talking; "🎙️ Your mic is on" shows while yours is live. Voice keeps
playing during games. Keys and buttons are in `docs/CONTROLS.md`.

- **In games:** the top bar (above the game, so it never covers a game's own buttons) gets a 🎙️
  mic button, which turns red and glows, reading "🎙️ Mic on", while your mic is live (on a phone
  just the red 🎙️), and in push-to-talk mode a 🗣️ hold-to-talk button beside it. M and T work
  there too, unless the game puts something on them (only Bonk Royale, Bonk Royale X and Bonk Royale Z do, with T; a test checks the manifests'
  `controls`). Who's talking shows by name: a game can show it by its own
  name tags or scoreboard with `ctx.voice.onSpeaking` (`packages/game-sdk`; Bubble Zap does), and
  for any game that doesn't, the top bar lists who's talking ("🗣️ Sam"). Tapping a name there
  mutes them just for you (🔇), and tapping again unmutes. The bar stays one line, so the game's
  size never changes as people talk. With voice off, games look just as before.
  Code: `GameStage.tsx`, `gameVoice.ts` (tested in `apps/web/test/gameVoice.test.ts`) and
  `VoiceControls.tsx`.

- **At most 8 in a call** (`MAX_VOICE` in `packages/protocol`), since the full mesh gets heavy
  past that. A player who turns voice on while 8 are in waits, sees "Voice is full (8 players).
  You'll join when a spot opens." (and the in-game mic button says so too), and joins by
  themselves when someone leaves the call, first come first (the lobby's `voice.waiting`). A
  lobby holds 8 players today, so the cap only matters if lobbies get bigger.
- **How it works:** WebRTC, browser to browser, as a full mesh (up to 7 connections each). Audio
  never goes through our server, and nothing is recorded or stored. The lobby's WebSocket only
  relays the setup messages (offer, answer, ICE candidates: `voiceSignal` in `packages/protocol`),
  and only between players in the same lobby who both have voice on. Browsers find each other
  with the STUN server `stun:stun.cloudflare.com:3478`, and when a firewall blocks a direct path
  (a Windows PC on a "Public" network, a school laptop, a phone carrier), audio goes through
  Cloudflare's TURN relay instead. If even that fails, the lobby explains that some networks
  block the connections voice needs, with a "Try again" button, the player's voice light shows
  ⚠️, and a game's top bar shows "⚠️ Sam" (tap to try again); everything else keeps working. A
  connection that worked and then drops is set up again once by itself (the player who made the
  first offer makes a new one) before it's reported.
- **The TURN relay (Cloudflare):** set two Railway variables in each environment, from a
  Cloudflare Realtime TURN key: `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`. Prod and beta each have
  their own key; it's never in the repo or an issue. After setting them, deploy. The server uses them to
  ask Cloudflare for short-lived (12-hour) TURN logins, and sends them only over the lobby
  connection (`voiceIce`), only to a player turning voice on in a lobby whose host has it on, and
  before any setup message. Each player's logins are fetched at most once a minute (in between
  they get the same ones again), and a player still in voice gets new ones after 11 hours,
  applied without dropping any connection. Without the variables, or when Cloudflare fails or
  takes over 5 seconds, players get STUN only and the server logs one short line, such as
  `TURN credentials failed: 503`. The token never reaches a browser, a log or `/version`, which
  says `"turn": true` when the key is set. Code: `apps/server/src/turn.ts`; tests:
  `apps/server/test/turn.test.ts`.
- **Checking the relay:** in the browser console type `localStorage.voiceRelay = '1'`, then turn
  voice off and on (or reload): that browser then connects through the relay only
  (`iceTransportPolicy: 'relay'`), so hearing each other proves TURN works. Undo it with
  `localStorage.removeItem('voiceRelay')`.
- **The mic** is asked for with echo cancellation, noise suppression and auto gain on. If the
  browser says no, the lobby says "Your browser said no to the mic. You can still listen." and
  doesn't ask again until the page reloads. Mics need an https page (or localhost).
- **The off switch:** with the Railway variable `VOICE=0`, there's no voice at all: the lobby's
  `voice` is `null` (so the browser shows no voice controls), the server ignores every voice
  message, and `/version` says `"voice": false`. Unset or anything else, voice is on.
- **Where:** `apps/web/src/voice.ts` (connections, mic, talking lights), `VoiceControls.tsx` (the
  buttons and lights), and the `Voice chat` part of `apps/server/src/lobby.ts`. Tests are in
  `apps/server/test/voice.test.ts`.

## Add a game

1. Copy `games/bubble-zap`, then change the name in `package.json` (and set its
   `version` to `1.0.0`) and the details in `manifest.ts`. Those details fill the game's card in the game
   browser: `tags` puts it on shelves (reuse tags other games have), `colors`
   paints its card, `about` goes in its details panel, and `added` (today's date)
   gives it a New badge and a place on the New shelf.
2. Put the rules in `server.ts`. The server holds the real state, and `view()`
   decides what each player may see.
3. Draw the state in `client.ts`, and `send()` what the player tries to do.
4. To support bots, set `bots: true` in the manifest and have `server.ts` play
   for anyone with `isBot`.
   If everyone wins or loses together, set `coop: true` and finish with everybody in `winnerIds`
   (or nobody): the lobby then says the crew won together, not that they tied.
   `finish` can say more, and a game that leaves these out needs nothing else: `team` says
   whether this round was played as a team, for a game with modes of both kinds (left out, it's
   `coop`), and `stars`, such as `{ got: 3, outOf: 5, playerIds }`, makes the lobby say how many
   stars the players in its `playerIds` got instead of who won. Only the players in `winnerIds` get
   a 👑 win, so a round can earn stars without earning a win. Kitty Catwalk uses both.
5. To make noise, set `sound: true` in the manifest and connect sounds to
   `audio().output`. `@lobster/game-sdk/synth` can make simple ones for you. The
   mute button then works by itself.
6. Add the package to the `dependencies` of `apps/web` and `apps/server`, and
   list the game in both `src/games.ts` files. Then run `pnpm install`.
7. If the game has a loop that ticks, run it with `Pace` from
   `@lobster/game-sdk/pace` rather than `ctx.every` alone, which runs slow. See
   Bonk City or Laser Dodge.
8. Write a `DESIGN.md` in the game's folder: the rules, controls, bots, tuning
   numbers, and how it's built. Update it whenever the game changes.
9. Add the game's controls to `docs/CONTROLS.md`.
10. Fill in `controls` in `manifest.ts`, one entry per thing you can do, with the
    same wording as `docs/CONTROLS.md`. The game's details panel shows them, a tab each for
    the controller, keyboard and touch.
11. If the game shows players' names, such as on name tags or a scoreboard, put a 🗣️ by
    whoever's talking in voice chat with `voice.onSpeaking` (see Bubble Zap). Without it, the top
    bar lists who's talking instead. Leave M and T free if you can: they're the mic and push-to-talk keys.

**Game options.** A game can let the host pick settings before it starts, such as Basketball's
team size, by listing `options` in its manifest (`packages/game-sdk`). They're the same shape as
test options (below) but shown on every site: the host gets a drop-down for each in the game's
details panel, and everyone else sees the choices read-only. The first choice is the default. A
choice can say how many players it holds (`players`, such as 4 for "2v2"): then the default is the
first choice with room for everyone in the lobby, Play is off with a hint like "6 people: pick
3v3 or 4v4" while the pick is too small, and the lobby's bots only fill up to it. It can also
say the fewest it works with (`minPlayers`, such as 3 for Kitty Catwalk's Style Contest, where
players vote): the panel shows "(3+ players)" by it, and Play is off with "Style Contest needs 3
players" until enough are here. Bots count toward that if the game takes them. The server
checks the picks against the manifest, like test options, and the game reads every option's pick
(defaults included) from `ctx.options`.

**Who the host is.** `ctx.hostId` is the player who started the round. They aren't always first in
`ctx.players`: the host changes when the old one leaves or loses their connection for a while.

Games import only from `@lobster/game-sdk`, never from the lobby or each other. There's one exception:
Dogfight Club and Neon Aces also import the flight engine they share, `@lobster/dogfight`
(`packages/dogfight`). No other game may, and those two never import each other.
`apps/web/test/sharing.test.ts` checks it.

## Keeping it safe for kids

- No accounts, emails, text chat, or public list of lobbies. A code is the only way in.
- Voice chat is off until the host turns it on, at most 8 are in a call, and every mic is off until its player
  turns it on. Nothing is recorded, and audio never goes through our server.
- Wrong codes are rate limited, and hosts can lock a lobby or remove a player.
- Rude nicknames are refused, by the home page and again by the server (`'rude-name'`), with
  "Let's pick a different nickname. Keep it friendly!" They're never changed or starred out.
  `nameProblem` in `packages/protocol` checks them with the `obscenity` library, which sees
  through look-alike letters, accents, repeated letters and spaced-out letters. This site's
  own allowed and blocked words are in `packages/protocol/src/nameFilter.ts`.
- Lobbies live in the server's memory and vanish when empty. Restarting the server
  closes every lobby.

## Server settings

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `8787` | |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` when hosted |
| `ALLOWED_ORIGINS` | same site only | e.g. `https://laserlobster.com` |
| `TRUST_PROXY` | off | `1` only behind a proxy that sets `X-Forwarded-For` |
| `TEST_TOOLS` | off | `1` only on beta: hosts see games' 🧪 test options, such as forcing events |
| `VOICE` | on | `0` switches voice chat off: no voice controls, voice messages refused, `/version` says `"voice": false` |
| `TURN_KEY_ID` | unset | The Cloudflare TURN key's ID, for voice chat's relay (prod and beta each have their own). Unset means STUN only |
| `TURN_KEY_API_TOKEN` | unset | That key's API token. A secret: never put it in code, logs or the browser |
| `COMING_SOON_REPO` | `jeremywall/laser-lobster-games` | The GitHub repo whose owner's open `ticket:new-game` issues fill the About page's Coming Soon |

## Versions

The platform's version is in the root `package.json`, and each game's is in its own
`package.json`. A bug fix raises the last number and a feature the middle one; see
"Versions" in `CLAUDE.md`.

The home and lobby pages end with a quiet line like `v1.2.0 · build 305f23b · beta`: the
platform version, the git commit it was built from, and the environment. A local build says
`dev` instead of a build. Any environment other than prod also gets a badge, such as **BETA**.
A game's version is in its details panel and beside its name while playing. The server's
`/version` returns all of it as JSON:

```json
{ "version": "1.2.0", "build": "305f23b", "builtAt": "2026-12-16T03:52:00.000Z",
  "environment": "beta", "games": { "bubble-zap": "1.0.0" }, "testTools": false, "turn": false }
```

### After a deploy

A page opened before a deploy notices it's out of date, so it doesn't keep running old code
against the new server. The server sends its build in every `welcome` (connecting or reconnecting
to a lobby), and the page fetches `/version` when it comes back to the front (unlocking a phone,
switching back to the tab), at most every 5 minutes. If the build differs from the page's own,
and neither is `dev`:

- **On the home page or the About page** (not in a lobby) it reloads quietly, unless a toast
  is showing; then it shows the banner instead.
- **In a lobby** a banner at the top says "✨ A new version is ready. [Reload]". The lobby seat is
  saved in `sessionStorage`, so the player comes straight back to the same lobby.
- **During a game** nothing interrupts; the banner shows when the game ends.

A quiet reload that still gets the old build (a cache) waits at least a minute before another
(the last reload's time is in `sessionStorage`), and keeps the banner instead. `index.html` and
everything outside `/assets` is served with `Cache-Control: no-cache`; Vite's hashed files in
`/assets` are cached for good. The checks are in `apps/web/src/update.ts` and `fresh.ts`.

## Deploy

The `Dockerfile` builds the website and runs the server, which serves the site, `/ws`,
`/health`, `/version` and `/coming-soon` from one address. It is set up for Railway (deploys from the
Dockerfile).

There are two Railway environments:

| Site | Railway environment | Deploys from |
|---|---|---|
| beta.laserlobster.com | `beta` | `main` |
| play.laserlobster.com | `prod` | `release` |

Every merge to `main` goes to beta. A "Release to prod" pull request from `main` into `release`
is always open and lists what's waiting; merge it once beta looks good, and prod updates. Each
release gets a tag and a GitHub Release. See "Releasing" in `docs/HARNESS.md`.

Railway passes `RAILWAY_GIT_COMMIT_SHA` and `RAILWAY_ENVIRONMENT_NAME` to the build because the
Dockerfile declares them as `ARG`s. The build bakes them into the website and writes them to
`apps/web/dist/build.json`, which the server reads for `/version`.

Try it locally:

```sh
docker build -t laser-lobster-games .
docker run --rm -p 8787:8787 laser-lobster-games   # then open http://localhost:8787
```

On Railway, set these variables (it assigns `PORT` itself, and the server uses it):

| Variable | Value |
|---|---|
| `HOST` | `0.0.0.0` (the image already sets it) |
| `ALLOWED_ORIGINS` | the site's https address, e.g. `https://laserlobster.com` |
| `TRUST_PROXY` | `1` (Railway's proxy sets `X-Forwarded-For`) |
| `TURN_KEY_ID`, `TURN_KEY_API_TOKEN` | a Cloudflare TURN key, for voice chat's relay; prod and beta each have their own (see "Voice chat") |
| `VOICE` | leave unset; `0` switches voice chat off (see "Voice chat") |

### Test options on beta

Games can offer **test options**, such as Bonk Royale's forced map, UFOs and sasquatch, so you
can try a rare event without waiting for it. They're off unless the server has `TEST_TOOLS=1`.
Set it in Railway's **beta** environment only (Variables, then redeploy), never in prod. With
it on, the host sees a 🧪 Test options panel in a game's details panel, and `/version` says
`"testTools": true`. With it off, the panel is hidden and the server ignores any test options a
browser sends. Local `pnpm dev` has it off too; run `TEST_TOOLS=1 pnpm dev` to try them.

With test tools on, every game also shows a small **frames-per-second counter** in the top bar
while playing: frames per second over the last half second and the slowest frame in the last
second, updated twice a second. It's for seeing how games run on Chromebooks, phones and
controllers without dev tools. The 📊 button beside it, or F3, hides and shows it, and the device
remembers. It sits in the top bar, above the game, so it never covers a game's HUD, minimap or
touch controls. It shows when the lobby's `testTools` is on (the same switch as test options), so
it never shows on prod and does show in a local `TEST_TOOLS=1 pnpm dev`. A game can add a line
under it with `ctx.stats('…')`, as Bonk Royale does with its quality level. The counting is in
`apps/web/src/fps.ts`.

A game adds its own by listing `testOptions` in its manifest (the first choice of each is the
default and must mean normal play) and reading the host's picks from `ctx.testOptions`. An
option with `needs`, such as an event that only happens on one map, stays hidden until the
earlier option it needs is picked, and the server drops it otherwise.

A whole game can be beta-only too: set `testOnly: true` in its manifest, as Input Test 2D and
Input Test 3D (sandboxes for trying keyboards, mice, touch and controllers) do. With test tools off, the game
browser hides it and the server won't start it.

Run **exactly one instance**: lobbies live in the server's memory, so a second instance
would have its own separate lobbies. Restarting or redeploying closes every lobby.
