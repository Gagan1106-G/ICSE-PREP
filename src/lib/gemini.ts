import { GoogleGenAI, Type } from "@google/genai";
import type { MarkingSchemeStep, QuestionRecord, QuestionType } from "@/types/database";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({ apiKey });
}

export interface ExtractedSyllabusChapter {
  chapter_number: number;
  name: string;
  official_notes: string;
  topics: Array<{
    name: string;
    subtopics: string[];
    learning_outcomes: string;
  }>;
}

export interface ExtractedPaperResult {
  paper_meta: {
    total_marks: number;
    duration_mins: number;
    reading_time_mins: number;
    section_rules: Array<{
      section: string;
      compulsory: boolean;
      instructions: string;
      marks: number;
    }>;
  };
  questions: Array<{
    section: string;
    question_number: string;
    page_number: number;
    question_text: string;
    has_diagram: boolean;
    diagram_box_2d: number[];
    marks: number;
    question_type: QuestionType;
    is_competency_based: boolean;
    options: string[];
    suggested_chapter_name: string;
    suggested_topic_name: string;
    draft_answer: string;
    draft_marking_scheme_steps: MarkingSchemeStep[];
  }>;
}

export interface ExtractedPupilPerformanceItem {
  question_number: string;
  page_number: number;
  correct_answer: string;
  marking_scheme_steps: MarkingSchemeStep[];
  examiner_comments: string;
}

/**
 * Extracts chapters and topics strictly from an uploaded official ICSE syllabus PDF.
 */
export async function extractSyllabusFromPdf(
  pdfBase64: string,
  subjectName: string
): Promise<ExtractedSyllabusChapter[]> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "application/pdf", data: pdfBase64 } },
          {
            text: `You are parsing an official CISCE ICSE Class 10 ${subjectName} syllabus PDF.
STRICT GROUNDING RULE: Extract ONLY chapters, topics, subtopics, and scope/notes that explicitly appear in this PDF. Never invent, extrapolate, or add topics from memory.
Return valid JSON matching the schema.`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          chapters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                chapter_number: { type: Type.INTEGER },
                name: { type: Type.STRING },
                official_notes: { type: Type.STRING },
                topics: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      subtopics: { type: Type.ARRAY, items: { type: Type.STRING } },
                      learning_outcomes: { type: Type.STRING }
                    },
                    required: ["name", "subtopics", "learning_outcomes"]
                  }
                }
              },
              required: ["chapter_number", "name", "official_notes", "topics"]
            }
          }
        },
        required: ["chapters"]
      }
    }
  });

  const parsed = JSON.parse(response.text || '{"chapters":[]}');
  return parsed.chapters ?? [];
}

/**
 * Extracts every question verbatim from an uploaded board paper or specimen paper PDF,
 * returns exact bounding boxes [ymin, xmin, ymax, xmax] (0..1000) for any diagrams,
 * automatically identifies the exact chapter & topic for every question,
 * and generates ICSE board-exam-grade marks-wise step-by-step AI practice solutions.
 */
export async function extractQuestionsFromPaperPdf(
  pdfBase64: string,
  params: {
    subjectName: string;
    docType: "board_paper" | "specimen_paper";
    examYear: number;
    taxonomy: Array<{ chapter: string; topics: string[] }>;
  }
): Promise<ExtractedPaperResult> {
  const ai = getGeminiClient();
  const hasTaxonomy = params.taxonomy.length > 0;
  const taxonomyInstruction = hasTaxonomy
    ? `7. AUTOMATIC CHAPTER & TOPIC IDENTIFICATION: Match suggested_chapter_name and suggested_topic_name to the uploaded official syllabus below whenever a match exists. If a specific sub-topic is tested that is not listed verbatim, still provide the best matching official chapter name and a precise, concise topic name (NEVER leave either field blank):
${JSON.stringify(params.taxonomy, null, 2)}`
    : `7. AUTOMATIC CHAPTER & TOPIC IDENTIFICATION: No syllabus PDF has been uploaded yet. For EVERY question, you MUST automatically identify and populate:
   - suggested_chapter_name: the exact standard ICSE Class 10 ${params.subjectName} chapter name (e.g., for Physics: "Force, Work, Power and Energy", "Light", "Sound", "Electricity and Magnetism", "Heat", "Modern Physics").
   - suggested_topic_name: the exact concept/sub-topic tested by this question (e.g., "Moment of Force & Equilibrium", "Refraction through a Glass Prism", "Principle of Mixtures (Calorimetry)", "Household Circuits & Earthing").
   NEVER leave suggested_chapter_name or suggested_topic_name empty.`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "application/pdf", data: pdfBase64 } },
          {
            text: `You are extracting questions from an official ICSE Class 10 ${params.subjectName} ${params.docType} (${params.examYear}).
STRICT GROUNDING & EXTRACTION RULES:
1. Transcribe EVERY question and sub-question (e.g., 1(i), 1(ii), 2(a), 4(b)) VERBATIM from the PDF. Never invent or omit questions.
2. Preserve exact marks shown in brackets on the paper.
3. Classify question_type as one of: mcq, short_answer, numerical, diagram, give_reason, structured, assertion_reason.
4. Set is_competency_based = true if the question tests application, analysis, case/graph/diagram interpretation, assertion-reason, or higher-order thinking rather than pure recall.
5. DIAGRAMS: If the PDF contains a figure, ray diagram, circuit, graph, or diagram box for this question on page_number:
   - Set has_diagram = true.
   - Return diagram_box_2d as [ymin, xmin, ymax, xmax] on a 0 to 1000 normalized coordinate scale tightly enclosing the entire diagram and its labels on that page.
   - If there is NO diagram, set has_diagram = false and diagram_box_2d = [].
6. ICSE BOARD-EXAM MARKS-WISE SOLUTION (draft_answer & draft_marking_scheme_steps):
   Write a complete, board-exam-grade solution strictly aligned to CISCE ICSE Class 10 marking standards (these will be labeled "AI practice — unverified" in the app):
   - Sum of marks in draft_marking_scheme_steps MUST EQUAL the question's exact marks.
   - For 1-mark questions (MCQ / recall / definition): state the exact correct option or crisp 1-sentence ICSE definition with mandatory technical keywords and SI unit.
   - For 2-mark questions: provide 2 clear scoring steps (1 + 1 mark, or 1 mark formula + 1 mark substitution & final answer with SI unit).
   - For 3-mark, 4-mark, and higher (>2 marks) questions: write a thorough, full-marks ICSE board model answer:
     * Numericals: Step 1 = Given values converted to SI units + exact standard Formula; Step 2 = Clear Substitution & working; Step 3+ = Final calculated answer with exact SI unit & sign/direction.
     * Theory / Give Reason / Structured: Distinct numbered scoring points (each 1 mark or 0.5 + 0.5) containing the exact ICSE board keywords examiners award marks for.
     * Diagram questions: Explicitly list every required label, ray arrow direction, normal/focal point, or circuit symbol needed for full marks.
   - Include a short, practical examiner_tip on key steps noting common ICSE board pitfalls (e.g., missing SI unit, forgetting arrows on light rays, or omitting a key term).
   - draft_answer must be a clean, complete board-ready answer matching the marks.
${taxonomyInstruction}`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          paper_meta: {
            type: Type.OBJECT,
            properties: {
              total_marks: { type: Type.NUMBER },
              duration_mins: { type: Type.INTEGER },
              reading_time_mins: { type: Type.INTEGER },
              section_rules: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    section: { type: Type.STRING },
                    compulsory: { type: Type.BOOLEAN },
                    instructions: { type: Type.STRING },
                    marks: { type: Type.NUMBER }
                  },
                  required: ["section", "compulsory", "instructions", "marks"]
                }
              }
            },
            required: ["total_marks", "duration_mins", "reading_time_mins", "section_rules"]
          },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                section: { type: Type.STRING },
                question_number: { type: Type.STRING },
                page_number: { type: Type.INTEGER },
                question_text: { type: Type.STRING },
                has_diagram: { type: Type.BOOLEAN },
                diagram_box_2d: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                marks: { type: Type.NUMBER },
                question_type: { type: Type.STRING },
                is_competency_based: { type: Type.BOOLEAN },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                suggested_chapter_name: { type: Type.STRING },
                suggested_topic_name: { type: Type.STRING },
                draft_answer: { type: Type.STRING },
                draft_marking_scheme_steps: {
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
                "section",
                "question_number",
                "page_number",
                "question_text",
                "has_diagram",
                "diagram_box_2d",
                "marks",
                "question_type",
                "is_competency_based",
                "options",
                "suggested_chapter_name",
                "suggested_topic_name",
                "draft_answer",
                "draft_marking_scheme_steps"
              ]
            }
          }
        },
        required: ["paper_meta", "questions"]
      }
    }
  });

  return JSON.parse(response.text || '{"paper_meta":{},"questions":[]}');
}

/**
 * Extracts official CISCE marking schemes and examiner comments from an
 * "Analysis of Pupil Performance" PDF to match onto stored board paper questions.
 */
export async function extractPupilPerformanceFromPdf(
  pdfBase64: string,
  params: {
    subjectName: string;
    examYear: number;
    existingQuestionNumbers: string[];
  }
): Promise<ExtractedPupilPerformanceItem[]> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "application/pdf", data: pdfBase64 } },
          {
            text: `You are parsing an official CISCE "Analysis of Pupil Performance" report for ICSE Class 10 ${params.subjectName} (${params.examYear}).
STRICT GROUNDING RULE: Extract ONLY marking-scheme steps, answers, and examiner comments that explicitly appear in this report. Never invent marking points.
Align question_number with these stored question numbers where they match: ${JSON.stringify(params.existingQuestionNumbers)}.`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question_number: { type: Type.STRING },
                page_number: { type: Type.INTEGER },
                correct_answer: { type: Type.STRING },
                examiner_comments: { type: Type.STRING },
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
                "question_number",
                "page_number",
                "correct_answer",
                "examiner_comments",
                "marking_scheme_steps"
              ]
            }
          }
        },
        required: ["items"]
      }
    }
  });

  const parsed = JSON.parse(response.text || '{"items":[]}');
  return parsed.items ?? [];
}

/**
 * On-demand single-question AI practice solution drafter (always flagged `ai_unverified`).
 */
export async function draftAiPracticeSolution(
  question: Pick<
    QuestionRecord,
    "question_number" | "question_text" | "marks" | "question_type" | "options"
  >,
  syllabusContext: string
): Promise<{ correct_answer: string; marking_scheme_steps: MarkingSchemeStep[] }> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `You are drafting an ICSE Class 10 board-exam-grade step-wise solution for admin review.
This draft will be labeled "AI practice — unverified" until verified.
STRICT MARKS-WISE RUBRIC:
- Ensure the sum of step marks equals EXACTLY ${question.marks}.
- For >2 marks (3-mark, 4-mark, structured, numerical, or diagram questions): include every required board-exam step: Given (converted to SI units) -> Standard Formula -> Substitution & Calculation -> Final Answer with exact SI unit (for numericals), or distinct board-keyword scoring points (for theory/give-reason), plus examiner tips for common mistakes.
- For 1–2 mark questions: keep crisp and keyword-accurate per CISCE marking standards.

Syllabus context:
${syllabusContext || "Not provided"}

Question ${question.question_number} (${question.marks} marks, ${question.question_type}):
${question.question_text}
${question.options?.length ? `Options: ${question.options.join(" | ")}` : ""}`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          correct_answer: { type: Type.STRING },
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
        required: ["correct_answer", "marking_scheme_steps"]
      }
    }
  });

  return JSON.parse(response.text || '{"correct_answer":"","marking_scheme_steps":[]}');
}

/**
 * Generates a vector embedding for grounded document_chunks storage.
 */
export async function embedText(text: string): Promise<number[] | null> {
  try {
    const ai = getGeminiClient();
    const res = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: text
    });
    return res.embeddings?.[0]?.values ?? null;
  } catch {
    return null;
  }
}
