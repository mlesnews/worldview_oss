"use client";

import { useState } from "react";
import { useWorldViewStore } from "@/stores/worldview-store";
import type { EntityInfo } from "@/types";

interface FeedGroup {
  key: string;
  label: string;
  color: string;
  items: FeedItem[];
}

interface FeedItem {
  id: string;
  title: string;
  meta: string;
  entity?: EntityInfo;
  sourceUrl?: string;
  videoId?: string;
}

function hasPosition(row: {latitude: number | null; longitude: number | null}):
  row is {latitude: number; longitude: number} {
  const {latitude, longitude} = row;
  return latitude != null && longitude != null &&
    Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 &&
    (latitude !== 0 || longitude !== 0);
}

export default function DataFeed() {
  const layers = useWorldViewStore((s) => s.layers);
  const isLive = useWorldViewStore((s) => s.isLive);
  const newsArticles = useWorldViewStore((s) => s.newsArticles);
  const liveStreams = useWorldViewStore((s) => s.liveStreams);
  const disasterEvents = useWorldViewStore((s) => s.disasterEvents);
  const militaryActions = useWorldViewStore((s) => s.militaryActions);
  const whaleAlerts = useWorldViewStore((s) => s.whaleAlerts);
  const polymarketPredictions = useWorldViewStore((s) => s.polymarketPredictions);
  const syphonEvents = useWorldViewStore((s) => s.syphonEvents);
  const vcFundingEvents = useWorldViewStore((s) => s.vcFundingEvents);
  const setSelectedEntity = useWorldViewStore((s) => s.setSelectedEntity);
  const flyTo = useWorldViewStore((s) => s.flyTo);
  const openMediaModal = useWorldViewStore((s) => s.openMediaModal);

  const groups: FeedGroup[] = [];

  // News
  if (layers.news && newsArticles.length > 0) {
    groups.push({
      key: "news",
      label: isLive ? "NEWS INTEL" : "NEWS REPLAY",
      color: "#ffcc00",
      items: newsArticles.map((a): FeedItem => {
        const dated = a.date && Number.isFinite(Date.parse(a.date));
        const date = a.date && dated ? new Date(a.date).toLocaleDateString() : "Unknown";
        const base = { id: a.id, title: a.title };
        if (!hasPosition(a) || a.locationBasis !== "place-mention" ||
            !dated || !a.source || !/^https?:\/\//i.test(a.url)) {
          return {
            ...base,
            meta: `${a.source} · ${date} · Unmapped`,
            sourceUrl: /^https?:\/\//i.test(a.url) ? a.url : undefined,
          };
        }
        return {
          ...base,
          meta: `${a.source} · ${date} · Place mention`,
          entity: {
            id: a.id, type: "news", name: a.title,
            details: {
              Source: a.source, Date: date, Language: a.language,
              Tone: a.tone?.toFixed(1) ?? "Unknown", URL: a.url,
              Location: "GDELT place mention only",
            },
            lat: a.latitude, lon: a.longitude,
          },
        };
      }),
    });
  }

  // Livestreams
  if (layers.livestreams && liveStreams.length > 0) {
    groups.push({
      key: "livestreams",
      label: "LIVE FEEDS",
      color: "#ff4444",
      items: liveStreams.map((s): FeedItem => {
        const base = { id: s.id, title: s.title, videoId: s.videoId };
        if (!hasPosition(s) || s.locationBasis !== "source-reported") {
          return { ...base, meta: `${s.channelTitle} · Unmapped` };
        }
        return {
          ...base,
          meta: `${s.channelTitle} · ${s.city}`,
          entity: {
            id: s.id, type: "livestream", name: s.title,
            details: { Channel: s.channelTitle, City: s.city, VideoID: s.videoId },
            lat: s.latitude, lon: s.longitude,
          },
        };
      }),
    });
  }

  // Disasters
  if (layers.disasters && disasterEvents.length > 0) {
    groups.push({
      key: "disasters",
      label: "DISASTER EVENTS",
      color: "#ff6644",
      items: disasterEvents.map((d) => ({
        id: d.id,
        title: d.title,
        meta: `${d.category} · ${d.source.toUpperCase()} · ${new Date(d.date).toLocaleDateString()}`,
        entity: {
          id: d.id,
          type: "disaster",
          name: d.title,
          details: {
            Category: d.category,
            Source: d.source.toUpperCase(),
            Date: new Date(d.date).toLocaleDateString(),
            ...(d.magnitude ? { Magnitude: d.magnitude } : {}),
            ...(d.link ? { Link: d.link } : {}),
          },
          lat: d.latitude,
          lon: d.longitude,
        },
      })),
    });
  }

  // Military Actions
  if (layers.militaryActions && militaryActions.length > 0) {
    groups.push({
      key: "military",
      label: "MILITARY ACTIONS",
      color: "#ff4400",
      items: militaryActions.map((m) => ({
        id: m.id,
        title: m.title,
        meta: `${m.category.toUpperCase()} · ${m.location} · ${m.numMentions} mentions`,
        entity: {
          id: m.id,
          type: "military",
          name: m.title,
          details: {
            Category: m.category.toUpperCase(),
            Location: m.location,
            Mentions: m.numMentions,
            URL: m.sourceUrl,
          },
          lat: m.latitude,
          lon: m.longitude,
        },
      })),
    });
  }

  // Whale Alerts
  if (layers.whaleAlerts && whaleAlerts.length > 0) {
    groups.push({
      key: "whaleAlerts",
      label: "WHALE ALERTS",
      color: "#00ccff",
      items: whaleAlerts.map((w) => ({
        id: w.id,
        title: `${w.symbol} ${(w.amountUsd / 1_000_000).toFixed(1)}M USD`,
        meta: `${w.blockchain} · ${w.from.slice(0, 8)}→${w.to.slice(0, 8)}`,
        entity: {
          id: w.id,
          type: "news" as const,
          name: `${w.symbol} whale transfer`,
          details: {
            Amount: `$${w.amountUsd.toLocaleString()}`,
            Blockchain: w.blockchain,
            From: w.from,
            To: w.to,
          },
          lat: w.latitude,
          lon: w.longitude,
        },
      })),
    });
  }

  // Polymarket
  if (layers.polymarket && polymarketPredictions.length > 0) {
    groups.push({
      key: "polymarket",
      label: "PREDICTIONS",
      color: "#ff88ff",
      items: polymarketPredictions.map((p) => ({
        id: p.id,
        title: p.question,
        meta: `${(p.probability * 100).toFixed(0)}% · $${(p.volume / 1000).toFixed(0)}K vol`,
        entity: {
          id: p.id,
          type: "news" as const,
          name: p.question,
          details: {
            Probability: `${(p.probability * 100).toFixed(1)}%`,
            Volume: `$${p.volume.toLocaleString()}`,
            Category: p.category,
            Ends: p.endDate,
          },
          lat: p.latitude,
          lon: p.longitude,
        },
      })),
    });
  }

  // SYPHON Intel
  if (layers.syphonIntel && syphonEvents.length > 0) {
    groups.push({
      key: "syphonIntel",
      label: "SYPHON INTEL",
      color: "#44ff88",
      items: syphonEvents.map((s) => ({
        id: s.id,
        title: s.title,
        meta: `${s.source} · sev:${s.severity} · ${s.category}`,
        entity: {
          id: s.id,
          type: "news" as const,
          name: s.title,
          details: {
            Source: s.source,
            Category: s.category,
            Severity: s.severity,
            Summary: s.summary,
          },
          lat: s.latitude,
          lon: s.longitude,
        },
      })),
    });
  }

  // VC Funding
  if (layers.vcFunding && vcFundingEvents.length > 0) {
    groups.push({
      key: "vcFunding",
      label: "VC FUNDING",
      color: "#88ff44",
      items: vcFundingEvents.map((v) => ({
        id: v.id,
        title: `${v.company} — $${(v.amountUsd / 1_000_000).toFixed(1)}M ${v.round}`,
        meta: `${v.investors} · ${v.sector}`,
        entity: {
          id: v.id,
          type: "news" as const,
          name: `${v.company} funding`,
          details: {
            Amount: `$${v.amountUsd.toLocaleString()}`,
            Round: v.round,
            Investors: v.investors,
            Sector: v.sector,
          },
          lat: v.latitude,
          lon: v.longitude,
        },
      })),
    });
  }

  if (groups.length === 0) return null;

  return (
    <div className="font-mono">
      {groups.map((group) => (
        <FeedGroupSection
          key={group.key}
          group={group}
          onSelect={(item) => {
            if (!item.entity) {
              if (item.videoId) openMediaModal(item.videoId, item.title);
              else if (item.sourceUrl) window.open(item.sourceUrl, "_blank", "noopener,noreferrer");
              return;
            }
            setSelectedEntity(item.entity);
            flyTo(item.entity.lon, item.entity.lat, 500_000);
          }}
          onWatch={
            group.key === "livestreams"
              ? (item) => {
                  if (item.videoId) openMediaModal(item.videoId, item.title);
                }
              : undefined
          }
        />
      ))}
    </div>
  );
}

function FeedGroupSection({
  group,
  onSelect,
  onWatch,
}: {
  group: FeedGroup;
  onSelect: (item: FeedItem) => void;
  onWatch?: (item: FeedItem) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  // Expansion belongs to the list the reader opened.
  const [expandedCount, setExpandedCount] = useState<number | null>(null);
  const showAll = expandedCount === group.items.length;

  const INITIAL_COUNT = 10;
  const visibleItems = showAll ? group.items : group.items.slice(0, INITIAL_COUNT);
  const hasMore = group.items.length > INITIAL_COUNT;

  return (
    <div className="panel-section">
      {/* Collapsible header */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full flex items-center justify-between text-left group cursor-pointer"
      >
        <span
          className="panel-label mb-0 tracking-wider"
          style={{ color: group.color }}
        >
          {collapsed ? "▶" : "▼"} {group.label} ({group.items.length})
        </span>
      </button>

      {/* Body */}
      {!collapsed && (
        <div className="mt-1.5 space-y-0.5">
          {visibleItems.map((item, i) => {
            const isFirst = i === 0;
            const isLast = i === visibleItems.length - 1 && !hasMore;
            const prefix = isFirst && isLast ? "─" : isFirst ? "┌" : isLast ? "└" : "├";

            return (
              <div
                key={`${item.id}-${i}`}
                className="flex items-start gap-1 group/item"
              >
                <span
                  className="text-[9px] flex-shrink-0 mt-0.5 opacity-30"
                  style={{ color: group.color }}
                >
                  {prefix}
                </span>
                <button
                  disabled={!item.entity && !item.sourceUrl && !item.videoId}
                  onClick={() => onSelect(item)}
                  className="text-left flex-1 min-w-0 cursor-pointer hover:opacity-100 transition-opacity"
                >
                  <div
                    className="text-[9px] leading-tight truncate"
                    style={{ color: group.color, opacity: 0.8 }}
                    title={item.title}
                  >
                    {item.title}
                  </div>
                  <div className="text-[8px] text-green-800/50 truncate">
                    {item.meta}
                  </div>
                </button>
                {onWatch && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onWatch(item);
                    }}
                    className="text-[8px] flex-shrink-0 px-1 text-red-500/60 hover:text-red-400 cursor-pointer"
                    title="Watch live"
                  >
                    ▶
                  </button>
                )}
              </div>
            );
          })}

          {/* Show more / less */}
          {hasMore && (
            <button
              onClick={() => setExpandedCount(showAll ? null : group.items.length)}
              className="text-[8px] text-green-600/50 hover:text-green-400 pl-3 cursor-pointer"
            >
              {showAll
                ? "− show less"
                : `+ ${group.items.length - INITIAL_COUNT} more`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
