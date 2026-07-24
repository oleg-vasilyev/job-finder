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

1. **Sources** (every ~2h, no login):
   - LinkedIn alerts for saved searches → arrive in Gmail, parsed there
   - LinkedIn public guest search (Georgia geo + remote filters)
   - ATS APIs for a company watchlist (Greenhouse / Lever / Ashby and others) —
     international companies with offices in Tbilisi/Batumi plus interesting
     remote-first ones
   - Remote boards: Remotive, RemoteOK, WeWorkRemotely, HN Who is Hiring
   - jobs.ge and other local Georgian boards (added as we find them)
   - Telegram channels: Georgia / relocation / remote job feeds (list TBD)
2. **Dedup and storage**: SQLite, job fingerprint (company + title + location /
   canonical URL), full history.
3. **Scoring (Claude)**: score 0–100, matched skills, gaps, red flags (geo,
   visa, seniority, timezone). Routing: ≥80 → prepare an application; 60–79 →
   "Review" column; <60 → archive. Thresholds calibrated after the first week.
4. **Application package**: CV tailored to the posting (DOCX template → PDF;
   facts from `profile.yaml` only), cover letter, form answers, a draft DM for
   HR posts.
5. **Approval**: Telegram bot with "send / fix / skip" buttons.
6. **Sending**:
   - Simple ATS forms (Greenhouse/Lever/Ashby, no accounts) — Playwright
     autofill after approval
   - Workday and anything with personal accounts or captchas — package plus a
     link, final step by hand
   - LinkedIn Easy Apply, HR DMs, posts — assisted live session only
7. **Monitoring**: Gmail API every ~20 min — classify replies (rejection /
   interview / question) → update the card + ping Telegram. Trello: one card per
   job, columns Inbox → Review → Ready to approve → Sent → Interview → Offer /
   Rejected / Archive.
8. **Schedule**: Windows Task Scheduler on this machine (the computer has to be
   on); possibly a VPS later.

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

**5.2 LLM access without a subscription.** LLM calls currently shell out to
`claude -p`, which requires the Claude Code CLI and a subscription. Add a second
path through `ANTHROPIC_API_KEY` with auto-detection, so someone with just an
API key can run it too.

**5.3 Setup wizard** ✅. `npm run setup` (`src/setup.ts` +
`src/features/setup/`): ten idempotent steps — Node version, config files from
templates, profile filled in, Telegram bot + chat id, Trello credentials +
board + columns, Claude access, Chrome, optional Gmail, database, Windows
scheduled tasks. It stops at the first step that needs the user, says exactly
what to do, and resumes there on the next run.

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
