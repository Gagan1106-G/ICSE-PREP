import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { saveStorageFile } from "@/lib/storage";
import type { DocType, DocumentRecord } from "@/types/database";

const VALID_DOC_TYPES: DocType[] = [
  "syllabus",
  "board_paper",
  "specimen_paper",
  "pupil_performance"
];

export async function GET() {
  try {
    await requireAdmin();
    const documents = await query<DocumentRecord>(
      `select * from public.documents order by created_at desc`
    );
    return NextResponse.json({ documents });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to list documents";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const formData = await request.formData();

    const file = formData.get("file");
    const subjectId = String(formData.get("subject_id") || "");
    const docType = String(formData.get("doc_type") || "") as DocType;
    const examYear = Number(formData.get("exam_year") || 2027);
    const title = String(formData.get("title") || "").trim();

    if (!(file instanceof File) || file.type !== "application/pdf") {
      return NextResponse.json({ error: "Please upload a valid PDF file." }, { status: 400 });
    }
    if (!subjectId || !VALID_DOC_TYPES.includes(docType)) {
      return NextResponse.json({ error: "Invalid subject or document type." }, { status: 400 });
    }
    if (Number.isNaN(examYear) || examYear < 2020 || examYear > 2030) {
      return NextResponse.json(
        { error: "Exam year must be between 2020 and 2030." },
        { status: 400 }
      );
    }

    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const relPath = `${subjectId}/${docType}/${examYear}/${Date.now()}_${safeFileName}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const storagePath = await saveStorageFile("official-pdfs", relPath, buffer);

    const doc = await queryOne<DocumentRecord>(
      `insert into public.documents
        (subject_id, doc_type, exam_year, title, storage_path, file_size_bytes, extraction_status, uploaded_by)
       values ($1, $2, $3, $4, $5, $6, 'uploaded', $7)
       returning *`,
      [
        subjectId,
        docType,
        examYear,
        title || file.name.replace(/\.pdf$/i, ""),
        storagePath,
        file.size,
        admin.id
      ]
    );

    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload failed";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
