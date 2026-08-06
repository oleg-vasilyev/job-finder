import { JobStatus } from "#shared/jobs/job-states.ts";
import type { JobRecord } from "#shared/repository/repository-contract.ts";


const STORED: JobRecord = {
  id: 7,
  fingerprint: "abc",
  source: "greenhouse",
  source_id: "4055",
  title: "Senior Frontend Engineer",
  company: "Acme",
  location: "Tbilisi",
  url: "https://boards.greenhouse.io/acme/jobs/4055",
  description: "",
  salary: "",
  tags: "",
  posted_at: null,
  found_at: "2026-08-01",
  status: JobStatus.OnBoard,
  score: 82,
  score_json: null,
  trello_card_id: "card-1",
  package_dir: null,
  applied_at: null,
  approval_notified_at: null,
};

export const jobRecord = (fields: Partial<JobRecord> = {}): JobRecord => ({ ...STORED, ...fields });
