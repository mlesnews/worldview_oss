import type { NewsArticle } from "@/types";

const GDELT_DOC_API = "https://api.gdeltproject.org/api/v2/doc/doc";
const GDELT_GEO_API = "https://api.gdeltproject.org/api/v2/geo/geo";

// Circuit breaker: after 3 consecutive failures, stop for 2 minutes
let consecutiveFailures = 0;
let circuitOpenUntil = 0;
let isHalfOpen = false;

function isCircuitOpen(): boolean {
  if (consecutiveFailures < 3) return false;
  if (Date.now() >= circuitOpenUntil) {
    // Half-open: allow one probe attempt
    isHalfOpen = true;
    return false;
  }
  return true;
}

function recordSuccess() {
  consecutiveFailures = 0;
  isHalfOpen = false;
}

function recordFailure() {
  if (isHalfOpen) {
    // Half-open probe failed — re-open immediately
    isHalfOpen = false;
    circuitOpenUntil = Date.now() + 120_000;
    console.warn("GDELT circuit breaker half-open probe FAILED — re-opening for 2min");
    return;
  }
  consecutiveFailures++;
  if (consecutiveFailures >= 3) {
    circuitOpenUntil = Date.now() + 120_000; // 2 minutes
    console.warn(`GDELT circuit breaker OPEN — ${consecutiveFailures} consecutive failures, retrying after 2min`);
  }
}

interface GdeltArticle {
  url: string;
  title: string;
  seendate: string;
  socialimage: string;
  domain: string;
  language: string;
  sourcecountry: string;
  tone: number;
}

// GDELT DOC identifies the publisher's country, not an event position.
export async function fetchGlobalNews(): Promise<NewsArticle[]> {
  if (isCircuitOpen()) {
    console.warn("GDELT circuit breaker open — skipping global fetch");
    return [];
  }

  try {
    const params = new URLSearchParams({
      query: "sourcelang:english",
      mode: "ArtList",
      maxrecords: "75",
      format: "json",
      sort: "DateDesc",
      timespan: "24h",
    });

    const res = await fetch(`${GDELT_DOC_API}?${params}`, {
      signal: AbortSignal.timeout(6_000),
      headers: { "User-Agent": "WorldView/1.0" },
    });

    if (!res.ok) {
      console.error("GDELT artlist error:", res.status, await res.text().catch(() => ""));
      recordFailure();
      return [];
    }

    const data = await res.json();
    if (!data.articles) {
      recordSuccess();
      return [];
    }

    const articles: NewsArticle[] = [];

    for (const article of data.articles as GdeltArticle[]) {
      if (!article.title || !article.url) continue;

      articles.push({
        id: `gdelt-${hashCode(article.url)}`,
        title: article.title,
        url: article.url,
        source: article.domain || "Unknown",
        latitude: null,
        longitude: null,
        date: formatGdeltDate(article.seendate),
        language: article.language || "Unknown",
        tone: Number.isFinite(article.tone) ? article.tone : null,
        imageUrl: article.socialimage || undefined,
      });
    }

    recordSuccess();
    return articles;
  } catch (err) {
    console.error("GDELT global news error:", err);
    recordFailure();
    return [];
  }
}

/**
 * Fetch location-specific news using GDELT GEO 2.0 API (PointData + GeoJSON).
 * Returns articles with real lat/lon coordinates, filtered to within radiusKm.
 */
export async function fetchLocalNews(
  lat: number,
  lon: number,
  radiusKm: number
): Promise<NewsArticle[]> {
  if (isCircuitOpen()) {
    console.warn("GDELT circuit breaker open — skipping local fetch");
    return [];
  }

  try {
    const params = new URLSearchParams({
      query: "web",
      mode: "PointData",
      format: "GeoJSON",
      timespan: "24h",
      maxpoints: "50",
      GEORES: "1",
    });

    const res = await fetch(`${GDELT_GEO_API}?${params}`, {
      signal: AbortSignal.timeout(6_000),
      headers: { "User-Agent": "WorldView/1.0" },
    });

    if (!res.ok) {
      console.error("GDELT GEO error:", res.status, await res.text().catch(() => ""));
      recordFailure();
      return [];
    }

    const geojson = await res.json();
    if (!geojson.features || !Array.isArray(geojson.features)) {
      recordSuccess();
      return [];
    }

    const articles: NewsArticle[] = [];
    const cosLat = Math.cos((lat * Math.PI) / 180);

    for (const feature of geojson.features) {
      const coords = feature.geometry?.coordinates;
      if (feature.geometry?.type !== "Point" || !Array.isArray(coords) || coords.length < 2) continue;

      const [fLon, fLat] = coords; // GeoJSON is [lon, lat]

      // Skip error features and null island
      if (!Number.isFinite(fLat) || !Number.isFinite(fLon) ||
          Math.abs(fLat) > 90 || Math.abs(fLon) > 180 ||
          (fLat === 0 && fLon === 0)) continue;
      const name: string = feature.properties?.name || "";
      if (name.startsWith("ERROR")) continue;

      // Filter to features within our radius
      const dLat = (fLat - lat) * 111;
      const dLon = (fLon - lon) * 111 * cosLat;
      const distKm = Math.sqrt(dLat * dLat + dLon * dLon);
      if (distKm > radiusKm) continue;

      const props = feature.properties || {};
      const htmlStr: string = props.html || "";
      const linkMatch = htmlStr.match(/<a href="([^"]+)"[^>]*title="([^"]+)"/);

      const title = linkMatch?.[2];
      const url = linkMatch?.[1];
      if (!title || !url || !/^https?:\/\//i.test(url)) continue;

      articles.push({
        id: `gdelt-geo-${hashCode(url)}`,
        title,
        url,
        source: "GDELT GEO",
        latitude: fLat,
        longitude: fLon,
        locationBasis: "place-mention",
        date: formatGdeltDate(props.seendate),
        language: props.language || "Unknown",
        tone: null,
        imageUrl: props.shareimage || undefined,
      });
    }

    recordSuccess();
    return articles;
  } catch (err) {
    console.error("GDELT local news error:", err);
    recordFailure();
    return [];
  }
}

function hashCode(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function formatGdeltDate(dateStr: string): string | null {
  if (!dateStr) return null;
  // GDELT dates: "20240115T123000Z" format
  try {
    const cleaned = dateStr.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, "$1-$2-$3T$4:$5:$6Z");
    return new Date(cleaned).toISOString();
  } catch {
    return null;
  }
}
