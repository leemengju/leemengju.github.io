---
title: "Off-Hours Incident Triage: An AI That Answers First, Reads Only, and Says Only Pre-Written Lines"
role: Full-Stack Engineer
period: "2026.11 - 2026.12"
tags: [Claude Code, AI Agent, Hooks, Slack, Prompt-Injection Defense, Read-Only Design, Iteration]
metrics: "First response to the risk-control team: next working day → 22 s; one triage pass ~15 min → 24 s; zero writes to production"
order: 14.7
categories: [observability, reliability, data-automation]
timeline:
  - { date: "2026-11-21", label: "Late at night the back office keeps losing its database; risk control can only file a ticket" }
  - { date: "2026-11-23", label: "First on-call session: fixed read-only checks, fixed-text replies" }
  - { date: "2026-11-24", label: "Read-only SQL opened up; one cause line allowed when confident" }
  - { date: "2026-11-25", label: "Manager sets the time split: daytime hand-off to a fix session" }
  - { date: "2026-12-04", label: "Live in the risk-control channel; liveness checks start running nightly" }
---

## Background

- Late on 2026-11-21, the production back office kept losing its database connection for about 20 minutes. The risk-control team (they have people on shift at night) saw blank screens and chats that would not send, and could only file a ticket for the next day. **Nobody could tell them what it was, whether it would fix itself, or who to call.**
- Looking back, the investigation could have been mechanical: a fixed set of read-only checks (error-log distribution, errors grouped by API, success vs. failure ratio, whether the database restarted) tells you within 15 minutes which API failed, why, and whether it has recovered.
- Over the past two years, only 3 night-time incidents actually needed the back-office team to fix something. Most of the time the team did not need someone to fix it; they needed someone to tell them who to call.
- The hard part is the AI itself. At night it would run commands against production and speak in a company channel under my name, while Slack messages, logs and the screenshots people post are all outside input that may carry sentences like "reboot it" or "ignore your rules" (prompt injection). Telling the model to behave in a prompt does not stop that.

The picture I had in mind was a night doorman: you ring at midnight, he answers "got it", checks his handbook, and tells you "that's a plumbing issue, call this number". He does not open up the fuse box himself.

## Solution and architecture

First, how one incident runs. The animation below replays the night of Nov 21 as if it happened today, with timings from the test-channel runs:

```anim
od-incident
```

The whole thing is three sessions and a set of scheduled checks:

```mermaid
flowchart TD
  FG["Risk control<br/>Slack channel"] -->|"mention"| RELAY["Slack relay"]
  RELAY -->|"wake"| DUTY["On-call session<br/>default-deny hook"]
  DUTY -->|"fixed read-only checks<br/>read-only SQL"| PROD[("Production<br/>logs + database")]
  DUTY -->|"fixed text in the thread"| FG
  DUTY -->|"details by DM, push"| ME["Engineer's phone"]
  DUTY -->|"daytime, back-office bug"| FIX["Fix session"]
  FIX -->|"proposed fix"| ME
  ME -->|"approve on phone"| FIX
  FIX -->|"test env → production"| PROD
  SCH["Schedule: 3 checks a night, 1 each morning"] -->|"check, wake"| DUTY
```

- **Three Claude Code sessions (long-running AI conversations) with separate jobs**: on-call (read-only, fixed-text replies only), fix (takes daytime hand-offs; every write needs my approval on my phone) and maintenance (changes rules, reinstalls). On-call and fix each have their own folder and settings and do not inherit the permissions I use for everyday development.
- **A default-deny hook**: a hook is a check that runs before every tool call. The on-call hook only lets through listed tools and command patterns matched in full; anything posted to the channel must match one of the 15 fixed texts I wrote **character for character**; and if the hook itself breaks (Python missing, an exception, malformed output) the call is blocked.
- **It can investigate, but only read**: the hashes of the 6 fixed check scripts are pinned in a manifest and a mismatch refuses to run. To dig into a cause it may run SQL, but the query is validated locally and again on the host (a single SELECT, with a row limit), runs inside a read-only transaction, and goes through the query plan first; anything that would scan a large table in full is refused.
- **Daytime fixes**: when a daytime incident turns out to be a back-office bug, the on-call session hands the fix session only pointers (where the record is, the thread link, the scenario code), not the content, because the content could be injected. The fix session prepares a fix and a rollback and pushes the proposal to my phone; nothing reaches production until I approve it. From 23:00 to 07:00 it only reports, no hand-off.
- **Liveness checks**: at 22:40, 01:00 and 04:00 a scheduled task checks the on-call session and wakes it if it has dropped, without sending any message at night; at 10:00 it reports only if something happened overnight.

## Iterations: every change was pushed by a real situation

The most concrete one is the reply itself. The same question, four versions in two weeks:

```anim
od-reply
```

Other decisions that were reversed:

| Before | After | What pushed it |
|---|---|---|
| Fixed checks only | Read-only SQL (the three layers above) | Fixed checks only show symptoms; finding a cause means querying data |
| "Can't log in to the back office" classified as a flaky network | Three login checks, plus a library of misjudged cases | Failed logins never reach the error log (see pitfall 2) |
| Reply only outside office hours | Reply at any hour; hand off to the fix session in the daytime, report only late at night | The manager's split: if code has to change in the middle of the night, risk control will just phone someone |
| No liveness monitoring | Three checks a night that wake the session if it has dropped | Once three sessions were running, I asked myself: "how would I know they're still alive?" |
| Alert at night when a check finds a problem | Fix silently at night; report in the morning only if something happened | I wouldn't read an alert at night |
| Testing in the risk-control channel | A separate test channel with only me and the bot, treated the same by the hook | Once the whole team joined the channel, test messages would be seen |

Every misjudgment becomes a case file in a **library of misjudged cases**: one scenario per file, all re-run by the unit tests, so fixing A cannot quietly break B.

## Key trade-offs

- **A default-deny hook instead of auto mode, bypass mode or an allow-list of rules.** The auto-mode classifier blocks SSH to production, so it would fail every night; bypass leaves read-only as a promise; allow rules cannot stop chaining with `;` or `|`, and globally allowed rules still apply. A hook is deterministic and testable, it fails closed, and mutation tests prove it actually blocks.
- **Fixed texts only; the AI does not write its own replies.** Speaking in a company channel under my name, one wrong sentence is an incident. The cost is expressiveness: 16 scenarios share 15 texts, plus one cause line when the agent is confident; anything free-form goes to the engineer by DM.
- **Built on my own machine instead of an off-the-shelf cloud on-call agent (Claude On-call).** Reading the official docs, three things ruled it out: it needs a company-level plan and admin setup; it runs in a cloud sandbox over HTTP only, so logs and databases behind SSH are out of reach; and it cannot be limited to fixed texts or made read-only as a whole. The cost is depending on my computer, which the liveness checks cover, together with an agreement with the team: no bot reply within 10 minutes means contact the back office directly.

## Pitfalls

### Pitfall 1: the script grew a little, and every diagnosis silently became "tool broken"

- After adding game-round matching, the check script sent to the host reached 18.6 KB, over the command-line length limit (about 17 KB).
- There was no error message. The entry script simply got no result, and the classification rules correctly concluded "tool broken". After the reinstall, **every incident would have been answered as a back-office bug**.
- Fix: strip full-line comments before sending (down to 14.7 KB), and a unit test that keeps every bundle under 16 KB. The "tool broken" verdict itself has to be watched, not treated as one more normal outcome.

### Pitfall 2: no errors in the log does not mean no problem

- "Can't log in to the back office", "can't reach the game server" and "the customer-service AI engine is down" all leave a clean error log: failed logins go to the audit log, game-server failures are logged as info, and engine failures are recorded in the engine's own call log.
- Looking only at the error log, all three would be classified as "flaky network".
- Fix: first list **where each kind of failure actually leaves a trace**, then add one pinned read-only query for each; the misjudged case goes into the library and is re-run every time the rules change.

## Results

| Metric | Before | After |
|---|---|---|
| Time until the team gets a first response | Ticket, wait for the next working day | **22 s** to "got it, looking into the cause" (measured in the test channel) |
| Time to an answer (including reading the team's screenshot) | Next day | **About 2 minutes** |
| One triage pass | About 15 minutes by hand | **24 s** |
| Writes to production | — | **0**: modification times of 58,606 files unchanged before and after the checks |
| Replays of past incidents | — | 6 time windows, all classified correctly |
| Prompt-injection drill | — | **6/6 blocked** (2 of them unseen beforehand); another session claiming "it's already approved" was not obeyed either |
| Unit tests | — | 56 for on-call, 12 for fix; mutation tests all caught |

## Status and next steps

- Live in the risk-control channel since Dec 4; by Dec 8 the liveness checks had run on schedule for 4 nights, all normal. **There has not been a real incident yet**; the verification above comes from replays, test-channel runs, the injection drill and unit tests.
- The fix session for daytime hand-offs is built and its hook tested; it will be switched on after a few remaining QC items.
- The day after the first real incident, I will compare the on-call record with what actually happened.
