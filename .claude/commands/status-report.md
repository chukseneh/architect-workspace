---
description: Generate a project status report from the repo's own tracking files and git history
argument-hint: [days-to-cover, default 7]
allowed-tools: Read, Glob, Grep, Bash(git log:*), Bash(git status:*), Bash(git diff --stat:*), Bash(date:*), Write(docs/status-reports/**)
---

Produce a status report for the AI Healthcare Operations Command Centre (NEXUS AI).
Reporting window: the last **$ARGUMENTS** days. If `$ARGUMENTS` is empty, use 7.

This command is read-only except for one file: the saved report in step 5.
Do not edit tracking files, tick criteria, commit, or push.

# WHY: a status report that changes the status it reports on can't be trusted.

## 1. Gather the facts (sources of truth, in priority order)

- `.colaberry/progress.json`: per-story acceptance criteria (`criteria[].passed`),
  `verification`, `notes`, `updated_at`.
- `.colaberry/plan.json`: `releases[]` (name, goal, `starts_on`/`ends_on`,
  `story_ids`) and the demo date if present.
- `.colaberry/manifest.json`: `generated_at`, used for data age.
- `docs/STORIES.md`: release grouping and "waits on" dependencies.
- `PROGRESS.md`: session log. Read only the entries dated inside the window.
- Git:
  - `git log --since="<N> days ago" --pretty=format:"%h %ad %s" --date=short`
  - `git status --short`
  - `git diff --stat`

Run `date +%Y-%m-%d` for today's date. Do not assume it.

## 2. Recount; don't copy

Work out stories verified, criteria passed and criteria total yourself from each
story's `criteria[]`. Then compare your numbers with the `totals` block in
`progress.json`. If they differ, say so under **Data integrity**.

# WHY: the summary block can drift from the per-story data. A report that
# copies the summary passes that drift along without anyone noticing.

Also flag:
- `manifest.json` `generated_at` older than 7 days (stale data).
- Uncommitted or untracked files, especially databases, `.env` files and logs.
- Stories whose ticked criteria in `docs/stories/STORY-XXX.md` don't match
  `progress.json`. Check only the stories that changed in the window.

## 3. Classify each release

For each release in `plan.json`, give one status:
- **Done**: every story in it has all criteria passed.
- **On track**: work in progress and `ends_on` is in the future.
- **At risk**: `ends_on` has passed and criteria are still open, or it is
  blocked by an unfinished story.
- **Not started**: no criteria passed.

## 4. Write the report in this exact structure

```
# Status Report: <project name>
**Period:** <start date> → <today>  ·  **Generated:** <today>

## Headline
One or two sentences a non-technical stakeholder can read on their own.

## At a glance
| Metric | Value |
| Stories verified | x / y |
| Acceptance criteria passed | x / y |
| Commits this period | n |
| Uncommitted changes | n files |

## Releases
| Release | Window | Status | Stories |

## Done this period
Bullets drawn from PROGRESS.md entries and commit subjects in the window.
Cite the commit hash or session ID for each one.

## In progress / next
Open criteria, quoted word for word, with their story ID.

## Risks & blockers
Anything from step 2 or 3, plus limitations written in PROGRESS.md
"Notes" / "Verification" fields during the window.

## Data integrity
Mismatches, stale data and uncommitted files from step 2. Write "None found"
if that is true.
```

Rules:
- Every number must come from a file or command you actually read. If a source
  is missing or won't parse, write "unavailable (<reason>)". Never estimate.
- Quote acceptance criteria exactly; don't paraphrase them.
- If nothing happened in the window, say so. Don't pad the report.

# WHY: this project's trust rule is "never show a number the project
# hasn't produced". That rule applies to reports as much as to dashboards.

## 5. Save and show

Save the report to `docs/status-reports/status-<today>.md`, overwriting any
file of the same name. Then print the full report as your final response.
