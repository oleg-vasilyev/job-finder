export interface CardFields {
  id: string;
  url: string;
  location: string;
  salary: string;
  source: string;
  summary: string;
  matched: string;
  gaps: string;
  redFlags: string;
  roleType: string;
}

export const copy = {
  cardTitle: (score: string, title: string, company: string) => `[${score}] ${title} — ${company}`,

  cardDescription: (fields: CardFields) => `**Job ID:** #${fields.id}
**Link:** ${fields.url}
**Location:** ${fields.location}
**Salary:** ${fields.salary}
**Source:** ${fields.source}

**Summary:** ${fields.summary}
**Matched:** ${fields.matched}
**Gaps:** ${fields.gaps}
**Red flags:** ${fields.redFlags}
**Role type:** ${fields.roleType}`,

  listSeparator: ", ",
  unknown: "—",
  salaryNotListed: "not listed",
  noRedFlags: "none",
  roleManager: "Engineering Manager",
  roleContributor: "IC",
} as const;
