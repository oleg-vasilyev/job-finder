// Everything you rarely need, behind one command:
//   npm run tools               — list them
//   npm run tools -- score      — run one
//   npm run tools -- close 42   — run one with an argument
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";


const rootDir = resolve(import.meta.dirname, "..");

interface Tool {
  name: string;
  args: string;
  what: string;
  file: string;
}

const tools: Tool[] = [
  { name: "collect", args: "", what: "fetch jobs from every source into the database", file: "src/features/sources/collect.ts" },
  { name: "enrich", args: "", what: "fill in missing LinkedIn descriptions", file: "src/features/sources/io/enrich.ts" },
  { name: "score", args: "", what: "score the jobs that haven't been scored yet", file: "src/features/scoring/score.ts" },
  { name: "publish", args: "", what: "put scored jobs on the Trello board", file: "src/features/board/board.ts" },
  { name: "package", args: "", what: "build CV + cover letter for the top jobs", file: "src/features/application/package.ts" },
  { name: "list", args: "", what: "print the jobs currently on the board", file: "scripts/list-board.ts" },
  { name: "archived", args: "", what: "print the jobs that were filtered out and why", file: "scripts/list-archived.ts" },
  { name: "attach", args: "<id>", what: "re-attach a built package to its Trello card", file: "scripts/attach-package.ts" },
  { name: "rerender", args: "<id>", what: "rebuild the PDF from the saved tailoring", file: "scripts/rerender.ts" },
  { name: "close", args: "<id>", what: "mark a job as closed by the employer", file: "scripts/close-job.ts" },
  { name: "send", args: '"text"', what: "send yourself a Telegram message (connection test)", file: "scripts/ping.ts" },
  { name: "autostart", args: "", what: "re-register autostart — e.g. to hide or show its console window", file: "scripts/reinstall-autostart.ts" },
];

const [wanted, ...rest] = process.argv.slice(2);
const tool = tools.find((candidate) => candidate.name === wanted);

if (!tool) {
  const width = Math.max(...tools.map((entry) => `${entry.name} ${entry.args}`.length));

  console.log(wanted ? `Unknown tool "${wanted}". Available:\n` : "Usage: npm run tools -- <tool> [argument]\n");
  for (const entry of tools) {
    console.log(`  ${`${entry.name} ${entry.args}`.padEnd(width)}  ${entry.what}`);
  }
  process.exit(wanted ? 1 : 0);
}

// Catch the missing argument here: the tools themselves would run into it deep
// inside and print a stack trace at the user.
if (tool.args && rest.length === 0) {
  console.log(`"${tool.name}" needs an argument: npm run tools -- ${tool.name} ${tool.args}`);
  process.exit(1);
}

const result = spawnSync(process.execPath, [resolve(rootDir, tool.file), ...rest], { stdio: "inherit" });

process.exit(result.status ?? 1);
