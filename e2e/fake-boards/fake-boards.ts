import { GREENHOUSE_SLUG, guestCardList, jobPage, postings } from "./board-postings.ts";

// The job boards the search reads, all under one root. `JOB_BOARDS_API_ROOT`
// sends every one of them here, and the path segment after it is the board's own
// name — which is why the keys in `shared/http/job-board-roots.ts` are lowercase
// words rather than camelCase: the key *is* the route.
//
// Like the other fakes this one records and never decides. It serves the same
// postings to every search, because what a search *matches* is the bot's
// judgement to make: the title filter, the dedup and the scorer all have to be
// visible working on the same list.

export type BoardAnswer =
  | { readonly kind: "json"; readonly value: unknown }
  | { readonly kind: "html"; readonly value: string }
  | { readonly kind: "missing" };

export interface FakeBoards {
  call(path: string): BoardAnswer;
  reads(): readonly string[];
  reset(): void;
}

const GUEST_SEARCH = "jobs-guest/jobs/api/seeMoreJobPostings/search";

const JOB_PAGE = /^linkedin\/jobs\/view\/(?<id>[^/]+)\/?$/;

const GREENHOUSE_JOBS = new RegExp(`^greenhouse/(?<slug>[^/]+)/jobs$`);

const json = (value: unknown): BoardAnswer => ({ kind: "json", value });

const html = (value: string): BoardAnswer => ({ kind: "html", value });

const missing: BoardAnswer = { kind: "missing" };

export const createFakeBoards = (origin: string): FakeBoards => {
  let reads: string[] = [];

  const answerFor = (route: string): BoardAnswer => {
    const listing = postings(origin);

    if (route === "remotive/remote-jobs") {
      return json({ jobs: listing.remotive });
    }

    if (route === "remoteok") {
      return json(listing.remoteok);
    }

    if (route === `linkedin/${GUEST_SEARCH}`) {
      return html(guestCardList(origin));
    }

    const page = JOB_PAGE.exec(route)?.groups?.["id"];
    if (page !== undefined) {
      return html(jobPage(page));
    }

    const slug = GREENHOUSE_JOBS.exec(route)?.groups?.["slug"];
    if (slug === GREENHOUSE_SLUG) {
      return json({ jobs: listing.greenhouse });
    }

    return missing;
  };

  // What was asked is recorded whole, query string included. The searches a
  // profile derives — the keywords and the locations — live only in the query, so
  // a fake that logged the path alone could not tell three searches from one
  // search run three times.
  return {
    call: (path) => {
      const asked = path.replace(/^\/+/, "");
      reads = [...reads, asked];

      return answerFor((asked.split("?")[0] ?? "").replace(/\/+$/, ""));
    },

    reads: () => reads,

    reset: () => {
      reads = [];
    },
  };
};
