import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { formatMathText } from "@/lib/utils";

export const maxDuration = 60;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
]);

function getModeDirective(mode: string): string {
  switch (mode) {
    case "quick_revision":
      return "Format as a crisp, bulleted 60-second revision cheat-sheet with key formulas, definitions, and 1 quick self-check question at the end.";
    case "step_by_step":
      return "Solve step-by-step exactly like a full-marks CISCE board answer (Given → Formula/Law → Substitution/Steps → Final Answer with SI Unit).";
    case "board_keywords":
      return "Focus on the exact CISCE examiner keywords, definitions, and common mistakes to avoid so the student gets 100% marks.";
    default:
      return "Explain clearly from basics with an intuitive real-life analogy, key ICSE definitions/formulas, and 1 short example.";
  }
}

export async function GET(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const threadId = searchParams.get("threadId");

    const threads = await query<any>(
      `select t.*, s.name as subject_name, s.slug as subject_slug
       from public.ai_chat_threads t
       left join public.subjects s on s.id = t.subject_id
       where t.user_id = $1
       order by t.updated_at desc
       limit 30`,
      [profile.id]
    ).catch(() => []);

    let messages: any[] = [];
    if (threadId) {
      const owns = threads.some((t) => t.id === threadId);
      if (owns) {
        messages = await query<any>(
          `select * from public.ai_chat_messages
           where thread_id = $1
           order by created_at asc`,
          [threadId]
        ).catch(() => []);
      }
    }

    return NextResponse.json({ threads, messages });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load chat history";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY is not configured." }, { status: 500 });
    }

    const contentType = request.headers.get("content-type") || "";
    let threadId = "";
    let subjectId = "";
    let mode = "explain";
    let userMessage = "";
    let attachmentFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const fd = await request.formData();
      threadId = String(fd.get("thread_id") || "").trim();
      subjectId = String(fd.get("subject_id") || "").trim();
      mode = String(fd.get("mode") || "explain").trim();
      userMessage = String(fd.get("message") || "").trim();
      attachmentFile = (fd.get("file") as File | null) || null;
    } else {
      const body = await request.json().catch(() => ({}));
      threadId = String(body?.thread_id || "").trim();
      subjectId = String(body?.subject_id || "").trim();
      mode = String(body?.mode || "explain").trim();
      userMessage = String(body?.message || "").trim();
    }

    if (!userMessage && !attachmentFile) {
      return NextResponse.json(
        { error: "Please enter a question or attach an image." },
        { status: 400 }
      );
    }

    if (!["explain", "quick_revision", "step_by_step", "board_keywords"].includes(mode)) {
      mode = "explain";
    }

    const subject = subjectId
      ? await queryOne<{ id: string; name: string; slug: string }>(
          `select id, name, slug from public.subjects where id = $1`,
          [subjectId]
        )
      : null;

    // Create thread if needed
    let activeThread: any = null;
    if (threadId) {
      activeThread = await queryOne<any>(
        `select * from public.ai_chat_threads where id = $1 and user_id = $2`,
        [threadId, profile.id]
      );
    }

    if (!activeThread) {
      const titleSeed = (userMessage || attachmentFile?.name || "ICSE Doubt").slice(0, 56);
      activeThread = await queryOne<any>(
        `insert into public.ai_chat_threads (user_id, subject_id, title, mode)
         values ($1, $2, $3, $4)
         returning *`,
        [profile.id, subject?.id || null, titleSeed, mode]
      );
    } else {
      await query(
        `update public.ai_chat_threads set mode = $2, subject_id = coalesce($3, subject_id), updated_at = now() where id = $1`,
        [activeThread.id, mode, subject?.id || null]
      );
    }

    const savedUserMsg = await queryOne<any>(
      `insert into public.ai_chat_messages (thread_id, role, content, attachment_name)
       values ($1, 'user', $2, $3)
       returning *`,
      [
        activeThread.id,
        userMessage || `Explain the attached question (${attachmentFile?.name || "image"})`,
        attachmentFile?.name || ""
      ]
    );

    // Fetch last 8 messages for smooth multi-turn context
    const history = await query<{ role: string; content: string }>(
      `select role, content from public.ai_chat_messages
       where thread_id = $1
       order by created_at desc
       limit 9`,
      [activeThread.id]
    );
    const orderedHistory = history.reverse();

    const langDirective =
      subject?.slug === "kannada"
        ? "Respond in clear, authentic Kannada script (ಕನ್ನಡ) with helpful English terms in brackets if needed."
        : "Use clean plain Unicode symbols (°, ×, √, μ, Ω, ², →, ⇌) instead of raw LaTeX \\frac{}{}.";

    const systemPrompt = `You are a dedicated, warm, crystal-clear ICSE Class 10 AI Study Tutor inside the student's exam prep app (so they never need to switch tabs to external sites).
Subject focus: ${subject ? subject.name : "All ICSE Class 10 Subjects"}
Mode instruction: ${getModeDirective(mode)}
${langDirective}
Keep explanations strictly aligned to the CISCE ICSE Class 10 syllabus. Be structured, concise, and immediately useful for scoring 95%+ in board exams.`;

    const parts: any[] = [];
    if (attachmentFile) {
      const mimeType = attachmentFile.type || "image/jpeg";
      if (!ALLOWED_MIMES.has(mimeType)) {
        return NextResponse.json(
          { error: "Unsupported attachment. Please upload JPG, PNG, WebP, or PDF." },
          { status: 400 }
        );
      }
      const bytes = await attachmentFile.arrayBuffer();
      if (bytes.byteLength > 8 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Attachment too large (max 8 MB)." },
          { status: 400 }
        );
      }
      parts.push({
        inlineData: {
          mimeType,
          data: Buffer.from(bytes).toString("base64")
        }
      });
    }

    const transcript = orderedHistory
      .slice(0, -1)
      .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content.slice(0, 600)}`)
      .join("\n");

    parts.push({
      text: `${systemPrompt}

${transcript ? `Recent conversation:\n${transcript}\n\n` : ""}Student question: ${
        userMessage || "Please read and solve/explain this attached question step-by-step for ICSE Class 10."
      }`
    });

    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: [{ role: "user", parts }]
    });

    const replyText = formatMathText(
      String(res.text || "Could you rephrase that slightly? I'm ready to help!").trim()
    );

    const savedAiMsg = await queryOne<any>(
      `insert into public.ai_chat_messages (thread_id, role, content)
       values ($1, 'assistant', $2)
       returning *`,
      [activeThread.id, replyText]
    );

    await query(`update public.ai_chat_threads set updated_at = now() where id = $1`, [
      activeThread.id
    ]);

    return NextResponse.json({
      thread: {
        ...activeThread,
        subject_name: subject?.name || null,
        subject_slug: subject?.slug || null
      },
      user_message: savedUserMsg,
      assistant_message: savedAiMsg
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not get AI response";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const threadId = searchParams.get("threadId");
    if (!threadId) {
      return NextResponse.json({ error: "threadId is required" }, { status: 400 });
    }

    await query(`delete from public.ai_chat_threads where id = $1 and user_id = $2`, [
      threadId,
      profile.id
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not delete chat";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
