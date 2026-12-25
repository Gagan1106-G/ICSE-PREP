import { GoogleGenAI, Type } from "@google/genai";
import { query, queryOne } from "@/lib/db";
import type {
  TutorChatMessage,
  TutorDiagnosticQuestion,
  TutorLessonPack
} from "@/types/database";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({ apiKey });
}

export interface GroundedTopicContext {
  subject_id: string;
  subject_name: string;
  chapter_id: string;
  chapter_number: number;
  chapter_name: string;
  topic_id: string;
  topic_name: string;
  subtopics: string[];
  learning_outcomes: string | null;
  official_chunks: string[];
  sample_official_questions: Array<{
    exam_year: number;
    marks: number;
    question_text: string;
    examiner_comments: string | null;
  }>;
}

/**
 * Loads official syllabus chunks and real stored CISCE questions for a topic
 * so the AI Tutor stays strictly grounded in the uploaded library.
 */
export async function getGroundedTopicContext(
  topicId: string
): Promise<GroundedTopicContext | null> {
  const row = await queryOne<{
    subject_id: string;
    subject_name: string;
    chapter_id: string;
    chapter_number: number;
    chapter_name: string;
    topic_id: string;
    topic_name: string;
    subtopics: string[] | null;
    learning_outcomes: string | null;
  }>(
    `select s.id as subject_id, s.name as subject_name,
            c.id as chapter_id, c.chapter_number, c.name as chapter_name,
            t.id as topic_id, t.name as topic_name, t.subtopics, t.learning_outcomes
     from public.topics t
     join public.chapters c on c.id = t.chapter_id
     join public.subjects s on s.id = c.subject_id
     where t.id = $1`,
    [topicId]
  );

  if (!row) return null;

  const [chunks, questions] = await Promise.all([
    query<{ content: string }>(
      `select content from public.document_chunks
       where topic_id = $1 or chapter_id = $2
       order by case when topic_id = $1 then 0 else 1 end, created_at desc
       limit 6`,
      [row.topic_id, row.chapter_id]
    ),
    query<{
      exam_year: number;
      marks: number;
      question_text: string;
      examiner_comments: string | null;
    }>(
      `select exam_year, marks, question_text, examiner_comments
       from public.questions
       where (topic_id = $1 or chapter_id = $2) and review_status = 'published'
       order by case when topic_id = $1 then 0 else 1 end, exam_year desc
       limit 5`,
      [row.topic_id, row.chapter_id]
    )
  ]);

  return {
    subject_id: row.subject_id,
    subject_name: row.subject_name,
    chapter_id: row.chapter_id,
    chapter_number: row.chapter_number,
    chapter_name: row.chapter_name,
    topic_id: row.topic_id,
    topic_name: row.topic_name,
    subtopics: Array.isArray(row.subtopics) ? row.subtopics : [],
    learning_outcomes: row.learning_outcomes,
    official_chunks: chunks.map((c) => c.content),
    sample_official_questions: questions
  };
}

function buildContextBlock(ctx: GroundedTopicContext): string {
  const chunksText =
    ctx.official_chunks.length > 0
      ? ctx.official_chunks.map((c, i) => `[Official Chunk ${i + 1}] ${c}`).join("\n")
      : "No syllabus PDF chunks uploaded yet — stay strictly within standard CISCE ICSE Class 10 scope for this topic.";

  const qsText =
    ctx.sample_official_questions.length > 0
      ? ctx.sample_official_questions
          .map(
            (q, i) =>
              `[Stored Past Q${i + 1} (${q.exam_year}, ${q.marks}m)] ${q.question_text}${
                q.examiner_comments ? ` | Examiner note: ${q.examiner_comments}` : ""
              }`
          )
          .join("\n")
      : "No published past questions linked yet.";

  return `Subject: ICSE Class 10 ${ctx.subject_name}
Chapter ${ctx.chapter_number}: ${ctx.chapter_name}
Topic: ${ctx.topic_name}
Subtopics: ${ctx.subtopics.length ? ctx.subtopics.join(", ") : "Standard topic scope"}
Learning Outcomes: ${ctx.learning_outcomes || "Standard ICSE Class 10 outcomes"}

Stored Official Context:
${chunksText}

Stored Official Past Questions:
${qsText}`;
}

/**
 * Stage 0: Generates a 4-question 0–100% diagnostic quiz (AI practice).
 */
export async function generateDiagnosticQuiz(
  ctx: GroundedTopicContext
): Promise<TutorDiagnosticQuestion[]> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `You are an encouraging, crystal-clear ICSE Class 10 ${ctx.subject_name} AI Tutor designing a quick 4-question diagnostic check (labeled "AI practice").
Generate EXACTLY 4 multiple-choice questions to gauge a 15-year-old student's current mastery (0–100%) of this topic:
- Q1: skill_tag = "recall" (definition, law, or SI unit)
- Q2: skill_tag = "conceptual" (why/how phenomenon works)
- Q3: skill_tag = "application" (ICSE competency/real-world scenario)
- Q4: skill_tag = "numerical" (short calculation or formula reasoning with SI units)
Each question must have 4 options, 1 unambiguous correct_index (0..3), a concise sub_concept label, and a clear 1-2 sentence explanation.
Never claim these are real past CISCE questions.

${buildContextBlock(ctx)}`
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
                id: { type: Type.INTEGER },
                skill_tag: { type: Type.STRING },
                sub_concept: { type: Type.STRING },
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correct_index: { type: Type.INTEGER },
                explanation: { type: Type.STRING }
              },
              required: [
                "id",
                "skill_tag",
                "sub_concept",
                "question",
                "options",
                "correct_index",
                "explanation"
              ]
            }
          }
        },
        required: ["questions"]
      }
    }
  });

  const parsed = JSON.parse(response.text || '{"questions":[]}');
  return (parsed.questions ?? []).slice(0, 4);
}

/**
 * Generates the complete 4-Stage Teaching Loop tailored to the student's diagnostic weak areas.
 */
export async function generateTeachingLessonPack(
  ctx: GroundedTopicContext,
  weakAreas: string[]
): Promise<TutorLessonPack> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `You are an expert ICSE Class 10 ${ctx.subject_name} AI Tutor creating a 4-stage interactive lesson (labeled "AI practice") for a 15-year-old student.
Student's diagnostic weak areas to focus on: ${weakAreas.length ? weakAreas.join(", ") : "General board-exam mastery"}.

Build all 4 stages strictly aligned to ICSE Class 10 board-exam standards:
- stage1_concept: Crisp concept overview, a relatable real-life analogy, 3-4 exact ICSE key definitions, exact formulas with SI units, and a brief syllabus scope note.
- stage2_worked_example: One 3-mark or 4-mark ICSE board-style worked example (numerical or structured) with step-wise marking breakdown whose marks sum EXACTLY to marks (Given -> Formula -> Substitution -> Final Answer with SI unit), plus 2-3 common ICSE board pitfalls.
- stage3_guided_practice: One 3-mark interactive practice question for the student to solve themselves, with a gentle hint, 3 expected scoring points, and a board-standard model answer.
- stage4_checkpoint: Exactly 2 exit-check MCQs (4 options each, correct_index 0..3, concise explanation) to measure mastery growth.

${buildContextBlock(ctx)}`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          stage1_concept: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              intuition_analogy: { type: Type.STRING },
              key_definitions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    term: { type: Type.STRING },
                    definition: { type: Type.STRING }
                  },
                  required: ["term", "definition"]
                }
              },
              formulas_and_units: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    formula: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                    si_unit: { type: Type.STRING }
                  },
                  required: ["formula", "meaning", "si_unit"]
                }
              },
              syllabus_scope_note: { type: Type.STRING }
            },
            required: [
              "title",
              "summary",
              "intuition_analogy",
              "key_definitions",
              "formulas_and_units",
              "syllabus_scope_note"
            ]
          },
          stage2_worked_example: {
            type: Type.OBJECT,
            properties: {
              question_text: { type: Type.STRING },
              marks: { type: Type.NUMBER },
              steps: {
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
              },
              final_answer: { type: Type.STRING },
              common_pitfalls: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: ["question_text", "marks", "steps", "final_answer", "common_pitfalls"]
          },
          stage3_guided_practice: {
            type: Type.OBJECT,
            properties: {
              prompt: { type: Type.STRING },
              marks: { type: Type.NUMBER },
              hint: { type: Type.STRING },
              expected_key_points: { type: Type.ARRAY, items: { type: Type.STRING } },
              model_answer: { type: Type.STRING }
            },
            required: ["prompt", "marks", "hint", "expected_key_points", "model_answer"]
          },
          stage4_checkpoint: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.INTEGER },
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correct_index: { type: Type.INTEGER },
                explanation: { type: Type.STRING }
              },
              required: ["id", "question", "options", "correct_index", "explanation"]
            }
          }
        },
        required: [
          "stage1_concept",
          "stage2_worked_example",
          "stage3_guided_practice",
          "stage4_checkpoint"
        ]
      }
    }
  });

  return JSON.parse(response.text || "{}");
}

/**
 * Stage 3: Evaluates a student's written answer using ICSE step-wise marking rules.
 */
export async function evaluateGuidedPracticeAttempt(params: {
  ctx: GroundedTopicContext;
  prompt: string;
  marks: number;
  expectedKeyPoints: string[];
  studentAnswer: string;
}): Promise<{
  score_awarded: number;
  max_marks: number;
  strengths: string[];
  missing_points: string[];
  feedback: string;
  improved_board_answer: string;
}> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `You are grading a Class 10 ICSE ${params.ctx.subject_name} student's practice attempt (AI practice).
Be encouraging, fair, and strict about ICSE board-exam keywords, formulas, and SI units.
Award marks in 0.5-mark increments from 0 up to ${params.marks}.

Question (${params.marks} marks):
${params.prompt}

Expected Board Scoring Points:
${params.expectedKeyPoints.map((p, i) => `${i + 1}. ${p}`).join("\n")}

Student's Answer:
${params.studentAnswer}`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          score_awarded: { type: Type.NUMBER },
          max_marks: { type: Type.NUMBER },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          missing_points: { type: Type.ARRAY, items: { type: Type.STRING } },
          feedback: { type: Type.STRING },
          improved_board_answer: { type: Type.STRING }
        },
        required: [
          "score_awarded",
          "max_marks",
          "strengths",
          "missing_points",
          "feedback",
          "improved_board_answer"
        ]
      }
    }
  });

  const parsed = JSON.parse(response.text || "{}");
  return {
    score_awarded: Math.min(params.marks, Math.max(0, Number(parsed.score_awarded) || 0)),
    max_marks: params.marks,
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    missing_points: Array.isArray(parsed.missing_points) ? parsed.missing_points : [],
    feedback: parsed.feedback || "Good effort! Review the board-standard points below.",
    improved_board_answer: parsed.improved_board_answer || ""
  };
}

/**
 * Interactive Doubt Solver inside the AI Tutor.
 */
export async function answerTutorDoubt(params: {
  ctx: GroundedTopicContext;
  history: TutorChatMessage[];
  studentQuestion: string;
}): Promise<string> {
  const ai = getGeminiClient();

  const recentHistory = params.history
    .slice(-8)
    .map((m) => `${m.role === "student" ? "Student" : "Tutor"}: ${m.content}`)
    .join("\n");

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `You are a friendly, clear ICSE Class 10 ${params.ctx.subject_name} AI Tutor answering a student's doubt about "${params.ctx.topic_name}" (Chapter: ${params.ctx.chapter_name}).
RULES:
- Keep answers concise, clear, and age-appropriate (age 15–16), using exact ICSE terminology and SI units.
- Never invent fake past paper years, fake CISCE examiner quotes, or external URLs.
- If the student asks for a board-exam tip, show how CISCE awards marks step by step.

${buildContextBlock(params.ctx)}

Recent conversation:
${recentHistory || "(Start of doubt session)"}

Student's question:
${params.studentQuestion}`
          }
        ]
      }
    ]
  });

  return (
    response.text?.trim() ||
    "I couldn't generate an answer just now — try rephrasing your doubt in a sentence."
  );
}
