import { NextRequest, NextResponse } from "next/server";
import { getArticlesByDateRange } from "@/lib/graph/queries";
import {
  HISTORICAL_WINDOW_MS,
  DEFAULT_ARTICLE_LIMIT,
  DEFAULT_HISTORICAL_HOUR,
} from "@/lib/constants";

/**
 * GET /api/news/historical?date=YYYYMMDD&hour=HH
 *
 * Queries JanusGraph for articles within the window ending at the requested time.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const date = searchParams.get("date"); // YYYYMMDD
    const hour = searchParams.get("hour"); // HH (00-23)

    if (!date || !/^\d{8}$/.test(date)) {
      return NextResponse.json(
        { error: "date parameter required (YYYYMMDD)" },
        { status: 400 }
      );
    }

    const year = date.slice(0, 4);
    const month = date.slice(4, 6);
    const day = date.slice(6, 8);
    if (hour !== null && !/^(?:[01]?\d|2[0-3])$/.test(hour)) {
      return NextResponse.json({error: "Invalid UTC hour"}, {status: 400});
    }
    const h = String(hour ?? DEFAULT_HISTORICAL_HOUR).padStart(2, "0");
    const iso = `${year}-${month}-${day}T${h}:00:00.000Z`;
    const centerTime = new Date(iso);
    if (!Number.isFinite(centerTime.getTime()) || centerTime.toISOString() !== iso) {
      return NextResponse.json({error: "Invalid UTC day"}, {status: 400});
    }
    // Never include observations from after the replay cutoff.
    const endMs = centerTime.getTime();
    const startMs = endMs - HISTORICAL_WINDOW_MS;

    const articles = await getArticlesByDateRange(
      startMs,
      endMs,
      DEFAULT_ARTICLE_LIMIT
    );

    return NextResponse.json(articles);
  } catch (error) {
    console.error("Historical news API error:", error);

    return NextResponse.json([], { status: 503 });
  }
}
