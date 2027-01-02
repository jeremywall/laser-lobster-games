# Harness flow

An issue reaches beta with no one touching it; prod waits for you. Add `harness:ready` and Claude
builds it, checks run, and the pull request merges itself into `main`, which Railway deploys to
beta. Ready issues are a pool: after each merge the harness picks the next one by its labels, and it
builds up to four at once if they're for different games. Prod changes only when you merge the "Release to prod" pull request.

This is the picture; [HARNESS.md](HARNESS.md) has the details. [harness-flow.html](harness-flow.html)
draws the same thing as a web page (a copy of the Harness flow artifact on claude.ai), and
[HARNESS-SEQUENCE.md](HARNESS-SEQUENCE.md) shows the same steps in order. Keep all four in sync.

```mermaid
flowchart TB
  subgraph you["You"]
    direction LR
    ready(["Add harness:ready<br/>to an issue"])
    mention(["Comment @claude<br/>on a harness PR"])
    release(["Merge Release to prod<br/>when beta looks good"])
  end

  subgraph actions["GitHub Actions"]
    direction LR
    next["harness-next.yml<br/>picks the next ready issues<br/>by their labels, up to four<br/>at once; also daily"]
    harness["harness.yml<br/>builds one issue;<br/>two can be on at once"]
    claude["claude.yml<br/>makes the asked change"]
    checks["checks.yml<br/>typecheck, test, build"]
    automerge["harness-automerge.yml<br/>merges, closes the issue,<br/>clears its labels"]
    releasepr["release-pr.yml<br/>opens or updates it"]
    cleanup["harness-cleanup.yml<br/>clears labels when<br/>a person merges"]
  end

  subgraph branches["Branches and sites"]
    direction LR
    pr(["harness/issue-n PR<br/>opened by claude[bot]"])
    main(["main<br/>protected: PR + checks"])
    rpr(["Release to prod PR<br/>main into release"])
    rel(["release<br/>protected: PR only"])
    beta(["beta.laserlobster.com"])
    prod(["play.laserlobster.com"])
    tag["release-tag.yml<br/>tags it, writes notes"]
  end

  ready -- starts --> next
  next -- starts --> harness
  harness -- "pushes branch, opens PR" --> pr
  mention -- starts --> claude
  claude -- "pushes to the branch" --> pr
  pr -- starts --> checks
  checks -- passed --> automerge
  automerge -- merges --> main
  automerge -- runs --> releasepr
  harness -. "once it has merged, pick again" .-> next
  releasepr -- "opens or updates" --> rpr
  release -- merges --> rpr
  rpr -- moves --> rel
  main -- "Railway deploys" --> beta
  rel -- "Railway deploys" --> prod
  rel -- starts --> tag

  classDef person fill:#10223a,color:#fff,stroke:#10223a
  classDef hot fill:#ff7a1a,color:#10223a,stroke:#ff7a1a
  class ready,mention,release person
  class automerge hot
  linkStyle 6,7,8,9 stroke:#ff7a1a,stroke-width:2px
```

Dark boxes are what you do, square boxes are workflows in `.github/workflows/`, and rounded boxes
are branches, pull requests and sites. The orange path is auto-merge.

## The life of an issue

1. **File an issue.** Pick a template: Bug, New game, Feature or Harness. It adds a `ticket:`
   label.
2. **Add `harness:ready`.** The only thing that starts work. `harness-next.yml` picks the next ready
   issue (`priority:high` first, `priority:low` last, otherwise oldest first) written by someone with
   write access, unless four are being built already, its game is, or it's blocked by an open issue, and `harness.yml` marks it `harness:in-progress`. Claude
   reads only the issue and comments from people with write access, and the harness's own.
3. **Claude builds it** on `harness/issue-<n>`: Opus for every kind of ticket, unless a
   `model:sonnet` or `model:fable` label picks another. It commits and pushes as it goes, bumps versions, runs typecheck, the tests of what it changed and build, brings in the latest `main`, and
   opens a pull request.
4. **Blocked or failed?** If it has questions it changes nothing and labels the issue
   `harness:blocked`. Answer, then add `harness:ready` again; the next run builds on whatever the
   last one pushed.
5. **Checks run.** `checks.yml` runs typecheck, the tests of what changed, and build on the pull request. Comment
   `@claude` to ask for changes; each push runs checks again.
6. **It merges itself.** `harness-automerge.yml` merges the pull request into `main` once
   checks pass on its latest commit, and closes the issue. Mark it a draft, or label it or its
   issue `no-automerge`, to hold it for you.
7. **The next one is picked.** The build waits for its pull request to merge, up to 20 minutes, and
   the "Release to prod" pull request is updated. Then the harness looks at the labels again and
   builds the ready issue that comes first, from the updated `main`. If the pull request conflicts with
   one that merged first, a short Claude session sorts that out and the build waits again.
8. **Beta, then prod.** Railway deploys `main` to beta. Merge "Release to prod" when it looks
   good; Railway deploys prod and `release-tag.yml` tags it.

## Every workflow, what starts it and what it does

| Workflow | Starts when | Does |
| --- | --- | --- |
| `harness-next.yml` | `harness:ready` added to an issue, or `planning` removed; a person closes an issue; a build ends; daily at 09:17 UTC; **Run workflow** | Picks the ready issue that comes first (by priority label, then oldest) and can start now, written by someone with write access, and starts `harness.yml` on it, until two are being built. |
| `harness.yml` | `harness-next.yml` picks an issue | Works that issue with Claude Code, opens a pull request, waits for it to merge, sorts out a conflict with `main` if there is one, then runs `harness-next.yml` again. |
| `checks.yml` | Any pull request except into `release` | `pnpm typecheck`, `test` (only the packages it changed, and what uses them) and `build`. Its `checks` job must pass before anything merges into `main`. |
| `harness-automerge.yml` | A `checks.yml` run on a pull request finishes | Merges a passing `claude[bot]` pull request from `harness/issue-<n>` into `main`, unless it or its issue is labeled `no-automerge`; closes the issues it links, clears their labels, runs `release-pr.yml` and deletes the branch. |
| `claude.yml` | A comment or review on a pull request that mentions `@claude`, from someone with write access | Makes the asked change and pushes it to the same branch. |
| `harness-cleanup.yml` | A pull request is merged by a person | Removes the `harness:` label from the issues it closes. |
| `release-pr.yml` | A push to `main`; run by `harness-automerge.yml` | Opens or updates the one "Release to prod" pull request with versions and changes. |
| `release-tag.yml` | The `release` branch moves | Tags the release and makes a GitHub Release with the notes. |

## Worth knowing

- **Ready issues are a pool, not a line of runs.** Marking ten ready starts at most four builds. When one has
  merged, the next is picked.
- **Four at once, for different games.** A `game:<folder>` label says which game an issue changes. Two for
  the same game never build together, so each starts from a `main` that has the last one. An issue with no
  `game:` label, such as a change to the site, builds alone.
- **Stages wait for each other.** Mark an issue as blocked by another on its page, and the harness
  passes it over until that one closes.
- **Labels set the order.** `priority:high` puts an issue ahead of the rest and `priority:low`
  behind them; otherwise it's oldest first. `planning` keeps it out. The labels are read just
  before each build, so relabel any time. The issue being built now carries on.
- **It stops if Claude can't start.** If a session fails within 3 minutes, usually at a usage
  limit, that build doesn't pick another. The harness looks again when a second build ends, at the daily look, at the next
  `harness:ready` label, or when you run **Harness next**.
- **Auto-merge makes its own follow-ups.** It merges with the workflow token, and a merge made
  that way starts no other workflows and doesn't act on "Closes #n". So it closes the linked
  issues with a "Closed by #n" comment, clears their labels, runs `release-pr.yml` and deletes the
  `harness/issue-<n>` branch itself.
- **Only harness pull requests merge themselves.** It needs a `claude[bot]` pull request from
  this repository's `harness/issue-<n>` into `main`, not a draft, not labeled `no-automerge`, with
  checks passed on its current commit. Your own pull requests and the release pull request wait
  for you.
- **Pick the model, or hold the merge.** Every issue gets Opus. A `model:sonnet` or
  `model:fable` label picks another. `no-automerge` on an issue holds its pull
  request for you, for example to compare two models' takes on one feature; the next
  issue is picked straight away.
- **The harness can't change workflows.** The Claude app can't push to `.github/workflows/`, so
  those tickets end `harness:failed`. Do them from a local session.
- **A stuck pull request holds things up for 20 minutes at most.** If it fails checks, has a
  conflict Claude can't sort out or is a draft, the build stops waiting and the next issue is picked. Fix it with
  `@claude`, or close it.
- **It saves progress as it goes.** Until the branch has a pull request, Claude commits and
  pushes each finished part, so a run cut short by the turn cap, the time limit or a usage limit
  leaves work the next run builds on. Once a pull request exists it pushes only finished work,
  because a push whose checks pass merges itself.
- **A session that ends early keeps its work.** Claude's access to GitHub lasts an hour. If a
  session ends with work that has no pull request, a second one with new access gets up to 25
  minutes to finish and open it. Anything still unpushed is saved to a branch, with a comment on
  the issue saying where.
- **No helper agents.** A run ends when Claude's turn does, so work handed to background agents
  was lost (#172). `harness.yml` and `claude.yml` turn the Agent tool off, and the harness is
  told not to run commands in the background. Big jobs take longer, but nothing is stranded.
- **Branch protection.** `main` takes changes only through a pull request whose `checks` job
  passed, and `release` only through a pull request. Nobody pushes straight to either, admins
  included, and neither can be force-pushed or deleted. No review is required, so auto-merge
  still works.
- **Public, but only you start work.** Anyone can open an issue or comment, but only people with
  write access can add `harness:ready`; the harness sets aside issues written by anyone else,
  Claude reads only their words, and `@claude` only answers them. Pull requests from forks get
  no secrets and never merge themselves.
- **Actions minutes are free.** The repository is public, so Actions on GitHub's standard
  runners costs nothing. Checks still test only what a pull request changed, so they finish fast.
