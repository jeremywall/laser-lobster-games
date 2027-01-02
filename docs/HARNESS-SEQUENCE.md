# Harness sequence

What happens, in order, from labeling an issue to playing it. [HARNESS.md](HARNESS.md) has the
details, and [HARNESS-FLOW.md](HARNESS-FLOW.md) shows how the workflows, branches and sites
connect. Keep them all in sync.

Ready issues are a pool, not a line of runs. Up to four are built at once, if their `game:` labels name
different games, and the next is picked from the labels only when one of them is done. The diagram
follows one build.

## From label to beta, then round again

```mermaid
sequenceDiagram
  autonumber
  actor You
  participant I as Issues<br/>(the pool)
  participant N as harness-next.yml<br/>(picks)
  participant H as harness.yml<br/>(builds, with Claude)
  participant P as Pull request
  participant C as checks.yml
  participant A as harness-automerge.yml
  participant M as main<br/>(beta)
  participant R as release-pr.yml

  You->>I: Add harness:ready
  I->>N: Starts a look
  Note over N: Also looks daily at 09:17 UTC,<br/>when planning is removed,<br/>when a person closes an issue,<br/>and on Run workflow

  alt Two are being built, or no other can start
    Note over N: Do nothing. Each build<br/>looks again when it's done
  else Another can start
    loop Until no issue can start
      N->>I: Read the labels as they are now
      I-->>N: priority:high, then none, then priority:low,<br/>oldest first, skipping planning,<br/>games being built and blocked issues
      N->>H: Build that one issue
      H->>I: Label harness:in-progress
      Note over H: Claude builds it on harness/issue-n<br/>and runs typecheck, the tests of what changed and build
      Note over H: Bring in the latest main
      H->>P: Push the branch and open the pull request
      H->>I: Label harness:pr-review-ready,<br/>and say where the time went
      P->>C: Starts the checks
      C-->>A: Passed
      A->>M: Merge the pull request
      Note over M: Railway deploys main to beta
      A->>I: Close the issue and clear its harness label
      A->>R: Start it
      Note over R: Open or update<br/>"Release to prod"
      Note over H: Wait for the merge,<br/>up to 20 minutes
      Note over H: Log the build for the dashboard<br/>(harness-data branch)
      H->>N: Pick the next issue
      Note over N: Wait for the merge and<br/>release jobs to finish
    end
  end
```

## When it doesn't go straight through

| What happens | What the harness does | What you do |
| --- | --- | --- |
| Claude has questions | Labels the issue `harness:blocked`, posts them, and picks the next issue | Answer in a comment, then add `harness:ready` again |
| The build ends with no pull request | Labels it `harness:failed`, keeps any work on a branch, and picks the next issue | Fix the cause, then add `harness:ready` again |
| The pull request conflicts with one that merged first | Claude brings in `main`, keeps both changes and pushes, and the checks run again | Nothing, unless it says on the issue that it couldn't |
| The issue is blocked by an open issue, or its game is being built | Passes it over and looks further down the order | Nothing |
| Checks fail | Leaves the pull request open and picks the next issue | Comment `@claude` on the pull request, or close it |
| The issue or pull request is labeled `no-automerge` | Leaves the pull request for you and picks the next issue | Review and merge it |
| Claude's session fails within 3 minutes, usually at a usage limit | Labels it `harness:failed` and **that build picks no other issue**. A second build still does when it ends | Wait for the daily look, add `harness:ready` to an issue, or run **Harness next** |
| You cancel a build | The same: that build picks no other issue | The same |

## From beta to prod

```mermaid
sequenceDiagram
  autonumber
  actor You
  participant M as main<br/>(beta)
  participant RP as Release to prod<br/>pull request
  participant R as release<br/>(prod)
  participant T as release-tag.yml

  M->>RP: release-pr.yml updates it after every merge
  You->>M: Play it on beta.laserlobster.com
  You->>RP: Merge it when beta looks good
  RP->>R: Moves release up to main
  Note over R: Railway deploys release to<br/>play.laserlobster.com
  R->>T: Starts it
  Note over T: Tag the release and<br/>write its notes
```

Nothing reaches prod until you merge that pull request.
