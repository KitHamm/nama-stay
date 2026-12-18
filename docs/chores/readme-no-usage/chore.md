# Keep token usage and cost out of the README

## Why
The README is public. Its "Tokens and cost" section (between the `kit:usage` markers) lists per-agent token counts and
the estimated cost of building the project. The project keeps usage and cost files out of the public repo
(`docs/**/usage.md` is gitignored), so the README section contradicts that. Left alone, `/create-pr` regenerates it
every time.

## Change
Run `/write-readme --no-usage`. It removes the `## Tokens and cost` heading and the `kit:usage` block from `README.md`
and adds the `<!-- kit:usage off -->` marker, so later `/write-readme` runs (including from `/create-pr`) leave usage out.
No other README section changes, apart from whatever the tracker table needs to show this chore.

## Exceptions
none

## Risk
Very low: docs only. The marker is the only thing that stops the section coming back, so the reviewer checks it is
present and the `kit:usage` block is gone.

## Checklist
- [x] 1. Run `/write-readme --no-usage`: the `kit:usage` section is removed and `<!-- kit:usage off -->` is in README.md
- [x] 2. Confirm no token or cost figures remain in README.md
