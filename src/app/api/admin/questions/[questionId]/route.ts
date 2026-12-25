import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import type { QuestionRecord } from "@/types/database";

const JSON_FIELDS = new Set(["options", "marking_scheme_steps"]);
const ALLOWED_FIELDS = [
  "section",
  "question_number",
  "page_number",
  "question_text",
  "chapter_id",
  "topic_id",
  "marks",
  "question_type",
  "is_competency_based",
  "has_diagram",
  "options",
  "correct_answer",
  "marking_scheme_steps",
  "solution_origin",
  "examiner_comments",
  "review_status"
] as const;

export async function PATCH(
  request: Request,
  { params }: { params: { questionId: string } }
) {
  try {
    const admin = await requireAdmin();
    const body = await request.json();

    const sets: string[] = ["updated_at = now()", "reviewed_by = $1", "reviewed_at = now()"];
    const values: unknown[] = [admin.id];
    let idx = 2;

    for (const field of ALLOWED_FIELDS) {
      if (field in body) {
        if (JSON_FIELDS.has(field)) {
          sets.push(`${field} = $${idx}::jsonb`);
          values.push(JSON.stringify(body[field] ?? []));
        } else {
          sets.push(`${field} = $${idx}`);
          values.push(body[field]);
        }
        idx++;
      }
    }

    values.push(params.questionId);
    const updated = await queryOne<QuestionRecord>(
      `update public.questions set ${sets.join(", ")} where id = $${idx} returning *`,
      values
    );

    if (!updated) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 });
    }
    return NextResponse.json({ question: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update question";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: { questionId: string } }
) {
  try {
    await requireAdmin();
    await query(`delete from public.questions where id = $1`, [params.questionId]);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete question";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
