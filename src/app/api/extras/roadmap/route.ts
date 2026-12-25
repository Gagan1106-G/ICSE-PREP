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
    if (!subjectId) {
      return NextResponse.json({ error: "subjectId is required" }, { status: 400 });
    }

    const subject = await queryOne<{
      id: string;
      name: string;
      slug: string;
      cisce_code: string | null;
    }>(`select id, name, slug, cisce_code from public.subjects where id = $1`, [subjectId]);

    if (!subject) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }

    const [chapters, topics, masteryRows, mistakeRows, testStats] = await Promise.all([
      query<{
        id: string;
        name: string;
        chapter_number: number | null;
        past_q_count: string;
        past_marks: string;
      }>(
        `select c.id, c.name, c.chapter_number,
                count(q.id)::text as past_q_count,
                coalesce(sum(q.marks), 0)::text as past_marks
         from public.chapters c
         left join public.questions q on q.chapter_id = c.id and q.review_status = 'published'
         where c.subject_id = $1 and c.review_status = 'published'
         group by c.id, c.name, c.chapter_number
         order by c.chapter_number asc nulls last, c.name asc`,
        [subjectId]
      ).catch(() => []),
      query<{
        id: string;
        chapter_id: string;
        name: string;
        topic_order: number | null;
      }>(
        `select t.id, t.chapter_id, t.name, t.topic_order
         from public.topics t
         join public.chapters c on c.id = t.chapter_id
         where c.subject_id = $1 and t.review_status = 'published'
         order by t.topic_order asc nulls last, t.name asc`,
        [subjectId]
      ).catch(() => []),
      query<{ topic_id: string; mastery_score: number }>(
        `select m.topic_id, m.mastery_score
         from public.student_topic_mastery m
         join public.topics t on t.id = m.topic_id
         join public.chapters c on c.id = t.chapter_id
         where m.user_id = $1 and c.subject_id = $2`,
        [profile.id, subjectId]
      ).catch(() => []),
      query<{ chapter_name: string; cnt: string; marks_lost: string }>(
        `select coalesce(chapter_name, 'General') as chapter_name,
                count(*)::text as cnt,
                coalesce(sum(marks_lost), 0)::text as marks_lost
         from public.mistake_entries
         where user_id = $1 and subject_id = $2 and review_stage < 4
         group by coalesce(chapter_name, 'General')`,
        [profile.id, subjectId]
      ).catch(() => []),
      queryOne<{ tests_taken: string; avg_pct: string }>(
        `select count(*)::text as tests_taken,
                coalesce(round(avg(a.percentage)), 0)::text as avg_pct
         from public.test_attempts a
         join public.model_papers mp on mp.id = a.model_paper_id
         where a.user_id = $1 and mp.subject_id = $2 and a.status = 'graded'`,
        [profile.id, subjectId]
      ).catch(() => ({ tests_taken: "0", avg_pct: "0" }))
    ]);

    const masteryByTopic: Record<string, number> = {};
    for (const r of masteryRows) {
      masteryByTopic[r.topic_id] = Math.round(Number(r.mastery_score) || 0);
    }

    const mistakesByChapter: Record<string, { count: number; marks_lost: number }> = {};
    let totalActiveMistakes = 0;
    for (const m of mistakeRows) {
      const key = m.chapter_name.toLowerCase();
      const cnt = Number(m.cnt) || 0;
      totalActiveMistakes += cnt;
      mistakesByChapter[key] = { count: cnt, marks_lost: Number(m.marks_lost) || 0 };
    }

    const topicsByChapter: Record<
      string,
      Array<{ id: string; name: string; mastery: number }>
    > = {};
    for (const t of topics) {
      if (!topicsByChapter[t.chapter_id]) topicsByChapter[t.chapter_id] = [];
      topicsByChapter[t.chapter_id].push({
        id: t.id,
        name: t.name,
        mastery: masteryByTopic[t.id] ?? 0
      });
    }

    const enrichedChapters = chapters.map((ch) => {
      const chTopics = topicsByChapter[ch.id] || [];
      const avgMastery =
        chTopics.length > 0
          ? Math.round(chTopics.reduce((s, t) => s + t.mastery, 0) / chTopics.length)
          : 0;
      const mInfo = mistakesByChapter[ch.name.toLowerCase()] || { count: 0, marks_lost: 0 };
      const pastMarks = Number(ch.past_marks) || 0;
      const pastCount = Number(ch.past_q_count) || 0;
      const status =
        avgMastery >= 80
          ? "mastered"
          : avgMastery >= 40
            ? "in_progress"
            : mInfo.count > 0
              ? "needs_focus"
              : "up_next";

      return {
        id: ch.id,
        name: ch.name,
        chapter_number: ch.chapter_number,
        past_q_count: pastCount,
        past_marks: pastMarks,
        avg_mastery: avgMastery,
        active_mistakes: mInfo.count,
        marks_lost: mInfo.marks_lost,
        status,
        topics: chTopics
      };
    });

    // Sort chapters by past board marks weightage to split High-Yield Core vs Syllabus Completion
    const sortedByWeight = [...enrichedChapters].sort(
      (a, b) => b.past_marks - a.past_marks || (a.chapter_number || 99) - (b.chapter_number || 99)
    );
    const coreCount = Math.max(1, Math.ceil(sortedByWeight.length * 0.45));
    const coreChapters = sortedByWeight.slice(0, coreCount);
    const coreIds = new Set(coreChapters.map((c) => c.id));
    const remainingChapters = enrichedChapters.filter((c) => !coreIds.has(c.id));

    const totalTopics = topics.length;
    const masteredTopics = topics.filter((t) => (masteryByTopic[t.id] ?? 0) >= 80).length;
    const avgMastery =
      totalTopics > 0
        ? Math.round(
            topics.reduce((s, t) => s + (masteryByTopic[t.id] ?? 0), 0) / totalTopics
          )
        : 0;
    const testsTaken = Number(testStats?.tests_taken) || 0;
    const avgTestPct = Number(testStats?.avg_pct) || 0;

    // Composite subject readiness score (0–100)
    const readinessPct = Math.min(
      100,
      Math.round(
        avgMastery * 0.55 +
          (testsTaken > 0 ? avgTestPct * 0.35 : 0) +
          (totalActiveMistakes === 0 && totalTopics > 0 ? 10 : Math.max(0, 10 - totalActiveMistakes))
      )
    );

    const milestones = [
      {
        stage: 1,
        title: "Stage 1: High-Weightage Core Chapters",
        subtitle:
          "Master these highest-weightage chapters first to lock in 50%+ of your board paper marks.",
        status:
          coreChapters.length > 0 && coreChapters.every((c) => c.avg_mastery >= 80)
            ? "completed"
            : coreChapters.some((c) => c.avg_mastery > 0)
              ? "active"
              : "upcoming",
        chapters: coreChapters
      },
      {
        stage: 2,
        title: "Stage 2: Full Syllabus & Remaining Chapters",
        subtitle:
          "Complete every remaining chapter with AI Tutor Voice Viva and 1M–4M Flashcards.",
        status:
          remainingChapters.length > 0 && remainingChapters.every((c) => c.avg_mastery >= 80)
            ? "completed"
            : remainingChapters.some((c) => c.avg_mastery > 0)
              ? "active"
              : "upcoming",
        chapters: remainingChapters
      },
      {
        stage: 3,
        title: "Stage 3: Mistake Elimination & One-Page Revision",
        subtitle: `Clear all ${totalActiveMistakes} active mistake(s) on 1/3/7/21d spaced repetition and print 1-Page Sheets.`,
        status: totalActiveMistakes === 0 && avgMastery >= 50 ? "completed" : "active",
        actions: [
          {
            label: `Clear ${totalActiveMistakes} Active Mistake(s)`,
            href: "/extras"
          },
          {
            label: `Open ${subject.name} 1-Page Sheets`,
            href: `/extras/revision?subject=${encodeURIComponent(subject.slug)}`
          },
          {
            label: `Build Focused ${subject.name} Study Plan`,
            href: `/extras/planner?subject=${encodeURIComponent(subject.slug)}`
          }
        ]
      },
      {
        stage: 4,
        title: "Stage 4: CISCE Blueprint Model Papers & 95%+ Readiness",
        subtitle: `Progress from Easy → Medium → Hard timed mocks (${testsTaken} graded so far, avg ${avgTestPct}%).`,
        status: testsTaken >= 2 && avgTestPct >= 85 ? "completed" : testsTaken > 0 ? "active" : "upcoming",
        actions: [
          {
            label: `Generate ${subject.name} Model Paper`,
            href: `/exam-centre/model-papers?subject=${encodeURIComponent(subject.slug)}`
          },
          {
            label: `Review ${subject.name} Pattern & Important Qs`,
            href: `/exam-centre/important?subject=${encodeURIComponent(subject.slug)}`
          }
        ]
      }
    ];

    return NextResponse.json({
      subject,
      summary: {
        total_chapters: chapters.length,
        total_topics: totalTopics,
        mastered_topics: masteredTopics,
        avg_mastery: avgMastery,
        active_mistakes: totalActiveMistakes,
        timed_tests_taken: testsTaken,
        avg_test_pct: avgTestPct,
        readiness_pct: readinessPct
      },
      milestones
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not build subject roadmap";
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
    if (!subjectId) {
      return NextResponse.json({ error: "subject_id is required" }, { status: 400 });
    }

    const subject = await queryOne<{ id: string; name: string; slug: string }>(
      `select id, name, slug from public.subjects where id = $1`,
      [subjectId]
    );
    if (!subject) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY is not configured" }, { status: 500 });
    }

    const chapters = await query<{ name: string }>(
      `select name from public.chapters where subject_id = $1 and review_status = 'published' order by chapter_number asc nulls last, name asc`,
      [subjectId]
    );

    const chapterList =
      chapters.length > 0
        ? chapters.map((c, i) => `${i + 1}. ${c.name}`).join("\n")
        : `Use the standard official ICSE Class 10 ${subject.name} syllabus chapters.`;

    const langDirective =
      subject.slug === "kannada"
        ? "Write the strategy in clear English with Kannada chapter/grammar terms where helpful."
        : "Keep all advice strictly aligned to the CISCE ICSE Class 10 board exam pattern.";

    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Create a concise, practical ICSE Class 10 SUBJECT MASTERY ROADMAP STRATEGY for: ${subject.name}.
${langDirective}

Available chapters in the student's workspace:
${chapterList}

Return JSON with:
- exam_pattern_tip: 1-2 sentences on how to score 95%+ in CISCE ${subject.name} (time split + Section A vs B strategy).
- recommended_phases: 4 short phase objects (phase_name, goal, focus_items: 3 crisp bullets each).
- top_scoring_secret: 1 high-impact examiner secret specific to ${subject.name}.`
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            exam_pattern_tip: { type: Type.STRING },
            recommended_phases: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  phase_name: { type: Type.STRING },
                  goal: { type: Type.STRING },
                  focus_items: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["phase_name", "goal", "focus_items"]
              }
            },
            top_scoring_secret: { type: Type.STRING }
          },
          required: ["exam_pattern_tip", "recommended_phases", "top_scoring_secret"]
        }
      }
    });

    const parsed = JSON.parse(res.text || "{}");
    return NextResponse.json({
      strategy: {
        exam_pattern_tip: formatMathText(String(parsed.exam_pattern_tip || "")),
        recommended_phases: Array.isArray(parsed.recommended_phases)
          ? parsed.recommended_phases.map((p: any) => ({
              phase_name: formatMathText(String(p.phase_name || "")),
              goal: formatMathText(String(p.goal || "")),
              focus_items: Array.isArray(p.focus_items)
                ? p.focus_items.map((x: any) => formatMathText(String(x || ""))).filter(Boolean)
                : []
            }))
          : [],
        top_scoring_secret: formatMathText(String(parsed.top_scoring_secret || ""))
      }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not generate AI roadmap strategy";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
