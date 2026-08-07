import { loadEnv } from "#shared/config/env.ts";
import { createLogger } from "#shared/logging/logger.ts";


const REAL = {
  remotive: "https://remotive.com/api",
  remoteok: "https://remoteok.com/api",
  linkedin: "https://www.linkedin.com",
  greenhouse: "https://boards-api.greenhouse.io/v1/boards",
  lever: "https://api.lever.co/v0/postings",
  ashby: "https://api.ashbyhq.com/posting-api/job-board",
} as const;

type Board = keyof typeof REAL;

const mirror = loadEnv()["JOB_BOARDS_API_ROOT"];

if (mirror) {
  createLogger("job-boards").warn(`reading every board from ${mirror}, not from the real ones`);
}

const rootFor = (board: Board): string => (mirror ? `${mirror}/${board}` : REAL[board]);

export const jobBoardRoots = {
  remotive: rootFor("remotive"),
  remoteok: rootFor("remoteok"),
  linkedin: rootFor("linkedin"),
  greenhouse: rootFor("greenhouse"),
  lever: rootFor("lever"),
  ashby: rootFor("ashby"),
};
