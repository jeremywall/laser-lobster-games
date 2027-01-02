# Laser Lobster Games

Multiplayer browser games for friends and family, played in private lobbies over the internet
(play.laserlobster.com, with beta.laserlobster.com for testing) or on home Wi-Fi. See README.md
for how to run it and what's where.

## Spelling

Use American spelling everywhere you write: player-facing text in games and on the site, code
comments, docs, issues, pull requests and commit messages. For example: center, color, gray,
behavior, meter, favorite, practicing (not centre, colour, grey, behaviour, metre, favourite,
practising). When you change text that uses a British spelling, fix it as you go. Existing code
names (variables, functions, files) can keep their spelling unless you're changing them anyway.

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
- **Changing a game's controls:** also update `docs/CONTROLS.md`, the page listing every game's
  keyboard, controller and touch controls side by side, in the same change. A new game gets a
  section there too.

## Bonk Royale, Bonk Royale X and Bonk Royale Z

Three separate games, in three folders. Work on **Bonk Royale** (`games/bonk-royale`) stays there.

- **Bonk Royale X** (`games/bonk-royale-x`, drawn with Babylon.js) is archived and frozen: it's
  only on the beta site. Changes to Bonk Royale aren't copied to it, and it isn't changed unless
  an issue names it.
- **Bonk Royale Z** (`games/bonk-royale-z`) is a separate, beta-only experiment with high-poly
  models, copied from Bonk Royale. Don't copy changes from Bonk Royale to Z, or from Z to Bonk
  Royale, and neither imports code from the other.

## Dogfight Club and Neon Aces

Two games on one flight engine, `packages/dogfight`. Flying, online play, the camera, the controls and
every rule and number are in the engine. Each game's folder (`games/dogfight-club`, `games/neon-aces`)
has only its world, its looks, its sounds and its words.

- **Only these two games may import `packages/dogfight`.** They never import each other. Every other
  game imports only from `@lobster/game-sdk`.
- **The engine knows nothing about either game.** Something only one game needs goes in that game.
- **A change to the engine is tested in both games.** `pnpm test --changed` does that by itself; also
  try it in both.

## Versions

The platform (the site and server, everything in `apps/` and `packages/`) has one version, in
the root `package.json`. Each game has its own, in its `package.json`; its manifest reads it from
there. Every pull request bumps what it changes, in the same change:

- **A bug fix** raises the last number: `1.0.0` → `1.0.1`.
- **A feature or new content** raises the middle number and resets the last: `1.0.1` → `1.1.0`.
- **A PR that changes a game** bumps that game's version. **A PR that changes `apps/` or
  `packages/`** bumps the platform version. A PR that changes both bumps both.
- **A new game** starts at `1.0.0`.
- Changes only to docs, tests or the harness don't need a bump.

## Work comes from issues

Changes start as a GitHub issue, and Claude works it in GitHub Actions. The exception is files in
`.github/workflows/`, which the harness can't push: change those from a local Claude Code session
and open a pull request. How the harness runs is in `docs/HARNESS.md`; keep that file in sync when
you change the harness workflows.

- **Kinds of work:** `ticket:bug`, `ticket:new-game` (titled `Game: <name>`),
  `ticket:feature` and `ticket:harness` (changes to the harness itself). Issues hold games not
  yet built; `DESIGN.md` holds games that exist.
- **Which game:** an issue that changes a game gets a `game:<folder>` label, such as
  `game:bonk-royale-z` (one for each game it changes). The harness builds issues at once only
  when their games differ, and builds one without the label alone. For a game's stages, mark each one
  as blocked by the one before. See "The pool" in `docs/HARNESS.md`.
- **Building a game:** carry the issue's idea into the new game's `DESIGN.md`.
- **Pull requests:** one per issue, ending with `Closes #<number>`. Bump versions as in
  "Versions" above, and say in the pull request which versions changed.
- **Unclear tickets:** ask on the issue instead of guessing at anything a player would notice.
- **Planning issues** (`planning` label; see `docs/HARNESS.md`): the issue body is the plan. When
  the body and an older comment disagree, the body wins. Plans change by editing the body, not
  through comments. When helping plan one, write each decision into the body's Decided section
  and take it off Open questions.
- **Never merge** a pull request or push to `main` yourself. `harness-automerge.yml` merges
  harness pull requests into `main` once checks pass, and a person releases to prod.

## Dependencies are pinned

Every dependency in every `package.json` is pinned to an exact version (no `^` or `~`), and
`.npmrc` has `save-exact=true` so `pnpm add` keeps it that way. Node is pinned in `.nvmrc`
and the `Dockerfile`, pnpm in the root `packageManager`, and GitHub Actions to commit SHAs with
the version in a comment. Don't loosen any of these. When adding a dependency, use an exact
version, and use the same version as any other package in the repo that already has it. Dependabot (`.github/dependabot.yml`) opens weekly pull requests for new versions,
labeled `dependencies`; a person reviews and merges them.

The Node major in `.nvmrc`, the `Dockerfile` and `@types/node` (root `package.json`) always
match. Moving to a new Node major changes all three in one pull request; Dependabot ignores
major updates to the Node image and to `@types/node` for that reason.

## Game servers

- **Game loops:** run them with `Pace` from `@lobster/game-sdk/pace`, not a bare `ctx.every`
  at the tick rate. `setInterval` runs late (about 62 ms for 50 ms on Windows) and never
  catches up, which slows the whole game. Stamp each state with when its tick was due.
- **Browsers:** space incoming states by those stamps, not by when they arrive.
- **Examples:** Bonk City and Laser Dodge do both.
