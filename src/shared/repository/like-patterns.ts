const WILDCARDS = /[\\%_]/g;

export interface LinkedInJobUrlPatterns {
  atEnd: string;
  beforePath: string;
  beforeQuery: string;
}

export const literally = (text: string): string => text.replace(WILDCARDS, "\\$&");

export const startingWith = (prefix: string): string => `${literally(prefix)}%`;

export const linkedInJobUrlPatterns = (linkedInJobId: string): LinkedInJobUrlPatterns => {
  const ending = `%${literally(`/jobs/view/${linkedInJobId}`)}`;

  return { atEnd: ending, beforePath: `${ending}/%`, beforeQuery: `${ending}?%` };
};
