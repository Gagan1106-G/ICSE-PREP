import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export const maxDuration = 60;

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const attemptId = String(body?.attempt_id || "");
    const questionId = String(body?.question_id || "");
    const studentReason = String(body?.student_reason || "").trim();

    if (!attemptId || !questionId || !studentReason) {
      return NextResponse.json(
        { error: "attempt_id, question_id, and student_reason are required." },
        { status: 400 }
      );
    }

    const attempt = await queryOne<{
      id: string;
      total_marks: number;
      paper_snapshot_json: any[];
      answers_json: Record<string, string>;
      grading_json: any;
    }>(
      `select id, total_marks, paper_snapshot_json, answers_json, grading_json
       from public.test_attempts
       where id = $1 and user_id = $2`,
      [attemptId, profile.id]
    );

    if (!attempt) {
      return NextResponse.json({ error: "Test attempt not found" }, { status: 404 });
    }

    const sections = Array.isArray(attempt.paper_snapshot_json) ? attempt.paper_snapshot_json : [];
    let targetQ: any = null;
    for (const sec of sections) {
      const found = (sec.questions || []).find((q: any) => q.id === questionId);
      if (found) {
        targetQ = found;
        break;
      }
    }

    const gradedQuestions: any[] = Array.isArray(attempt.grading_json?.questions)
      ? [...attempt.grading_json.questions]
      : [];
    const gradedIdx = gradedQuestions.findIndex((g) => g.question_id === questionId);

    if (!targetQ || gradedIdx === -1) {
      return NextResponse.json({ error: "Question not found in graded attempt" }, { status: 404 });
    }

    const currentGrade = gradedQuestions[gradedIdx];
    const studentAnswer = String(attempt.answers_json?.[questionId] || "");
    const maxMarks = Number(currentGrade.max_marks) || Number(targetQ.marks) || 1;
    const oldMarks = Number(currentGrade.awarded_marks) || 0;

    let revisedMarks = oldMarks;
    let reviewNotes =
      "Mark dispute logged. Configure GEMINI_API_KEY for automated second-pass examiner re-evaluation.";

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const ai = new GoogleGenAI({ apiKey });
      const res = await ai.models.generateContent({
        model: MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `You are a Senior ICSE Class 10 Chief Examiner reviewing a student's mark dispute.
Re-evaluate fairly: if the student used an alternative valid method, equivalent phrasing, or partially correct steps that deserve more marks under ICSE standards, revise the marks upward (0.5 increments, max ${maxMarks}). If the original deduction was justified, keep the marks and explain clearly why.

Question (Q${targetQ.question_number}, Max ${maxMarks} marks):
${targetQ.question_text}

Expected Board Answer:
${targetQ.board_answer || ""}

Student's Submitted Answer:
${studentAnswer}

Original Marks Awarded: ${oldMarks} / ${maxMarks}
Original Feedback: ${currentGrade.feedback || ""}

Student's Dispute Reason:
${studentReason}`
              }
            ]
          }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              revised_marks: { type: Type.NUMBER },
              verdict: { type: Type.STRING },
              examiner_explanation: { type: Type.STRING }
            },
            required: ["revised_marks", "verdict", "examiner_explanation"]
          }
        }
      });

      const parsed = JSON.parse(res.text || "{}");
      const rawRev = Number(parsed.revised_marks);
      if (!Number.isNaN(rawRev)) {
        revisedMarks = Math.max(0, Math.min(maxMarks, Math.round(rawRev * 2) / 2));
      }
      reviewNotes = `[${parsed.verdict || "Re-evaluated"}] ${parsed.examiner_explanation || ""}`.trim();
    }

    const dispute = await queryOne(
      `insert into public.mark_disputes (
         attempt_id, user_id, question_id, question_number, question_text,
         student_answer, awarded_marks, max_marks, student_reason,
         status, ai_review_notes, revised_marks, resolved_at
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 're_evaluated', $10, $11, now())
       returning *`,
      [
        attempt.id,
        profile.id,
        questionId,
        String(targetQ.question_number || ""),
        String(targetQ.question_text || ""),
        studentAnswer,
        oldMarks,
        maxMarks,
        studentReason,
        reviewNotes,
        revisedMarks
      ]
    );

    // Update attempt score if revised marks changed
    gradedQuestions[gradedIdx] = {
      ...currentGrade,
      awarded_marks: revisedMarks,
      feedback: `${currentGrade.feedback} • Dispute review: ${reviewNotes}`
    };

    const totalMarksCap = Number(attempt.total_marks) || 80;
    const rawScore = gradedQuestions.reduce((sum, g) => sum + (Number(g.awarded_marks) || 0), 0);
    const newScore = Math.min(totalMarksCap, Math.round(rawScore * 10) / 10);
    const newPct = totalMarksCap > 0 ? Math.round((newScore / totalMarksCap) * 1000) / 10 : 0;

    await query(
      `update public.test_attempts
       set grading_json = $2::jsonb,
           score_obtained = $3,
           percentage = $4
       where id = $1`,
      [
        attempt.id,
        JSON.stringify({ ...attempt.grading_json, questions: gradedQuestions }),
        newScore,
        newPct
      ]
    );

    return NextResponse.json({
      dispute,
      revised_marks: revisedMarks,
      new_score: newScore,
      new_percentage: newPct
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not submit mark dispute";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
