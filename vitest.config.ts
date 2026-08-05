import { defineConfig } from "vitest/config";


// Everything a check writes goes under reports/, which is gitignored whole, so
// nothing about testing appears next to the source.
//
// The floor is 70% against an actual 83% statements and 85% branches, measured
// when the upgrade closed. The gap is deliberate: this catches a feature
// landing with no specs at all, and a floor pinned to today's figure would fail
// the build for a file that legitimately cannot be covered. Mutation is the
// gate that judges whether a spec asserts anything — it breaks below 85%, and
// it is the number to argue with.
//
// Excluded from the report: repository-instance.ts binds the contract to its
// implementation and has no behaviour to assert, and job-types.ts holds nothing
// but interfaces — the types are erased at runtime, so it reports 0% forever and
// drags a real number down with it. Exclusions name the file, not
// its folder: a rule tied to a path stops matching the moment the file moves,
// and says nothing when it does.
export default defineConfig({
  test: {
    include: ["src/**/*.spec.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      reportsDirectory: "reports/coverage",
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.spec.ts",
        "src/**/*.stub.ts",
        "src/**/repository-instance.ts",
        "src/**/job-types.ts",
      ],
      thresholds: {
        statements: 70,
        branches: 70,
        functions: 70,
        lines: 70,
      },
    },
  },
});
