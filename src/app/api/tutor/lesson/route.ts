import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { generateTeachingLessonPack, getGroundedTopicContext } from "@/lib/tutor";
import type { StudentTopicMastery, TutorLessonPack } from "@/types/database";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const topicId = String(body?.topic_id || "");
    const forceRefresh = Boolean(body?.force_refresh);

    if (!topicId) {
      return NextResponse.json({ error: "topic_id is required" }, { status: 400 });
    }

    const ctx = await getGroundedTopicContext(topicId);
    if (!ctx) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    if (!forceRefresh) {
      const existing = await queryOne<{ lesson_cache: TutorLessonPack | null }>(
        `select lesson_cache from public.tutor_sessions where user_id = $1 and topic_id = $2`,
        [profile.id, topicId]
      );
      if (existing?.lesson_cache && existing.lesson_cache.stage1_concept) {
        return NextResponse.json({
          content_origin: "ai_practice",
          cached: true,
          lesson: existing.lesson_cache
        });
      }
    }

    const mastery = await queryOne<StudentTopicMastery>(
      `select * from public.student_topic_mastery where user_id = $1 and topic_id = $2`,
      [profile.id, topicId]
    );
    const weakAreas = Array.isArray(mastery?.weak_areas) ? mastery.weak_areas : [];

    const lesson = await generateTeachingLessonPack(ctx, weakAreas);

    await queryOne(
      `insert into public.tutor_sessions (user_id, topic_id, stage, lesson_cache, updated_at)
       values ($1, $2, 1, $3::jsonb, now())
       on conflict (user_id, topic_id)
       do update set lesson_cache = excluded.lesson_cache, updated_at = now()
       returning id`,
      [profile.id, topicId, JSON.stringify(lesson)]
    );

    return NextResponse.json({
      content_origin: "ai_practice",
      cached: false,
      lesson
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate lesson";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
