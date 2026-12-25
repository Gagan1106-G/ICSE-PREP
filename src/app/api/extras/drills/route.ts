import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function GET() {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const attempts = await query<any>(
      `select d.*, s.name as subject_name
       from public.diagram_drill_attempts d
       join public.subjects s on s.id = d.subject_id
       where d.user_id = $1
       order by d.created_at desc
       limit 25`,
      [profile.id]
    ).catch(() => []);

    return NextResponse.json({ attempts });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load drill attempts";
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

    // Custom AI Diagram/Map Drill Generator
    if (body?.action === "generate") {
      const subjectSlug = String(body?.subject_slug || "biology").trim();
      const topic = String(body?.topic || "").trim();
      if (!topic) {
        return NextResponse.json(
          { error: "Please enter a diagram or map topic to generate a drill." },
          { status: 400 }
        );
      }

      const subject = await queryOne<{ id: string; name: string; slug: string }>(
        `select id, name, slug from public.subjects where slug = $1`,
        [subjectSlug]
      );
      const subjectName = subject?.name || subjectSlug;

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return NextResponse.json(
          { error: "GEMINI_API_KEY is not configured on the server." },
          { status: 500 }
        );
      }

      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Create a high-yield CISCE ICSE Class 10 diagram or map labeling drill for:
Subject: ${subjectName}
Topic: ${topic}

Return strict JSON with:
- title: clear board-style drill title
- chapter: ICSE Class 10 chapter name
- cisceRule: 1-2 sentence CISCE examiner rule for drawing/labeling this diagram or map
- pins: exactly 5 numbered callout pins (num 1..5). Spread x between 16 and 84 and y between 20 and 80 so pins do not overlap. Each pin must have:
  - num (1..5)
  - x (integer 16..84)
  - y (integer 20..80)
  - prompt (clear functional or structural clue for that labeled part)
  - options (array of 4 concise plausible labels, including the exact correct answer)
  - correct (must exactly match one of the 4 options)
  - cisceTip (1 crisp CISCE examiner tip for this part)`
              }
            ]
          }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              chapter: { type: Type.STRING },
              cisceRule: { type: Type.STRING },
              pins: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    num: { type: Type.INTEGER },
                    x: { type: Type.INTEGER },
                    y: { type: Type.INTEGER },
                    prompt: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correct: { type: Type.STRING },
                    cisceTip: { type: Type.STRING }
                  },
                  required: ["num", "x", "y", "prompt", "options", "correct", "cisceTip"]
                }
              }
            },
            required: ["title", "chapter", "cisceRule", "pins"]
          }
        }
      });

      const parsed = JSON.parse(response.text || "{}");
      const defaultCoords = [
        [20, 32],
        [40, 62],
        [52, 28],
        [68, 66],
        [82, 36]
      ];
      const pins = (Array.isArray(parsed.pins) ? parsed.pins : [])
        .slice(0, 6)
        .map((p: any, idx: number) => {
          const [dx, dy] = defaultCoords[idx % defaultCoords.length];
          const opts: string[] = Array.isArray(p.options) && p.options.length >= 2
            ? p.options.slice(0, 4).map(String)
            : [String(p.correct || `Part ${idx + 1}`), "Option B", "Option C", "Option D"];
          const correct = String(p.correct || opts[0]);
          if (!opts.includes(correct)) opts[0] = correct;
          return {
            num: idx + 1,
            x: Math.min(86, Math.max(14, Number(p.x) || dx)),
            y: Math.min(82, Math.max(18, Number(p.y) || dy)),
            prompt: String(p.prompt || `Identify labeled part ${idx + 1}`),
            options: opts,
            correct,
            cisceTip: String(p.cisceTip || "Label neatly with straight horizontal leader lines.")
          };
        });

      if (pins.length === 0) {
        return NextResponse.json(
          { error: "Could not generate valid pins for that topic. Try a more specific diagram name." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        drill: {
          id: `custom-${subjectSlug}-${Date.now()}`,
          subjectSlug: subject?.slug || subjectSlug,
          subjectName,
          title: String(parsed.title || `${topic} — Diagram Labeling Drill`),
          chapter: String(parsed.chapter || topic),
          cisceRule: String(
            parsed.cisceRule ||
              "Use a sharp pencil, draw neat horizontal label lines without crossing, and write exact CISCE terminology."
          ),
          schematicType: "custom_blueprint",
          pins
        }
      });
    }

    // Standard attempt saving
    const subjectSlug = String(body?.subject_slug || "").trim();
    const drillId = String(body?.drill_id || "").trim();
    const drillTitle = String(body?.drill_title || "").trim();
    const score = Math.max(0, Number(body?.score) || 0);
    const total = Math.max(1, Number(body?.total) || 1);
    const pct = Math.round((score / total) * 100);

    if (!subjectSlug || !drillId || !drillTitle) {
      return NextResponse.json(
        { error: "subject_slug, drill_id, and drill_title are required." },
        { status: 400 }
      );
    }

    const subject = await queryOne<{ id: string; name: string }>(
      `select id, name from public.subjects where slug = $1`,
      [subjectSlug]
    );
    if (!subject) {
      return NextResponse.json({ error: "Subject not found." }, { status: 404 });
    }

    const saved = await queryOne<any>(
      `insert into public.diagram_drill_attempts
         (user_id, subject_id, drill_id, drill_title, score, total, percentage)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning *`,
      [profile.id, subject.id, drillId, drillTitle, score, total, pct]
    );

    return NextResponse.json({
      attempt: { ...saved, subject_name: subject.name }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not process diagram drill request";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
