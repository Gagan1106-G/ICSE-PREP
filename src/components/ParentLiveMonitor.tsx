"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Clock,
  Loader2,
  Mail,
  Play,
  Radio,
  Save,
  Send,
  Volume2,
  VolumeX
} from "lucide-react";

function playChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(784, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1046, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // ignore autoplay restriction
  }
}

function eventBadge(type: string) {
  switch (type) {
    case "session_start":
      return { label: "Started Studying", cls: "bg-emerald-100 text-emerald-800" };
    case "tab_switch":
      return { label: "Tab Switch / Distraction", cls: "bg-rose-100 text-rose-800" };
    case "idle_warning":
      return { label: "Idle / Inactive", cls: "bg-amber-100 text-amber-800" };
    case "returned_focus":
      return { label: "Returned to Focus", cls: "bg-sky-100 text-sky-800" };
    case "session_end":
      return { label: "Ended Study Mode", cls: "bg-slate-200 text-slate-800" };
    default:
      return { label: type, cls: "bg-slate-100 text-slate-700" };
  }
}

function deriveLiveStatus(latest: any | undefined) {
  if (!latest) {
    return {
      state: "offline" as const,
      title: "Offline / Waiting for Study Session",
      subtitle: "No study activity logged yet today.",
      dot: "bg-slate-400",
      box: "border-slate-200/80 bg-white/85 text-slate-700"
    };
  }

  const ageMins = Math.max(
    0,
    Math.round((Date.now() - new Date(latest.created_at).getTime()) / 60000)
  );

  if (
    (latest.event_type === "session_start" || latest.event_type === "returned_focus") &&
    ageMins <= 45
  ) {
    return {
      state: "studying" as const,
      title: `Studying Now — ${latest.context_label}`,
      subtitle: `Active focus session (${ageMins === 0 ? "just now" : `${ageMins}m ago`})`,
      dot: "bg-emerald-500 animate-pulse",
      box: "border-emerald-300/80 bg-emerald-50/85 text-emerald-950"
    };
  }

  if (
    (latest.event_type === "tab_switch" || latest.event_type === "idle_warning") &&
    ageMins <= 20
  ) {
    return {
      state: "distracted" as const,
      title: `Distraction Alert — ${latest.context_label}`,
      subtitle: `${latest.details || "Switched tab or went idle"} (${ageMins === 0 ? "just now" : `${ageMins}m ago`})`,
      dot: "bg-amber-500 animate-pulse",
      box: "border-amber-300/80 bg-amber-50/85 text-amber-950"
    };
  }

  return {
    state: "offline" as const,
    title: "Offline / Study Session Ended",
    subtitle: `Last activity: ${latest.context_label} (${ageMins}m ago)`,
    dot: "bg-slate-400",
    box: "border-slate-200/80 bg-white/85 text-slate-700"
  };
}

export function ParentLiveMonitor() {
  const [events, setEvents] = useState<any[]>([]);
  const [today, setToday] = useState({ sessions: 0, distractions: 0, focused_mins: 0 });
  const [envStatus, setEnvStatus] = useState({
    telegram_bot_configured: false,
    email_configured: false
  });
  const [soundOn, setSoundOn] = useState(true);
  const [loading, setLoading] = useState(true);

  // Settings state
  const [parentEmail, setParentEmail] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [notifyStart, setNotifyStart] = useState(true);
  const [notifyDistraction, setNotifyDistraction] = useState(true);
  const [notifyEnd, setNotifyEnd] = useState(true);
  const [threshold, setThreshold] = useState(2);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const lastEventIdRef = useRef<string | null>(null);

  async function fetchLive(initial = false) {
    try {
      const res = await fetch("/api/focus/events");
      const data = await res.json();
      if (!res.ok) return;

      const list: any[] = Array.isArray(data.events) ? data.events : [];
      if (!initial && list.length > 0 && lastEventIdRef.current && list[0].id !== lastEventIdRef.current) {
        if (soundOn) playChime();
      }
      if (list.length > 0) lastEventIdRef.current = list[0].id;

      setEvents(list);
      if (data.today) setToday(data.today);
      if (data.env_status) setEnvStatus(data.env_status);

      if (initial && data.settings) {
        setParentEmail(data.settings.parent_email || "");
        setTelegramChatId(data.settings.telegram_chat_id || "");
        setNotifyStart(data.settings.notify_on_start !== false);
        setNotifyDistraction(data.settings.notify_on_distraction !== false);
        setNotifyEnd(data.settings.notify_on_end !== false);
        setThreshold(Number(data.settings.distraction_threshold) || 2);
      }
    } finally {
      if (initial) setLoading(false);
    }
  }

  useEffect(() => {
    fetchLive(true);
    const id = window.setInterval(() => fetchLive(false), 12000);
    return () => window.clearInterval(id);
  }, [soundOn]);

  async function saveSettings(sendTest = false) {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/focus/events", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parent_email: parentEmail,
          telegram_chat_id: telegramChatId,
          notify_on_start: notifyStart,
          notify_on_distraction: notifyDistraction,
          notify_on_end: notifyEnd,
          distraction_threshold: threshold,
          send_test: sendTest
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save settings");

      if (sendTest && data.test_result) {
        const ch = data.test_result.sentChannels?.join(", ") || "live_feed";
        const errText =
          data.test_result.errors?.length > 0 ? ` (${data.test_result.errors.join("; ")})` : "";
        setStatusMsg(`Settings saved! Test alert sent via: ${ch}${errText}`);
        if (soundOn) playChime();
      } else {
        setStatusMsg("Parent notification settings saved.");
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  const liveStatus = deriveLiveStatus(events[0]);

  return (
    <section className="no-print glass-card rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-white via-emerald-50/30 to-indigo-50/40 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
            <Radio className="h-4 w-4 animate-pulse" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Live Parent Focus Monitor &amp; 3-Channel Alert Center
            </h2>
            <p className="text-[11px] text-slate-600">
              Auto-refreshes every 12s • Tracks session start, tab switches, inactivity &amp; study
              mode exit.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSoundOn((v) => !v)}
          className="btn-secondary py-1.5 text-xs"
        >
          {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          {soundOn ? "Alert Chime On" : "Alert Chime Muted"}
        </button>
      </div>

      {/* Prominent Live Studying Now / Distracted / Offline Status Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 ${liveStatus.box}`}
      >
        <div className="flex items-center gap-2.5">
          <span className={`h-3 w-3 shrink-0 rounded-full ${liveStatus.dot}`} />
          <div>
            <p className="text-xs font-extrabold">{liveStatus.title}</p>
            <p className="text-[11px] opacity-85">{liveStatus.subtitle}</p>
          </div>
        </div>
        <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-700 ring-1 ring-slate-200/70">
          {liveStatus.state === "studying"
            ? "LIVE • FOCUSED"
            : liveStatus.state === "distracted"
              ? "LIVE • CHECK IN"
              : "STANDBY"}
        </span>
      </div>

      {/* Today's Live Focus KPIs */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-white/90 p-3.5 ring-1 ring-slate-200/80">
          <p className="text-[10px] font-bold uppercase text-emerald-700">Study Sessions Today</p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">{today.sessions}</p>
        </div>
        <div className="rounded-2xl bg-white/90 p-3.5 ring-1 ring-slate-200/80">
          <p className="text-[10px] font-bold uppercase text-rose-700">Distractions / Idle Today</p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">{today.distractions}</p>
        </div>
        <div className="rounded-2xl bg-white/90 p-3.5 ring-1 ring-slate-200/80">
          <p className="text-[10px] font-bold uppercase text-brand-700">Focused Time Logged</p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">{today.focused_mins} mins</p>
        </div>
      </div>

      {/* 3-Channel Notification Settings */}
      <div className="rounded-2xl bg-white/90 p-4 ring-1 ring-slate-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
            <Bell className="h-3.5 w-3.5 text-brand-600" /> Configure All 3 Alert Channels
          </p>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
              1. Live Feed: Active
            </span>
            <span
              className={`rounded-full px-2 py-0.5 ${
                envStatus.telegram_bot_configured
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              2. Telegram Bot: {envStatus.telegram_bot_configured ? "Ready" : "Add TELEGRAM_BOT_TOKEN"}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 ${
                envStatus.email_configured
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              3. Email: {envStatus.email_configured ? "Ready" : "Add SMTP or RESEND_API_KEY"}
            </span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
              <Send className="h-3 w-3" /> Parent Telegram Chat ID
            </label>
            <input
              type="text"
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="e.g. 123456789"
              className="glass-input mt-1 text-xs"
            />
          </div>
          <div>
            <label className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
              <Mail className="h-3 w-3" /> Parent Alert Email
            </label>
            <input
              type="email"
              value={parentEmail}
              onChange={(e) => setParentEmail(e.target.value)}
              placeholder="parent@gmail.com"
              className="glass-input mt-1 text-xs"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-500">
              Alert After Tab Switches
            </label>
            <select
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="glass-input mt-1 text-xs font-semibold"
            >
              <option value={1}>Every 1st tab switch (Strict)</option>
              <option value={2}>After 2 tab switches (Balanced)</option>
              <option value={3}>After 3 tab switches (Relaxed)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
          <label className="inline-flex items-center gap-1.5 font-semibold">
            <input
              type="checkbox"
              checked={notifyStart}
              onChange={(e) => setNotifyStart(e.target.checked)}
              className="accent-brand-600"
            />
            Session Started
          </label>
          <label className="inline-flex items-center gap-1.5 font-semibold">
            <input
              type="checkbox"
              checked={notifyDistraction}
              onChange={(e) => setNotifyDistraction(e.target.checked)}
              className="accent-brand-600"
            />
            Tab-Switch / Idle Distraction
          </label>
          <label className="inline-flex items-center gap-1.5 font-semibold">
            <input
              type="checkbox"
              checked={notifyEnd}
              onChange={(e) => setNotifyEnd(e.target.checked)}
              className="accent-brand-600"
            />
            Left / Closed Study Mode
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => saveSettings(false)}
            className="btn-secondary py-1.5 text-xs"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Alert Preferences
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveSettings(true)}
            className="btn-primary py-1.5 text-xs"
          >
            <Play className="h-3.5 w-3.5" /> Save &amp; Send Test Alert
          </button>
        </div>

        {statusMsg && (
          <p className="rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800">
            {statusMsg}
          </p>
        )}
      </div>

      {/* Live Activity Timeline */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
          Live Study &amp; Distraction Timeline ({events.length})
        </h3>
        {loading ? (
          <p className="text-xs text-slate-500">Loading live activity feed...</p>
        ) : events.length === 0 ? (
          <div className="rounded-2xl bg-white/80 p-4 text-xs text-slate-600 ring-1 ring-slate-200/70">
            No study sessions logged yet today. As soon as the student opens AI Tutor, Ask AI, Model
            Papers, or Revision mode, live start/distraction/end events will stream here
            automatically.
          </div>
        ) : (
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {events.map((ev) => {
              const badge = eventBadge(ev.event_type);
              const channels: string[] = Array.isArray(ev.alert_sent_channels)
                ? ev.alert_sent_channels
                : [];
              return (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/90 px-3.5 py-2.5 text-xs ring-1 ring-slate-200/70"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <span className="font-bold text-slate-900">{ev.context_label}</span>
                    {ev.details && <span className="text-slate-600">— {ev.details}</span>}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500">
                    {channels.includes("telegram") && (
                      <span className="rounded bg-sky-50 px-1.5 py-0.5 font-bold text-sky-700">
                        Telegram
                      </span>
                    )}
                    {channels.includes("email") && (
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-bold text-indigo-700">
                        Email
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(ev.created_at).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
