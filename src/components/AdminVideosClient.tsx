"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { ApprovedYoutubeChannelRecord, TopicVideoRecord } from "@/types/database";

type VideoWithTopic = TopicVideoRecord & {
  topic_name: string;
  chapter_name: string;
};

export function AdminVideosClient({
  initialVideos,
  initialChannels,
  youtubeApiConfigured
}: {
  initialVideos: VideoWithTopic[];
  initialChannels: ApprovedYoutubeChannelRecord[];
  youtubeApiConfigured: boolean;
}) {
  const { notify } = useToast();
  const [videos, setVideos] = useState<VideoWithTopic[]>(initialVideos);
  const [channels, setChannels] = useState<ApprovedYoutubeChannelRecord[]>(initialChannels);
  const [channelId, setChannelId] = useState("");
  const [channelTitle, setChannelTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [savingChannel, setSavingChannel] = useState(false);
  const [updatingVideoId, setUpdatingVideoId] = useState<string | null>(null);

  async function handleAddChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!channelId.trim() || !channelTitle.trim()) return;
    setSavingChannel(true);
    try {
      const res = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel_id: channelId.trim(),
          channel_title: channelTitle.trim(),
          notes: notes.trim()
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not add channel");
      setChannels((prev) => [json.channel, ...prev.filter((c) => c.id !== json.channel.id)]);
      setChannelId("");
      setChannelTitle("");
      setNotes("");
      notify({
        tone: "success",
        title: "Trusted channel added",
        description: `Videos from "${json.channel.channel_title}" will be prioritized & auto-approved.`
      });
    } catch (err) {
      notify({
        tone: "error",
        title: "Could not add channel",
        description: err instanceof Error ? err.message : "Failed to save channel."
      });
    } finally {
      setSavingChannel(false);
    }
  }

  async function handleRemoveChannel(id: string) {
    try {
      const res = await fetch(`/api/admin/videos?channelId=${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      if (!res.ok) throw new Error("Delete failed");
      setChannels((prev) => prev.filter((c) => c.id !== id));
      notify({ tone: "success", title: "Channel removed" });
    } catch {
      notify({ tone: "error", title: "Failed to remove channel" });
    }
  }

  async function handleVideoStatus(videoId: string, status: "approved" | "rejected") {
    setUpdatingVideoId(videoId);
    try {
      const res = await fetch("/api/admin/videos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ video_id: videoId, approval_status: status })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      setVideos((prev) =>
        prev.map((v) => (v.id === videoId ? { ...v, approval_status: status } : v))
      );
      notify({
        tone: "success",
        title: status === "approved" ? "Video approved" : "Video hidden from students"
      });
    } catch (err) {
      notify({
        tone: "error",
        title: "Status update failed",
        description: err instanceof Error ? err.message : "Could not update video."
      });
    } finally {
      setUpdatingVideoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-2xl p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className={`h-4 w-4 ${youtubeApiConfigured ? "text-emerald-600" : "text-amber-600"}`}
            />
            <span className="font-bold text-slate-900">
              YouTube Data API v3 Status:{" "}
              {youtubeApiConfigured ? (
                <span className="text-emerald-700">Connected (safeSearch=strict)</span>
              ) : (
                <span className="text-amber-700">Not configured — add YOUTUBE_API_KEY in .env.local</span>
              )}
            </span>
          </div>
          <span className="text-slate-500">
            Zero fabricated links — only real API results are stored.
          </span>
        </div>
      </div>

      {/* Approved Channels Allowlist */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6">
        <h2 className="text-sm font-extrabold text-slate-900">
          Trusted YouTube Channels Allowlist ({channels.length})
        </h2>
        <p className="mt-0.5 text-xs text-slate-600">
          Optional: Add trusted ICSE Class 10 educator channel IDs (starts with <code>UC...</code>).
          When channels are listed here, only videos from approved channels auto-publish; others
          queue below for your review.
        </p>

        <form onSubmit={handleAddChannel} className="mt-4 grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            value={channelId}
            onChange={(e) => setChannelId(e.target.value)}
            placeholder="Channel ID (e.g. UC...)"
            className="glass-input text-xs"
            required
          />
          <input
            type="text"
            value={channelTitle}
            onChange={(e) => setChannelTitle(e.target.value)}
            placeholder="Channel Name"
            className="glass-input text-xs"
            required
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="glass-input text-xs"
          />
          <button type="submit" disabled={savingChannel} className="btn-primary text-xs">
            {savingChannel ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add Channel
          </button>
        </form>

        {channels.length > 0 && (
          <div className="mt-4 space-y-2">
            {channels.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between rounded-2xl bg-white/80 px-4 py-2.5 text-xs ring-1 ring-slate-200/70"
              >
                <div>
                  <span className="font-bold text-slate-900">{ch.channel_title}</span>
                  <span className="ml-2 font-mono text-[11px] text-slate-500">{ch.channel_id}</span>
                  {ch.notes && <span className="ml-2 text-slate-500">• {ch.notes}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveChannel(ch.id)}
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                  title="Remove channel"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cached Topic Videos Review */}
      <div className="space-y-3">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
          Fetched Topic Videos ({videos.length})
        </h2>

        {videos.length === 0 ? (
          <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-500">
            No YouTube videos fetched yet. Open any topic in the AI Tutor and click{" "}
            <strong>Fetch Safe Videos for Topic</strong> once <code>YOUTUBE_API_KEY</code> is set.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {videos.map((v) => (
              <div
                key={v.id}
                className="glass-card flex gap-3 rounded-2xl p-3.5"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={v.thumbnail_url}
                  alt={v.title}
                  className="h-20 w-32 shrink-0 rounded-xl object-cover"
                />
                <div className="flex min-w-0 flex-1 flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span
                        className={`rounded-full px-2 py-0.5 font-bold uppercase ${
                          v.approval_status === "approved"
                            ? "bg-emerald-50 text-emerald-700"
                            : v.approval_status === "rejected"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {v.approval_status}
                      </span>
                      <span className="truncate text-slate-500">
                        {v.chapter_name} • {v.topic_name}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs font-bold text-slate-900">{v.title}</p>
                    <p className="text-[11px] text-slate-500">{v.channel_title}</p>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <a
                      href={`https://www.youtube.com/watch?v=${v.youtube_video_id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline"
                    >
                      Watch <ExternalLink className="h-3 w-3" />
                    </a>
                    {v.approval_status !== "approved" && (
                      <button
                        type="button"
                        disabled={updatingVideoId === v.id}
                        onClick={() => handleVideoStatus(v.id, "approved")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Approve
                      </button>
                    )}
                    {v.approval_status !== "rejected" && (
                      <button
                        type="button"
                        disabled={updatingVideoId === v.id}
                        onClick={() => handleVideoStatus(v.id, "rejected")}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <XCircle className="h-3 w-3" /> Hide
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
