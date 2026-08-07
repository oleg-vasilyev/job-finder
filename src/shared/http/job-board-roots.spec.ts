import { afterAll, describe, expect, it, vi } from "vitest";
import { LoggerStub } from "#shared/logging/logger.stub.ts";
import type { jobBoardRoots } from "#shared/http/job-board-roots.ts";


type Roots = typeof jobBoardRoots;

interface BoardsPointedAt {
  roots: Roots;
  scopes: string[];
  warnings: string[];
}

const pointedAt = async (mirror: string | undefined): Promise<BoardsPointedAt> => {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv("JOB_BOARDS_API_ROOT", mirror);

  const logger = new LoggerStub();
  vi.doMock("#shared/logging/logger.ts", () => logger.module);

  const { jobBoardRoots: roots } = await import("#shared/http/job-board-roots.ts");

  return {
    roots,
    scopes: logger.createLoggerSpy.mock.calls.map(([scope]) => scope),
    warnings: logger.warnSpy.mock.calls.map(([line]) => line),
  };
};

const rootsWith = async (mirror: string | undefined): Promise<Roots> =>
  (await pointedAt(mirror)).roots;

describe("jobBoardRoots", () => {
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("should read every board from its real host when nothing says otherwise", async () => {
    expect(await rootsWith(undefined)).toStrictEqual({
      remotive: "https://remotive.com/api",
      remoteok: "https://remoteok.com/api",
      linkedin: "https://www.linkedin.com",
      greenhouse: "https://boards-api.greenhouse.io/v1/boards",
      lever: "https://api.lever.co/v0/postings",
      ashby: "https://api.ashbyhq.com/posting-api/job-board",
    });
  });

  it("should send every board to the mirror when one is named", async () => {
    const roots = await rootsWith("http://127.0.0.1:8141/boards");

    expect(roots.remotive).toBe("http://127.0.0.1:8141/boards/remotive");
    expect(roots.ashby).toBe("http://127.0.0.1:8141/boards/ashby");
  });

  it("should give each board its own path under the mirror, so one server can serve them all", async () => {
    const roots = await rootsWith("http://mirror.test");

    expect(new Set(Object.values(roots)).size).toBe(Object.keys(roots).length);
  });

  it("should go back to the real hosts when the mirror is set but empty", async () => {
    const roots = await rootsWith("");

    expect(roots.remotive).toBe("https://remotive.com/api");
  });

  it("should go back to the real hosts when the key is absent", async () => {
    const roots = await rootsWith(undefined);

    expect(roots.linkedin).toBe("https://www.linkedin.com");
  });

  it("should say out loud that a run is not reading the real boards", async () => {
    const pointed = await pointedAt("http://mirror.test");

    expect(pointed.warnings).toHaveLength(1);
    expect(pointed.warnings[0]).toContain("http://mirror.test");
  });

  it("should log that warning under a scope that names what moved", async () => {
    const pointed = await pointedAt("http://mirror.test");

    expect(pointed.scopes).toEqual(["job-boards"]);
  });

  it("should say nothing at all about a run that reads the real boards", async () => {
    const pointed = await pointedAt(undefined);

    expect(pointed.warnings).toEqual([]);
  });
});
