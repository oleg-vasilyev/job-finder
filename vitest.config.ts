import { defineConfig } from "vitest/config";


// Everything a check writes goes under reports/, which is gitignored whole, so
// nothing about testing appears next to the source.
//
// Coverage carries no threshold yet: the upgrade specs the tree feature by
// feature, and a floor set before that finishes would fail every run for
// reasons the phase in progress cannot fix. The 70% floor lands in U10, once
// there is a number worth defending. Until then coverage is a report you read.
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
    },
  },
});
