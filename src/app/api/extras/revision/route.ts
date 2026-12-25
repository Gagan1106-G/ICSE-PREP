import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { formatMathText } from "@/lib/utils";

export const maxDuration = 60;

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function GET(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const subjectId = searchParams.get("subjectId");

    const sheets = await query<any>(
      `select r.*, s.name as subject_name, s.slug as subject_slug
       from public.revision_sheets r
       join public.subjects s on s.id = r.subject_id
       ${subjectId ? "where r.subject_id = $1" : ""}
       order by r.created_at desc`,
      subjectId ? [subjectId] : []
    );

    return NextResponse.json({ sheets });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load revision sheets";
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
    const subjectId = String(body?.subject_id || "").trim();
    const chapterName = String(body?.chapter_name || "").trim();
    const forceRegenerate = Boolean(body?.force);

    if (!subjectId || !chapterName) {
      return NextResponse.json(
        { error: "subject_id and chapter_name are required." },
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

    if (!forceRegenerate) {
      const cached = await queryOne<any>(
        `select r.*, s.name as subject_name, s.slug as subject_slug
         from public.revision_sheets r
         join public.subjects s on s.id = r.subject_id
         where r.subject_id = $1 and r.chapter_name = $2`,
        [subjectId, chapterName]
      );
      // Only serve cached sheet if it already has the upgraded v2 fields
      if (cached && Array.isArray(cached.sheet_json?.marks_wise_checklist)) {
        return NextResponse.json({ sheet: cached, cached: true });
      }
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY is not configured." }, { status: 500 });
    }

    // Ground the revision sheet in uploaded official CISCE questions & examiner comments for this chapter
    const chapterQuestions = await query<{
      question_text: string;
      marks: number;
      examiner_comments: string | null;
      exam_year: number;
    }>(
      `select q.question_text, q.marks, q.examiner_comments, d.exam_year
       from public.questions q
       join public.documents d on d.id = q.document_id
       left join public.chapters c on c.id = q.chapter_id
       where d.subject_id = $1
         and q.review_status = 'published'
         and (lower(coalesce(c.name, '')) = lower($2) or lower(q.question_text) like '%' || lower($2) || '%')
       order by d.exam_year desc, q.marks desc
       limit 20`,
      [subjectId, chapterName]
    );

    const groundingContext =
      chapterQuestions.length > 0
        ? chapterQuestions
            .map(
              (q, i) =>
                `${i + 1}. [${q.exam_year}, ${q.marks}m] ${q.question_text.slice(0, 220)}${
                  q.examiner_comments ? ` | Examiner note: ${q.examiner_comments.slice(0, 120)}` : ""
                }`
            )
            .join("\n")
        : "No uploaded past questions tagged to this chapter yet; stick strictly to the official ICSE Class 10 syllabus for this chapter.";

    const langDirective =
      subject.slug === "kannada"
        ? "Write the entire revision sheet in authentic Kannada script (ಕನ್ನಡ)."
        : "Use clean Unicode symbols (°, ×, √, μ, Ω, ², →, ⇌) instead of raw LaTeX \\frac{}{}.";

    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Create a super-crisp, exam-grade ICSE Class 10 ONE-PAGE REVISION CHEAT-SHEET for:
Subject: ${subject.name}
Chapter: ${chapterName}

${langDirective}
Ground the focus areas in these real uploaded CISCE board questions (if present):
${groundingContext}

Return a rich, high-scoring one-page revision sheet with:
1. core_summary: 2-3 sentence exam-focused overview of what CISCE tests most in this chapter.
2. high_yield_subtopics: 4-6 concise high-weightage subtopic tags students MUST revise first.
3. key_formulas_or_rules: 6-8 essential formulas, balanced reactions, grammar rules, dates, Java syntax, or laws (with SI units / conditions).
4. must_know_definitions: 5-7 crisp ICSE board-keyword definitions, each with 2-3 exact "keywords" that CISCE examiners underline for full marks.
5. marks_wise_checklist: exactly 4 representative board exam drills—one each for "1 Mark", "2 Marks", "3 Marks", and "4 Marks"—with question + concise full-marks board answer key.
6. memory_hacks: 3-4 quick mnemonics, diagram checklists, or last-minute recall tricks.
7. examiner_traps: 4-5 common mistakes where students lose marks in CISCE board exams.
8. rapid_fire_checks: 5 quick 1-mark self-test Q&As.`
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            core_summary: { type: Type.STRING },
            high_yield_subtopics: { type: Type.ARRAY, items: { type: Type.STRING } },
            key_formulas_or_rules: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  expression: { type: Type.STRING },
                  note: { type: Type.STRING }
                },
                required: ["label", "expression", "note"]
              }
            },
            must_know_definitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                  keywords: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["term", "definition", "keywords"]
              }
            },
            marks_wise_checklist: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  marks: { type: Type.STRING },
                  question: { type: Type.STRING },
                  answer_key: { type: Type.STRING }
                },
                required: ["marks", "question", "answer_key"]
              }
            },
            memory_hacks: { type: Type.ARRAY, items: { type: Type.STRING } },
            examiner_traps: { type: Type.ARRAY, items: { type: Type.STRING } },
            rapid_fire_checks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  q: { type: Type.STRING },
                  a: { type: Type.STRING }
                },
                required: ["q", "a"]
              }
            }
          },
          required: [
            "core_summary",
            "high_yield_subtopics",
            "key_formulas_or_rules",
            "must_know_definitions",
            "marks_wise_checklist",
            "memory_hacks",
            "examiner_traps",
            "rapid_fire_checks"
          ]
        }
      }
    });

    const parsed = JSON.parse(res.text || "{}");
    const cleanSheet = {
      core_summary: formatMathText(String(parsed.core_summary || "")),
      grounded_question_count: chapterQuestions.length,
      high_yield_subtopics: Array.isArray(parsed.high_yield_subtopics)
        ? parsed.high_yield_subtopics.map((s: any) => formatMathText(String(s || ""))).filter(Boolean)
        : [],
      key_formulas_or_rules: Array.isArray(parsed.key_formulas_or_rules)
        ? parsed.key_formulas_or_rules.map((f: any) => ({
            label: formatMathText(String(f.label || "")),
            expression: formatMathText(String(f.expression || "")),
            note: formatMathText(String(f.note || ""))
          }))
        : [],
      must_know_definitions: Array.isArray(parsed.must_know_definitions)
        ? parsed.must_know_definitions.map((d: any) => ({
            term: formatMathText(String(d.term || "")),
            definition: formatMathText(String(d.definition || "")),
            keywords: Array.isArray(d.keywords)
              ? d.keywords.map((k: any) => formatMathText(String(k || ""))).filter(Boolean)
              : []
          }))
        : [],
      marks_wise_checklist: Array.isArray(parsed.marks_wise_checklist)
        ? parsed.marks_wise_checklist.map((m: any) => ({
            marks: String(m.marks || "2 Marks"),
            question: formatMathText(String(m.question || "")),
            answer_key: formatMathText(String(m.answer_key || ""))
          }))
        : [],
      memory_hacks: Array.isArray(parsed.memory_hacks)
        ? parsed.memory_hacks.map((h: any) => formatMathText(String(h || ""))).filter(Boolean)
        : [],
      examiner_traps: Array.isArray(parsed.examiner_traps)
        ? parsed.examiner_traps.map((t: any) => formatMathText(String(t || ""))).filter(Boolean)
        : [],
      rapid_fire_checks: Array.isArray(parsed.rapid_fire_checks)
        ? parsed.rapid_fire_checks.map((r: any) => ({
            q: formatMathText(String(r.q || "")),
            a: formatMathText(String(r.a || ""))
          }))
        : []
    };

    const saved = await queryOne<any>(
      `insert into public.revision_sheets
         (subject_id, chapter_name, sheet_json, content_origin, created_by)
       values ($1, $2, $3::jsonb, 'ai_practice', $4)
       on conflict (subject_id, chapter_name)
       do update set sheet_json = excluded.sheet_json, created_at = now()
       returning *`,
      [subjectId, chapterName, JSON.stringify(cleanSheet), profile.id]
    );

    return NextResponse.json({
      sheet: {
        ...saved,
        subject_name: subject.name,
        subject_slug: subject.slug
      },
      cached: false
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not generate revision sheet";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
