import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { deleteStorageDir, deleteStorageFile } from "@/lib/storage";

export async function DELETE(
  _request: Request,
  { params }: { params: { docId: string } }
) {
  try {
    await requireAdmin();
    const { docId } = params;

    const doc = await queryOne<{
      id: string;
      title: string;
      storage_path: string;
    }>(
      `select id, title, storage_path from public.documents where id = $1`,
      [docId]
    );

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    // Gather any stored diagram paths before cascading delete
    const questionRows = await query<{ diagram_paths: string[] | null }>(
      `select diagram_paths from public.questions where document_id = $1`,
      [docId]
    );

    // Delete from PostgreSQL (cascades to questions & document_chunks)
    await query(`delete from public.documents where id = $1`, [docId]);

    // Clean up PDF and cropped diagrams from local ./storage/
    await deleteStorageFile("official-pdfs", doc.storage_path);
    for (const row of questionRows) {
      for (const relPath of row.diagram_paths || []) {
        await deleteStorageFile("question-diagrams", relPath);
      }
    }
    await deleteStorageDir("question-diagrams", `questions/${docId}`);

    return NextResponse.json({
      deleted: true,
      id: doc.id,
      title: doc.title
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete document";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
