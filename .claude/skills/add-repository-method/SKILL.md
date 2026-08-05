---
name: add-repository-method
description: Add a query or write to the job-finder repository layer. Use whenever a feature needs data it cannot currently get — new SQL, a new domain method, a new column read. Covers the files that must change together and the two rules that make the layer worth having.
---

# Adding a repository method

Features never touch the database. They depend on the contract and call named
domain methods, so adding a query means adding a method — never a query built at
the call site, and never raw SQL in a script.

Four files change together, and a fifth if the method returns a new shape.
Skipping one is what breaks the layer.

## 1. `src/shared/repository/repository-contract.ts`

Add the method to the interface it belongs to (`JobsRepository`,
`RunsRepository`, `BotStateRepository`, `MailRepository`), and any projection
type it returns.

The name is a domain phrase, not a SQL one: `readyForBoard`, `needingDescription`,
`awaitingApprovalByCard`. A caller should not be able to guess the table from the
name. Projections are `Pick<JobRecord, …>` — return the columns the caller needs
and nothing more, so a new consumer cannot quietly depend on a column it never
asked for.

## 2. `src/shared/repository/sqlite-repository.ts`

The **only** file allowed to contain SQL or to import the connection. Implement
the method here, and keep it to SQL: a row reaches its record shape through
`row-records.ts`, and a column value reaches its type through `column-values.ts`.
Nothing here reads `typeof` or picks a fallback.

- Timestamps are TEXT in `datetime('now')` form, always UTC — the columns are
  sorted and compared directly, so never store or accept a locale format.
- No knowledge of column names may leak out of this file.

## 2a. `src/shared/repository/row-records.ts` — only for a new shape

If the method returns a shape that has no mapper yet, add one (`toJobRecord`,
`toBoardListing`, `toStatusCount` are the pattern) and give it a case in
`row-records.spec.ts`, which mocks `column-values.ts` so the assertion is *which
column reached which field, through which coercion*. The row in that spec holds
each column's own name as its value, so a mapper reading the wrong column names
the wrong column in the failure.

This split is the reason the layer is testable at all: anything importing the
connection can only be exercised against a real SQLite, and a real SQLite never
returns the wrong type for a column — so a defensive branch written in the SQL
file is unreachable from its own spec, and the mutation score will say so.

## 3. `src/shared/repository/repository-instance.stub.ts`

Add the method as a `vi.fn<…>()` on the right group, with a harmless default in
the constructor if callers will read its result. The `satisfies
Record<keyof …, unknown>` on each group means a method missing from the stub is
a compile error, not a surprise in some feature's spec.

## 4. `src/shared/repository/sqlite-repository.integration.spec.ts`

The project's integration spec, and it runs against a **real** temporary SQLite
file — its whole job is the SQL, and a mocked database would assert nothing.

`process.env.DB_PATH` is set before the import, because `connection.ts` opens the
connection at module load. Assert the behaviour the method promises, including
what happens with no rows, and — where the schema is doing the work (the unique
fingerprint, a column added by `ALTER TABLE`) — that the constraint actually
rejects the bad case.

## What not to do

Do not add an npm script for a one-off query. Occasional work (backfills,
listings, one-job fixes) goes behind `scripts/tools.ts`, which lists itself when
run with no argument; adding a tool is one line in its table plus a file that
calls repository methods. Two scripts used to hold their own `SELECT`s, and
folding them back in is what added `onBoard`, `archived` and `countsByStatus`.
