import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { queryOne } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const modelPaperId = body?.model_paper_id ? String(body.model_paper_id) : "";

    if (!modelPaperId) {
      return NextResponse.json({ error: "model_paper_id is required" }, { status: 400 });
    }

    const mp = await queryOne<{
      id: string;
      subject_id: string;
      title: string;
      difficulty: string;
      content_origin: string;
      total_marks: number;
      duration_mins: number;
      sections_json: any;
    }>(
      `select id, subject_id, title, difficulty, content_origin, total_marks, duration_mins, sections_json
       from public.model_papers
       where id = $1`,
      [modelPaperId]
    );

    if (!mp) {
      return NextResponse.json({ error: "Model paper not found" }, { status: 404 });
    }

    const attempt = await queryOne<{ id: string }>(
      `insert into public.test_attempts (
         user_id, subject_id, model_paper_id, paper_title, difficulty, content_origin,
         total_marks, duration_mins, status, paper_snapshot_json
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, 'in_progress', $9::jsonb)
       returning id`,
      [
        profile.id,
        mp.subject_id,
        mp.id,
        mp.title,
        mp.difficulty,
        mp.content_origin,
        mp.total_marks,
        mp.duration_mins,
        JSON.stringify(mp.sections_json || [])
      ]
    );

    return NextResponse.json({ attempt_id: attempt?.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not start timed test";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
