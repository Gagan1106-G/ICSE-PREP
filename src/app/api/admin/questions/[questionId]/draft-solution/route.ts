import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { draftAiPracticeSolution } from "@/lib/gemini";
import type { QuestionRecord } from "@/types/database";

export async function POST(
  _request: Request,
  { params }: { params: { questionId: string } }
) {
  try {
    await requireAdmin();
    const question = await queryOne<QuestionRecord>(
      `select * from public.questions where id = $1`,
      [params.questionId]
    );
    if (!question) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 });
    }

    let syllabusContext = "";
    if (question.topic_id) {
      const topic = await queryOne<{
        name: string;
        subtopics: string[];
        learning_outcomes: string | null;
      }>(`select name, subtopics, learning_outcomes from public.topics where id = $1`, [
        question.topic_id
      ]);
      if (topic) {
        syllabusContext = `Topic: ${topic.name}. Subtopics: ${(topic.subtopics || []).join(", ")}. ${topic.learning_outcomes || ""}`;
      }
    }

    const draft = await draftAiPracticeSolution(question, syllabusContext);
    const updated = await queryOne<QuestionRecord>(
      `update public.questions
       set correct_answer = $1,
           marking_scheme_steps = $2::jsonb,
           solution_origin = 'ai_unverified',
           updated_at = now()
       where id = $3
       returning *`,
      [draft.correct_answer, JSON.stringify(draft.marking_scheme_steps), params.questionId]
    );

    return NextResponse.json({ question: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to draft AI practice solution";
    return NextResponse.json(
      { error: message },
      { status: message === "FORBIDDEN_ADMIN_ONLY" ? 403 : 500 }
    );
  }
}
