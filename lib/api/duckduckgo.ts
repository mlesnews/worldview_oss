import { search, SafeSearchType } from "duck-duck-scrape";
import type { NewsArticle } from "@/types";

const DEFAULT_QUERY = "world news breaking events";
const MAX_RESULTS = 30;
const DEFAULT_LOCALE = "en-us";

/**
 * Search DuckDuckGo for news articles.
 * Returns results formatted as NewsArticle[] for the news layer.
 *
 * Unlocated results remain in the text feed only.
 */
export async function searchNews(
  query: string = DEFAULT_QUERY,
  options?: { region?: string }
): Promise<NewsArticle[]> {
  try {
    const results = await search(query, {
      safeSearch: SafeSearchType.OFF,
      locale: options?.region || DEFAULT_LOCALE,
    });

    if (!results.results || results.results.length === 0) return [];

    return results.results.slice(0, MAX_RESULTS).filter(r => r.title && r.url).map((r) => ({
      id: `ddg-${r.url}`,
      title: r.title,
      url: r.url,
      source: r.hostname || "DuckDuckGo",
      latitude: null,
      longitude: null,
      date: null,
      language: "Unknown",
      tone: null,
      imageUrl: r.icon || undefined,
    }));
  } catch (err) {
    console.error("DuckDuckGo search error:", err);
    return [];
  }
}
