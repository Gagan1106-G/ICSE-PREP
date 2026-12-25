import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { generateDiagnosticQuiz, getGroundedTopicContext } from "@/lib/tutor";
import type { StudentTopicMastery, TutorDiagnosticQuestion } from "@/types/database";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const topicId = String(body?.topic_id || "");
    const action = String(body?.action || "generate");

    if (!topicId) {
      return NextResponse.json({ error: "topic_id is required" }, { status: 400 });
    }

    const ctx = await getGroundedTopicContext(topicId);
    if (!ctx) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    if (action === "generate") {
      const questions = await generateDiagnosticQuiz(ctx);
      return NextResponse.json({
        content_origin: "ai_practice",
        questions
      });
    }

    if (action === "submit") {
      const questions: TutorDiagnosticQuestion[] = Array.isArray(body?.questions)
        ? body.questions
        : [];
      const selectedIndices: number[] = Array.isArray(body?.selected_indices)
        ? body.selected_indices
        : [];

      if (questions.length === 0) {
        return NextResponse.json({ error: "questions are required" }, { status: 400 });
      }

      let correctCount = 0;
      const weakAreas: string[] = [];
      const breakdown = questions.map((q, idx) => {
        const picked = selectedIndices[idx];
        const isCorrect = Number(picked) === Number(q.correct_index);
        if (isCorrect) correctCount += 1;
        else if (q.sub_concept) weakAreas.push(q.sub_concept);
        return {
          id: q.id,
          skill_tag: q.skill_tag,
          sub_concept: q.sub_concept,
          picked_index: picked ?? -1,
          correct_index: q.correct_index,
          is_correct: isCorrect,
          explanation: q.explanation
        };
      });

      const scorePercent = Math.round((correctCount / questions.length) * 100);
      const uniqueWeak = Array.from(new Set(weakAreas));

      const mastery = await queryOne<StudentTopicMastery>(
        `insert into public.student_topic_mastery
          (user_id, subject_id, chapter_id, topic_id, diagnostic_score, mastery_score,
           current_stage, weak_areas, completed_stages, last_practiced_at, updated_at)
         values ($1, $2, $3, $4, $5, $5, 1, $6::jsonb, '[0]'::jsonb, now(), now())
         on conflict (user_id, topic_id)
         do update set
           diagnostic_score = excluded.diagnostic_score,
           mastery_score = greatest(public.student_topic_mastery.mastery_score, excluded.mastery_score),
           current_stage = greatest(public.student_topic_mastery.current_stage, 1),
           weak_areas = excluded.weak_areas,
           last_practiced_at = now(),
           updated_at = now()
         returning *`,
        [
          profile.id,
          ctx.subject_id,
          ctx.chapter_id,
          ctx.topic_id,
          scorePercent,
          JSON.stringify(uniqueWeak)
        ]
      );

      // Clear stale lesson cache so Stage 1–4 tailors to these new diagnostic weak areas
      await queryOne(
        `insert into public.tutor_sessions (user_id, topic_id, stage, lesson_cache, updated_at)
         values ($1, $2, 1, null, now())
         on conflict (user_id, topic_id)
         do update set stage = 1, lesson_cache = null, updated_at = now()
         returning id`,
        [profile.id, ctx.topic_id]
      );

      return NextResponse.json({
        diagnostic_score: scorePercent,
        correct_count: correctCount,
        total_questions: questions.length,
        weak_areas: uniqueWeak,
        breakdown,
        mastery
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Diagnostic request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
