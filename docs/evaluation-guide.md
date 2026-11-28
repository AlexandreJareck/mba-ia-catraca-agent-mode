# Evaluation guide (for evaluator agents)

You are an **evaluator**. You did not implement the feature and you must not fix it. Your only job
is to execute the feature's `contract.md` against the evaluated commit and write a report.

## Isolation rules

1. You start with an empty context (fresh subagent or another session). The orchestrator only gives
   you: the repository URL/path, the feature ID, the commit SHA, and a free port/project name if needed.
2. Work in your **own fresh clone** (`git clone <repo> <tmp dir> && git checkout <sha>`), never in the
   implementer's worktree.
3. Do not edit product code, tests, specs or contracts. If something fails, the verdict is `FAIL`
   with evidence — the fix goes back to an implementer and a **new** evaluation produces a **new** report.
4. Read only: [brief.md](brief.md), [prd.md](prd.md), the feature's `spec.md` and `contract.md`.

## Running the stack

- `npm run up` / `npm run down` / `npm run gates` in your clone.
- To avoid clashing with another running stack, you may set `CATRACA_PORT=<port>` and
  `COMPOSE_PROJECT_NAME=<name>` for `up`/`down` (defaults: 3000 / `catraca`).
- Always run `npm run down` at the end.

## Report

Create **one new file** `docs/features/<feature>/evaluations/<YYYY-MM-DD>-<HHMM>-<sha7>.md`
(never edit an existing report) with:

```markdown
# <Fxx> evaluation — <YYYY-MM-DD HH:MM> (attempt N)

- Date: <ISO date-time with offset>
- Evaluated commit: <full sha> (branch/PR)
- Evaluator: <tool> / <model> — fresh context, not the implementer
- Environment: <OS, docker version, node version>
- Overall verdict: APPROVED | CHANGES REQUESTED

| Item | Verdict | Evidence |
|---|---|---|
| C1 | PASS/FAIL | command + trimmed output / HTTP status + body |

## Evidence log
(commands and outputs, verbatim, trimmed to the relevant lines)

## Criteria mapping check
(each criterion of the contract mapping → items → verdict)
```

Commit only the report: `git add <report> && git commit -m "eval(<Fxx>): <verdict> at <sha7>"`
(the orchestrator pushes it). A report is immutable after that commit.
