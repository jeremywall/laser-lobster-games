# Bubble Zap

Zap bubbles before your friends do. Gold ones are worth 3!

The simplest game in the arcade, and the example to copy when starting a new one.
1 to 8 players, with bots.
In the game browser it's tagged Party and Quick (`src/manifest.ts`).

**Archived:** it's only on the beta site. The manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

## A round

| Phase | How long | What happens |
|---|---|---|
| `ready` | 3 s | "Claws ready… 3, 2, 1" with a tick each second. |
| `zapping` | 30 s | Bubbles are on the board. Zap as many as you can. The clock ticks through the last 5 seconds. |
| `done` | 5 s | The winner is shown, then everyone goes back to the lobby. |

There is one round per game.

## Rules

- The board starts with one bubble per player, plus 3.
- Zap a bubble and it's yours: a normal bubble scores 1 and a gold one scores 3.
- Each zapped bubble is replaced at once, so the board never runs out.
- New bubbles go where there's most room: the server tries 8 random spots and keeps the one
  furthest from the others.
- 12% of bubbles are gold.
- If two players zap the same bubble, the first to reach the server gets it. The other click
  does nothing.
- Most points wins, and ties share the win. If nobody zapped anything, nobody wins.
- A player who leaves loses their score and drops out of the results.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Mouse or touch:** press a bubble. It zaps on pointer-down, not on release, so it feels quick.
- **Keyboard:** Tab to a bubble and press Enter or Space. Each bubble is a real button.

## Voice chat (beta)

When the host has voice chat on, a 🗣️ pops up on the top-left corner of a player's score chip
while they talk (gently pulsing, and still with `prefers-reduced-motion`). It's a badge over the corner, so
the chips never move. The game gets who's talking from `ctx.voice.onSpeaking`, the game SDK's
way to show it by name, so the top bar doesn't list talkers during this game. The mic button
and M are in the top bar as in every game; Bubble Zap doesn't use M. With voice off nothing
changes.

## Bots

Each bot zaps a random bubble every 0.9 to 2 seconds. That's beatable, but it keeps the
pressure on.

## Sounds

| Cue | When |
|---|---|
| `tick`, `go` | The countdown, the start, and the last 5 seconds. |
| `pop`, `gold` | You zapped a bubble or a gold bubble. Pitches vary so they don't get boring. |
| `friendPop`, `friendGold` | Someone else did. Quieter. |
| `win`, `finish` | The end: a fanfare if you won, a shorter tune if not. |

`cues.ts` works out which cues to play by comparing one state with the next.

## Tuning

All of these are in `src/server.ts`.

| Setting | Value |
|---|---|
| `READY_MS` / `ZAPPING_MS` / `DONE_MS` | 3 s / 30 s / 5 s |
| `BOT_MS` | A bot zaps every 0.9–2 s |
| Gold chance | 12% |
| Starting bubbles | Players + 3 |

## How it's built

- **Server (`server.ts`):** event-driven, with no game loop. It sends state when a phase
  changes or a bubble is zapped.
- **State:** time left is sent as `msLeft`, a duration rather than a time of day, because
  players' clocks disagree.
- **Client (`client.ts`):** plain DOM, one button per bubble, with positions as percentages of
  the board.
- **Voice:** `client.ts` subscribes with `voice.onSpeaking` and toggles each chip's
  `.bz-chip-talk` badge (`style.css`), and stops in `destroy()`. It's the example to copy for a
  game that shows names.
