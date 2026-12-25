import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { formatMathText } from "@/lib/utils";

export const maxDuration = 60;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
]);

export async function GET() {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const submissions = await query<any>(
      `select h.*, s.name as subject_name, s.slug as subject_slug
       from public.handwritten_submissions h
       join public.subjects s on s.id = h.subject_id
       where h.user_id = $1
       order by h.created_at desc
       limit 20`,
      [profile.id]
    ).catch(() => []);

    return NextResponse.json({ submissions });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load handwritten submissions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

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

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const subjectId = String(formData.get("subject_id") || "").trim();
    const chapterName = String(formData.get("chapter_name") || "General").trim() || "General";
    const questionText = String(formData.get("question_text") || "").trim();
    const maxMarks = Math.max(1, Math.min(20, Number(formData.get("max_marks")) || 3));

    if (!file || !subjectId) {
      return NextResponse.json(
        { error: "Please upload an image/PDF of your handwritten answer and select a subject." },
        { status: 400 }
      );
    }

    const mimeType = file.type || "image/jpeg";
    if (!ALLOWED_MIMES.has(mimeType)) {
      return NextResponse.json(
        { error: "Unsupported file format. Please upload JPG, PNG, WebP, or PDF." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    if (bytes.byteLength > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File is too large. Please keep answer photos under 10 MB." },
        { status: 400 }
      );
    }

    const subject = await queryOne<{ id: string; name: string; slug: string }>(
      `select id, name, slug from public.subjects where id = $1`,
      [subjectId]
    );
    if (!subject) {
      return NextResponse.json({ error: "Subject not found." }, { status: 404 });
    }

    const base64Data = Buffer.from(bytes).toString("base64");
    const langNote =
      subject.slug === "kannada"
        ? "The handwriting may be in Kannada script (ಕನ್ನಡ). Transcribe it accurately in Kannada and give clear board feedback."
        : "Use clean Unicode symbols (°, ×, √, μ, Ω, ², →, ⇌) instead of raw LaTeX.";

    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data
              }
            },
            {
              text: `You are a strict, encouraging ICSE Class 10 CISCE board examiner grading a student's HANDWRITTEN answer sheet.
Subject: ${subject.name}
Chapter: ${chapterName}
Maximum Marks: ${maxMarks}
${questionText ? `Question Prompt: ${questionText}` : "Question Prompt: Infer the question from the student's written answer if visible."}
${langNote}

1. Accurately transcribe the student's handwritten text (and describe any drawn diagram/circuit/graph briefly).
2. Grade strictly on CISCE step-wise marking: formula/law, substitution/working, keywords, diagrams/labels, and SI units/final answer.
3. Award score_awarded between 0 and ${maxMarks} (allow 0.5 increments).
4. Provide:
   - step_breakdown: array of { step, awarded, max, comment }
   - strengths: 2-3 specific things done well
   - missing_points: 2-4 exact CISCE keywords, units, steps, or labels missing
   - presentation_tips: 2 crisp tips for neat board exam presentation (underlining keywords, boxing final answer, diagram arrows, etc.)
   - model_board_answer: concise full-marks ICSE board answer.`
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transcribed_text: { type: Type.STRING },
            score_awarded: { type: Type.NUMBER },
            step_breakdown: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  step: { type: Type.STRING },
                  awarded: { type: Type.NUMBER },
                  max: { type: Type.NUMBER },
                  comment: { type: Type.STRING }
                },
                required: ["step", "awarded", "max", "comment"]
              }
            },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            missing_points: { type: Type.ARRAY, items: { type: Type.STRING } },
            presentation_tips: { type: Type.ARRAY, items: { type: Type.STRING } },
            model_board_answer: { type: Type.STRING }
          },
          required: [
            "transcribed_text",
            "score_awarded",
            "step_breakdown",
            "strengths",
            "missing_points",
            "presentation_tips",
            "model_board_answer"
          ]
        }
      }
    });

    const parsed = JSON.parse(res.text || "{}");
    const scoreAwarded = Math.min(
      maxMarks,
      Math.max(0, Math.round((Number(parsed.score_awarded) || 0) * 2) / 2)
    );
    const pct = Math.round((scoreAwarded / maxMarks) * 100);

    const feedbackJson = {
      step_breakdown: Array.isArray(parsed.step_breakdown)
        ? parsed.step_breakdown.map((s: any) => ({
            step: formatMathText(String(s.step || "")),
            awarded: Number(s.awarded) || 0,
            max: Number(s.max) || 0,
            comment: formatMathText(String(s.comment || ""))
          }))
        : [],
      strengths: Array.isArray(parsed.strengths)
        ? parsed.strengths.map((x: any) => formatMathText(String(x || ""))).filter(Boolean)
        : [],
      missing_points: Array.isArray(parsed.missing_points)
        ? parsed.missing_points.map((x: any) => formatMathText(String(x || ""))).filter(Boolean)
        : [],
      presentation_tips: Array.isArray(parsed.presentation_tips)
        ? parsed.presentation_tips.map((x: any) => formatMathText(String(x || ""))).filter(Boolean)
        : [],
      model_board_answer: formatMathText(String(parsed.model_board_answer || ""))
    };

    const transcribed = formatMathText(String(parsed.transcribed_text || ""));

    const saved = await queryOne<any>(
      `insert into public.handwritten_submissions
         (user_id, subject_id, chapter_name, question_text, max_marks, score_awarded,
          percentage, file_name, transcribed_text, feedback_json, content_origin)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, 'ai_practice')
       returning *`,
      [
        profile.id,
        subjectId,
        chapterName,
        questionText,
        maxMarks,
        scoreAwarded,
        pct,
        file.name || "answer-sheet.jpg",
        transcribed,
        JSON.stringify(feedbackJson)
      ]
    );

    return NextResponse.json({
      submission: {
        ...saved,
        subject_name: subject.name,
        subject_slug: subject.slug
      }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not grade handwritten answer";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
