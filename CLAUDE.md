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

## Bonk Royale and Bonk Royale X

The two are the same game drawn two ways: Bonk Royale with three.js (with quality levels for
slower devices), Bonk Royale X with Babylon.js. They must keep the same features; only the
graphics differ.

- **Any change to one changes the other** in the same pull request, even when the issue names
  only one: gameplay, rules, events, weapons, bots, controls, the HUD, sounds and test options.
  Bump both versions, and update both `DESIGN.md` files.
- **Gameplay files stay identical** (`match.ts`, `shared.ts`, `bot.ts`, `physics.ts`, the
  events' own files, and tests that don't use a graphics engine): copy them across. Graphics
  (`models.ts`, `client.ts`, `world.ts`, `night.ts`, `textures.ts`, `quality.ts`, `finish.ts`,
  `engine.ts`, `pipeline.ts`) is written each game's own way.
- **`controls.ts` and `gamepad.ts`** differ only by Bonk Royale's Quality button. Make the same
  change in both instead of copying the file.
- **Graphics-only changes** (how one game looks or how fast it draws) can be made to one game.
- **Bonk Royale Z** (`games/bonk-royale-z`) is a separate, beta-only experiment with high-poly
  models, copied from Bonk Royale. Keeping the two the same doesn't include it, in either
  direction: don't copy changes from Bonk Royale or Bonk Royale X to Z, or from Z to them. It
  doesn't import code from them either.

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
