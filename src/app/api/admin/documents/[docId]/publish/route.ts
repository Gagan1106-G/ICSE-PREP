import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(
  request: Request,
  { params }: { params: { docId: string } }
) {
  try {
    const admin = await requireAdmin();
    const { docId } = params;
    const body = await request.json().catch(() => ({}));
    const verifyAllSolutions = Boolean(body?.verify_all_solutions);

    const questions = await query<{ id: string }>(
      `select id from public.questions
       where document_id = $1 and review_status <> 'rejected'`,
      [docId]
    );

    if (questions.length === 0) {
      return NextResponse.json(
        { error: "No extracted questions found. Click Extract PDF first." },
        { status: 400 }
      );
    }

    if (verifyAllSolutions) {
      await query(
        `update public.questions
         set review_status = 'published',
             solution_origin = case when solution_origin = 'ai_unverified' then 'admin_verified' else solution_origin end,
             reviewed_by = $1,
             reviewed_at = now(),
             updated_at = now()
         where document_id = $2 and review_status <> 'rejected'`,
        [admin.id, docId]
      );
    } else {
      await query(
        `update public.questions
         set review_status = 'published',
             reviewed_by = $1,
             reviewed_at = now(),
             updated_at = now()
         where document_id = $2 and review_status <> 'rejected'`,
        [admin.id, docId]
      );
    }

    // Ensure any chapters & topics linked to these published questions are also published
    await query(
      `update public.chapters
       set review_status = 'published'
       where id in (select distinct chapter_id from public.questions where document_id = $1 and chapter_id is not null)`,
      [docId]
    );
    await query(
      `update public.topics
       set review_status = 'published'
       where id in (select distinct topic_id from public.questions where document_id = $1 and topic_id is not null)`,
      [docId]
    );

    await query(
      `update public.documents
       set extraction_status = 'published', published_at = now(), updated_at = now()
       where id = $1`,
      [docId]
    );

    return NextResponse.json({
      published: true,
      question_count: questions.length,
      verified_solutions: verifyAllSolutions
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to publish document";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
