import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { saveStorageFile } from "@/lib/storage";
import type { QuestionRecord } from "@/types/database";

export async function POST(
  request: Request,
  { params }: { params: { questionId: string } }
) {
  try {
    await requireAdmin();
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File) || !file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Please upload an image file (PNG/JPG/WebP)." },
        { status: 400 }
      );
    }

    const q = await queryOne<{ diagram_paths: string[] }>(
      `select diagram_paths from public.questions where id = $1`,
      [params.questionId]
    );
    if (!q) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 });
    }

    const ext = file.name.split(".").pop() || "png";
    const relPath = `questions/${params.questionId}/${Date.now()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const storagePath = await saveStorageFile("question-diagrams", relPath, buffer);

    const nextPaths = [...(q.diagram_paths || []), storagePath];
    const updated = await queryOne<QuestionRecord>(
      `update public.questions
       set diagram_paths = $1, has_diagram = true, updated_at = now()
       where id = $2
       returning *`,
      [nextPaths, params.questionId]
    );

    return NextResponse.json({ question: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Diagram upload failed";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
