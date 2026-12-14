/**
 * Gremlin query functions for the GDELT knowledge graph.
 *
 * All queries use the JanusGraph composite indexes for performance.
 */

import { getTraversalSource, __, P, order } from "./client";
import type { NewsArticle } from "@/types";
import {
  DEFAULT_ARTICLE_LIMIT,
  DEFAULT_NETWORK_DEPTH,
  MAX_NETWORK_RESULTS,
  DEFAULT_THEME_LIMIT,
  KM_PER_DEGREE_APPROX,
} from "@/lib/constants";

/**
 * Get articles within a date range.
 * Date is stored as epoch ms on the article vertex.
 */
export async function getArticlesByDateRange(
  startMs: number,
  endMs: number,
  limit: number = DEFAULT_ARTICLE_LIMIT
): Promise<NewsArticle[]> {
  const g = await getTraversalSource();

  const results = await g
    .V()
    .hasLabel("article")
    .has("date", P.gte(startMs))
    .has("date", P.lte(endMs))
    .order()
    .by("date", order.desc)
    .limit(limit)
    .project("gkgRecordId", "date", "sourceCommonName", "documentUrl", "tone", "sharingImage", "title", "places")
    .by("gkgRecordId")
    .by("date")
    .by("sourceCommonName")
    .by("documentUrl")
    .by("tone")
    .by(__.coalesce(__.values("sharingImage"), __.constant("")))
    .by(__.coalesce(__.values("title"), __.constant("")))
    .by(__.out("located_in").limit(2).project("lat", "lon").by("lat").by("lon").fold())
    .toList();

  return articlesFromGraph(results);
}

// GraphSON can decode a projection as a Map or an object.
function fields(value: unknown): Record<string, unknown> {
  if (value instanceof Map) return Object.fromEntries(value);
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function articlesFromGraph(results: unknown[]): NewsArticle[] {
  const articles: NewsArticle[] = [];
  for (const row of results) {
    const r = fields(row);
    const date = new Date(Number(r.date));
    if (!r.gkgRecordId || typeof r.documentUrl !== "string" ||
        !/^https?:\/\//i.test(r.documentUrl) || !Number.isFinite(date.getTime()) ||
        date.getTime() <= 0) continue;

    // A mention is context, never proof of where an event occurred.
    // Multiple places are ambiguous. Retain the headline without a point.
    const mentions = Array.isArray(r.places) ? r.places : [];
    const { lat, lon } = fields(mentions[0]);
    const source = typeof r.sourceCommonName === "string" && r.sourceCommonName.trim();
    const located = !!source && mentions.length === 1 &&
      typeof lat === "number" && typeof lon === "number" &&
      Math.abs(lat) <= 90 && Math.abs(lon) <= 180 &&
      (lat !== 0 || lon !== 0);

    articles.push({
      id: String(r.gkgRecordId),
      title: typeof r.title === "string" && r.title.trim() || r.documentUrl,
      url: r.documentUrl,
      source: source || "Unknown",
      latitude: located ? lat : null,
      longitude: located ? lon : null,
      locationBasis: located ? "place-mention" : undefined,
      date: date.toISOString(),
      language: "Unknown",
      // Historical ingestion defaulted absent tone to zero.
      tone: typeof r.tone === "number" && Number.isFinite(r.tone) && r.tone !== 0 ? r.tone : null,
      imageUrl: typeof r.sharingImage === "string" && r.sharingImage || undefined,
    });
  }
  return articles;
}

/**
 * Get articles near a location within a date range.
 * Uses a bounding box approximation since JanusGraph composite indexes
 * don't support geo queries without Elasticsearch.
 */
export async function getArticlesByLocation(
  lat: number,
  lon: number,
  radiusKm: number,
  startMs: number,
  endMs: number,
  limit: number = DEFAULT_ARTICLE_LIMIT
): Promise<NewsArticle[]> {
  const g = await getTraversalSource();

  // Approximate bounding box (1 degree ≈ 111km at equator)
  const degDelta = radiusKm / KM_PER_DEGREE_APPROX;
  const minLat = lat - degDelta;
  const maxLat = lat + degDelta;
  const minLon = lon - degDelta;
  const maxLon = lon + degDelta;

  const results = await g
    .V()
    .hasLabel("location")
    .has("lat", P.gte(minLat))
    .has("lat", P.lte(maxLat))
    .has("lon", P.gte(minLon))
    .has("lon", P.lte(maxLon))
    .in_("located_in")
    .hasLabel("article")
    .has("date", P.gte(startMs))
    .has("date", P.lte(endMs))
    .dedup()
    .order()
    .by("date", order.desc)
    .limit(limit)
    .project("gkgRecordId", "date", "sourceCommonName", "documentUrl", "tone", "sharingImage", "title", "places")
    .by("gkgRecordId")
    .by("date")
    .by("sourceCommonName")
    .by("documentUrl")
    .by("tone")
    .by(__.coalesce(__.values("sharingImage"), __.constant("")))
    .by(__.coalesce(__.values("title"), __.constant("")))
    .by(__.out("located_in").limit(2).project("lat", "lon").by("lat").by("lon").fold())
    .toList();

  return articlesFromGraph(results);
}

/**
 * Multi-hop person network traversal.
 * Finds co-occurring persons through shared articles.
 */
export async function getPersonNetwork(
  personName: string,
  depth: number = DEFAULT_NETWORK_DEPTH
): Promise<{ name: string; connections: string[] }[]> {
  const g = await getTraversalSource();

  const results = await g
    .V()
    .has("person", "name", personName)
    .repeat(__.both("mentions_person", "co_occurs_with").simplePath())
    .times(depth)
    .hasLabel("person")
    .dedup()
    .limit(MAX_NETWORK_RESULTS)
    .values("name")
    .toList();

  return (results as string[]).map((name) => ({
    name,
    connections: [],
  }));
}

/**
 * Get theme trends aggregated by date within a range.
 */
export async function getThemeTrends(
  startMs: number,
  endMs: number,
  limit: number = DEFAULT_THEME_LIMIT
): Promise<{ theme: string; count: number }[]> {
  const g = await getTraversalSource();

  const results = await g
    .V()
    .hasLabel("article")
    .has("date", P.gte(startMs))
    .has("date", P.lte(endMs))
    .out("has_theme")
    .groupCount()
    .by("name")
    .order(__.local)
    .by(__.values, order.desc)
    .limit(__.local, limit)
    .toList();

  if (results.length === 0) return [];

  const map = results[0] as Map<string, number>;
  return Array.from(map.entries()).map(([theme, count]) => ({
    theme,
    count,
  }));
}

/**
 * Get all entities (persons, orgs, locations, themes) for an article.
 */
export async function getEntitiesForArticle(
  gkgRecordId: string
): Promise<{
  persons: string[];
  organizations: string[];
  locations: { name: string; lat: number; lon: number }[];
  themes: string[];
}> {
  const g = await getTraversalSource();

  const [persons, orgs, locations, themes] = await Promise.all([
    g
      .V()
      .has("article", "gkgRecordId", gkgRecordId)
      .out("mentions_person")
      .values("name")
      .toList() as Promise<string[]>,
    g
      .V()
      .has("article", "gkgRecordId", gkgRecordId)
      .out("mentions_org")
      .values("name")
      .toList() as Promise<string[]>,
    g
      .V()
      .has("article", "gkgRecordId", gkgRecordId)
      .out("located_in")
      .project("name", "lat", "lon")
      .by("name")
      .by("lat")
      .by("lon")
      .toList() as Promise<{ name: string; lat: number; lon: number }[]>,
    g
      .V()
      .has("article", "gkgRecordId", gkgRecordId)
      .out("has_theme")
      .values("name")
      .toList() as Promise<string[]>,
  ]);

  return { persons, organizations: orgs, locations, themes };
}
