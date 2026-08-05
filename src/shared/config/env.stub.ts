import { vi } from "vitest";


type EnvModule = typeof import("#shared/config/env.ts");

// `rootDir` is a fixed marker rather than the real project path: a spec that
// asserts on a built path should fail when the path stops being built from it.
export class EnvStub {
  public requireEnvSpy = vi.fn<EnvModule["requireEnv"]>();
  public loadEnvSpy = vi.fn<EnvModule["loadEnv"]>();

  public readonly module: EnvModule;

  public constructor() {
    this.requireEnvSpy.mockReturnValue("");
    this.loadEnvSpy.mockReturnValue({});

    this.module = {
      rootDir: "/project",
      requireEnv: (env, key) => this.requireEnvSpy(env, key),
      loadEnv: (source) => this.loadEnvSpy(source),
    };
  }
}
