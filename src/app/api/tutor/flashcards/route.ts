import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { formatMathText } from "@/lib/utils";

export const maxDuration = 60;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

function getSubjectMarksGuide(subjectSlug: string): string {
  switch (subjectSlug) {
    case "mathematics":
      return `Generate 12 marks-wise ICSE Mathematics flashcards for this topic:
- 3 cards for 1 Mark (MCQs, direct formula recall, quick 1-line identities)
- 3 cards for 2 Marks (short 1-step calculations, properties, reasoning)
- 3 cards for 3 Marks (standard Section A/B 2-step numericals & proofs)
- 3 cards for 4 Marks (full board-level multi-step numericals, constructions/ogives/graphs, HOTS)`;
    case "computer-applications":
      return `Generate 12 marks-wise ICSE Computer Applications flashcards for this topic:
- 3 cards for 1 Mark (Java keywords, output prediction, data types, syntax MCQs)
- 3 cards for 2 Marks (snippet dry-run, differences like == vs equals(), short code fixes)
- 3 cards for 3 Marks (logic traces, method signatures, loop/array conversions)
- 3 cards for 4 Marks (full board-style Java class/method logic & algorithm breakdown)`;
    case "english-language":
    case "kannada":
      return `Generate 12 marks-wise ICSE Language flashcards for this topic:
- 3 cards for 1 Mark (grammar rules, transformations, vocabulary/idioms, exact formats)
- 3 cards for 2 Marks (sentence rewriting, error spotting, precision comprehension rules)
- 3 cards for 3 Marks (Notice/Email/Letter format checkpoints & scoring criteria)
- 3 cards for 4 Marks (Composition/Essay structure, opening hooks, high-scoring board techniques)`;
    case "english-literature":
      return `Generate 12 marks-wise ICSE English Literature flashcards for this topic:
- 3 cards for 1 Mark (key characters, literary devices, exact plot facts)
- 3 cards for 2 Marks (short reference-to-context reasoning & tone/mood)
- 3 cards for 3 Marks (character traits, thematic links, key quotation explanations)
- 3 cards for 4 Marks (deep textual analysis, critical appreciation, compare/contrast board answers)`;
    case "history-civics":
    case "geography":
      return `Generate 12 marks-wise ICSE Humanities flashcards for this topic:
- 3 cards for 1 Mark (dates, articles, terms, locations, soil/climate facts)
- 3 cards for 2 Marks (2-point causes/effects, Give Reason, differences)
- 3 cards for 3 Marks (3-point structured CISCE board notes & significance)
- 3 cards for 4 Marks (comprehensive 4-point board essay/structured questions)`;
    default:
      return `Generate 12 marks-wise ICSE Science flashcards for this topic:
- 3 cards for 1 Mark (exact definitions, SI units, symbols, chemical formulas, MCQs)
- 3 cards for 2 Marks (Give Reason, 2-point differences, short balanced equations, 1-step numericals)
- 3 cards for 3 Marks (multi-step numericals, ray/circuit/biological diagram points, 3-point explanations)
- 3 cards for 4 Marks (full Section B board questions, derivations, multi-part HOTS / application questions)`;
  }
}

export async function GET(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const topicId = searchParams.get("topicId");
    if (!topicId) {
      return NextResponse.json({ error: "topicId is required" }, { status: 400 });
    }

    const row = await queryOne<any>(
      `select * from public.topic_flashcards where topic_id = $1`,
      [topicId]
    );

    return NextResponse.json({
      cards: Array.isArray(row?.cards_json) ? row.cards_json : [],
      cached: Boolean(row)
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load flashcards";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const topicId = String(body?.topic_id || "").trim();
    const force = Boolean(body?.force);

    if (!topicId) {
      return NextResponse.json({ error: "topic_id is required" }, { status: 400 });
    }

    if (!force) {
      const cached = await queryOne<any>(
        `select * from public.topic_flashcards where topic_id = $1`,
        [topicId]
      );
      if (
        cached &&
        Array.isArray(cached.cards_json) &&
        cached.cards_json.length > 0 &&
        typeof cached.cards_json[0]?.marks_value === "number"
      ) {
        return NextResponse.json({ cards: cached.cards_json, cached: true });
      }
    }

    const topicInfo = await queryOne<{
      topic_id: string;
      topic_name: string;
      chapter_name: string;
      subject_name: string;
      subject_slug: string;
    }>(
      `select t.id as topic_id, t.name as topic_name, c.name as chapter_name,
              s.name as subject_name, s.slug as subject_slug
       from public.topics t
       join public.chapters c on c.id = t.chapter_id
       join public.subjects s on s.id = c.subject_id
       where t.id = $1`,
      [topicId]
    );

    if (!topicInfo) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY is not configured" }, { status: 500 });
    }

    // Ground in uploaded official CISCE questions for this topic/chapter
    const relatedQs = await query<{ question_text: string; marks: number }>(
      `select question_text, marks
       from public.questions
       where topic_id = $1 and review_status = 'published'
       order by marks desc
       limit 12`,
      [topicId]
    );

    const grounding =
      relatedQs.length > 0
        ? relatedQs.map((q, i) => `${i + 1}. [${q.marks}m] ${q.question_text.slice(0, 220)}`).join("\n")
        : "Use the official ICSE Class 10 syllabus for this topic.";

    const langNote =
      topicInfo.subject_slug === "kannada"
        ? "Write all flashcard fronts, backs, marking_points, and memory clues in authentic Kannada script (ಕನ್ನಡ)."
        : "Use clean plain Unicode symbols (°, ×, √, μ, Ω, ², →, ⇌) instead of raw LaTeX.";

    const marksGuide = getSubjectMarksGuide(topicInfo.subject_slug);

    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `You are an expert ICSE Class 10 board examiner.
Subject: ${topicInfo.subject_name}
Chapter: ${topicInfo.chapter_name}
Topic: ${topicInfo.topic_name}

${marksGuide}

${langNote}
Ground the cards in these real uploaded CISCE questions when available:
${grounding}

Every flashcard MUST have:
- id (1 to 12)
- marks_value: integer 1, 2, 3, or 4 (strictly 3 cards of 1, 3 cards of 2, 3 cards of 3, 3 cards of 4)
- marks_tag: "1 Mark", "2 Marks", "3 Marks", or "4 Marks"
- question_type: concise badge such as "Definition", "SI Unit / Formula", "Give Reason", "Numerical", "Diagram / Logic", "HOTS / Board Long"
- front: crisp board-style question prompt scaled to that exact mark value
- back: complete, concise ICSE board-standard model answer that earns full marks
- marking_points: 2-4 crisp bullet strings showing exactly how CISCE awards each mark (e.g. "1m: State Snell's law formula", "1m: Correct substitution & unit")
- memory_clue: 1 short mnemonic, examiner keyword, or trap warning`
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            cards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.INTEGER },
                  marks_value: { type: Type.INTEGER },
                  marks_tag: { type: Type.STRING },
                  question_type: { type: Type.STRING },
                  front: { type: Type.STRING },
                  back: { type: Type.STRING },
                  marking_points: { type: Type.ARRAY, items: { type: Type.STRING } },
                  memory_clue: { type: Type.STRING }
                },
                required: [
                  "id",
                  "marks_value",
                  "marks_tag",
                  "question_type",
                  "front",
                  "back",
                  "marking_points",
                  "memory_clue"
                ]
              }
            }
          },
          required: ["cards"]
        }
      }
    });

    const parsed = JSON.parse(res.text || '{"cards":[]}');
    const cleanCards = (Array.isArray(parsed.cards) ? parsed.cards : []).map(
      (c: any, idx: number) => {
        const mv = Math.min(4, Math.max(1, Math.round(Number(c.marks_value) || 2)));
        return {
          id: Number(c.id) || idx + 1,
          marks_value: mv,
          marks_tag: mv === 1 ? "1 Mark" : `${mv} Marks`,
          question_type: formatMathText(String(c.question_type || "Board Core")),
          front: formatMathText(String(c.front || "")),
          back: formatMathText(String(c.back || "")),
          marking_points: Array.isArray(c.marking_points)
            ? c.marking_points.map((p: any) => formatMathText(String(p || ""))).filter(Boolean)
            : [],
          memory_clue: formatMathText(String(c.memory_clue || ""))
        };
      }
    );

    await query(
      `insert into public.topic_flashcards (topic_id, cards_json, content_origin, created_by)
       values ($1, $2::jsonb, 'ai_practice', $3)
       on conflict (topic_id)
       do update set cards_json = excluded.cards_json, created_at = now()`,
      [topicId, JSON.stringify(cleanCards), profile.id]
    );

    return NextResponse.json({ cards: cleanCards, cached: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not generate flashcards";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
