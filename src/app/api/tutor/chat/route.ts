import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { answerTutorDoubt, getGroundedTopicContext } from "@/lib/tutor";
import type { TutorChatMessage } from "@/types/database";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const topicId = String(body?.topic_id || "");
    const message = String(body?.message || "").trim();

    if (!topicId || !message) {
      return NextResponse.json({ error: "topic_id and message are required" }, { status: 400 });
    }

    const ctx = await getGroundedTopicContext(topicId);
    if (!ctx) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    const session = await queryOne<{ messages: TutorChatMessage[] | null }>(
      `select messages from public.tutor_sessions where user_id = $1 and topic_id = $2`,
      [profile.id, topicId]
    );
    const history: TutorChatMessage[] = Array.isArray(session?.messages) ? session.messages : [];

    const replyText = await answerTutorDoubt({
      ctx,
      history,
      studentQuestion: message
    });

    const nowIso = new Date().toISOString();
    const updatedMessages: TutorChatMessage[] = [
      ...history,
      { role: "student", content: message, created_at: nowIso },
      { role: "tutor", content: replyText, created_at: nowIso }
    ].slice(-30);

    await queryOne(
      `insert into public.tutor_sessions (user_id, topic_id, messages, updated_at)
       values ($1, $2, $3::jsonb, now())
       on conflict (user_id, topic_id)
       do update set messages = excluded.messages, updated_at = now()
       returning id`,
      [profile.id, topicId, JSON.stringify(updatedMessages)]
    );

    return NextResponse.json({
      content_origin: "ai_practice",
      reply: replyText,
      messages: updatedMessages
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not answer doubt";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
