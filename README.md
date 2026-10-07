# Job Finder

A personal job-search radar that runs on your own PC.

Twice a day it collects fresh postings, scores each one against your
profile with Claude, puts the good ones on a Trello board, writes a tailored CV
and cover letter for the best ones, and asks you in Telegram before anything is
sent. It never applies on its own — you press the button.

Everything runs locally. Your CV, your profile and your tokens stay on your
machine; nothing is uploaded anywhere except the job text that goes to Claude
for scoring.

---

## What you need before you start

Set aside about 20 minutes. You will need:

| | Why | Where |
|---|---|---|
| **A Windows PC or a Mac** | it has to be awake for the search to run | — |
| **Node.js 24+** | runs the project | https://nodejs.org (take the LTS installer, click through) |
| **Google Chrome** | renders your CV to PDF | https://google.com/chrome |
| **A Telegram account** | approval buttons and notifications | phone app |
| **A Trello account** | the board with your job pipeline | https://trello.com (free) |
| **A Claude subscription** | scoring and writing | the [Claude Code CLI](https://claude.com/claude-code), installed with `npm i -g @anthropic-ai/claude-code` and logged in once. An API key is not enough yet — everything goes through the CLI |
| **Your CV** | so you can fill in your profile | — |

A Gmail account is optional: connect one and the bot will also watch for
replies from employers and pick up LinkedIn job alerts.

---

## Install

Open a terminal — **Command Prompt** on Windows (press Win, type `cmd`, Enter),
**Terminal** on a Mac (Cmd+Space, type `terminal`, Enter) — and run:

```bash
git clone https://github.com/oleg-vasilyev/job-finder.git
```

Then:

```bash
cd job-finder && npm install && npm run setup
```

`npm run setup` is a wizard. It walks ten steps, tells you what it found at
each one, and stops as soon as it needs something from you — with instructions
for that exact thing. Fix it, run `npm run setup` again, and it picks up where
it left off. Running it repeatedly is safe and expected.

```
[1/10] Node version: Node 24.13.0
[2/10] Config files: created .env, profile/profile.yaml, config/settings.yaml
[3/10] Your profile: profile.yaml still holds the example data

  → Open profile/profile.yaml and replace every field with your own data.
  → This file is the only source of facts for scoring and for your CV.
  → Then run setup again.

Stopped at step 3. Do the above, then run `npm run setup` again.
```

The one step that takes real effort is **your profile**. Open
`profile/profile.yaml` in any text editor and describe yourself: name, city,
stack, the roles you want, your work history, your salary floor, your
dealbreakers. The file is commented throughout, and `profile.example.yaml`
next to it is a filled-in example. Take your time here — everything downstream
reads this file, and the CV generator is allowed to use these facts *only*. It
re-emphasises them per job, and never invents anything you didn't write.

The wizard handles the rest: it creates your Telegram bot connection, creates
the Trello board with its columns, finds Chrome, sets up the database, and
offers to start the bot automatically when you log in — through Task Scheduler
on Windows, through launchd on a Mac.

---

## Daily use

Once setup finishes, there is nothing to run by hand. The bot starts when you
log in, restarts itself if it ever crashes, and searches for jobs every two
hours on its own. You live in two places:

**Telegram.** Every morning at 11:00 a report covers the last 24 hours: how many
postings were seen, what share passed the keyword filter, how many were new, and
how many reached the board. A quiet day says so in as many words, so silence
always means something is wrong rather than "nothing found today".

The bot also messages you when something breaks in a way you have to fix — a
rejected token, a Claude CLI that isn't logged in, a search that keeps dying. A
brief network outage is not one of those: it only speaks up if the failure is
still going after 45 minutes, and never repeats the same alert within 6 hours.

New matches arrive as a digest. When a job is ready for a
decision you get a card with buttons: approve, decline, mark as applied. You
can also send the bot a link to any job posting and it will pull it in, score
it and put it on the board. `/help` lists what it understands.

**Trello.** One card per job, moving through `Inbox → Review → Ready to
approve → Applied → Interview → Offer → Rejected / Archived`. Drag a card into *Ready to
approve* and the bot picks it up within a minute, builds the application
package if it doesn't exist yet, and pings you. The tailored CV and cover
letter are attached to the card as files.

Applications are never submitted automatically. You get the PDF and the
prefilled answers, and you press send yourself.

Two commands you may still want:

```bash
npm start
```

```bash
npm run search
```

The first runs the bot in the current window (useful to see what it's doing, or
if you skipped the autostart step). The second searches for jobs right now
instead of waiting for the two-hour timer.

**The console window.** On Windows the bot runs in a console window showing its
log. If you'd rather not see it, setup offers to hide it — then it runs in the
background and writes to `data/bot.log` instead. To change your mind later:

```bash
npm run tools -- autostart
```

On a Mac there is never a window; the log is `data/bot.log` and
`data/bot.error.log`.

---

## When something looks wrong

Run `npm run setup` again first — it re-checks every connection and tells you
which one broke.

**"It sent me nothing at all today."** The 11:00 report goes out even on an
empty day, so no report means the bot itself was down. Check `data/bot.log`: if
it stops mid-day, the bot was killed — `npm run tools -- autostart` re-registers
it. Laptops are the usual culprit, which is why autostart is set to keep running
on battery.

Anything else lives behind one command:

```bash
npm run tools
```

It prints the list: run a single pipeline stage (`collect`, `score`,
`publish`…), print what's on the board, re-render a PDF, mark a job closed,
send yourself a test message. Run one with `npm run tools -- score`.

To see more detail from any command, set the log level — `set LOG_LEVEL=debug`
first on Windows, or on a Mac:

```bash
LOG_LEVEL=debug npm run search
```

---

## Tuning it

- **`profile/profile.yaml`** — who you are and what you want. Change it
  whenever your targets shift; scoring and CVs follow immediately.
- **`config/settings.yaml`** — how the machine runs: which Claude model, the
  score thresholds that decide what reaches the board, the list of companies
  whose career pages to watch, keyword filters. Every value is optional and
  commented.

The searches are derived from your profile rather than configured: your main
framework becomes the keywords, your city scopes the local search, and the same
stack is searched again fully remote. If you target management roles, those are
searched too. So the usual answer to "it is finding the wrong jobs" is to fix
the profile, not the settings.

When you do want to override, the two pairs behave differently on purpose:
`include` and `exclude` **replace** the derived lists outright, while
`extraInclude` and `extraExclude` are **appended** to them — so you can add one
niche pattern without restating your whole stack.

Both files are gitignored. The templates next to them
(`*.example.yaml`) are what ships in the repo.

---

## What it costs

Claude usage only. Scoring goes out in batches of eight jobs per call, and a
full application package (CV + letter + form answers) is one larger call. Both
use Sonnet by default; switching `llm.scoringModel` in `config/settings.yaml`
to `haiku` makes scoring noticeably cheaper at some cost in judgement, and
`llm.scoringEffort` / `llm.packageEffort` trade the same way — the levels are in
`config/settings.example.yaml`. It all
runs through the Claude CLI, so it comes out of your subscription quota — no
separate bill, but a heavy day of searching can eat into it.

---

## How it works

`PLAN.md` has the full picture. The short version:

```
sources → dedup in SQLite → score with Claude → Trello card
        → application package → your approval in Telegram → you apply
```

Sources are login-free: public LinkedIn guest search, Remotive, RemoteOK, the
public ATS boards (Greenhouse, Lever, Ashby) of companies you list, and
LinkedIn alert emails if you connect Gmail. Nothing logs into LinkedIn on your
behalf.

The code is TypeScript run directly by Node — no build step. `CLAUDE.md`
describes the architecture and the rules the code follows.

**Adding a source** is the most likely thing you'll want to change. Write one
file in `src/features/sources/` that exports a function returning `RawJob[]`
(copy `remotive.ts` — it's the shortest), then add a line to the list in
`registry.ts`. Nothing else changes: dedup, the keyword pre-filter, scoring and
the board all work off that shape.

---

## Privacy and safety

- Your profile, CV, database and tokens live in gitignored files on your PC.
- The bot never enters passwords, never creates accounts, never solves
  captchas, and never presses a final submit button.
- Job text is sent to Claude for scoring; that is the only data that leaves
  your machine.

---

## Working on the code

Skip this unless you are changing the bot. [CLAUDE.md](CLAUDE.md) has the
conventions, [PLAN.md](PLAN.md) has what the bot does and why, and
[TECH-DEBT.md](TECH-DEBT.md) has what is deliberately unfinished.

| Command | What it does |
|---|---|
| `npm run setup` | the install wizard, safe to re-run |
| `npm start` | run the bot in this window |
| `npm run search` | one search pass, now |
| `npm run tools` | the occasional utilities; lists itself with no argument |
| `npm run check` | the gate: `lint`, `typecheck`, `docs:check`, `test` |
| `npm run lint` | ESLint, which is where the conventions are enforced |
| `npm run lint:fix` | the same, applying what it can fix |
| `npm run typecheck` | `tsc --noEmit` — there is no build step |
| `npm run docs:check` | resolves every link between these documents |
| `npm test` | every spec once |
| `npm run test:unit` | the same, without the integration specs |
| `npm run test:watch` | re-runs as you edit |
| `npm run test:coverage` | coverage, written to `reports/` |
| `npm run test:mutation` | raw Stryker; give it a `-- --mutate <slice>` or it times out |
| `npm run test:mutation:all` | the whole tree, a feature at a time; slow, once before a tag |
| `npm run test:mutation:changed` | mutation over the current diff only |
| `npm run e2e` | whole scenarios against a real bot process and a fake Telegram |
| `npm run e2e:watch` | the same, paced, with the chat and the board in a browser tab |
| `npm run e2e:typecheck` | `tsc` over `e2e/`, which the root config does not cover |

There is no build step: Node runs the TypeScript directly, which is why every
import carries its `.ts` extension.

---

## License

MIT — see [LICENSE](LICENSE). Use it, change it, share it.
