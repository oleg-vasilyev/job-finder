import { XMLParser } from "fast-xml-parser";
import { fetchText } from "../lib/http.ts";
import { config } from "../config.ts";
import type { RawJob } from "../types.ts";

interface RssItem {
  title?: string;
  link?: string;
  description?: string;
  pubDate?: string;
  region?: string;
}

export async function collectWeWorkRemotely(): Promise<RawJob[]> {
  const parser = new XMLParser({ processEntities: false });
  const jobs: RawJob[] = [];
  for (const feed of config.weworkremotely.feeds) {
    const xml = await fetchText(feed);
    const parsed = parser.parse(xml);
    const items: RssItem[] = parsed?.rss?.channel?.item ?? [];
    for (const item of Array.isArray(items) ? items : [items]) {
      if (!item.title || !item.link) continue;
      const [company, ...titleParts] = String(item.title).split(": ");
      const title = titleParts.join(": ") || String(item.title);
      jobs.push({
        source: "weworkremotely",
        title,
        company: titleParts.length > 0 ? company : "",
        location: item.region ? `Remote (${item.region})` : "Remote",
        url: String(item.link),
        description: item.description?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
        postedAt: item.pubDate ? new Date(item.pubDate).toISOString() : undefined,
      });
    }
  }
  return jobs;
}
