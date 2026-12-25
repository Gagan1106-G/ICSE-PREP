import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

const STAGE_DAYS = [1, 3, 7, 21];

export async function GET(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const subjectId = searchParams.get("subjectId");

    const rows = await query<any>(
      `select m.*, s.name as subject_name, s.slug as subject_slug
       from public.mistake_entries m
       join public.subjects s on s.id = m.subject_id
       where m.user_id = $1
         ${subjectId ? "and m.subject_id = $2" : ""}
       order by
         case when m.review_stage < 4 and m.next_review_at <= now() then 0 else 1 end asc,
         m.next_review_at asc,
         m.created_at desc`,
      subjectId ? [profile.id, subjectId] : [profile.id]
    );

    return NextResponse.json({ mistakes: rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load mistakes";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const subjectId = String(body?.subject_id || "").trim();
    const questionText = String(body?.question_text || "").trim();
    if (!subjectId || !questionText) {
      return NextResponse.json(
        { error: "subject_id and question_text are required." },
        { status: 400 }
      );
    }

    const row = await queryOne<any>(
      `insert into public.mistake_entries
         (user_id, subject_id, chapter_name, topic_name, question_number,
          question_text, student_answer, correct_answer, mistake_reason, marks_lost,
          review_stage, next_review_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, now() + interval '1 day')
       returning *`,
      [
        profile.id,
        subjectId,
        String(body?.chapter_name || "General").trim(),
        String(body?.topic_name || "").trim(),
        String(body?.question_number || "").trim(),
        questionText.slice(0, 1200),
        String(body?.student_answer || "").trim().slice(0, 800),
        String(body?.correct_answer || "").trim().slice(0, 1000),
        String(body?.mistake_reason || "Needs revision").trim().slice(0, 500),
        Math.max(0.5, Number(body?.marks_lost) || 1)
      ]
    );

    return NextResponse.json({ mistake: row });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not save mistake";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const id = String(body?.id || "").trim();
    const action = String(body?.action || "advance"); // "advance" | "reset"

    if (!id) {
      return NextResponse.json({ error: "Mistake id is required." }, { status: 400 });
    }

    const existing = await queryOne<{ id: string; review_stage: number }>(
      `select id, review_stage from public.mistake_entries where id = $1 and user_id = $2`,
      [id, profile.id]
    );
    if (!existing) {
      return NextResponse.json({ error: "Mistake entry not found." }, { status: 404 });
    }

    let nextStage = 0;
    let intervalDays = 1;

    if (action === "advance") {
      nextStage = Math.min(4, Number(existing.review_stage) + 1);
      intervalDays = nextStage < 4 ? STAGE_DAYS[nextStage] : 365;
    } else {
      nextStage = 0;
      intervalDays = STAGE_DAYS[0];
    }

    const updated = await queryOne<any>(
      `update public.mistake_entries
       set review_stage = $2,
           last_reviewed_at = now(),
           next_review_at = now() + ($3 || ' days')::interval
       where id = $1 and user_id = $4
       returning *`,
      [id, nextStage, String(intervalDays), profile.id]
    );

    return NextResponse.json({ mistake: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not update review stage";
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
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    await query(`delete from public.mistake_entries where id = $1 and user_id = $2`, [
      id,
      profile.id
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not delete mistake";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
