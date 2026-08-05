import { vi } from "vitest";

import type { Logger } from "#shared/logging/logger.ts";


type LoggerModule = typeof import("#shared/logging/logger.ts");

export class LoggerStub {
  public debugSpy = vi.fn<Logger["debug"]>();
  public infoSpy = vi.fn<Logger["info"]>();
  public warnSpy = vi.fn<Logger["warn"]>();
  public errorSpy = vi.fn<Logger["error"]>();
  public createLoggerSpy = vi.fn<LoggerModule["createLogger"]>();

  public readonly module: LoggerModule;

  public constructor() {
    this.createLoggerSpy.mockReturnValue({
      debug: (message) => this.debugSpy(message),
      info: (message) => this.infoSpy(message),
      warn: (message) => this.warnSpy(message),
      error: (message) => this.errorSpy(message),
    });

    this.module = {
      createLogger: (scope) => this.createLoggerSpy(scope),
    };
  }

  public linesLogged(): string[] {
    return [...this.infoSpy.mock.calls, ...this.errorSpy.mock.calls].map(([line]) => line);
  }
}
