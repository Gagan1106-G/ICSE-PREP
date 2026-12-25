import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export const maxDuration = 60;

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

interface GradedQuestionResult {
  question_id: string;
  question_number: string;
  section: string;
  chapter_name: string | null;
  max_marks: number;
  awarded_marks: number;
  feedback: string;
  missing_points: string[];
  grading_origin: "deterministic_mcq" | "ai_practice_grading" | "unattempted";
}

function extractOptionLetter(val: string): string | null {
  const m = String(val || "")
    .trim()
    .match(/^\(?([a-d])\)?[\.\s:-]?/i);
  return m ? m[1].toLowerCase() : null;
}

export async function POST(
  request: Request,
  { params }: { params: { attemptId: string } }
) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const attempt = await queryOne<{
      id: string;
      user_id: string;
      subject_id: string;
      paper_title: string;
      total_marks: number;
      paper_snapshot_json: any[];
    }>(
      `select id, user_id, subject_id, paper_title, total_marks, paper_snapshot_json
       from public.test_attempts
       where id = $1 and user_id = $2`,
      [params.attemptId, profile.id]
    );

    if (!attempt) {
      return NextResponse.json({ error: "Test attempt not found" }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const answers: Record<string, string> =
      body?.answers && typeof body.answers === "object" ? body.answers : {};
    const timeTakenSecs = Math.max(0, Number(body?.time_taken_secs) || 0);

    const sections = Array.isArray(attempt.paper_snapshot_json)
      ? attempt.paper_snapshot_json
      : [];

    const allQuestions: any[] = [];
    for (const sec of sections) {
      for (const q of sec.questions || []) {
        allQuestions.push({ ...q, section: sec.section });
      }
    }

    const resultsMap = new Map<string, GradedQuestionResult>();
    const subjectiveQueue: {
      question_id: string;
      question_number: string;
      section: string;
      chapter_name: string | null;
      max_marks: number;
      question_text: string;
      board_answer: string;
      marking_steps: string;
      student_answer: string;
    }[] = [];

    for (const q of allQuestions) {
      const studentAns = String(answers[q.id] || "").trim();
      const maxMarks = Number(q.marks) || 1;

      if (!studentAns) {
        resultsMap.set(q.id, {
          question_id: q.id,
          question_number: String(q.question_number || ""),
          section: String(q.section || "Section A"),
          chapter_name: q.chapter_name || null,
          max_marks: maxMarks,
          awarded_marks: 0,
          feedback: "Not attempted.",
          missing_points: ["No answer submitted."],
          grading_origin: "unattempted"
        });
        continue;
      }

      // Deterministic MCQ grading if options exist and board_answer is present
      const isMcq = Array.isArray(q.options) && q.options.length > 0 && maxMarks <= 1;
      if (isMcq && q.board_answer) {
        const expectedLetter = extractOptionLetter(q.board_answer);
        const studentLetter = extractOptionLetter(studentAns);
        const normStudent = studentAns.toLowerCase().replace(/^\([a-d]\)\s*/i, "").trim();
        const normExpected = String(q.board_answer)
          .toLowerCase()
          .replace(/^\([a-d]\)\s*/i, "")
          .trim();

        const isCorrect =
          (expectedLetter && studentLetter && expectedLetter === studentLetter) ||
          normStudent === normExpected ||
          (normStudent.length > 1 && normExpected.includes(normStudent));

        resultsMap.set(q.id, {
          question_id: q.id,
          question_number: String(q.question_number || ""),
          section: String(q.section || "Section A"),
          chapter_name: q.chapter_name || null,
          max_marks: maxMarks,
          awarded_marks: isCorrect ? maxMarks : 0,
          feedback: isCorrect
            ? "Correct option selected."
            : `Incorrect. Expected answer: ${q.board_answer}`,
          missing_points: isCorrect ? [] : [`Review concept: ${q.topic_name || q.chapter_name || "MCQ"}`],
          grading_origin: "deterministic_mcq"
        });
        continue;
      }

      const stepsStr = Array.isArray(q.marking_scheme_steps)
        ? q.marking_scheme_steps
            .map((s: any) => `Step ${s.step} (${s.marks}m): ${s.expected_point}`)
            .join(" | ")
        : "";

      subjectiveQueue.push({
        question_id: q.id,
        question_number: String(q.question_number || ""),
        section: String(q.section || "Section A"),
        chapter_name: q.chapter_name || null,
        max_marks: maxMarks,
        question_text: String(q.question_text || ""),
        board_answer: String(q.board_answer || ""),
        marking_steps: stepsStr,
        student_answer: studentAns
      });
    }

    // Batch-grade subjective answers using Gemini ICSE board examiner rubric
    const apiKey = process.env.GEMINI_API_KEY;
    if (subjectiveQueue.length > 0 && apiKey) {
      const ai = new GoogleGenAI({ apiKey });
      // Grade in chunks of 12 to keep JSON fast and reliable
      for (let i = 0; i < subjectiveQueue.length; i += 12) {
        const batch = subjectiveQueue.slice(i, i + 12);
        const promptItems = batch
          .map(
            (item) =>
              `ID: ${item.question_id} | Q${item.question_number} | Max Marks: ${item.max_marks}
Question: ${item.question_text}
Expected Board Answer: ${item.board_answer}
Marking Steps: ${item.marking_steps || "Award step-wise marks strictly matching ICSE standards."}
Student Answer: ${item.student_answer}`
          )
          .join("\n\n---\n\n");

        const res = await ai.models.generateContent({
          model: MODEL,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `You are a fair, strict ICSE Class 10 Board Examiner grading student answers step-by-step.
Award partial marks (in 0.5 increments, between 0 and max_marks) when the student shows correct formulas, method, Java syntax/logic, or key keywords. Deduct marks for missing units, wrong formulas, or incomplete reasoning.

Grade each item below:
${promptItems}`
                }
              ]
            }
          ],
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                grades: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question_id: { type: Type.STRING },
                      awarded_marks: { type: Type.NUMBER },
                      feedback: { type: Type.STRING },
                      missing_points: { type: Type.ARRAY, items: { type: Type.STRING } }
                    },
                    required: ["question_id", "awarded_marks", "feedback", "missing_points"]
                  }
                }
              },
              required: ["grades"]
            }
          }
        });

        const parsed = JSON.parse(res.text || '{"grades":[]}');
        const gradeList = Array.isArray(parsed.grades) ? parsed.grades : [];

        for (const item of batch) {
          const found = gradeList.find((g: any) => g.question_id === item.question_id);
          const rawMarks = found ? Number(found.awarded_marks) : 0;
          const clamped = Math.max(0, Math.min(item.max_marks, Math.round(rawMarks * 2) / 2));
          resultsMap.set(item.question_id, {
            question_id: item.question_id,
            question_number: item.question_number,
            section: item.section,
            chapter_name: item.chapter_name,
            max_marks: item.max_marks,
            awarded_marks: clamped,
            feedback: found?.feedback || "Graded against ICSE board marking scheme.",
            missing_points: Array.isArray(found?.missing_points) ? found.missing_points : [],
            grading_origin: "ai_practice_grading"
          });
        }
      }
    } else if (subjectiveQueue.length > 0) {
      for (const item of subjectiveQueue) {
        resultsMap.set(item.question_id, {
          question_id: item.question_id,
          question_number: item.question_number,
          section: item.section,
          chapter_name: item.chapter_name,
          max_marks: item.max_marks,
          awarded_marks: 0,
          feedback: "GEMINI_API_KEY not configured for automated subjective grading.",
          missing_points: [],
          grading_origin: "ai_practice_grading"
        });
      }
    }

    const gradedList = allQuestions
      .map((q) => resultsMap.get(q.id))
      .filter((x): x is GradedQuestionResult => Boolean(x));

    const totalMarksCap = Number(attempt.total_marks) || 80;
    const rawScore = gradedList.reduce((sum, g) => sum + g.awarded_marks, 0);
    const scoreObtained = Math.min(totalMarksCap, Math.round(rawScore * 10) / 10);
    const percentage =
      totalMarksCap > 0 ? Math.round((scoreObtained / totalMarksCap) * 1000) / 10 : 0;

    // Chapter-wise breakdown for report card
    const chapterAgg = new Map<
      string,
      { chapter_name: string; obtained: number; attempted_max: number; total_questions: number }
    >();
    for (const g of gradedList) {
      if (g.grading_origin === "unattempted") continue;
      const ch = g.chapter_name || "General";
      const cur = chapterAgg.get(ch) ?? {
        chapter_name: ch,
        obtained: 0,
        attempted_max: 0,
        total_questions: 0
      };
      cur.obtained = Math.round((cur.obtained + g.awarded_marks) * 10) / 10;
      cur.attempted_max = Math.round((cur.attempted_max + g.max_marks) * 10) / 10;
      cur.total_questions += 1;
      chapterAgg.set(ch, cur);
    }

    const gradingPayload = {
      grading_label: "AI practice grading",
      questions: gradedList,
      chapter_summary: Array.from(chapterAgg.values()).sort(
        (a, b) => a.obtained / Math.max(1, a.attempted_max) - b.obtained / Math.max(1, b.attempted_max)
      )
    };

    await query(
      `update public.test_attempts
       set status = 'graded',
           time_taken_secs = $2,
           answers_json = $3::jsonb,
           grading_json = $4::jsonb,
           score_obtained = $5,
           percentage = $6,
           submitted_at = now()
       where id = $1`,
      [
        attempt.id,
        timeTakenSecs,
        JSON.stringify(answers),
        JSON.stringify(gradingPayload),
        scoreObtained,
        percentage
      ]
    );

    // Auto-log missed or partial-mark attempted questions into Phase 5 Mistake Notebook (1/3/7/21d)
    try {
      const qLookup = new Map<string, any>(allQuestions.map((q) => [q.id, q]));
      for (const g of gradedList) {
        if (g.grading_origin === "unattempted") continue;
        if (g.awarded_marks >= g.max_marks) continue;
        const orig = qLookup.get(g.question_id);
        if (!orig) continue;
        const marksLost = Math.round((g.max_marks - g.awarded_marks) * 10) / 10;
        const reason =
          g.missing_points && g.missing_points.length > 0
            ? g.missing_points.join("; ")
            : g.feedback || "Review concept and marking steps";
        await query(
          `insert into public.mistake_entries
             (user_id, subject_id, attempt_id, chapter_name, topic_name, question_number,
              question_text, student_answer, correct_answer, mistake_reason, marks_lost,
              review_stage, next_review_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 0, now() + interval '1 day')`,
          [
            profile.id,
            attempt.subject_id,
            attempt.id,
            g.chapter_name || "General",
            orig.topic_name || "",
            g.question_number || "",
            String(orig.question_text || "").slice(0, 1200),
            String(answers[g.question_id] || "").slice(0, 800),
            String(orig.board_answer || "").slice(0, 1000),
            reason.slice(0, 500),
            marksLost
          ]
        );
      }
    } catch {
      // Non-blocking: mistake table might not be migrated yet
    }

    return NextResponse.json({
      attempt_id: attempt.id,
      score_obtained: scoreObtained,
      total_marks: totalMarksCap,
      percentage,
      grading: gradingPayload
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not grade test attempt";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
