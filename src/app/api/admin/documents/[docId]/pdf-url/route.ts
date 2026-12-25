import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { getStorageApiUrl } from "@/lib/storage";

export async function GET(
  _request: Request,
  { params }: { params: { docId: string } }
) {
  try {
    await requireAdmin();
    const doc = await queryOne<{ storage_path: string }>(
      `select storage_path from public.documents where id = $1`,
      [params.docId]
    );

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    return NextResponse.json({ url: getStorageApiUrl("official-pdfs", doc.storage_path) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load PDF URL";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
