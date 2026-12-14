import type { NewsArticle } from "@/types";

const REDDIT_URL =
  "https://www.reddit.com/r/worldnews+geopolitics+BreakingNews+OSINT+middleeast/new.json?limit=50";

interface RedditPost {
  data: {
    id: string;
    title: string;
    url: string;
    permalink: string;
    subreddit: string;
    is_self: boolean;
    stickied: boolean;
    score: number;
    upvote_ratio: number;
    created_utc: number;
    thumbnail?: string;
    preview?: {
      images?: Array<{
        source?: { url?: string };
      }>;
    };
  };
}

/**
 * Fetch social intelligence from Reddit's public JSON API.
 * Pulls from r/worldnews, r/geopolitics, r/BreakingNews, r/OSINT, r/middleeast.
 * No authentication required.
 */
export async function fetchRedditIntel(): Promise<NewsArticle[]> {
  try {
    const res = await fetch(REDDIT_URL, {
      signal: AbortSignal.timeout(8_000),
      headers: {
        "User-Agent": "WorldView/1.0 (OSINT Dashboard)",
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      console.error("Reddit API error:", res.status, await res.text().catch(() => ""));
      return [];
    }

    const json = await res.json();
    const children: RedditPost[] = json?.data?.children ?? [];

    const articles: NewsArticle[] = [];

    for (const post of children) {
      const d = post.data;

      // Filter: skip stickied posts
      if (d.stickied) continue;

      // Filter: skip low-score posts
      if (d.score < 10) continue;

      // Filter: skip self-posts with no external link
      if (d.is_self) continue;

      if (!d.id || !d.title || !d.url || !d.subreddit) continue;
      const url = d.url;
      const published = new Date(d.created_utc * 1000);

      // Extract image URL if available
      let imageUrl: string | undefined;
      const previewImage = d.preview?.images?.[0]?.source?.url;
      if (previewImage) {
        // Reddit HTML-encodes the preview URL
        imageUrl = previewImage.replace(/&amp;/g, "&");
      } else if (
        d.thumbnail &&
        d.thumbnail !== "self" &&
        d.thumbnail !== "default" &&
        d.thumbnail !== "nsfw" &&
        d.thumbnail.startsWith("http")
      ) {
        imageUrl = d.thumbnail;
      }

      articles.push({
        id: `reddit-${d.id}`,
        title: d.title,
        url,
        source: `r/${d.subreddit}`,
        // Neither a subreddit nor a mention of a place supplies coordinates.
        latitude: null,
        longitude: null,
        date: Number.isFinite(d.created_utc) && Number.isFinite(published.getTime())
          ? published.toISOString() : null,
        language: "Unknown",
        tone: null,
        imageUrl,
      });
    }

    return articles;
  } catch (err) {
    console.error("Reddit intel fetch error:", err);
    return [];
  }
}
