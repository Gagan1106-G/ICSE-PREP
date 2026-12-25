export interface AlertDispatchPayload {
  studentName: string;
  eventType: "session_start" | "tab_switch" | "idle_warning" | "returned_focus" | "session_end" | "test";
  contextLabel: string;
  pagePath: string;
  awaySeconds?: number;
  tabSwitchCount?: number;
  focusedMinutes?: number;
  details?: string;
  parentEmail?: string;
  telegramChatId?: string;
}

function buildAlertCopy(p: AlertDispatchPayload): { subject: string; text: string } {
  const timeStr = new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit"
  });

  switch (p.eventType) {
    case "session_start":
      return {
        subject: `[ICSE Prep] ${p.studentName} started studying — ${p.contextLabel}`,
        text: `📚 ${p.studentName} started a study session at ${timeStr}.\nModule: ${p.contextLabel}\nPage: ${p.pagePath}`
      };
    case "tab_switch":
      return {
        subject: `[ICSE Prep Alert] Distraction detected — ${p.studentName}`,
        text: `⚠️ Tab-Switch / Distraction Alert (${timeStr})\nStudent: ${p.studentName}\nModule: ${p.contextLabel}\nSwitched away ${p.tabSwitchCount || 1} time(s) this session${
          p.awaySeconds ? ` (away ~${p.awaySeconds}s)` : ""
        }.\n${p.details || ""}`.trim()
      };
    case "idle_warning":
      return {
        subject: `[ICSE Prep Alert] Student inactive — ${p.studentName}`,
        text: `⏸️ Inactivity Notice (${timeStr})\nStudent: ${p.studentName} has been idle during ${p.contextLabel}.\n${p.details || ""}`.trim()
      };
    case "session_end":
      return {
        subject: `[ICSE Prep Summary] ${p.studentName} ended study mode`,
        text: `✅ Study Session Ended (${timeStr})\nStudent: ${p.studentName}\nModule: ${p.contextLabel}\nFocused time: ~${p.focusedMinutes || 0} min\nTab switches: ${p.tabSwitchCount || 0}`
      };
    case "test":
      return {
        subject: `[ICSE Prep] Test Parent Notification Connected!`,
        text: `🎉 Live Parent Notifications are connected for ${p.studentName} (${timeStr}). You will now receive Start, Distraction, and Session-End alerts automatically.`
      };
    default:
      return {
        subject: `[ICSE Prep] Study update for ${p.studentName}`,
        text: `ℹ️ ${p.studentName} returned to focus on ${p.contextLabel} (${timeStr}).`
      };
  }
}

export async function dispatchParentAlerts(payload: AlertDispatchPayload): Promise<{
  sentChannels: string[];
  errors: string[];
}> {
  const sentChannels: string[] = ["live_feed"];
  const errors: string[] = [];
  const { subject, text } = buildAlertCopy(payload);

  // 1. Free Instant Telegram Bot Notification (uses native fetch — zero extra packages)
  const tgToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const tgChatId = (payload.telegramChatId || process.env.PARENT_TELEGRAM_CHAT_ID || "").trim();
  if (tgToken && tgChatId) {
    try {
      const tgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: tgChatId,
          text
        })
      });
      if (tgRes.ok) {
        sentChannels.push("telegram");
      } else {
        const errBody = await tgRes.text().catch(() => "");
        errors.push(`Telegram error: ${errBody.slice(0, 120)}`);
      }
    } catch (e) {
      errors.push(`Telegram network error: ${e instanceof Error ? e.message : "unknown"}`);
    }
  }

  // 2. Email Notification (supports Resend API via fetch OR SMTP via nodemailer)
  const toEmail = (payload.parentEmail || process.env.PARENT_ALERT_EMAIL || "").trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();

  if (toEmail && resendKey) {
    try {
      const fromAddr = process.env.ALERT_FROM_EMAIL?.trim() || "ICSE Prep <onboarding@resend.dev>";
      const rRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [toEmail],
          subject,
          text
        })
      });
      if (rRes.ok) {
        sentChannels.push("email");
      } else {
        const errBody = await rRes.text().catch(() => "");
        errors.push(`Resend email error: ${errBody.slice(0, 120)}`);
      }
    } catch (e) {
      errors.push(`Email network error: ${e instanceof Error ? e.message : "unknown"}`);
    }
  } else if (toEmail && smtpHost && smtpUser && smtpPass) {
    try {
      const nodemailer = await import("nodemailer");
      const transporter = nodemailer.default.createTransport({
        host: smtpHost,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: { user: smtpUser, pass: smtpPass }
      });
      await transporter.sendMail({
        from: process.env.ALERT_FROM_EMAIL?.trim() || smtpUser,
        to: toEmail,
        subject,
        text
      });
      sentChannels.push("email");
    } catch (e) {
      errors.push(`SMTP error: ${e instanceof Error ? e.message : "unknown"}`);
    }
  }

  return { sentChannels, errors };
}
