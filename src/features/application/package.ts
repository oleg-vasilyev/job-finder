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
import { toTailoring, type Tailoring } from "#application/domain/tailoring.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const log = createLogger("package");

export interface PackageTally {
  made: number;
  failed: number;
}

export async function makePackage(job: JobRecord): Promise<string> {
  log.info(`generating for #${job.id} ${job.title} — ${job.company}`);

  const profile = toCvProfile(requireProfileData());
  const tailoring = requestTailoring(job);
  const dir = writePackageFolder(job, profile, tailoring);

  await attachPackageToCard({ ...job, package_dir: dir });
  jobs.savePackageDir(job.id, dir);

  log.info(`done → ${dir}`);

  return dir;
}

export async function presentForApproval(job: JobRecord): Promise<void> {
  const prepared = job.package_dir ? job : { ...job, package_dir: await makePackage(job) };

  await scanAndCommentForm(prepared);
  await sendApprovalCard(prepared);
  jobs.markApprovalNotified(prepared.id);
}

export async function makePackages(): Promise<PackageTally> {
  const tally: PackageTally = { made: 0, failed: 0 };

  const rows = jobs.readyForPackaging(config.thresholds.prepare);
  if (rows.length === 0) {
    log.info(`nothing to package — no job on the board scores ${config.thresholds.prepare} or more`);
    return tally;
  }

  for (const job of rows) {
    try {
      await presentForApproval(job);
      tally.made++;
    } catch (e) {
      log.error(`#${job.id} failed — ${(e as Error).message}`);
      tally.failed++;
    }
  }

  return tally;
}

function requestTailoring(job: JobRecord): Tailoring {
  const reply = askClaude(buildPackagePrompt(requireProfileText(), job), config.llm.packageModel, config.llm.packageEffort);

  return toTailoring(parseJsonReply(reply));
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
