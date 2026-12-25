import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import {
  assembleOfficialImportantPaper,
  generateAiPatternPaper
} from "@/lib/blueprint";
import type { DifficultyLevel } from "@/lib/utils";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const subjectId = body?.subject_id ? String(body.subject_id) : "";
    const mode =
      body?.mode === "ai_pattern_paper" ? "ai_pattern_paper" : "official_compiled";
    const difficulty: DifficultyLevel =
      body?.difficulty === "easy" || body?.difficulty === "hard" ? body.difficulty : "medium";

    if (!subjectId) {
      return NextResponse.json(
        { error: "Please select a specific ICSE subject first to match its exact paper pattern." },
        { status: 400 }
      );
    }

    if (mode === "official_compiled") {
      const paper = await assembleOfficialImportantPaper(subjectId, difficulty);
      if (!paper) {
        return NextResponse.json(
          {
            error: "Upload and publish at least one official CISCE paper for this subject first."
          },
          { status: 400 }
        );
      }
      return NextResponse.json({ paper });
    }

    const paper = await generateAiPatternPaper(subjectId, difficulty);
    return NextResponse.json({ paper });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not generate important question paper";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
