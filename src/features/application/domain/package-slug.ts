const SLUG_MAX_CHARS = 40;

const SLUG_WHEN_NAMELESS = "company";


export function packageSlug(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, SLUG_MAX_CHARS);

  return slug || SLUG_WHEN_NAMELESS;
}
