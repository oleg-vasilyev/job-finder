import { vi } from "vitest";


type EnvModule = typeof import("#shared/config/env.ts");

export class EnvStub {
  public requireEnvSpy = vi.fn<EnvModule["requireEnv"]>();
  public loadEnvSpy = vi.fn<EnvModule["loadEnv"]>();

  public readonly module: EnvModule;

  public constructor() {
    this.requireEnvSpy.mockReturnValue("");
    this.loadEnvSpy.mockReturnValue({});

    this.module = {
      rootDir: "/project",
      homeDir: "/home",
      requireEnv: (env, key) => this.requireEnvSpy(env, key),
      loadEnv: (source) => this.loadEnvSpy(source),
    };
  }
}
