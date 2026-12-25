import type { VideoChapterTimestamp } from "@/types/database";

export interface YoutubeVideoCandidate {
  youtube_video_id: string;
  title: string;
  channel_id: string;
  channel_title: string;
  thumbnail_url: string;
  duration_text: string | null;
  description: string;
  chapters: VideoChapterTimestamp[];
  matched_start_seconds: number | null;
  matched_chapter_label: string | null;
}

export function isYoutubeApiConfigured(): boolean {
  return Boolean(process.env.YOUTUBE_API_KEY && process.env.YOUTUBE_API_KEY.trim().length > 10);
}

function parseIsoDuration(iso: string | undefined): string | null {
  if (!iso) return null;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatSecondsToTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Parses genuine creator-authored chapter timestamps from a YouTube video's full description.
 * Supports formats like:
 *   00:00 Introduction
 *   14:20 - Work Done by a Force
 *   [25:10] Kinetic Energy
 *   1:05:30 Numericals
 */
export function parseDescriptionChapters(description: string): VideoChapterTimestamp[] {
  if (!description) return [];
  const lines = description.split(/\r?\n/);
  const chapters: VideoChapterTimestamp[] = [];
  const seenSeconds = new Set<number>();

  const lineRegex = /^\s*[\[(]?(\d{1,2}:)?(\d{1,2}):(\d{2})[\])]?\s*[-–—|:•]?\s*(.+?)\s*$/;

  for (const rawLine of lines) {
    const match = rawLine.match(lineRegex);
    if (!match) continue;

    const hours = match[1] ? Number(match[1].replace(":", "")) : 0;
    const mins = Number(match[2]);
    const secs = Number(match[3]);
    if (mins >= 60 || secs >= 60) continue;

    const totalSeconds = hours * 3600 + mins * 60 + secs;
    const label = match[4].replace(/^[-–—|:•\s]+/, "").trim();
    if (!label || label.length < 2 || seenSeconds.has(totalSeconds)) continue;

    seenSeconds.add(totalSeconds);
    chapters.push({
      seconds: totalSeconds,
      time_label: formatSecondsToTime(totalSeconds),
      label: label.slice(0, 120)
    });
  }

  return chapters.sort((a, b) => a.seconds - b.seconds);
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "into",
  "that",
  "this",
  "icse",
  "class",
  "chapter",
  "topic",
  "part",
  "unit",
  "lesson",
  "full",
  "one",
  "shot",
  "explanation",
  "introduction",
  "intro",
  "overview",
  "basics"
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/**
 * Matches the student's target topic/subtopics against real parsed YouTube chapters.
 * Never fabricates a timestamp — returns null if no genuine chapter match exists.
 */
export function matchTopicTimestamp(
  chapters: VideoChapterTimestamp[],
  topicName: string,
  subtopics: string[] = []
): { start_seconds: number; chapter_label: string } | null {
  if (!chapters.length || !topicName.trim()) return null;

  const cleanTopic = topicName.toLowerCase().trim();
  const topicTokens = tokenize(topicName);
  const subtopicTokens = subtopics.flatMap((s) => tokenize(s));
  const targetTokens = Array.from(new Set([...topicTokens, ...subtopicTokens]));
  if (targetTokens.length === 0) return null;

  let bestScore = 0;
  let bestChapter: VideoChapterTimestamp | null = null;

  for (const ch of chapters) {
    const cleanLabel = ch.label.toLowerCase();
    let score = 0;

    // Exact phrase match gets highest confidence
    if (cleanLabel.includes(cleanTopic) || cleanTopic.includes(cleanLabel)) {
      score += 10;
    }

    const labelTokens = new Set(tokenize(ch.label));
    for (const tok of topicTokens) {
      if (labelTokens.has(tok)) score += 3;
      else if (cleanLabel.includes(tok)) score += 1.5;
    }
    for (const tok of subtopicTokens) {
      if (labelTokens.has(tok)) score += 1.5;
    }

    if (score > bestScore) {
      bestScore = score;
      bestChapter = ch;
    }
  }

  if (!bestChapter || bestScore < 3) return null;
  return {
    start_seconds: bestChapter.seconds,
    chapter_label: bestChapter.label
  };
}

/**
 * Fetches real, embeddable, safeSearch=strict educational videos from YouTube Data API v3,
 * retrieves full descriptions to parse genuine chapter timestamps, and matches the student's topic.
 * Never fabricates or guesses video IDs or timestamps.
 */
export async function fetchSafeYoutubeVideos(params: {
  query: string;
  topicName?: string;
  subtopics?: string[];
  approvedChannelIds?: string[];
  maxResults?: number;
}): Promise<YoutubeVideoCandidate[]> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    return [];
  }

  const maxResults = Math.min(Math.max(params.maxResults ?? 6, 1), 10);

  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  searchUrl.searchParams.set("key", apiKey);
  searchUrl.searchParams.set("part", "snippet");
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("safeSearch", "strict");
  searchUrl.searchParams.set("videoEmbeddable", "true");
  searchUrl.searchParams.set("relevanceLanguage", "en");
  searchUrl.searchParams.set("maxResults", String(maxResults));
  searchUrl.searchParams.set("q", params.query);

  if (params.approvedChannelIds && params.approvedChannelIds.length === 1) {
    searchUrl.searchParams.set("channelId", params.approvedChannelIds[0]);
  }

  const searchRes = await fetch(searchUrl.toString(), { cache: "no-store" });
  if (!searchRes.ok) {
    const errText = await searchRes.text().catch(() => "");
    throw new Error(`YouTube API error (${searchRes.status}): ${errText.slice(0, 180)}`);
  }

  const searchJson = (await searchRes.json()) as {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        channelId?: string;
        channelTitle?: string;
        description?: string;
        thumbnails?: {
          high?: { url?: string };
          medium?: { url?: string };
          default?: { url?: string };
        };
      };
    }>;
  };

  const items = (searchJson.items ?? []).filter((it) => Boolean(it.id?.videoId));
  if (items.length === 0) return [];

  // Request full snippet (untruncated description with timestamps), contentDetails, and status
  const videoIds = items.map((it) => it.id!.videoId!).join(",");
  const detailsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  detailsUrl.searchParams.set("key", apiKey);
  detailsUrl.searchParams.set("part", "snippet,contentDetails,status");
  detailsUrl.searchParams.set("id", videoIds);

  const detailsMap = new Map<
    string,
    { duration: string | null; embeddable: boolean; fullDescription: string }
  >();

  try {
    const detailsRes = await fetch(detailsUrl.toString(), { cache: "no-store" });
    if (detailsRes.ok) {
      const detailsJson = (await detailsRes.json()) as {
        items?: Array<{
          id?: string;
          snippet?: { description?: string };
          contentDetails?: { duration?: string };
          status?: { embeddable?: boolean; privacyStatus?: string };
        }>;
      };
      for (const d of detailsJson.items ?? []) {
        if (!d.id) continue;
        detailsMap.set(d.id, {
          duration: parseIsoDuration(d.contentDetails?.duration),
          embeddable: d.status?.embeddable !== false && d.status?.privacyStatus !== "private",
          fullDescription: d.snippet?.description || ""
        });
      }
    }
  } catch {
    // Fall back to search snippet if details request fails
  }

  const candidates: YoutubeVideoCandidate[] = [];
  for (const item of items) {
    const vid = item.id?.videoId;
    if (!vid) continue;
    const detail = detailsMap.get(vid);
    if (detail && !detail.embeddable) continue;

    const snippet = item.snippet ?? {};
    const fullDescription = detail?.fullDescription || snippet.description || "";
    const chapters = parseDescriptionChapters(fullDescription);
    const matched = params.topicName
      ? matchTopicTimestamp(chapters, params.topicName, params.subtopics)
      : null;

    const thumb =
      snippet.thumbnails?.high?.url ||
      snippet.thumbnails?.medium?.url ||
      snippet.thumbnails?.default?.url ||
      `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;

    candidates.push({
      youtube_video_id: vid,
      title: snippet.title || "Untitled Video",
      channel_id: snippet.channelId || "",
      channel_title: snippet.channelTitle || "YouTube Channel",
      thumbnail_url: thumb,
      duration_text: detail?.duration ?? null,
      description: fullDescription.slice(0, 1500),
      chapters,
      matched_start_seconds: matched ? matched.start_seconds : null,
      matched_chapter_label: matched ? matched.chapter_label : null
    });
  }

  // Prioritize videos with an exact matched timestamp + approved channels
  const allowed = new Set(params.approvedChannelIds ?? []);
  candidates.sort((a, b) => {
    const aScore = (allowed.has(a.channel_id) ? 4 : 0) + (a.matched_start_seconds !== null ? 2 : 0) + (a.chapters.length > 0 ? 1 : 0);
    const bScore = (allowed.has(b.channel_id) ? 4 : 0) + (b.matched_start_seconds !== null ? 2 : 0) + (b.chapters.length > 0 ? 1 : 0);
    return bScore - aScore;
  });

  return candidates;
}
