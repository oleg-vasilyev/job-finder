// The postings every board serves. One cast, chosen so that between them every
// decision the pipeline makes is visible in a single run. What decides each fate
// is named, because the scenario reads as nonsense without it — the shim scores
// from the description, so a posting's own text is what sends it where it goes:
//
//   Acme GmbH / Senior React Engineer   a full description naming React, so it
//                                       scores 82, reaches the board and is
//                                       prepared
//   Globex / Frontend Engineer (Angular) its *title* passes the filter and its
//                                       description names Angular, which the
//                                       profile calls off-stack — archived at
//                                       scoring. The two-stage filter, doing
//                                       both its stages
//   Acme GmbH / Senior React Engineer   again, from RemoteOK: same company and
//                                       title, so the fingerprint drops it
//   Initech / Web Developer             empty description → scored cautiously at
//                                       65, so Review rather than prepared
//   acme-labs / Frontend Engineer       empty `content` too, so the same 65 and
//                                       the same column. It is here for its
//                                       source, not its fate: the ATS watchlist
//                                       is the one thing configured rather than
//                                       derived from the profile
//   Umbrella / Junior Frontend Developer never scored — the title filter is the
//                                       cheap gate and this is what it is for
//   Umbrella / Frontend Tech Lead       a LinkedIn card with no description,
//                                       enriched from its own page, and scored
//                                       82 on what the enrichment brought back

export const GREENHOUSE_SLUG = "acme-labs";

export const LINKEDIN_JOB_ID = "700123";

const REACT_POSTING =
  "<p>We build our product in React and TypeScript. You will own the design system, " +
  "review code and mentor two engineers. Remote within Europe, or hybrid in Berlin.</p>";

const ANGULAR_POSTING =
  "<p>Strong proficiency in Angular is required. You will own our Angular platform " +
  "end to end, from the component library to the build.</p>";

const LEAD_POSTING =
  "<p>You will lead a frontend team of five, working in React and TypeScript. " +
  "The role is hands-on: roughly half your week is spent writing code.</p>";

export interface BoardPostings {
  readonly remotive: readonly unknown[];
  readonly remoteok: readonly unknown[];
  readonly greenhouse: readonly unknown[];
}

export const postings = (root: string): BoardPostings => ({
  remotive: [
    {
      id: 501,
      title: "Senior React Engineer",
      company_name: "Acme GmbH",
      candidate_required_location: "Europe",
      url: `${root}/postings/acme-501`,
      description: REACT_POSTING,
      salary: "",
      tags: ["react", "typescript"],
      publication_date: "2026-08-01T09:00:00",
    },
    {
      id: 502,
      title: "Frontend Engineer (Angular)",
      company_name: "Globex",
      candidate_required_location: "Remote",
      url: `${root}/postings/globex-502`,
      description: ANGULAR_POSTING,
      salary: "",
      tags: ["angular"],
      publication_date: "2026-08-01T10:00:00",
    },
  ],

  remoteok: [
    {
      id: 601,
      position: "Senior React Engineer",
      company: "Acme GmbH",
      location: "Europe",
      url: `${root}/postings/acme-601`,
      description: REACT_POSTING,
      tags: ["react"],
      date: "2026-08-01T11:00:00",
    },
    {
      id: 602,
      position: "Web Developer",
      company: "Initech",
      location: "Remote",
      url: `${root}/postings/initech-602`,
      description: "",
      tags: ["javascript"],
      date: "2026-08-01T12:00:00",
    },
  ],

  greenhouse: [
    {
      id: 800,
      title: "Frontend Engineer",
      location: { name: "Berlin, Germany" },
      absolute_url: `${root}/postings/acme-labs-800`,
      content: "",
      updated_at: "2026-08-01T13:00:00Z",
    },
  ],
});

const card = (title: string, company: string, href: string): string =>
  `<li>
  <div class="base-card">
    <a class="base-card__full-link" href="${href}"></a>
    <h3 class="base-search-card__title">${title}</h3>
    <h4 class="base-search-card__subtitle"><a href="#">${company}</a></h4>
    <span class="job-search-card__location">Berlin, Germany</span>
    <time datetime="2026-08-01"></time>
  </div>
</li>`;

export const guestCardList = (root: string): string =>
  `<ul class="jobs-search__results-list">
${card("Junior Frontend Developer", "Umbrella", `${root}/linkedin/jobs/view/700900/?trk=guest`)}
${card("Frontend Tech Lead", "Umbrella", `${root}/linkedin/jobs/view/${LINKEDIN_JOB_ID}/?trk=guest`)}
</ul>`;

export const jobPage = (jobId: string): string =>
  `<html><body>
  <h1 class="top-card-layout__title">Frontend Tech Lead</h1>
  <div class="show-more-less-html__markup show-more-less-html__markup--clamp-after-5">
    ${LEAD_POSTING}
    <p>Job reference ${jobId}.</p>
  </div>
</body></html>`;
