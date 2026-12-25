import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { getGroundedTopicContext } from "@/lib/tutor";
import type { StudentTopicMastery } from "@/types/database";

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const topicId = String(body?.topic_id || "");
    if (!topicId) {
      return NextResponse.json({ error: "topic_id is required" }, { status: 400 });
    }

    const ctx = await getGroundedTopicContext(topicId);
    if (!ctx) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    const existing = await queryOne<StudentTopicMastery>(
      `select * from public.student_topic_mastery where user_id = $1 and topic_id = $2`,
      [profile.id, topicId]
    );

    const completedSet = new Set<number>(
      Array.isArray(existing?.completed_stages) ? existing.completed_stages : []
    );

    // Case A: Simple stage advance (e.g. completing Stage 1 or Stage 2)
    if (typeof body?.stage_completed === "number") {
      const st = Math.min(4, Math.max(0, body.stage_completed));
      completedSet.add(st);
      const nextStage = Math.min(4, Math.max(Number(existing?.current_stage ?? 0), st + 1));
      const bump = Math.min(100, Math.max(Number(existing?.mastery_score ?? 0), st * 15));

      const mastery = await queryOne<StudentTopicMastery>(
        `insert into public.student_topic_mastery
          (user_id, subject_id, chapter_id, topic_id, mastery_score, current_stage,
           completed_stages, last_practiced_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7::jsonb, now(), now())
         on conflict (user_id, topic_id)
         do update set
           mastery_score = greatest(public.student_topic_mastery.mastery_score, excluded.mastery_score),
           current_stage = greatest(public.student_topic_mastery.current_stage, excluded.current_stage),
           completed_stages = excluded.completed_stages,
           last_practiced_at = now(),
           updated_at = now()
         returning *`,
        [
          profile.id,
          ctx.subject_id,
          ctx.chapter_id,
          ctx.topic_id,
          bump,
          nextStage,
          JSON.stringify(Array.from(completedSet).sort())
        ]
      );

      return NextResponse.json({ mastery });
    }

    // Case B: Stage 4 Mastery Checkpoint submission
    const checkpointQuestions: Array<{
      id: number;
      correct_index: number;
      explanation: string;
    }> = Array.isArray(body?.checkpoint_questions) ? body.checkpoint_questions : [];
    const selectedIndices: number[] = Array.isArray(body?.selected_indices)
      ? body.selected_indices
      : [];

    if (checkpointQuestions.length === 0) {
      return NextResponse.json({ error: "checkpoint_questions required" }, { status: 400 });
    }

    let correctCount = 0;
    const results = checkpointQuestions.map((q, idx) => {
      const picked = selectedIndices[idx];
      const ok = Number(picked) === Number(q.correct_index);
      if (ok) correctCount += 1;
      return {
        id: q.id,
        picked_index: picked ?? -1,
        correct_index: q.correct_index,
        is_correct: ok,
        explanation: q.explanation
      };
    });

    const checkpointPct = Math.round((correctCount / checkpointQuestions.length) * 100);
    const diagScore = Number(existing?.diagnostic_score ?? checkpointPct);
    const prevMastery = Number(existing?.mastery_score ?? diagScore);
    const newMastery = Math.min(
      100,
      Math.round(Math.max(prevMastery, diagScore * 0.25 + checkpointPct * 0.75))
    );

    completedSet.add(1);
    completedSet.add(2);
    completedSet.add(3);
    completedSet.add(4);

    const mastery = await queryOne<StudentTopicMastery>(
      `insert into public.student_topic_mastery
        (user_id, subject_id, chapter_id, topic_id, mastery_score, current_stage,
         completed_stages, last_practiced_at, updated_at)
       values ($1, $2, $3, $4, $5, 4, $6::jsonb, now(), now())
       on conflict (user_id, topic_id)
       do update set
         mastery_score = excluded.mastery_score,
         current_stage = 4,
         completed_stages = excluded.completed_stages,
         last_practiced_at = now(),
         updated_at = now()
       returning *`,
      [
        profile.id,
        ctx.subject_id,
        ctx.chapter_id,
        ctx.topic_id,
        newMastery,
        JSON.stringify(Array.from(completedSet).sort())
      ]
    );

    return NextResponse.json({
      checkpoint_score: checkpointPct,
      correct_count: correctCount,
      total_questions: checkpointQuestions.length,
      results,
      mastery
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save checkpoint";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
