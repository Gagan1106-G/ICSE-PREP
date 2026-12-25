import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { getGroundedTopicContext } from "@/lib/tutor";
import { fetchSafeYoutubeVideos, isYoutubeApiConfigured } from "@/lib/youtube";
import type { TopicVideoRecord } from "@/types/database";

export async function GET(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const topicId = searchParams.get("topicId");
    if (!topicId) {
      return NextResponse.json({ error: "topicId is required" }, { status: 400 });
    }

    const videos = await query<TopicVideoRecord>(
      profile.role === "admin"
        ? `select * from public.topic_videos where topic_id = $1 and approval_status <> 'rejected' order by (matched_start_seconds is not null) desc, created_at desc`
        : `select * from public.topic_videos where topic_id = $1 and approval_status = 'approved' order by (matched_start_seconds is not null) desc, created_at desc`,
      [topicId]
    );

    return NextResponse.json({
      youtube_api_configured: isYoutubeApiConfigured(),
      videos
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load videos";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isYoutubeApiConfigured()) {
      return NextResponse.json(
        {
          error:
            "YOUTUBE_API_KEY is not configured in .env.local yet. Add a YouTube Data API v3 key to fetch safe educational videos.",
          youtube_api_configured: false
        },
        { status: 400 }
      );
    }

    const body = await request.json();
    const topicId = String(body?.topic_id || "");
    if (!topicId) {
      return NextResponse.json({ error: "topic_id is required" }, { status: 400 });
    }

    const ctx = await getGroundedTopicContext(topicId);
    if (!ctx) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    const approvedChannels = await query<{ channel_id: string }>(
      `select channel_id from public.approved_youtube_channels`
    );
    const approvedChannelIds = approvedChannels.map((c) => c.channel_id);
    const approvedSet = new Set(approvedChannelIds);

    const searchQuery = `ICSE Class 10 ${ctx.subject_name} ${ctx.chapter_name} ${ctx.topic_name} explanation`;
    const candidates = await fetchSafeYoutubeVideos({
      query: searchQuery,
      topicName: ctx.topic_name,
      subtopics: ctx.subtopics,
      approvedChannelIds,
      maxResults: 6
    });

    const saved: TopicVideoRecord[] = [];
    for (const v of candidates) {
      const status =
        approvedChannelIds.length === 0 || approvedSet.has(v.channel_id) || profile.role === "admin"
          ? "approved"
          : "pending";

      const row = await queryOne<TopicVideoRecord>(
        `insert into public.topic_videos
          (subject_id, chapter_id, topic_id, youtube_video_id, title, channel_id,
           channel_title, thumbnail_url, duration_text, description,
           chapters_json, matched_start_seconds, matched_chapter_label,
           approval_status, fetched_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14, $15)
         on conflict (topic_id, youtube_video_id)
         do update set
           title = excluded.title,
           thumbnail_url = excluded.thumbnail_url,
           duration_text = coalesce(excluded.duration_text, public.topic_videos.duration_text),
           description = excluded.description,
           chapters_json = excluded.chapters_json,
           matched_start_seconds = excluded.matched_start_seconds,
           matched_chapter_label = excluded.matched_chapter_label
         returning *`,
        [
          ctx.subject_id,
          ctx.chapter_id,
          ctx.topic_id,
          v.youtube_video_id,
          v.title,
          v.channel_id,
          v.channel_title,
          v.thumbnail_url,
          v.duration_text,
          v.description,
          JSON.stringify(v.chapters ?? []),
          v.matched_start_seconds,
          v.matched_chapter_label,
          status,
          profile.id
        ]
      );
      if (row) saved.push(row);
    }

    const visibleVideos =
      profile.role === "admin"
        ? saved.filter((v) => v.approval_status !== "rejected")
        : saved.filter((v) => v.approval_status === "approved");

    return NextResponse.json({
      youtube_api_configured: true,
      fetched_count: saved.length,
      videos: visibleVideos
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch YouTube videos";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
