import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Video } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AdminVideosClient } from "@/components/AdminVideosClient";
import { getCurrentProfile } from "@/lib/auth";
import { query } from "@/lib/db";
import { isYoutubeApiConfigured } from "@/lib/youtube";
import type { ApprovedYoutubeChannelRecord, TopicVideoRecord } from "@/types/database";

export default async function AdminVideosPage() {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "admin") redirect("/");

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

  return (
    <AppShell profile={profile}>
      <div className="space-y-6">
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Admin Hub
          </Link>
          <div className="mt-2.5 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600 text-white shadow-sm">
              <Video className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
                Safe YouTube Videos &amp; Approved Channels
              </h1>
              <p className="text-xs text-slate-600">
                Approve or reject YouTube Data API v3 videos fetched for ICSE Class 10 topics, or add
                trusted channel IDs to prioritize them automatically.
              </p>
            </div>
          </div>
        </div>

        <AdminVideosClient
          initialVideos={videos}
          initialChannels={channels}
          youtubeApiConfigured={isYoutubeApiConfigured()}
        />
      </div>
    </AppShell>
  );
}
