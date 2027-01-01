# Harness sequence

What happens, in order, from labeling an issue to playing it. [HARNESS.md](HARNESS.md) has the
details, and [HARNESS-FLOW.md](HARNESS-FLOW.md) shows how the workflows, branches and sites
connect. Keep them all in sync.

Ready issues are a pool, not a line of runs. One is built at a time, and the next is picked from
the labels only when the last one is done.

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
  Note over N: Also looks daily at 09:17 UTC,<br/>when planning is removed,<br/>and on Run workflow

  alt Something is being built
    Note over N: Do nothing. That build<br/>looks again when it's done
  else Nothing is being built
    loop Until no issue is ready
      N->>I: Read the labels as they are now
      I-->>N: priority:high, then none, then priority:low,<br/>oldest first, skipping planning
      N->>H: Build that one issue
      H->>I: Label harness:in-progress
      Note over H: Claude builds it on harness/issue-n<br/>and runs typecheck, the tests of what changed and build
      H->>P: Push the branch and open the pull request
      H->>I: Label harness:pr-review-ready
      P->>C: Starts the checks
      C-->>A: Passed
      A->>M: Merge the pull request
      Note over M: Railway deploys main to beta
      A->>I: Close the issue and clear its harness label
      A->>R: Start it
      Note over R: Open or update<br/>"Release to prod"
      Note over H: Wait for the merge,<br/>up to 20 minutes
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
| Checks fail, or the branch conflicts | Leaves the pull request open and picks the next issue | Comment `@claude` on the pull request, or close it |
| The issue or pull request is labeled `no-automerge` | Leaves the pull request for you and picks the next issue | Review and merge it |
| Claude's session fails within 3 minutes, usually at a usage limit | Labels it `harness:failed` and **stops picking issues** | Wait for the daily look, add `harness:ready` to an issue, or run **Harness next** |
| You cancel a build | **Stops picking issues** | The same |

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
