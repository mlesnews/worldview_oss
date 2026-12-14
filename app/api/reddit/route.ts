import { NextResponse } from "next/server";
import { fetchRedditIntel } from "@/lib/api/reddit";
import type { NewsArticle } from "@/types";

// Server-side cache
let cachedArticles: NewsArticle[] = [];
let lastFetch = 0;
const CACHE_TTL = 300_000; // 5 minutes

export async function GET() {
  try {
    const now = Date.now();
    const expired = now - lastFetch >= CACHE_TTL;

    if (expired || lastFetch === 0) {
      cachedArticles = await fetchRedditIntel();
      lastFetch = Date.now();
    }
    return NextResponse.json(cachedArticles, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Reddit API route error:", error);
    return NextResponse.json([], { status: 503 });
  }
}
