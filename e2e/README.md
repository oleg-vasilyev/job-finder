# `e2e/` — a different world, and it stays outside

Units prove the pieces and mock everything around them. That is the right default
and it can never prove the bot works, because the one thing it refuses to run is
the whole thing. So this folder plays scenarios against a **real
`src/telegram-listener.ts` process** on a real SQLite file, with a fake Telegram
and a fake board on the other end.

Run it with `npm run e2e`. It is **not a gate yet** — it becomes one when the
scenarios have gone a while without failing for reasons of their own.

`npm run e2e:watch` plays the same scenarios in a browser tab: the chat on the
left, the board on the right, so a card can be seen leaving Review and arriving
in Applied. It paces the run so a person can read it — `E2E_PACE_MS=300` to
hurry it along, `E2E_OPEN=0` to leave the browser alone.

Five scenarios, covering every button the bot puts in a chat and every state a
job passes through by hand:

| Scenario | What it plays |
|---|---|
| a job waiting in Review is approved | `/review`, Approve, the card moves, the approval card arrives |
| …is declined | Decline, the card is archived, the job is skipped, no package is built |
| a card dragged into Ready to approve is applied for | the board check notices unprompted, then Applied |
| an approval is cancelled with a reason | Cancel, the bot asks, a plain message answers, the reason lands on the card |
| the bot with nothing on the board | the empty column, `/help`, `/start`, a message that asks for nothing |

## The separation is structural, not a convention to remember

- It lives at the repository root — not in `src/`, not in `scripts/`. It has its
  own `tsconfig.json` and its own `vitest.e2e.config.ts`, so `npm test`, coverage,
  mutation and `eslint src scripts` cannot pick it up. `npm run e2e` is the only
  way in, and `npm run e2e:typecheck` is what type-checks it.
- **It imports nothing from `src/`.** Not a type, not a constant, not
  `copy.en.ts`. It knows the bot the way Telegram knows it: updates in, Bot API
  calls out. A harness that imported the copy table would assert a constant
  against itself. That is also why this folder uses **relative imports** — the `#`
  aliases are the app's, and this is not the app.
- Because it is outside `eslint src scripts`, the house rule against comments does
  not apply here. Explain the traps in place; there is no `PLAN.md` for a harness.

## What the bot talks to, and how each one is controlled

Five outside worlds, and a scenario has to be able to predict all of them:

| World | How the scenario controls it |
|---|---|
| Telegram | `TELEGRAM_API_ROOT` → the world's own port |
| Trello | `TRELLO_API_ROOT` → the same port, under `/trello` |
| The database | `DB_PATH` → a scratch file per Vitest worker |
| Mail | `GMAIL_*` left empty, so the mail check logs "skipping" |
| Claude, Chrome, playwright | not reached: a seeded job already carries a
  `package_dir`, and `presentForApproval` skips the whole packaging path for one |

The last row is why round one needs only two fakes. A scenario that wants the
packaging path will have to put a shim first on `PATH` — the same technique
`claude-cli.integration.spec.ts` uses — and point `chromePath` at a stub.

## One world per worker, and it outlives the file

A world is a port, a bot process and a database file, all three named by
`VITEST_WORKER_ID`. `isolate: false` in the Vitest config is load-bearing: with
isolation the module registry is rebuilt per file, so the world would be created
again per scenario file and race itself for the port.

## Two rules that keep the fakes honest

- **A fake records; it never decides.** It stores what the bot sent, answers
  questions about it, and knows nothing about jobs. The moment it does, a scenario
  is asserting against a second implementation.
- **It must refuse everything the real one refuses.** The fake Telegram answers
  `400` for an edit to a message it has never seen, for a message past 4,096
  characters, and for `callback_data` past 64 bytes — because a bot that grows
  past one of those has to fail here, or it passes here and fails in a real chat.

## The trap that cost the first evening

**The schema is primed by a process that ends on its own** — `schema-primer.ts`
loads the app's `connection.ts` in a short-lived `node -e`. It used to be primed
by starting the listener and stopping it again, and on Windows the stop did not
always land inside its grace period. The surviving listener went on polling the
same fake, took the update meant for the next scenario, answered nothing, and the
failure looked exactly like a bot that had ignored `/review`. It failed maybe one
run in three.

Two things came out of that and both stayed: nothing is killed that can be asked
to exit instead, and `stop()` escalates `SIGTERM` → `SIGKILL` and **throws** if
the process is still there, rather than carrying on and hoping.

## The watch page, and why there is no hub

FoolProof proxies its worlds through a hub because several of them play at once
and each dies with its Vitest worker. Here `fileParallelism` is off, so there is
exactly **one** world and one port — and the only thing the hub was really buying
is that the page survives the run. So `watch-live.ts` does that directly: it
starts the watch server *before* the run, spawns Vitest as a child, and keeps
serving the last snapshot afterwards. The interesting moment is usually the last
one, and a page served from inside the run goes blank exactly then.

Three things it does on purpose:

- **The world pushes a whole snapshot after every verb**, rather than a stream of
  changes. A stream needs the page to be right about what it already had, and a
  page that misses one message is wrong until it is reloaded.
- **The page is read-only.** FoolProof lets you drive its chat by hand; that is a
  second way to reach the bot and a second thing to keep honest. This one only
  shows.
- **Nothing in the watch may fail a scenario.** `npm run e2e` sets no port, so
  every report is a no-op, and a page that has been closed must not become a
  rejected promise inside a verb.

Both ends refuse the browser cache — `cache-control: no-store` on every response
and `{ cache: "no-store" }` on every poll. And anything that writes into the feed
writes into `feedShown` too: leaving it empty pins a notice in place, because the
next good poll computes the same empty string and decides nothing changed. Both
are FoolProof's scars, inherited rather than re-earned.

## Settling: how a verb knows the bot has finished

Each verb waits until the fake has no pending updates *and* has seen no Bot API
call for `QUIET_MS`. That belief holds only while the longest pause the bot takes
inside one piece of work is shorter than `QUIET_MS` — `/review` sleeps between
cards — so `settling.ts` reads `REVIEW_THROTTLE_MS` out of the source as text and
refuses to run if it has grown past the window. A silent coupling made loud.
