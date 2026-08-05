import { pathToFileURL } from "node:url";
import { askClaude } from "#shared/claude-cli/claude-cli.ts";
import { parseJsonReply } from "#shared/claude-cli/json-reply.ts";
import { config } from "#shared/config/config-instance.ts";
import { requireProfileData, requireProfileText } from "#shared/config/profile-file.ts";
import { createLogger } from "#shared/logging/logger.ts";
import { jobs } from "#shared/repository/repository-instance.ts";
import { toCvProfile } from "#application/domain/cv-profile.ts";
import { buildPackagePrompt } from "#application/render/package-prompt.ts";
import { attachPackageToCard } from "#application/io/card-attachment.ts";
import { sendApprovalCard } from "#application/io/approval-message.ts";
import { scanAndCommentForm } from "#application/io/form-scan.ts";
import { writePackageFolder } from "#application/io/package-folder.ts";
import type { Tailoring } from "#application/domain/tailoring.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const log = createLogger("package");

// Builds the tailored CV + cover letter + form answers, writes them to disk,
// and attaches them to the Trello card (moving it to "Ready to approve").
// Does NOT notify — presentForApproval owns the Telegram side.
export async function makePackage(job: JobRecord): Promise<string> {
  log.info(`generating for #${job.id} ${job.title} — ${job.company}`);

  const profile = toCvProfile(requireProfileData());
  const tailoring = requestTailoring(job);
  const dir = writePackageFolder(job, profile, tailoring);

  jobs.savePackageDir(job.id, dir);
  await attachPackageToCard({ ...job, package_dir: dir });

  log.info(`done → ${dir}`);

  return dir;
}

// The full "put this job in front of me for approval" flow, used by the radar,
// the /review approve button, and the manual drag watcher:
//   ensure a package exists → scan the apply form → send the Telegram card.
export async function presentForApproval(job: JobRecord): Promise<void> {
  if (!job.package_dir) {
    await makePackage(job);
    job = jobs.byId(job.id)!;
  }

  await scanAndCommentForm(job);
  await sendApprovalCard(job);
  jobs.markApprovalNotified(job.id);
}

export async function makePackages(): Promise<number> {
  const rows = jobs.readyForPackaging(config.thresholds.prepare);
  if (rows.length === 0) {
    log.info(`nothing to package — no job on the board scores ${config.thresholds.prepare} or more`);
    return 0;
  }

  let made = 0;
  for (const job of rows) {
    try {
      await presentForApproval(job);
      made++;
    } catch (e) {
      log.error(`#${job.id} failed — ${(e as Error).message}`);
    }
  }

  return made;
}

function requestTailoring(job: JobRecord): Tailoring {
  const reply = askClaude(buildPackagePrompt(requireProfileText(), job), config.llm.packageModel);

  return parseJsonReply(reply) as Tailoring;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  if (arg) {
    const job = jobs.byId(Number(arg));
    if (!job) {
      throw new Error(`job #${arg} not found`);
    }

    await makePackage(job);
  } else {
    await makePackages();
  }
}
