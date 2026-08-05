import { copy } from "#board/copy.en.ts";
import type { ScoreAnalysis } from "#board/domain/score-analysis.ts";
import type { BoardCandidate } from "#shared/repository/repository-contract.ts";


export interface BoardCard {
  title: string;
  description: string;
}

// Everything the candidate needs to judge a job without leaving Trello: where
// it is, what it pays, and what the scorer made of it.
export function boardCard(job: BoardCandidate, score: number, analysis: ScoreAnalysis): BoardCard {
  return {
    title: copy.cardTitle(String(score), job.title, job.company),
    description: copy.cardDescription({
      id: String(job.id),
      url: job.url,
      location: job.location || copy.unknown,
      salary: job.salary || copy.salaryNotListed,
      source: job.source,
      summary: analysis.summary ?? copy.unknown,
      matched: list(analysis.matched),
      gaps: list(analysis.gaps),
      redFlags: analysis.redFlags.join(copy.listSeparator) || copy.noRedFlags,
      roleType: analysis.roleType === "em" ? copy.roleManager : copy.roleContributor,
    }),
  };
}

const list = (entries: string[]): string => entries.join(copy.listSeparator) || copy.unknown;
