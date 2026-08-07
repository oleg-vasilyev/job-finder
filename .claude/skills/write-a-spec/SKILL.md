---
name: write-a-spec
description: Write or rewrite a test in job-finder — what to mock, how to shape a stub, how to name a case, and how to read a surviving mutant. Use whenever adding a *.spec.ts, changing an existing one, or judging whether a spec is testing the file it names.
---

# Writing a spec

A spec tests **one file**, and everything that file imports is mocked. Third
party code is never exercised in a unit — the one rule with no exceptions.

## The shape

```ts
import { describe, expect, it, vi, beforeEach } from "vitest";
import { RepositoryStub } from "#shared/repository/repository-instance.stub.ts";

const repository = new RepositoryStub();

vi.mock("#shared/repository/repository-instance.ts", () => repository.module);

const { theSubject } = await import("#feature/io/the-subject.ts");
```

Two things about that last line, and both cost a debugging session to learn:

- **The subject is imported with a top-level `await import(...)`.** `vi.mock`
  factories are hoisted above the `const`s that build the stubs, so a normal
  import gives "Cannot access 'x' before initialization".
- **`vi.mock` factories are untyped.** That is why a stub exists at all: it
  exposes a `module` field typed `typeof import("…")`, so the mock cannot drift
  from the real module in silence. An inline `() => ({ foo: vi.fn() })` compiles
  forever after the real module has changed shape.

## A fake never reimplements what it replaces

This is the mistake to watch for, and it hides in a one-liner:

```ts
// wrong: the spec now knows how requireEnv resolves a key
requireEnv: (env: Record<string, string>, key: string) => env[key],
```

The test then passes because the *fake* works. Replace the behaviour with a spy
and assert the fact you actually care about — that the subject asked for the right
key out of the environment it loaded:

```ts
expect(env.requireEnvSpy).toHaveBeenCalledWith(env.loaded, "TRELLO_TOKEN");
```

If a fake needs an `if`, a lookup or a loop to satisfy its caller, it has stopped
being a fake and started being a second implementation. A fake that lowercased its
own input once turned a case named "should not add the same company twice" into an
assertion about `String.prototype.toLowerCase`.

## Stubs

Everything mockable has one, and specs use it instead of a hand-written fake —
everything in `shared/`, and every feature entry point. A stub sits next to its
subject as `*.stub.ts`, not in a test folder.

**A fake never contains logic.** If it needs an `if`, a lookup or a loop to
satisfy its caller, it has become a second implementation, and the test then
passes because the fake works. Give it a fixed return and assert on the call.

Where a stub's return value has to be recognisable, make it *say so* rather than
look plausible: `html-escape.stub.ts` wraps its input in `«…»`, so a spec can
prove a value went through escaping rather than merely came out looking similar.

## Naming a case

`it("should …")`, describing behaviour in the language of the feature, not of
the code:

- good: `should drop the legal notice the feed opens with`
- bad: `should return [] when payload[0].position is undefined`

The name is the failure message. When it breaks at 2am, it has to say what the
bot got wrong, not which line threw.

## Assertions that defeat themselves

Caught repeatedly in this repository, each one a test that passed while proving
nothing:

- `expect(() => f()).toThrow(/e{500}/)` passes on two thousand characters.
  Assert the bound, not a pattern that a larger value also satisfies.
- **A range wide enough to hold the bug.** Asserting that a jittered throttle
  waits between 3000 and 5500 passes for `3000 + random()/2500` exactly as
  happily as for `3000 + random()*2500` — the mutation gate says so and the
  test does not. Pin the randomness (`vi.spyOn(Math, "random")`) and assert
  each end exactly.
- A test that computes its expectation from `process.platform` passes on both
  platforms and checks neither. Stub the platform and assert the constant.
- `vi.stubEnv(name, "")` does **not** trigger a `??` fallback — an empty string
  is not nullish. Pass `undefined` to delete the variable.
- `vi.clearAllMocks()` clears calls but **not** implementations. A
  `mockRejectedValue` set in one test leaks into the next; re-set the resolved
  value in `beforeEach`.
- `resolve()` uses the *host* separator, so a simulated macOS path comes out
  `D:\Users\…` on Windows. Assert with a separator-agnostic `[\\/]`.
- **A stubbed `process.exit` returns, and the real one never does.** The module
  under test carries on past the guard, so a case asserting "nothing ran after
  the exit" is asserting about code only the spec can reach. Make the stub
  throw and swallow that one error at the import.
- **Asserting a value that equals the fallback.** A spec reading real settings
  checked `thresholds` was `{prepare: 75, review: 60}` — which is exactly what
  `deriveConfig` returns for a file it never read. The assertion cannot tell a
  parsed file from a missing one. When a test says a value came from somewhere,
  pick one the default could not produce, or the test names a source it never
  checked.
- **Asserting the arguments of a command without asserting the command.**
  `execFileSync("", ["/query", "/tn", NAME])` passes a test that reads only
  `args`; assert the whole call. The same shape hides in paths — a pattern
  matching only the basename cannot tell `/project/src/listener.ts` from
  `/project/listener.ts`, so assert the directory too.

## Reading a surviving mutant

**A surviving mutant is not automatically a missing test.** Check three things
before writing one:

1. **A module-scope statement is a static mutant.** A spec that imports its
   subject once never re-evaluates those lines, so they survive whatever they
   are changed to. Rebuild the module per test with `vi.resetModules()` and a
   dynamic `import()`.
2. **The mutant may be equivalent.** A guard the type system needs and the
   runtime cannot reach; arithmetic on `undefined`, where `NaN` compares false
   either way; a change a later step absorbs, such as a looser regex whose
   result `collapseWhitespace` normalises back. `TECH-DEBT.md` lists the classes
   already diagnosed — read it before spending a run re-deriving one.
3. **The code may be dead.** The honest fix is deleting it.

Only if none of those apply is it a missing test.

## Integration specs

Named `*.integration.spec.ts`, and excluded by `npm run test:unit`:

| Spec | The seam |
|---|---|
| `sqlite-repository.integration.spec.ts` | the SQL itself, against a temporary database |
| `schema.integration.spec.ts` | migrating a database that already exists |
| `config-examples.integration.spec.ts` | the settings and profile a new user is handed |
| `claude-cli.integration.spec.ts` | `spawnSync` with `shell: true`, against a shim on `PATH` |
| `inbox.integration.spec.ts` | real `.eml` messages through the real `mailparser` |

**The bar is not "a bug got through the units" — it is that a unit cannot state
the fact at all.** Because everything a unit imports is mocked, a unit can only
assert *our guess* about a dependency, and a wrong guess stays green forever.
Proved deliberately: `schema.ts` decides a column already exists by matching
`/duplicate column name/i` against SQLite's own wording. Change that regex and
the faked message in `schema.spec.ts` together, and the unit passes while every
restart after the first would throw. Only the integration spec notices.

So the question to ask is **whose fact is this?** Ours — a unit. The
dependency's, the operating system's, or a file we ship — an integration spec,
and only for that fact. Four shapes are already worked out and worth copying:

- a real temporary file cleaned up in `afterEach`, `-wal` and `-shm` included;
- reading a **tracked** file rather than a gitignored one, so a fresh clone
  behaves the same way this machine does;
- a shim put first on `PATH`, which makes a subprocess answerable without
  making the code under test configurable;
- **a default parameter that exists to reach a branch, not to configure
  anything** — `loadEnv(source = process.env)` takes a source because
  `process.env` never holds an `undefined`, and dropping those is the function's
  only branch. Say so in the name or leave it alone; a seam that reads as a
  feature gets used as one;
- **mocking the transport and keeping the parser** — `inbox.integration.spec.ts`
  stubs `imapflow`, because a socket needs an account, and runs the real
  `mailparser` over `.eml` files in `mail-samples/`, because the shape of a
  message is not ours to invent. Reach for this whenever a dependency both
  travels and decodes: the travel is mockable, the decoding is the fact.

A seam needing a live account or a downloaded browser at the *decoding* end is
**not** one of these — Trello and Chrome stay mocked here. `e2e/` reaches both
another way, with a fake board over HTTP and a shim named by `chromePath`;
`TECH-DEBT.md` records what is still only asserted against a mock.

## Against anything that accumulates, assert the change and not the state

Four assertions in one phase passed for the wrong reason and every one had the
same shape: reading the newest entry of a list that grows all scenario long.
`lastAnswer()` after a second tap returns the *first* tap's acknowledgement if
the second was dropped — which is the exact silent death the case existed to
catch. So does `lastText()` after a message the bot ignored.

**Count before, act, compare after.** `expect(world.answers()).toHaveLength(before
+ 1)` cannot pass while nothing happened; `expect(lastAnswer()).not.toBe("")`
can, forever. The same goes for a `not.toContain("Error:")` — it is satisfied by
a bot that said nothing at all, and by every failure whose copy happens to start
with another word.

## A new stub field gets a value that can be told apart

When a module gains an export beside an existing one, the reflex is to give the
stub the same value — `rootDir: "/project"`, so `homeDir: "/project"`. That makes
every assertion downstream pass whichever one the code reached, and the whole
point of adding the second name was that they can differ. It shipped here: six
call sites moved to `homeDir` and not one unit could have caught a revert.
Two of those call sites were in the setup wizard, which no e2e runs — and giving
the stub `"/home"` immediately failed a spec and exposed a second bug, the wizard
copying `.env` into the wrong folder.

**Two stub fields that are equal by default must not be equal in the stub.** The
default is the production behaviour; the stub's job is to make the choice visible.

## Judging a spec you did not write

Ask, in this order:

1. Does it import anything unmocked besides its subject, its stubs and a data
   table? If yes it is not a unit, and it is not named like an integration spec.
2. Does any assertion belong to another module?
3. Would every assertion fail if the subject broke? A test that only proves the
   code ran is what the mutation score is for — see the `finish-phase` skill.
4. **Is it a port?** A spec moved into a new file is rewritten, not copied — the
   old file's sins travel with it and arrive looking established. Read every
   carried-over case against these questions as if it were new, because to this
   file it is.
5. **Does any assertion stand on a `filter` or a `find` that could match
   nothing?** That is how a spec goes vacuous without ever failing: the selector
   stops matching, the result is empty, and an assertion over nothing passes
   forever. Select by something the subject deliberately emits — a marker string,
   a spied call — never by a value another change is free to alter, and assert the
   selection is non-empty before asserting anything about it.

   **A loop counted off the subject is the same trap.** Take the count from
   something the mutation cannot move, never from the value under test: Stryker's
   `() => undefined` mutant has no length, so a loop sized by it runs zero times
   and the case passes against nothing.
