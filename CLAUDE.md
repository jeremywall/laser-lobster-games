# Laser Lobster Games

Multiplayer browser games for friends and family on home Wi-Fi. See README.md for how to run
it and what's where.

## Game design docs

Every game has a `DESIGN.md` in its folder (`games/<game>/DESIGN.md`). It documents the game:

- the phases and rules
- the controls
- the bots and sounds
- the tuning numbers and the files they're in
- how it's built
- known issues

Keep it in sync:

- **Changing a game:** update its `DESIGN.md` in the same change, for anything a player would
  notice, a tuning value, or how it's built. Commit them together.
- **Adding a game:** write its `DESIGN.md` as part of building it, using the existing ones as a
  template.
- **The doc and the code disagree:** the code is the truth. Fix the doc and mention it.

## Work comes from issues

Every change starts as a GitHub issue, and Claude works it in GitHub Actions. How that runs is
in `docs/HARNESS.md`; keep that file in sync when you change the harness workflows.

- **Kinds of work:** `ticket:bug`, `ticket:new-game` (titled `Game: <name>`),
  `ticket:feature` and `ticket:harness` (changes to the harness itself). Issues hold games not
  yet built; `DESIGN.md` holds games that exist.
- **Building a game:** carry the issue's idea into the new game's `DESIGN.md`.
- **Pull requests:** one per issue, ending with `Closes #<number>`.
- **Unclear tickets:** ask on the issue instead of guessing at anything a player would notice.
- **Never merge** a pull request or push to `main`. A person reviews and merges.

## Game servers

- **Game loops:** run them with `Pace` from `@lobster/game-sdk/pace`, not a bare `ctx.every`
  at the tick rate. `setInterval` runs late (about 62 ms for 50 ms on Windows) and never
  catches up, which slows the whole game. Stamp each state with when its tick was due.
- **Browsers:** space incoming states by those stamps, not by when they arrive.
- **Examples:** Bonk City and Laser Dodge do both.
