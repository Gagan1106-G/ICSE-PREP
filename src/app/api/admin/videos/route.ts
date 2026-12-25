import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { isYoutubeApiConfigured } from "@/lib/youtube";
import type { ApprovedYoutubeChannelRecord, TopicVideoRecord } from "@/types/database";

export async function GET() {
  try {
    await requireAdmin();
    const [videos, channels] = await Promise.all([
      query<TopicVideoRecord & { topic_name: string; chapter_name: string }>(
        `select v.*, t.name as topic_name, c.name as chapter_name
         from public.topic_videos v
         join public.topics t on t.id = v.topic_id
         join public.chapters c on c.id = t.chapter_id
         order by v.created_at desc
         limit 100`
      ),
      query<ApprovedYoutubeChannelRecord>(
        `select * from public.approved_youtube_channels order by created_at desc`
      )
    ]);

    return NextResponse.json({
      youtube_api_configured: isYoutubeApiConfigured(),
      videos,
      channels
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load video curation data";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin();
    const body = await request.json();
    const videoId = String(body?.video_id || "");
    const status = String(body?.approval_status || "");

    if (!videoId || !["approved", "pending", "rejected"].includes(status)) {
      return NextResponse.json({ error: "Invalid video_id or approval_status" }, { status: 400 });
    }

    const updated = await queryOne<TopicVideoRecord>(
      `update public.topic_videos
       set approval_status = $1, approved_by = $2
       where id = $3
       returning *`,
      [status, admin.id, videoId]
    );

    return NextResponse.json({ video: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update video status";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const body = await request.json();
    const channelId = String(body?.channel_id || "").trim();
    const channelTitle = String(body?.channel_title || "").trim();
    const notes = String(body?.notes || "").trim() || null;

    if (!channelId || !channelTitle) {
      return NextResponse.json(
        { error: "Both channel_id and channel_title are required" },
        { status: 400 }
      );
    }

    const channel = await queryOne<ApprovedYoutubeChannelRecord>(
      `insert into public.approved_youtube_channels (channel_id, channel_title, notes, added_by)
       values ($1, $2, $3, $4)
       on conflict (channel_id)
       do update set channel_title = excluded.channel_title, notes = excluded.notes
       returning *`,
      [channelId, channelTitle, notes, admin.id]
    );

    return NextResponse.json({ channel });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save channel";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const channelId = searchParams.get("channelId");
    if (!channelId) {
      return NextResponse.json({ error: "channelId is required" }, { status: 400 });
    }

    await query(`delete from public.approved_youtube_channels where id = $1`, [channelId]);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to remove channel";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
