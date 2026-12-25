import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { computePatternAnalytics } from "@/lib/analytics";
import { queryOne } from "@/lib/db";

export const maxDuration = 60;

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY is not configured." }, { status: 500 });
    }

    const body = await request.json().catch(() => ({}));
    const subjectId = body?.subject_id ? String(body.subject_id) : null;

    const subject = subjectId
      ? await queryOne<{ id: string; name: string }>(
          `select id, name from public.subjects where id = $1`,
          [subjectId]
        )
      : null;

    const analytics = await computePatternAnalytics(subjectId);
    if (analytics.total_questions === 0) {
      return NextResponse.json(
        { error: "Upload and publish at least one official CISCE paper first." },
        { status: 400 }
      );
    }

    const topTopicsSummary = analytics.topics
      .slice(0, 8)
      .map(
        (t) =>
          `- ${t.chapter_name} → ${t.topic_name} (${t.total_marks} marks across ${t.years_appeared.length} yr(s))`
      )
      .join("\n");

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `You are an ICSE Class 10 ${subject?.name || "Board Exam"} academic designer creating 3 high-yield practice questions (explicitly labeled "AI practice — pattern-based", NEVER claiming to be leaked or official past questions).
Base these 3 questions strictly on the high-weightage chapters & recurring topics observed in the student's uploaded CISCE papers:
${topTopicsSummary}

Observed Competency-Based Weightage: ${analytics.overall_competency_pct}%
Observed Top Question Types: ${analytics.upcoming_insights.dominant_question_types.join(", ")}

Requirements:
- Generate EXACTLY 3 board-standard questions worth 3 or 4 marks each (at least 2 competency-based / application or numerical).
- For each question, include: chapter_name, topic_name, marks (3 or 4), question_type, is_competency_based, why_high_yield (1 concise sentence referencing the observed pattern), question_text, board_answer (complete ICSE board-standard answer), and marking_scheme_steps whose marks sum EXACTLY to marks.`
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  chapter_name: { type: Type.STRING },
                  topic_name: { type: Type.STRING },
                  marks: { type: Type.NUMBER },
                  question_type: { type: Type.STRING },
                  is_competency_based: { type: Type.BOOLEAN },
                  why_high_yield: { type: Type.STRING },
                  question_text: { type: Type.STRING },
                  board_answer: { type: Type.STRING },
                  marking_scheme_steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        step: { type: Type.INTEGER },
                        marks: { type: Type.NUMBER },
                        expected_point: { type: Type.STRING },
                        examiner_tip: { type: Type.STRING }
                      },
                      required: ["step", "marks", "expected_point"]
                    }
                  }
                },
                required: [
                  "chapter_name",
                  "topic_name",
                  "marks",
                  "question_type",
                  "is_competency_based",
                  "why_high_yield",
                  "question_text",
                  "board_answer",
                  "marking_scheme_steps"
                ]
              }
            }
          },
          required: ["questions"]
        }
      }
    });

    const parsed = JSON.parse(response.text || '{"questions":[]}');
    return NextResponse.json({
      content_origin: "ai_practice",
      questions: (parsed.questions ?? []).slice(0, 3)
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not generate practice questions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
