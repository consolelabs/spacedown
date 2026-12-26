# Why the rules are there

The rules are in [AGENTS.md](../../AGENTS.md), and nowhere else. This page gives the reason for each one that carries an ID; the IDs are those of Repokit. A rule that comes or goes there does so here in the same PR.

| Rule | Why |
|---|---|
| BLD-03 | A commit on `main` skips the review. The guard says so at the moment of the mistake, with the fix. |
| BLD-07 | The agent guard sees Claude Code only. A git hook sees every agent and every person. |
| CI-01 | The check scripts come from `main`, so no PR changes what judges it. |
| CI-05 | A script nobody owns is a script nobody repairs. |
| CI-09 | A fork PR is code of a stranger. It runs on a hosted Mac that is thrown away, never near our keys. |
| MRG-02 | The title becomes the commit subject on `main`. |
| MRG-03 | A script refuses a draft, a red check and a conflict, whoever runs it. |
| MRG-04 | Some changes cannot be taken back once people have them. A person decides these before the work starts. This repo has one maintainer, whose merge is the yes. |
| MRG-06 | A PR that edits a guard could edit the refusal that would stop it. So a person reads it and names the exact head. |
| PLAN-04 | A PR that names its issue keeps the issue list true. The marker with a reason is for work that has none. |
| REL-01 | Two PRs that both edit the top of `CHANGELOG.md` always conflict. Two small files never do. |
| VER-01 | CI should confirm what the author knows already. |
| VER-02 | A maintainer can run the proof again. A test that never went red proves nothing. |
| VER-05 | A `no-proof:` line without a real reason is a skipped check in disguise. |
