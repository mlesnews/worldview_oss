import Parser from "rss-parser";
import type { NewsArticle } from "@/types";

const parser = new Parser({
  timeout: 6_000,
  headers: { "User-Agent": "WorldView/1.0" },
});

// ── Feed definitions ──────────────────────────────────────────────────────────
interface FeedSource {
  url: string;
  name: string;
}

const FEEDS: FeedSource[] = [
  { url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml", name: "BBC Middle East" },
  { url: "https://feeds.bbci.co.uk/news/world/rss.xml", name: "BBC World" },
  { url: "https://www.aljazeera.com/xml/rss/all.xml", name: "Al Jazeera" },
  { url: "https://rss.jpost.com/rss/rssfeedsheadlines.aspx", name: "Jerusalem Post" },
  { url: "https://www.france24.com/en/middle-east/rss", name: "France 24 Middle East" },
  { url: "https://www.presstv.ir/rss.xml", name: "PressTV Iran" },
];

/** Deterministic hash for generating stable IDs. */
function hashCode(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

/**
 * Fetch a single RSS feed with a 6-second timeout.
 * Returns parsed articles mapped to NewsArticle[], or [] on failure.
 */
async function fetchSingleFeed(feed: FeedSource): Promise<NewsArticle[]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6_000);

  try {
    const res = await fetch(feed.url, {
      signal: controller.signal,
      headers: { "User-Agent": "WorldView/1.0" },
    });

    if (!res.ok) {
      console.error(`RSS feed ${feed.name} returned ${res.status}`);
      return [];
    }

    const xml = await res.text();
    const parsed = await parser.parseString(xml);
    const articles: NewsArticle[] = [];

    for (const item of parsed.items ?? []) {
      if (!item.title || !item.link) continue;

      // The feed name and headline do not identify an incident location.
      const published = Date.parse(item.isoDate || item.pubDate || "");
      const date = Number.isFinite(published) ? new Date(published).toISOString() : null;

      // Try to extract an image from media or enclosure
      const imageUrl =
        (item as Record<string, unknown>)["media:thumbnail"]?.toString() ||
        item.enclosure?.url ||
        undefined;

      articles.push({
        id: `rss-${hashCode(item.link)}`,
        title: item.title,
        url: item.link,
        source: feed.name,
        latitude: null,
        longitude: null,
        date,
        language: "language" in parsed && typeof parsed.language === "string" ? parsed.language : "Unknown",
        tone: null,
        imageUrl,
      });
    }

    return articles;
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      console.warn(`RSS feed ${feed.name} timed out (6s)`);
    } else {
      console.error(`RSS feed ${feed.name} error:`, err);
    }
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Fetch news articles from multiple RSS feeds in parallel.
 * Resilient: if one feed fails the rest still return results.
 * Deduplicates by normalized title (lowercase, trimmed).
 */
export async function fetchRssNews(): Promise<NewsArticle[]> {
  const results = await Promise.allSettled(
    FEEDS.map((feed) => fetchSingleFeed(feed))
  );

  const allArticles: NewsArticle[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      allArticles.push(...result.value);
    }
    // rejected results are already logged inside fetchSingleFeed
  }

  // Deduplicate by normalized title
  const seen = new Set<string>();
  const deduped: NewsArticle[] = [];

  for (const article of allArticles) {
    const key = article.title.toLowerCase().trim();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(article);
  }

  return deduped;
}
