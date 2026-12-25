import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { readStorageFile, type StorageBucket } from "@/lib/storage";

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp"
};

export async function GET(
  _request: Request,
  { params }: { params: { bucket: string; path: string[] } }
) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const bucket = params.bucket as StorageBucket;
    if (bucket !== "official-pdfs" && bucket !== "question-diagrams") {
      return NextResponse.json({ error: "Invalid bucket" }, { status: 400 });
    }
    if (bucket === "official-pdfs" && profile.role !== "admin") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const relPath = params.path.join("/");
    const buffer = await readStorageFile(bucket, relPath);
    const ext = relPath.split(".").pop()?.toLowerCase() || "";
    const contentType = CONTENT_TYPES[ext] || "application/octet-stream";

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600"
      }
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
