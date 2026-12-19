# Working on KiranOS

Read [README](README.md), [PRD](docs/PRD.md) and [decisions](docs/DECISIONS.md) before changing behavior. This milestone covers documentation only. Begin implementation when requested.

- Keep confirmed requirements, proposals and unanswered questions distinct. Record a decision's rationale and affected documents when it changes. Preserve R identifiers.
- Keep the scheduler deterministic and independent of React, SQLite, system clocks, network calls and notification delivery. Supply time and policy explicitly.
- Treat proposals, approvals and execution as separate records. Preserve original and revised plans, explicit skips, correction history and conflict explanations.
- Never silently remove work, move fixed commitments or alter deadlines. Never trim reported sleep or reserve future sleep as spare capacity.
- Make routines, targets and life areas editable. Use synthetic fixtures. Avoid embedding personal defaults in logic.
- Keep private databases, logs, exports, backups and secrets outside Git. Review staged files and diffs for personal information. Ignore rules cannot protect tracked files.
- For future behavior changes, add scenario tests from [testing strategy](docs/TESTING_STRATEGY.md). For storage changes, document migration and restore behavior and test with disposable copies.
- Check affected links, requirement coverage and examples. Report checks actually performed and outstanding risks. Avoid unrelated changes.
