import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { evaluateGuidedPracticeAttempt, getGroundedTopicContext } from "@/lib/tutor";
import type { StudentTopicMastery } from "@/types/database";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const topicId = String(body?.topic_id || "");
    const prompt = String(body?.prompt || "");
    const marks = Math.max(1, Number(body?.marks) || 3);
    const expectedKeyPoints: string[] = Array.isArray(body?.expected_key_points)
      ? body.expected_key_points
      : [];
    const studentAnswer = String(body?.student_answer || "").trim();

    if (!topicId || !prompt || !studentAnswer) {
      return NextResponse.json(
        { error: "Please write your answer attempt before submitting." },
        { status: 400 }
      );
    }

    const ctx = await getGroundedTopicContext(topicId);
    if (!ctx) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    const evaluation = await evaluateGuidedPracticeAttempt({
      ctx,
      prompt,
      marks,
      expectedKeyPoints,
      studentAnswer
    });

    const attemptPct = Math.round((evaluation.score_awarded / evaluation.max_marks) * 100);

    const existing = await queryOne<StudentTopicMastery>(
      `select * from public.student_topic_mastery where user_id = $1 and topic_id = $2`,
      [profile.id, topicId]
    );

    const prevMastery = Number(existing?.mastery_score ?? 0);
    const updatedMastery = Math.min(100, Math.round(prevMastery * 0.5 + attemptPct * 0.5));
    const completedSet = new Set<number>(
      Array.isArray(existing?.completed_stages) ? existing.completed_stages : [0]
    );
    completedSet.add(1);
    completedSet.add(2);
    completedSet.add(3);

    const mastery = await queryOne<StudentTopicMastery>(
      `insert into public.student_topic_mastery
        (user_id, subject_id, chapter_id, topic_id, mastery_score, current_stage,
         completed_stages, last_practiced_at, updated_at)
       values ($1, $2, $3, $4, $5, 4, $6::jsonb, now(), now())
       on conflict (user_id, topic_id)
       do update set
         mastery_score = greatest(public.student_topic_mastery.mastery_score, excluded.mastery_score),
         current_stage = greatest(public.student_topic_mastery.current_stage, 4),
         completed_stages = excluded.completed_stages,
         last_practiced_at = now(),
         updated_at = now()
       returning *`,
      [
        profile.id,
        ctx.subject_id,
        ctx.chapter_id,
        ctx.topic_id,
        updatedMastery,
        JSON.stringify(Array.from(completedSet).sort())
      ]
    );

    return NextResponse.json({
      content_origin: "ai_practice",
      evaluation,
      mastery
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to evaluate attempt";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
