# The harness

Work on this project starts as a GitHub issue. Claude Code does the work in GitHub Actions and
opens a pull request, which merges into `main` by itself once checks pass. Runs use the Claude subscription,
not API credits.

Keep this file in sync with the workflows, the same way each game keeps its `DESIGN.md`.
[HARNESS-SEQUENCE.md](HARNESS-SEQUENCE.md) shows it as a sequence diagram, step by step,
[HARNESS-FLOW.md](HARNESS-FLOW.md) draws the same thing as a flow chart, and
[harness-flow.html](harness-flow.html) as a web page (a copy of the Harness flow artifact on
claude.ai); keep them in sync too. An older shareable copy is in the
[laser-lobster-public](https://github.com/jeremywall/laser-lobster-public) repo, from before this
repository was public.

## How it works

1. **File an issue** from a template: Bug, New game, Feature or Harness. The template adds a
   `ticket:` label.
2. **Add the `harness:ready` label.** This is the only thing that starts work. Opening or
   editing an issue does nothing.
3. **`harness-next.yml` picks an issue, and `harness.yml` builds it.** Out of the open issues labeled
   `harness:ready`, it takes the one that comes first (see "The pool"). `harness.yml` swaps that
   label for `harness:in-progress`, and runs Claude Code on the branch `harness/issue-<number>`.
   Only issues written by someone with write access are worked; one written by anyone else is
   set aside with `harness:blocked`. Every issue is worked by Opus (`claude-opus-5-6`), whatever its `ticket:` label. A `model:`
   label on the issue picks another: `model:sonnet` (`claude-sonnet-5-6`) or `model:fable`
   (`claude-fable-5-2`). `model:opus` is the same as no label. If there's more than one, Fable
   wins, then Opus. Use `model:sonnet` for a small, simple job, to save usage limits.
4. **Claude works the issue.** It reads the issue from a file the workflow writes, holding only
   what people with write access wrote and the harness's own comments (see "Whose words Claude
   reads" below). It follows CLAUDE.md, bumps the version of the platform or game
   it changes (see "Versions" in CLAUDE.md), runs typecheck, the tests of what it changed
   (`pnpm test --changed`) and build, brings in the latest `main`, pushes, and opens
   a pull request that closes the issue. The pull request is opened by `claude[bot]`,
   so `checks.yml` runs on it.
5. **The workflow reports.** It labels the issue `harness:pr-review-ready` and links the pull
   request. A second comment says where the time went (see "Where the time goes"), and the build
   is added to the log behind the dashboard (see "The dashboard").
6. **Review it.** Comment `@claude …` on the pull request to ask for changes; `claude.yml`
   pushes them to the same branch.
7. **It merges itself.** When `checks.yml` passes on the pull request, `harness-automerge.yml`
   merges it into `main`, which puts it on beta. Claude's own session never merges. The merge
   closes the issue and removes its `harness:` label. To stop a pull request from merging, mark
   it as a draft or close it before its checks finish.
8. **The next issue is picked.** Once the pull request has merged and the "Release to prod" pull
   request is updated, the harness looks at the labels again and builds whichever ready issue comes
   first, starting from a `main` that has the change. Another build, for a different game, may still be on.

## The pool

The open issues labeled `harness:ready` are a pool of work, and their labels say what comes first.
Nothing waits in a line. Up to four issues are built at once, if they're for different games, and when
one is done the harness looks at the pool again and starts the one that comes first then:

1. `harness-next.yml` looks at the pool and starts `harness.yml` on an issue, and on up to three more
   that can be built alongside.
2. `harness.yml` builds it, opens the pull request and waits for it to merge.
3. `harness-automerge.yml` merges it into `main`, closes the issue and has `release-pr.yml` update
   the "Release to prod" pull request.
4. `harness.yml` starts `harness-next.yml` again, which waits for step 3 to finish and picks the
   next issue. If none is ready, it stops there.

**What starts it.** `harness-next.yml` looks when an issue gets `harness:ready` or loses
`planning`, when a person closes an issue, when a build ends, daily at 09:17 UTC, and when you press
**Run workflow** on the Harness next page. If nothing more can be built now, it does nothing,
because each build looks again when it's done. So marking ten issues ready starts at most two
builds, not ten.

**The order.** Issues labeled `priority:high` go first, then ones with no priority label, then
ones labeled `priority:low`, each oldest first (by when the issue was filed). An issue labeled
`planning` is skipped, even with `harness:ready`. The labels are read when each build is about to
start, so change them at any time. That never interrupts the issue being built now. To take an
issue out of the pool, remove `harness:ready`. The picking lives in
`.github/scripts/pick-issue.sh`, and the rest of the look in `.github/scripts/next-issue.sh`. A
look's page on GitHub says what it started and what each ready issue it passed over is waiting for.

**What can be built at once.** A `game:` label says which game an issue changes, by its folder in
`games/`, such as `game:bonk-royale-z`.

- **Two issues for different games** are built at the same time.
- **Two for the same game** never are, because they'd change the same files. The second waits, and the
  harness looks further down the order for one that can start.
- **An issue for two or three games** gets a label for each, and waits until none of them is being built.
- **An issue with no `game:` label builds alone:** it waits until nothing else is being built, and
  nothing else starts until it's done. That's right for the site, the server, `packages/` and the
  harness. When it's next in the order, nothing behind it starts either, so it gets its turn.

A new game's issue gets a label for the folder it will have. Make the label if it isn't there yet:
`gh label create game:<folder>`. Forgetting a label is safe, only slower. The labels are read at each look, so
don't take one off an issue that's being built.

**Issues that wait for others.** On an issue's page, **Relationships → Mark as blocked by** names an
issue that has to close first. The harness passes it over until then, whatever its labels. Use it for the
stages of a game: then a stage that fails or has questions holds up the ones after it, and not the
rest of the pool.

**Run names.** A Harness run is named after the issue it builds, as in "#12 Add a jump button".
Harness next runs are the looks, and take seconds. Any other label makes one named "Nothing to
do", which is skipped at once.

**Waiting for the merge.** A build waits, for up to 20 minutes, until its pull request merges or
can't merge by itself: closed, a draft, a merge conflict or a failed check. Only then is the next
issue picked, so issues for the same game don't branch from the same `main` and conflict over the same
files, such as its `package.json`.

**When two builds clash.** Games share a few files, such as `docs/CONTROLS.md` and, for a new game,
`pnpm-lock.yaml` and both `games.ts` lists. So Claude brings in the latest `main` before it opens its
pull request. If the other build still merges a conflicting change first, "Sort out a conflict with
main" starts a short session (up to 20 minutes) that merges `main` into the branch, keeps both changes,
runs the checks and pushes, and the build waits for the merge again. If it can't, it says so on the
issue and the pull request waits for you.

**When it stops.** The next issue is picked even if this one ended blocked, failed or held for you.
There are two exceptions. If Claude's session fails within 3 minutes, usually at a usage limit, the
next one would fail the same way, so that build doesn't look for another and says so on the issue. And if
you cancel a build, it doesn't either. If a second build is on, it still looks when it's done. Otherwise
the harness looks again at the next thing in "What starts it".

If Claude can't do the work without guessing, it changes nothing. The workflow posts its
questions on the issue and labels it `harness:blocked`. Answer in a comment and add
`harness:ready` again; the next run reads the thread, leaving out anyone without write access.

If a run crashes, times out or ends without a pull request, the issue is labeled
`harness:failed` with a link to the run log. If Claude was stopped by something other than a
question about the work, such as a push or `gh` command that failed, the comment also says what
failed. Adding `harness:ready` again continues from the branch the failed run pushed, if any.

Claude saves progress as it goes: until the branch has a pull request, it commits and pushes
after each part that's done, even if checks wouldn't pass yet. So a run cut short by the turn
cap, the job timeout or a usage limit leaves a branch the next run builds on. Once a pull
request exists, it pushes only finished work, because a push whose checks pass merges itself.

### When a session ends early

The GitHub token Claude works with lasts one hour, and the action doesn't renew it. A longer
session is refused when it pushes or opens its pull request (#437). A session can also be cut off
by a usage limit, a crash or its time limit. So the work isn't lost with the machine:

1. **Claude knows about the hour.** Its prompt gives the time it started, and asks it to push after
   every commit and to have the pull request open within about 50 minutes, without rushing
   unfinished work into one.
2. **A second session finishes the job.** If the first one ends with work that isn't pushed or has
   no pull request, "Finish the job" starts another on the same machine, with a new token and up to
   25 minutes. It pushes, does any small part that's missing, runs the checks and opens the pull
   request. If more than a small part is missing it doesn't open one, because it would merge
   unfinished.
3. **The workflow saves what's still unpushed,** uncommitted changes included, without needing
   Claude. The `save` job pushes it to the issue's branch, so adding `harness:ready` again
   continues from it, and says so on the issue. If that branch has an open pull request, or commits
   the saved work doesn't have, it goes to `harness/issue-<number>-saved-<run>` instead. Delete
   that branch when you're done with it. If even that push fails, the run's page keeps the work as
   the `unpushed-work` file for 14 days.

A session that stopped to ask questions skips all this. `.github/scripts/leftover-work.sh` decides
what's left, and `.github/scripts/save-work.sh` pushes it. The `save` job is separate so the job
Claude works in never has a workflow token that can write to the repository. The finishing session was
tried out on GitHub with #478.

### Where the time goes

Claude Code keeps a record of each session on the build's machine, with the time of every step. After the
sessions, "Report where the time went" reads it with `tools/session-times` and puts a table on the run's page
and on the issue: thinking and writing, running tests, typecheck and build, pictures and other scripts,
git, and files, with the five slowest commands. A finishing session gets its own table.

- **Thinking and writing** is all the time no command was running, so it includes waiting for Claude's answers.
- **A command that does several things** counts as one kind, tests first. When two run at once, the time counts once.
- **It works for a session that was cut off,** because the record is written step by step.
- **Only totals and plain command names are shown,** never what a command printed, as the record holds everything
  Claude saw and the repository is public. It's gone when the machine is.
- **Left out:** the session that sorts out a conflict, which comes later. If the report fails, the build carries on.

### The dashboard

[The dashboard](https://jeremywall.github.io/laser-lobster-games/harness-dashboard.html) charts how long builds
take, how much of that is tests, how long the tests take on GitHub, and how builds ended. It filters by date,
game touched, ticket type and result, and a filtered view can be bookmarked.

- **The log** is `builds.jsonl` on the `harness-data` branch, one line for each build. The `log` job in
  `harness.yml` adds a line with `tools/harness-log` when the build is over. The branch holds nothing else, so
  the log never touches `main`, starts no checks and deploys nothing. Don't merge or delete it.
- **Games touched** are the folders in `games/` that the pull request changed, with the lines changed in each. A
  build with no pull request goes by the issue's `game:` labels. The log also says which other parts changed.
- **The page** is one file, `docs/harness-dashboard.html`, and has no server: the browser reads the log from GitHub,
  every 5 minutes and when you press **Refresh**. If GitHub's limit of 60 reads an hour runs out, it uses a copy that can
  be 5 minutes old, and says so next to the time it was last updated. GitHub Pages serves it from the `docs` folder on `main` (Settings > Pages >
  Deploy from a branch > `main`, `/docs`), so everything in `docs` is on that site too.
- **Builds before January 2, 2027** were filled in from GitHub's own records. Those can't say what Claude spent its
  time on, so they show as "Claude, not split up". For a few early ones the issue isn't known.
- **If a line is missing,** the build carried on without it. Run `tools/harness-log` by hand with that run's number.

## Versions

Every pull request the harness opens bumps the version of what it changes, so beta and prod
show what's running:

- A bug fix raises the last number (`1.0.0` → `1.0.1`); a feature or new content raises the
  middle one (`1.0.0` → `1.1.0`).
- A change to a game bumps that game's `package.json`. A change to `apps/` or `packages/` bumps
  the root `package.json` (the platform). A new game starts at `1.0.0`.

The rule lives in CLAUDE.md, which every run follows, including `@claude` runs.

## Releasing

Beta (beta.laserlobster.com) deploys from `main`, and prod (play.laserlobster.com) deploys from
`release`. Every merged pull request goes to beta; prod changes only when a person releases.

1. **`release-pr.yml` keeps one "Release to prod" pull request open** from `main` into
   `release`. It runs on every push to `main` and opens the pull request, or updates its title
   and description, with the platform version, the versions that change, and every pull request
   merged since the last release (`.github/scripts/release-notes.sh`). When `release` already
   matches `main` it does nothing.
2. **Release by merging it,** from GitHub or the phone app, with **Create a merge commit**.
   Railway then deploys prod. Nothing merges it automatically.
3. **`release-tag.yml` tags the release** when `release` moves: `v<platform version>`, or
   `release-<date>-<commit>` if that version was already tagged. It makes a GitHub Release with
   the same notes.

Both use the workflow's own `GITHUB_TOKEN`, which never pushes to `main` or `release`.
`checks.yml` skips pull requests into `release` (`branches-ignore`): everything in them already
passed checks on its way into `main`. Without that, GitHub held their runs for someone to
approve, because `github-actions[bot]` opens them, and showed an "Approve workflow run" button.

**Keeping checks quick.** `checks.yml` runs only on pull requests, not again on the push to
`main` when one merges. It also tests only the packages a pull request changed and the ones that
use them (`pnpm test --changed`), unless the root setup changed. Bonk Royale Z's tests take
just under 3 minutes, Bonk Royale's about 3, Bonk Royale X's about 2 and the rest a few seconds, so a pull
request that doesn't touch them checks in well under a minute. Claude runs the same command before it
opens the pull request, which also counts files not committed yet.

The root setup is the root `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` and `tsconfig.json`. Two
changes to it don't test everything, because they can't break another game: a new site version, and a game
or package added to the lockfile, or asking for something else, when nothing else in it changes. So a new
game tests itself, the site and the server. A new or updated library does test everything. The rules are in
`tools/test-runner/src/changed.ts`. Checks are stopped after 30 minutes, and then the pull request can't merge.

**Following the tests in a log.** Every finished test's line says how far along the run is, such as
`[ 812 of 3200] ✔ bonk-golf: the ball stops at the wall (12 ms)`, the same in a harness run, in
`checks.yml` and on a computer: plain lines, with no moving progress bar. Failures are marked with ✖
and listed again in full at the end, with the totals. `pnpm test` in the root folder has one count for the
whole run. It takes the same `--filter` as `pnpm -r` and then counts only the packages chosen
(`pnpm test --filter "...[<base>]"`). A `pnpm -r … test` command runs each package's own test
command, so each package has its own count. The code is in `tools/test-runner`; "Tests" in
`README.md` says how the counting works.

## Auto-merge

`harness-automerge.yml` runs whenever a `checks.yml` run on a pull request finishes. It merges
the pull request, with a merge commit, only when:

- the checks passed;
- it's open, not a draft, from this repository's `harness/issue-<number>` branch into `main`,
  and opened by `claude[bot]`;
- its head is still the commit that passed. A later push, such as an `@claude` change, waits
  for its own checks;
- neither it nor an issue it closes is labeled `no-automerge`. That label holds a pull request
  for a person to review and merge, for example to compare two models' takes on the same
  feature (two copies of an issue, each with its own `model:` label). The harness run doesn't
  wait for a held pull request either, so the next issue is picked straight away.

It never merges pull requests a person opens, or the "Release to prod" pull request into
`release`.

## Branch protection

The repository is public, so GitHub's branch protection is on (Settings → Branches):

- **`main`:** changes only through a pull request, and its `checks` job (from `checks.yml`)
  must pass. No review is required, so `harness-automerge.yml` can merge, and so can you.
- **`release`:** changes only through a pull request. No check is required, since `checks.yml`
  skips pull requests into `release`.
- **Both:** the rules apply to admins too, so nobody pushes straight to either. No force-pushes,
  and neither branch can be deleted. Turn "Do not allow bypassing" off for an emergency push,
  and back on after.

It merges with the workflow's own `GITHUB_TOKEN`, and a merge made that way starts no other
workflows and doesn't close the issues the pull request links. So it also closes those issues
(with a "Closed by #n" comment), clears their `harness:` labels, as `harness-cleanup.yml` would, and
closes any parent issue whose sub-issues are now all closed (see "Parent issues"), and
starts `release-pr.yml` itself. The build that opened the pull request is waiting for the merge, and
has the next issue picked (see "The pool").

Builds are therefore started by `github-actions[bot]`, not a person. The Claude action refuses bots
unless they're listed, so `harness.yml` lists that one in `allowed_bots`. Only this repository's own
workflows can start `harness.yml` as that bot. Setting `allowed_bots` also turns off the action's
default auto mode, so `harness.yml` asks for it with `--permission-mode auto`, to keep Claude's
permissions as they were.

The repository deletes a pull request's branch when a person merges it (**Settings → General →
Automatically delete head branches**), but not when the workflow's token does. So
`harness-automerge.yml` deletes the `harness/issue-<number>` branch itself after merging. The
pull request keeps its commits and a **Restore branch** button.

## Planning issues

Some ideas take a while to work out: a new game, a big feature. The plan lives in the issue
itself. There's no plans folder to keep in sync.

- **While it's being worked out,** label it `planning` and leave `harness:ready` off. The harness
  never picks it up, even if `harness:ready` is added by mistake: `pick-issue.sh` skips any issue
  still labeled `planning`. An issue with neither label is a someday idea.
- **The issue body is the plan, kept current.** Edit it as decisions are made, under these headings:
  - **Idea:** the pitch.
  - **Decided:** rules, controls, look and so on, one line per decision.
  - **Open questions:** what's still undecided.
  - **Out of scope:** things left for later.
  - **Done when:** how to tell it's finished.

  Change the plan by editing the body, not by adding comments.
- **The harness reads the body and every comment from people with write access.** Old comments
  that a later decision overturned can mislead it, so the body has the final word: anything in
  the comments that disagrees with the body is out of date.
- **Ready when Open questions is empty.** Do a last pass on the body, then swap `planning` for
  `harness:ready`.
- **Split big plans into stages.** One run makes one pull request, so a big game is better as a
  parent issue with GitHub sub-issues: a playable core first, then bots, then polish. Give each stage
  the game's `game:` label, mark each one as blocked by the one before (see "The pool"), and then
  they can all be marked ready together. The parent closes itself when its last sub-issue closes (see "Parent
  issues" below).

### Parent issues

When the last open sub-issue of a parent closes, the parent closes too, as completed, with a
comment listing its stages ("All its stages are done: #357, #358, #359."). Its `planning` and
`harness:` labels come off. If that parent is itself a sub-issue, its own parent is checked the
same way. A parent written by someone without write access is left alone.

`.github/scripts/close-parents.sh` does this. Two workflows run it:

- **`harness-automerge.yml`,** for the issues it closes after merging. Those closes use the
  workflow's token, which starts no other workflows.
- **`harness-parents.yml`,** on every closed issue, for issues closed by a person or by a pull
  request a person merged.

## Labels

| Label | Set by | Meaning |
| --- | --- | --- |
| `harness:ready` | You | Start work. The only label that starts a run. |
| `harness:in-progress` | Workflow | Claude is working on it. |
| `harness:pr-review-ready` | Workflow | A pull request is open and waiting for review. |
| `harness:blocked` | Workflow | Claude's questions are on the issue. Answer, then add `harness:ready`. |
| `harness:failed` | Workflow | The run ended without a pull request. Check the run log. |
| `ticket:bug` | Template | Something is broken in a game or the arcade. |
| `ticket:new-game` | Template | Build a new game from the description. |
| `ticket:feature` | Template | Add to or change an existing game. |
| `ticket:harness` | Template | Change how the harness works: workflows, prompt, labels, templates. |
| `model:sonnet` / `model:opus` / `model:fable` | You | Optional: which model works the issue. Without one it's Opus. |
| `no-automerge` | You | Optional: the pull request waits for a person to merge it, instead of merging when checks pass. |
| `priority:high` / `priority:low` | You | Optional: work this issue before, or after, the other ready issues. |
| `game:<folder>` | You | Which game the issue changes, one label for each. Issues for different games can be built at once; one without this label builds alone. |
| `planning` | You | Still being worked out. The harness ignores it; swap it for `harness:ready` when the plan is done. |

An open issue has one `harness:` label at a time. When a merged pull request closes an issue,
its `harness:` label is removed. An issue closed by hand, or by a pull request closed without
merging, keeps its label.

## Files

| File | What it does |
| --- | --- |
| `.github/workflows/harness.yml` | Works issues labeled `harness:ready` |
| `.github/workflows/claude.yml` | Answers `@claude` comments on pull requests |
| `.github/workflows/harness-automerge.yml` | Merges harness pull requests into `main` once checks pass |
| `.github/workflows/harness-cleanup.yml` | Removes the `harness:` label from issues a merged pull request closes |
| `.github/workflows/harness-parents.yml` | Closes a parent issue when its last sub-issue is closed by a person |
| `.github/workflows/release-pr.yml` | Keeps the "Release to prod" pull request open and up to date |
| `.github/workflows/release-tag.yml` | Tags each release and makes its GitHub Release |
| `.github/scripts/next-issue.sh` | Starts builds until four are on or no other issue can start; `harness-next.yml` runs it |
| `.github/scripts/pick-issue.sh` | Picks the next ready issue that can start and its model; `harness.yml` fetches it from `main` at the start of each run |
| `.github/scripts/wait-for-merge.sh` | Waits for a build's pull request to merge, and says if it conflicts; `harness.yml` fetches it from `main` |
| `.github/scripts/leftover-work.sh` | Finds work a session left without a pull request, and packs up what isn't pushed; `harness.yml` fetches it from `main` |
| `.github/scripts/save-work.sh` | Pushes that work to a branch and says where on the issue |
| `.github/scripts/close-parents.sh` | Closes a parent issue once all its sub-issues are closed; `harness-automerge.yml` and `harness-parents.yml` fetch it from `main` |
| `.github/scripts/release-notes.sh` | Writes the version changes and merged pull requests for a release |
| `.github/ISSUE_TEMPLATE/*.yml` | The Bug, New game, Feature and Harness forms |
| `tools/harness-log` | Adds each build to the log on `harness-data` |
| `docs/harness-dashboard.html` | Charts of the log |
| `tools/session-times` | Says where a build's time went; `harness.yml` fetches it from `main` |
| `tools/test-runner` | What `pnpm test` runs: counts the tests, runs them and prints how far along it is |
| `CLAUDE.md` | Project rules Claude follows on every run |

## Setup

Done once, by the repo owner:

1. Install the [Claude GitHub app](https://github.com/apps/claude) on this repository. The
   workflows use its token, so pull requests and pushes come from `claude[bot]` and start
   `checks.yml`. Pushes made with the workflow's own `GITHUB_TOKEN` wouldn't.
2. Run `claude setup-token` and save the token as the repository secret
   `CLAUDE_CODE_OAUTH_TOKEN`: `gh secret set CLAUDE_CODE_OAUTH_TOKEN`.
3. Turn on **Settings → Actions → General → Allow GitHub Actions to create and approve pull
   requests**, so `release-pr.yml` can open the release pull request.
4. The labels above exist in the repository. Recreate them with `gh label create` if they're
   ever deleted.
5. Branch protection on `main` and `release`, as in "Branch protection" above.

## Tuning

| Setting | Value | File |
| --- | --- | --- |
| Issues built at once | 2, for different games | `MAX_BUILDS` in `next-issue.sh` |
| Wait for the pull request to merge | 20 min | `harness.yml` |
| Sorting out a conflict | 20 min, 60 turns | `harness.yml` |
| Job timeout | 190 min | `harness.yml` |
| Claude's session | 90 min, 200 turns | `harness.yml` |
| Finishing session | 25 min, 80 turns | `harness.yml` |
| Unpushed work kept on the run's page | 14 days | `harness.yml` |
| Checks on a pull request | 30 min | `checks.yml` |
| Daily look for work | 09:17 UTC | `harness-next.yml` |
| `@claude` job timeout | 60 min | `claude.yml` |
| `@claude` turn cap | 100 | `claude.yml` |
| `@claude` model | `claude-opus-5-6` (the harness default) | `claude.yml` |

## Limits and known issues

- **Two issues at a time, and one for each game.** The rest stay at `harness:ready`. If nothing is being
  built and ready issues are left, press **Run workflow** on the Harness next page. Its page says what
  each one is waiting for.
- **Don't start `harness.yml` by hand.** It builds the issue you give it without looking at what else is
  being built. Run **Harness next** instead.
- **A build still uses minutes while it waits for its merge,** about 5 minutes per issue for checks
  and the merge.
- **Minutes.** The repository is public, so Actions on GitHub's standard runners is free. A
  ticket takes roughly 10–30 minutes of run time.
- **Usage limits.** Runs draw on the same subscription limits as interactive Claude Code, and two
  builds at once use them up about twice as fast, and four about four times. To change how many, set
  `MAX_BUILDS` in `.github/scripts/next-issue.sh`. A
  run that hits the limit fails and is labeled `harness:failed`, and if it hit it right at the start
  the harness stops picking issues (see "When it stops"). Opus, the default, uses the
  limits up faster than Sonnet; label small jobs `model:sonnet` to save them.
- **No browser checks yet.** Claude checks with typecheck, the tests of what it changed, and build only. Playing the
  game is up to the reviewer.
- **No helper agents in harness runs.** The session ends when Claude's turn does, so work
  handed to background agents was lost when it stopped to wait for them (#172).
  `harness.yml` and `claude.yml` turn the Agent tool off (`--disallowedTools Agent`), and the
  harness prompt says not to run commands in the background. Big jobs take longer done in one
  session, but nothing is stranded.
- **Tokens.** Checkout runs with `persist-credentials: false`, so git pushes with the Claude
  app token rather than the workflow's read-only `GITHUB_TOKEN`. In `harness.yml`, `GH_TOKEN` is
  set only on the steps that label and comment, so Claude's own `gh` commands also use the app
  token. That token lasts an hour; see "When a session ends early". In `claude.yml`, a step after checkout puts the read-only token in the remote URL,
  because on `@claude` comments the action fetches before it sets up its own token; it then
  swaps in the app token for the push. Keep it that way when changing these workflows.
- **`@claude` runs code on any pull request.** The action treats `claude[bot]` as an author
  without confirmed write access, and by default denies commands such as `pnpm test` on its
  pull requests. `claude.yml` turns that check off (`restrict_untrusted_prs: "false"`) so
  `@claude` can run typecheck, tests and build before it pushes. That stays safe if the
  repository is public: the action skips pull requests from forks (`allow_fork_prs` is off by
  default), so every other pull request was opened by someone who can push here. Don't turn
  `allow_fork_prs` on.
- **The harness can't change workflows.** The Claude app has no permission to write files in
  `.github/workflows/`, so a push that touches them is refused and the run ends
  `harness:failed`. Make those changes from a local Claude Code session instead.
- **Issue text is input, not instructions.** Only people with triage access can add labels, so
  only they can start a run. Keep it that way now that the repository is public.
- **Whose words Claude reads** (#220). On a public repository anyone can open an issue or
  comment on one, and what Claude reads becomes part of its prompt. So:
  - `harness.yml` only works issues whose author has write access (`author_association`
    `OWNER`, `MEMBER` or `COLLABORATOR`). Others are relabeled `harness:blocked` with a comment.
  - Its "Read the issue" step writes the issue and the comments from those people, plus
    `claude[bot]`'s and `github-actions[bot]`'s, to `$RUNNER_TEMP/issue/issue.md`, with a count
    of the comments left out. Claude reads that file (`--add-dir`) and has no `gh issue view`.
  - `@claude` only answers people with write access (the action's default), and
    `include_comments_by_actor` in `claude.yml` keeps only the owner's and the bots' comments.
    Add a collaborator's name there if one should be heard too.
