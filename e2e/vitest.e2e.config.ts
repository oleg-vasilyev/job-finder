import { defineConfig } from "vitest/config";


// `npm test`, coverage and mutation all look at src/**/*.spec.ts and cannot see
// this folder. `npm run e2e` is the only way in.
//
// `isolate: false` is load-bearing: with isolation the module registry is rebuilt
// per file, so the world — a port, a bot process and a database — would be created
// again per scenario file and race itself for the port.
export default defineConfig({
  test: {
    include: ["e2e/scenarios/**/*.e2e.spec.ts"],
    environment: "node",
    isolate: false,
    fileParallelism: false,
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
