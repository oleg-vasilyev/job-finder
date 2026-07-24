import { pathToFileURL } from "node:url";
import { db } from "../../shared/db.ts";
import { fetchText } from "../../shared/http.ts";
import { createLogger } from "../../shared/logger.ts";


const log = createLogger("enrich");

// How many un-enriched LinkedIn jobs to fetch descriptions for per run.
const DEFAULT_LIMIT = 40;

// Cap a stored description so a single posting can't bloat the DB.
const DESCRIPTION_CHARS = 8000;

// Polite throttle between LinkedIn fetches (base delay + random jitter).
const THROTTLE_MIN_MS = 3000;
const THROTTLE_JITTER_MS = 2500;

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

export async function enrichNew(limit = DEFAULT_LIMIT): Promise<number> {
  const rows = db
    .prepare(
      "SELECT id, url FROM jobs WHERE status = 'new' AND source = 'linkedin-guest' AND (description = '' OR description IS NULL) LIMIT ?"
    )
    .all(limit) as Array<{ id: number; url: string }>;

  const update = db.prepare("UPDATE jobs SET description = ? WHERE id = ?");

  let enriched = 0;
  for (const row of rows) {
    try {
      const html = await fetchText(row.url);
      const raw = html.match(
        /class="show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/
      )?.[1];
      if (raw) {
        const text = decode(raw.replace(/<br[^>]*>|<\/li>|<\/p>/g, "\n").replace(/<[^>]+>/g, " "))
          .slice(0, DESCRIPTION_CHARS);
        update.run(text, row.id);
        enriched++;
      }
    } catch (e) {
      log.warn(`#${row.id} failed: ${(e as Error).message}`);
    }

    await new Promise((r) => setTimeout(r, THROTTLE_MIN_MS + Math.random() * THROTTLE_JITTER_MS));
  }

  log.info(`${enriched}/${rows.length} descriptions fetched`);
  return enriched;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await enrichNew();
}
