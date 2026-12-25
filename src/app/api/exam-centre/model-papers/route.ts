import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import {
  assembleOfficialImportantPaper,
  generateAiPatternPaper
} from "@/lib/blueprint";
import { query, queryOne } from "@/lib/db";
import type { DifficultyLevel } from "@/lib/utils";

export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const subjectId = searchParams.get("subject_id");

    const rows = await query(
      subjectId
        ? `select mp.id, mp.subject_id, s.name as subject_name, s.slug as subject_slug,
                  mp.title, mp.subtitle, mp.difficulty, mp.paper_mode, mp.content_origin,
                  mp.total_marks, mp.duration_mins, mp.total_papers_analyzed,
                  mp.reference_blueprint_title, mp.overall_competency_pct,
                  mp.sections_json, mp.created_at
           from public.model_papers mp
           join public.subjects s on s.id = mp.subject_id
           where mp.subject_id = $1
           order by mp.created_at desc
           limit 30`
        : `select mp.id, mp.subject_id, s.name as subject_name, s.slug as subject_slug,
                  mp.title, mp.subtitle, mp.difficulty, mp.paper_mode, mp.content_origin,
                  mp.total_marks, mp.duration_mins, mp.total_papers_analyzed,
                  mp.reference_blueprint_title, mp.overall_competency_pct,
                  mp.sections_json, mp.created_at
           from public.model_papers mp
           join public.subjects s on s.id = mp.subject_id
           order by mp.created_at desc
           limit 30`,
      subjectId ? [subjectId] : []
    );

    return NextResponse.json({ model_papers: rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load model papers";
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
    const subjectId = body?.subject_id ? String(body.subject_id) : "";
    const mode =
      body?.mode === "official_compiled" ? "official_compiled" : "ai_pattern_paper";
    const difficulty: DifficultyLevel =
      body?.difficulty === "easy" || body?.difficulty === "hard" ? body.difficulty : "medium";

    if (!subjectId) {
      return NextResponse.json(
        { error: "Please select a specific ICSE subject to generate a model paper." },
        { status: 400 }
      );
    }

    const paper =
      mode === "official_compiled"
        ? await assembleOfficialImportantPaper(subjectId, difficulty)
        : await generateAiPatternPaper(subjectId, difficulty);

    if (!paper) {
      return NextResponse.json(
        { error: "Upload and publish at least one official CISCE paper for this subject first." },
        { status: 400 }
      );
    }

    const inserted = await queryOne<{ id: string; created_at: string }>(
      `insert into public.model_papers (
         subject_id, created_by, title, subtitle, difficulty, paper_mode, content_origin,
         total_marks, duration_mins, total_papers_analyzed, reference_blueprint_title,
         overall_competency_pct, sections_json
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
       returning id, created_at`,
      [
        paper.subject_id,
        profile.id,
        paper.title,
        paper.subtitle,
        paper.difficulty,
        paper.mode,
        paper.content_origin,
        paper.total_marks,
        paper.duration_mins,
        paper.total_papers_analyzed,
        paper.reference_blueprint_title,
        paper.overall_competency_pct,
        JSON.stringify(paper.sections)
      ]
    );

    return NextResponse.json({
      model_paper: {
        ...paper,
        id: inserted?.id,
        created_at: inserted?.created_at
      }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not generate model paper";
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
      return NextResponse.json({ error: "Missing model paper id" }, { status: 400 });
    }

    await query(`delete from public.model_papers where id = $1`, [id]);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete model paper";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
