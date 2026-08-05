// Max length of a slug derived from a company / candidate name.
const SLUG_MAX = 40;

const FALLBACK = "company";

// Names a package folder and the PDF inside it, so it has to survive being a
// path segment: lower case, ASCII, no run of punctuation, never empty.
export function packageSlug(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, SLUG_MAX);

  return slug || FALLBACK;
}
