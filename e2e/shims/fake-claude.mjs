// The Claude CLI, as far as the bot can tell: it reads a prompt on stdin and
// prints the same `{ is_error, result }` envelope the real `claude -p
// --output-format json` prints.
//
// It records every prompt beside the home folder, so a scenario can assert what
// the bot actually asked rather than only what it did with the answer. And it
// *refuses a prompt it does not recognise* — a fake that answers `{}` to
// anything turns a call nobody meant to make into a silent empty package.

import { appendFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const HOME = resolve(import.meta.dirname, "..");

const CALLS = resolve(HOME, "claude-calls.jsonl");

const UNRECOGNISED = 2;

const chunks = [];
for await (const chunk of process.stdin) {
  chunks.push(chunk);
}

const prompt = Buffer.concat(chunks).toString("utf8");

appendFileSync(CALLS, JSON.stringify({ argv: process.argv.slice(2), prompt }) + "\n", "utf8");

// The prompt carries the job as JSON inside a <job> block. Reading the company
// back out is the one thing this shim does with its input, and it is what lets a
// scenario prove the cover letter was written for the job that was approved.
const companyIn = (text) => /"company":\s*"([^"]*)"/.exec(text)?.[1] ?? "";

const tailoringFor = (company) => ({
  language: "en",
  headline: "Senior Frontend Engineer",
  summary: "Ten years of React and TypeScript, most of it on teams of four to eight.",
  skills: { core: ["React", "TypeScript"], testing: ["Vitest", "Playwright"] },
  experience: [
    {
      company: "Nova Systems",
      title: "Senior Frontend Engineer",
      period: "2020 - present",
      bullets: ["Rebuilt the checkout as a component library used by three teams."],
      stack: "React, TypeScript",
    },
  ],
  cover_letter: `Dear ${company} team,\n\nI have spent ten years building the kind of front end you are hiring for.\n\nJane Nova`,
  form_answers: {
    salary_expectation: "EUR 95,000 gross, negotiable",
    notice_period: "1 month",
    work_authorization: "EU citizen; no sponsorship required",
  },
});

const answers = [
  {
    asksFor: "job-application package",
    reply: (text) => tailoringFor(companyIn(text)),
  },
];

const answer = answers.find(({ asksFor }) => prompt.includes(asksFor));

if (answer === undefined) {
  writeFileSync(resolve(HOME, "claude-refused.txt"), prompt, "utf8");
  process.stderr.write("the fake claude was asked something no scenario taught it to answer");
  process.exit(UNRECOGNISED);
}

process.stdout.write(
  JSON.stringify({ is_error: false, result: JSON.stringify(answer.reply(prompt)) })
);
