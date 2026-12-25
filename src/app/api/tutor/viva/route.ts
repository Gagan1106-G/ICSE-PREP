import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { formatMathText } from "@/lib/utils";

export const maxDuration = 45;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const topicId = String(body?.topic_id || "").trim();
    const studentUtterance = String(body?.student_utterance || "").trim();
    const action = String(body?.action || "respond"); // "start" | "respond"
    const recentHistory: { role: string; text: string }[] = Array.isArray(body?.history)
      ? body.history.slice(-6)
      : [];

    if (!topicId) {
      return NextResponse.json({ error: "topic_id is required" }, { status: 400 });
    }

    const topicInfo = await queryOne<{
      topic_name: string;
      chapter_name: string;
      subject_name: string;
      subject_slug: string;
    }>(
      `select t.name as topic_name, c.name as chapter_name,
              s.name as subject_name, s.slug as subject_slug
       from public.topics t
       join public.chapters c on c.id = t.chapter_id
       join public.subjects s on s.id = c.subject_id
       where t.id = $1`,
      [topicId]
    );

    if (!topicInfo) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY is not configured" }, { status: 500 });
    }

    const langRule =
      topicInfo.subject_slug === "kannada"
        ? "Speak in warm, clear Kannada (ಕನ್ನಡ) suitable for an ICSE Class 10 student."
        : "Speak in warm, clear, conversational Indian English suitable for an ICSE Class 10 student. Avoid markdown symbols like ** or ## because your reply will be read aloud by speech synthesis.";

    const historyText = recentHistory
      .map((h) => `${h.role === "student" ? "Student" : "Tutor"}: ${h.text}`)
      .join("\n");

    const prompt =
      action === "start"
        ? `You are a friendly ICSE Class 10 Voice Tutor starting a 2-way interactive Voice Viva check-in on:
Subject: ${topicInfo.subject_name} | Chapter: ${topicInfo.chapter_name} | Topic: ${topicInfo.topic_name}.
${langRule}
1. Give a crisp 2-sentence spoken intro explaining what this topic is about in plain everyday words.
2. Ask ONE short, friendly verbal check question to verify if the student is following and concentrating.
Set comprehension_status to "partial" and focus_note to "Voice Viva started — awaiting student's first spoken answer."`
        : `You are a friendly ICSE Class 10 Voice Tutor conducting a 2-way interactive Voice Viva on:
Subject: ${topicInfo.subject_name} | Chapter: ${topicInfo.chapter_name} | Topic: ${topicInfo.topic_name}.
${langRule}

Recent voice conversation:
${historyText || "(first turn)"}

Student just spoke: "${studentUtterance}"

Evaluate honestly whether the student actually understood the concept and is concentrating:
- If they explained it accurately or answered right → comprehension_status = "understood"
- If they got part of it right or asked a good clarifying question → comprehension_status = "partial"
- If they are confused, off-topic, or struggling → comprehension_status = "needs_help"

Keep tutor_reply concise (3–4 natural spoken sentences, zero markdown/bullets so text-to-speech sounds smooth):
1. React warmly to what they just said (correct any misconception gently).
2. Explain the missing point simply if needed.
3. End with ONE quick follow-up verbal check question to keep them actively engaged.`;

    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tutor_reply: { type: Type.STRING },
            comprehension_status: { type: Type.STRING },
            focus_note: { type: Type.STRING }
          },
          required: ["tutor_reply", "comprehension_status", "focus_note"]
        }
      }
    });

    const parsed = JSON.parse(res.text || "{}");
    const rawStatus = String(parsed.comprehension_status || "partial");
    const status =
      rawStatus === "understood" || rawStatus === "needs_help" ? rawStatus : "partial";
    const tutorReply = formatMathText(
      String(parsed.tutor_reply || "Great effort! Can you tell me one key point from this topic?")
    );
    const focusNote = String(parsed.focus_note || "Active voice check-in");

    if (action !== "start" && studentUtterance) {
      await query(
        `insert into public.voice_viva_logs
           (user_id, topic_id, student_utterance, tutor_reply, comprehension_status, focus_note)
         values ($1, $2, $3, $4, $5, $6)`,
        [profile.id, topicId, studentUtterance.slice(0, 1000), tutorReply.slice(0, 1500), status, focusNote.slice(0, 300)]
      ).catch(() => {});
    }

    return NextResponse.json({
      tutor_reply: tutorReply,
      comprehension_status: status,
      focus_note: focusNote
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Voice Viva failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
