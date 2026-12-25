import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const { action, subject_id, syllabus_doc_id } = await request.json();

    if (action === "publish_all") {
      await query(
        `update public.chapters set review_status = 'published' where subject_id = $1`,
        [subject_id]
      );
      await query(
        `update public.topics t
         set review_status = 'published'
         from public.chapters c
         where t.chapter_id = c.id and c.subject_id = $1`,
        [subject_id]
      );
      if (syllabus_doc_id) {
        await query(
          `update public.documents
           set extraction_status = 'published', published_at = now(), updated_at = now()
           where id = $1`,
          [syllabus_doc_id]
        );
      }
      return NextResponse.json({ published: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Syllabus update failed";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
