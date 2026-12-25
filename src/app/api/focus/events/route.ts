import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { dispatchParentAlerts } from "@/lib/parent-alerts";

const VALID_EVENTS = new Set([
  "session_start",
  "tab_switch",
  "idle_warning",
  "returned_focus",
  "session_end"
]);

export async function GET() {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [events, settings, todayStats] = await Promise.all([
      query<any>(
        `select * from public.study_focus_events
         where user_id = $1
         order by created_at desc
         limit 30`,
        [profile.id]
      ).catch(() => []),
      queryOne<any>(
        `select * from public.parent_alert_settings where user_id = $1`,
        [profile.id]
      ).catch(() => null),
      queryOne<{
        sessions_today: string;
        distractions_today: string;
        focused_mins_today: string;
      }>(
        `select
           count(*) filter (where event_type = 'session_start')::text as sessions_today,
           count(*) filter (where event_type in ('tab_switch', 'idle_warning'))::text as distractions_today,
           coalesce(sum(focused_minutes) filter (where event_type = 'session_end'), 0)::text as focused_mins_today
         from public.study_focus_events
         where user_id = $1 and created_at >= current_date`,
        [profile.id]
      ).catch(() => ({
        sessions_today: "0",
        distractions_today: "0",
        focused_mins_today: "0"
      }))
    ]);

    return NextResponse.json({
      events,
      settings: settings || {
        parent_email: process.env.PARENT_ALERT_EMAIL || "",
        telegram_chat_id: process.env.PARENT_TELEGRAM_CHAT_ID || "",
        notify_on_start: true,
        notify_on_distraction: true,
        notify_on_end: true,
        distraction_threshold: 2,
        companion_avatar: "robot",
        companion_voice_enabled: true
      },
      env_status: {
        telegram_bot_configured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
        email_configured: Boolean(
          process.env.RESEND_API_KEY || (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
        )
      },
      today: {
        sessions: Number(todayStats?.sessions_today) || 0,
        distractions: Number(todayStats?.distractions_today) || 0,
        focused_mins: Number(todayStats?.focused_mins_today) || 0
      }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load focus events";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Handle both standard JSON and navigator.sendBeacon text/plain blobs
    const rawText = await request.text();
    let body: any = {};
    try {
      body = rawText ? JSON.parse(rawText) : {};
    } catch {
      body = {};
    }

    const eventType = String(body?.event_type || "").trim();
    if (!VALID_EVENTS.has(eventType)) {
      return NextResponse.json({ error: "Invalid event_type" }, { status: 400 });
    }

    const sessionId = String(body?.session_id || "").slice(0, 80);
    const pagePath = String(body?.page_path || "/").slice(0, 200);
    const contextLabel = String(body?.context_label || "Study Mode").slice(0, 140);
    const awaySeconds = Math.max(0, Math.round(Number(body?.away_seconds) || 0));
    const tabSwitchCount = Math.max(0, Math.round(Number(body?.tab_switch_count) || 0));
    const focusedMinutes = Math.max(0, Math.round(Number(body?.focused_minutes) || 0));
    const details = String(body?.details || "").slice(0, 300);

    const settings = await queryOne<any>(
      `select * from public.parent_alert_settings where user_id = $1`,
      [profile.id]
    ).catch(() => null);

    const notifyStart = settings ? Boolean(settings.notify_on_start) : true;
    const notifyDistraction = settings ? Boolean(settings.notify_on_distraction) : true;
    const notifyEnd = settings ? Boolean(settings.notify_on_end) : true;
    const threshold = Number(settings?.distraction_threshold) || 2;

    const shouldPushExternal =
      (eventType === "session_start" && notifyStart) ||
      (eventType === "session_end" && notifyEnd) ||
      (eventType === "idle_warning" && notifyDistraction) ||
      (eventType === "tab_switch" && notifyDistraction && tabSwitchCount >= threshold);

    let sentChannels: string[] = ["live_feed"];
    if (shouldPushExternal) {
      const dispatch = await dispatchParentAlerts({
        studentName: profile.full_name || "ICSE Student",
        eventType: eventType as any,
        contextLabel,
        pagePath,
        awaySeconds,
        tabSwitchCount,
        focusedMinutes,
        details,
        parentEmail: settings?.parent_email || "",
        telegramChatId: settings?.telegram_chat_id || ""
      });
      sentChannels = dispatch.sentChannels;
    }

    const saved = await queryOne<any>(
      `insert into public.study_focus_events
         (user_id, session_id, event_type, page_path, context_label,
          away_seconds, tab_switch_count, focused_minutes, details, alert_sent_channels)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       returning *`,
      [
        profile.id,
        sessionId,
        eventType,
        pagePath,
        contextLabel,
        awaySeconds,
        tabSwitchCount,
        focusedMinutes,
        details,
        JSON.stringify(sentChannels)
      ]
    );

    return NextResponse.json({ event: saved, sent_channels: sentChannels });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not record focus event";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const parentEmail = String(body?.parent_email || "").trim().slice(0, 160);
    const telegramChatId = String(body?.telegram_chat_id || "").trim().slice(0, 80);
    const notifyOnStart = body?.notify_on_start !== false;
    const notifyOnDistraction = body?.notify_on_distraction !== false;
    const notifyOnEnd = body?.notify_on_end !== false;
    const distractionThreshold = Math.max(1, Math.min(10, Number(body?.distraction_threshold) || 2));
    const companionAvatar = body?.companion_avatar === "doll" ? "doll" : "robot";
    const companionVoiceEnabled = body?.companion_voice_enabled !== false;

    const saved = await queryOne<any>(
      `insert into public.parent_alert_settings
         (user_id, parent_email, telegram_chat_id, notify_on_start, notify_on_distraction,
          notify_on_end, distraction_threshold, companion_avatar, companion_voice_enabled, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
       on conflict (user_id)
       do update set
         parent_email = excluded.parent_email,
         telegram_chat_id = excluded.telegram_chat_id,
         notify_on_start = excluded.notify_on_start,
         notify_on_distraction = excluded.notify_on_distraction,
         notify_on_end = excluded.notify_on_end,
         distraction_threshold = excluded.distraction_threshold,
         companion_avatar = excluded.companion_avatar,
         companion_voice_enabled = excluded.companion_voice_enabled,
         updated_at = now()
       returning *`,
      [
        profile.id,
        parentEmail,
        telegramChatId,
        notifyOnStart,
        notifyOnDistraction,
        notifyOnEnd,
        distractionThreshold,
        companionAvatar,
        companionVoiceEnabled
      ]
    );

    let testResult: { sentChannels: string[]; errors: string[] } | null = null;
    if (body?.send_test) {
      testResult = await dispatchParentAlerts({
        studentName: profile.full_name || "ICSE Student",
        eventType: "test",
        contextLabel: "Parent Alert Test",
        pagePath: "/extras/parent",
        parentEmail,
        telegramChatId
      });
    }

    return NextResponse.json({ settings: saved, test_result: testResult });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not save alert settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
