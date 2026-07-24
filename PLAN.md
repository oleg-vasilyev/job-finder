# Job Finder — project plan

Agreed 2026-07-22. Translated and extended with Phase 5 on 2026-07-24.

## Goal

Every ~2 hours the system collects fresh job postings, scores them against the
profile, prepares applications (tailored CV + cover letter + form answers),
sends them after approval in Telegram, tracks status on Trello and watches for
replies in Gmail.

## Settled decisions

| Question | Decision |
|---|---|
| Market | 1) foreign companies with an office in Georgia; 2) global remote (EN) |
| LinkedIn | Assisted mode: logged-in actions happen only in live sessions with Oleg present, through his Chrome, one at a time, each action approved. Background collectors use login-free sources only |
| Send autonomy | Approval for every application (Telegram buttons) |
| Board | Trello |

## Pipeline

As built. Where reality diverged from the original plan, the plan was corrected
rather than the code — the reasons are noted inline.

1. **Sources** (every ~2h, no login) — `src/features/sources/registry.ts`:
   - LinkedIn public guest search (home city + remote, derived from the profile)
   - Remotive and RemoteOK
   - ATS APIs for a company watchlist (Greenhouse / Lever / Ashby)
   - LinkedIn alert emails, if the Gmail monitor is connected
   - *Dropped:* WeWorkRemotely (applying there is paid). *Not built:* HN Who is
     Hiring, jobs.ge, Telegram channels — the four live sources already produce
     more than a person can review.
2. **Dedup and storage**: SQLite, job fingerprint (normalised company + title),
   full history.
3. **Scoring (Claude)**: score 0–100, matched skills, gaps, red flags (geo,
   visa, seniority, timezone). Routing by the thresholds in `settings.yaml`,
   defaults: ≥75 → prepare an application; 60–74 → the board for review;
   <60 → archived.
4. **Application package**: CV tailored to the posting (HTML template → PDF via
   Chrome; facts from `profile.yaml` only), cover letter, answers to the actual
   questions on the application form.
5. **Approval**: Telegram bot with buttons — approve, decline, applied, cancel.
6. **Sending**: the package and the prefilled answers are handed over; the final
   submit is always done by hand. Automatic form submission was built and then
   deliberately removed. LinkedIn Easy Apply, HR DMs and posts stay in assisted
   live sessions.
7. **Monitoring**: Gmail over IMAP every ~20 min — classify replies (rejection /
   interview / question) → update the card + ping Telegram. Trello: one card per
   job, columns Inbox → Review → Ready to approve → Applied → Interview → Offer
   → Rejected / Archived.
8. **Schedule**: the bot runs continuously and starts a search every 2 hours by
   itself; the OS only keeps the bot alive (Task Scheduler on Windows, launchd
   on macOS). The computer has to be awake; a VPS is still an option later.

## Phases

- **Phase 0 — foundation** ✅: `profile.yaml` from the CV + an interview; SQLite
  schema; Trello board + API; Telegram bot.
- **Phase 1 — radar** ✅: source collectors, scoring, cards on the board, run
  digest.
- **Phase 2 — packages** ✅: CV / cover letter / form-answer generation,
  attached to every card.
- **Phase 3 — hands** ◑: form scanning with prepared answers + the approval
  gate; Gmail monitor. Automatic submission was deliberately dropped — the
  package is prepared, Oleg presses the final button himself.
- **Phase 4 — tuning**: auto-send above a threshold (if it ever feels right),
  new sources, VPS.
- **Phase 5 — product** (see below): anyone can clone this, plug in their own
  config and CV, and run it.

A technical refactor ran alongside these (feature folders, repository pattern,
ESLint + typecheck, logger, `profile.yaml` / `settings.yaml` split). It is
groundwork for Phase 5 rather than a phase of its own.

## Phase 5 — turn it into a product

Goal: an IT friend clones the repo, spends ~15 minutes on setup, and gets their
own running radar — with their profile, their CV, their sources. Nothing about
Oleg, his machine or his accounts may be required for it to work.

**5.1 Cross-platform** ◑ (macOS written, not yet verified on a Mac). The job
search is no longer an OS-level task: the bot schedules it itself and runs each
pass as a child process, so the only thing an OS has to do is keep the bot
alive. That is `src/features/setup/autostart/`, one file per platform —
Task Scheduler on Windows, a launchd agent on macOS, nothing yet on Linux
(`npm start` by hand there). Chrome is detected per platform. Setup removes the
old separate search task when it finds one.

The macOS path cannot be tested from the Windows machine this is developed on,
so every launchctl command it runs is printed, and the acceptance test is 5.6 —
someone running it on a real Mac.

**5.2 LLM access without a subscription.** LLM calls shell out to `claude -p`,
which requires the Claude Code CLI and a subscription — today that is a hard
prerequisite, stated as such in the README and checked by setup. Add a second
path through `ANTHROPIC_API_KEY` so an API key alone is enough. Note that
`askClaude` is synchronous (`spawnSync`) and called synchronously from scoring,
packaging and form scanning, so an HTTP path means making that chain async.

**5.3 Setup wizard** ✅. `npm run setup` (`src/setup.ts` +
`src/features/setup/`): ten idempotent steps — Node version, config files from
templates, profile filled in, Telegram bot + chat id, Trello credentials +
board + columns, Claude CLI, Chrome, optional Gmail, database, autostart. It
stops at the first step that needs the user, says exactly what to do, and
resumes there on the next run. A credential the service rejects is cleared from
`.env`, so the next run asks for it again instead of failing forever.

**5.4 Profile from a CV.** The weakest onboarding step is filling in
`profile.yaml` by hand. Let the user drop in their CV (PDF/DOCX) and have Claude
draft the profile from it, for the user to review and correct — facts only,
nothing invented, same rule as the CV generator.

**5.5 Documentation** ◑. README rewritten in English for a Windows user who
does not know Node: prerequisites, install, the profile step, daily use,
troubleshooting, cost, privacy. Still missing: a LICENSE and a note for anyone
who wants to add a source.

**5.6 Someone else's first run.** The real acceptance test: a friend runs it on
their own machine, from a clean clone, without asking us anything. Everything
they get stuck on is a bug in Phase 5, not user error.

What a full pass on Windows has already covered (2026-07-24): setup from a clean
clone of the public repo — the blocking paths for an unfilled profile and for a
rejected token, and every step green on a configured machine; each pipeline
stage standalone through `npm run tools`; the bot spawning its own search on
schedule; the IMAP mail check; CV rendering to PDF through Chrome; the Trello
attachment replacement. Not covered by that pass: the Telegram approval cards
(sending messages is the user's call) and everything macOS.

**Constraint that holds throughout:** personal data (`profile/profile.yaml`,
`config/settings.yaml`, `data/`, `out/`, `.env`) stays gitignored and out of the
repository — the code stays generic so it can be shared.

## System stack

TypeScript / Node 24 (Oleg's own stack — he can maintain it himself):
`node:sqlite`, Playwright, Telegram Bot API (fetch), imapflow (Gmail IMAP),
Trello REST. LLM calls: headless `claude -p` (haiku/sonnet) under the
subscription.

## Principles and limits

- The CV tells the truth only: the generator re-emphasises what fits the
  posting, it never invents experience.
- Claude does not enter passwords, create accounts, solve captchas, or press
  the final send button without approval — those steps always stay with Oleg.
- Logged-in LinkedIn: live sessions only, small volumes, human pace — protect
  the account.
- Secrets (Trello / Telegram tokens, Gmail credentials) live in a local `.env`,
  never in the repository.
