import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

interface StudyTask {
  id: string;
  subject_name: string;
  subject_slug: string;
  task_type: "mistake_review" | "weak_chapter" | "high_yield_practice" | "timed_mock" | "flashcards_viva";
  title: string;
  duration_mins: number;
  href: string;
}

interface StudyDay {
  day_number: number;
  date_iso: string;
  label: string;
  focus_theme: string;
  total_mins: number;
  tasks: StudyTask[];
}

export async function GET() {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const plans = await query<any>(
      `select * from public.study_plans where user_id = $1 order by updated_at desc limit 10`,
      [profile.id]
    );

    return NextResponse.json({ plan: plans[0] || null, plans });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not load study plan";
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
    const examDateStr = String(body?.exam_date || "").trim() || "2027-02-20";
    const dailyHours = Math.max(1, Math.min(10, Number(body?.daily_hours) || 3));
    const planDays = [7, 14, 21].includes(Number(body?.plan_days)) ? Number(body?.plan_days) : 14;
    const focusSubjectIds: string[] = Array.isArray(body?.focus_subject_ids)
      ? body.focus_subject_ids.map(String).filter(Boolean)
      : [];

    const [subjects, allChapters, allTopics, allWeakTopics, allDueMistakes] = await Promise.all([
      query<{ id: string; name: string; slug: string }>(
        `select id, name, slug from public.subjects where is_active = true order by name asc`
      ),
      query<{
        subject_id: string;
        subject_name: string;
        subject_slug: string;
        chapter_id: string;
        chapter_name: string;
        q_marks: string;
      }>(
        `select s.id as subject_id, s.name as subject_name, s.slug as subject_slug,
                c.id as chapter_id, c.name as chapter_name, coalesce(sum(q.marks), 0)::text as q_marks
         from public.chapters c
         join public.subjects s on s.id = c.subject_id
         left join public.questions q on q.chapter_id = c.id and q.review_status = 'published'
         where c.review_status = 'published'
         group by s.id, s.name, s.slug, c.id, c.name
         order by coalesce(sum(q.marks), 0) desc, c.chapter_number asc`
      ),
      query<{
        subject_id: string;
        subject_name: string;
        subject_slug: string;
        topic_id: string;
        topic_name: string;
        chapter_name: string;
      }>(
        `select s.id as subject_id, s.name as subject_name, s.slug as subject_slug,
                t.id as topic_id, t.name as topic_name, c.name as chapter_name
         from public.topics t
         join public.chapters c on c.id = t.chapter_id
         join public.subjects s on s.id = c.subject_id
         where t.review_status = 'published' and c.review_status = 'published'
         order by c.chapter_number asc, t.topic_order asc`
      ).catch(() => []),
      query<{
        subject_id: string;
        subject_name: string;
        subject_slug: string;
        topic_id: string;
        topic_name: string;
        mastery_score: number;
      }>(
        `select s.id as subject_id, s.name as subject_name, s.slug as subject_slug,
                t.id as topic_id, t.name as topic_name, m.mastery_score
         from public.student_topic_mastery m
         join public.topics t on t.id = m.topic_id
         join public.chapters c on c.id = t.chapter_id
         join public.subjects s on s.id = c.subject_id
         where m.user_id = $1 and m.mastery_score < 80
         order by m.mastery_score asc`,
        [profile.id]
      ).catch(() => []),
      query<{
        subject_id: string;
        subject_name: string;
        subject_slug: string;
        chapter_name: string;
        cnt: string;
      }>(
        `select s.id as subject_id, s.name as subject_name, s.slug as subject_slug,
                coalesce(m.chapter_name, 'General') as chapter_name, count(*)::text as cnt
         from public.mistake_entries m
         join public.subjects s on s.id = m.subject_id
         where m.user_id = $1 and m.review_stage < 4
         group by s.id, s.name, s.slug, coalesce(m.chapter_name, 'General')
         order by count(*) desc`,
        [profile.id]
      ).catch(() => [])
    ]);

    const activeSubjects =
      focusSubjectIds.length > 0
        ? subjects.filter((s) => focusSubjectIds.includes(s.id))
        : subjects;
    const subjectPool = activeSubjects.length > 0 ? activeSubjects : subjects;
    const allowedIds = new Set(subjectPool.map((s) => s.id));

    // Strictly scope EVERY data pool to the selected subject(s)
    const filteredChapters = allChapters.filter((c) => allowedIds.has(c.subject_id));
    const filteredTopics = allTopics.filter((t) => allowedIds.has(t.subject_id));
    const weakTopics = allWeakTopics.filter((w) => allowedIds.has(w.subject_id));
    const dueMistakes = allDueMistakes.filter((m) => allowedIds.has(m.subject_id));

    const isSingleSubject = subjectPool.length === 1;
    const singleSubject = isSingleSubject ? subjectPool[0] : null;
    const targetMinsPerDay = Math.round(dailyHours * 60);
    const days: StudyDay[] = [];
    const today = new Date();

    for (let d = 0; d < planDays; d++) {
      const dt = new Date(today.getTime() + d * 86400000);
      const dateIso = dt.toISOString().slice(0, 10);
      const dayLabel = dt.toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short"
      });

      const isMockDay = (d + 1) % 7 === 0;
      const isSpacedReviewDay = d === 0 || (d + 1) % 3 === 0 || d === planDays - 1;
      const focusTheme = isMockDay
        ? "Full Timed Board Mock & Self-Audit"
        : d < Math.ceil(planDays * 0.45)
          ? "High-Weightage Chapters & Concept Mastery"
          : d < Math.ceil(planDays * 0.8)
            ? "Marks-Wise Flashcards, Numericals & Mistake Fixing"
            : "Final 1-Page Revision & High-Yield Drill";

      const tasks: StudyTask[] = [];
      let minsUsed = 0;

      // 1. Spaced Repetition Mistake Review (strictly for chosen subject(s))
      if (isSpacedReviewDay) {
        const mSub = dueMistakes[d % Math.max(1, dueMistakes.length)];
        const fallbackSub = singleSubject || subjectPool[d % subjectPool.length];
        tasks.push({
          id: `d${d}-mistake`,
          subject_name: mSub?.subject_name || fallbackSub?.name || "ICSE",
          subject_slug: mSub?.subject_slug || fallbackSub?.slug || "",
          task_type: "mistake_review",
          title: mSub
            ? `Fix ${mSub.cnt} Logged Mistake(s): ${mSub.chapter_name} (${mSub.subject_name})`
            : `Mistake Notebook Spaced Check-in (${fallbackSub?.name || "All Subjects"})`,
          duration_mins: 25,
          href: "/extras"
        });
        minsUsed += 25;
      }

      // 2. Weak topic AI Tutor + Voice Viva / Marks-Wise Flashcards drill
      if (weakTopics.length > 0 && minsUsed + 35 <= targetMinsPerDay) {
        const wt = weakTopics[d % weakTopics.length];
        tasks.push({
          id: `d${d}-weak`,
          subject_name: wt.subject_name,
          subject_slug: wt.subject_slug,
          task_type: "weak_chapter",
          title: `AI Tutor + Voice Viva: ${wt.topic_name} (Mastery ${wt.mastery_score}%)`,
          duration_mins: 35,
          href: `/tutor/${wt.topic_id}`
        });
        minsUsed += 35;
      } else if (filteredTopics.length > 0 && minsUsed + 35 <= targetMinsPerDay) {
        const ft = filteredTopics[d % filteredTopics.length];
        tasks.push({
          id: `d${d}-flash`,
          subject_name: ft.subject_name,
          subject_slug: ft.subject_slug,
          task_type: "flashcards_viva",
          title: `1M–4M Flashcards & Voice Viva: ${ft.topic_name} (${ft.chapter_name})`,
          duration_mins: 35,
          href: `/tutor/${ft.topic_id}`
        });
        minsUsed += 35;
      }

      // 3. Weekly Timed Mock Paper (strictly for chosen subject(s))
      if (isMockDay && subjectPool.length > 0) {
        const mockSub =
          singleSubject || subjectPool[Math.floor(d / 7) % subjectPool.length];
        const diffLabel = d >= 13 ? "Hard (Board Challenge)" : "Medium (Standard Board)";
        tasks.push({
          id: `d${d}-mock`,
          subject_name: mockSub.name,
          subject_slug: mockSub.slug,
          task_type: "timed_mock",
          title: `Full CISCE Blueprint Timed Mock: ${mockSub.name} — ${diffLabel}`,
          duration_mins: 120,
          href: `/exam-centre/model-papers?subject=${encodeURIComponent(mockSub.slug)}`
        });
        minsUsed += 120;
      }

      // 4. Fill remaining daily minutes with Subject-Specific High-Yield Chapters + 1-Page Revision + Important Qs
      let slotIdx = 0;
      while (minsUsed + 40 <= targetMinsPerDay && slotIdx < 4) {
        const ch =
          filteredChapters[(d * 2 + slotIdx) % Math.max(1, filteredChapters.length)];
        if (ch) {
          const isRevisionSlot = slotIdx % 2 === 1;
          tasks.push({
            id: `d${d}-ch-${slotIdx}`,
            subject_name: ch.subject_name,
            subject_slug: ch.subject_slug,
            task_type: "high_yield_practice",
            title: isRevisionSlot
              ? `1-Page Revision Sheet + 1M–4M Checks: ${ch.chapter_name}`
              : `High-Yield Chapter Drill: ${ch.chapter_name} (${
                  Number(ch.q_marks) > 0 ? `${ch.q_marks}m past weightage` : "Core Syllabus"
                })`,
            duration_mins: 45,
            href: isRevisionSlot
              ? `/extras/revision?subject=${encodeURIComponent(ch.subject_slug)}`
              : `/exam-centre/important?subject=${encodeURIComponent(ch.subject_slug)}`
          });
          minsUsed += 45;
        } else if (subjectPool.length > 0) {
          const fallbackSub = singleSubject || subjectPool[(d + slotIdx) % subjectPool.length];
          tasks.push({
            id: `d${d}-sub-${slotIdx}`,
            subject_name: fallbackSub.name,
            subject_slug: fallbackSub.slug,
            task_type: "high_yield_practice",
            title:
              slotIdx % 2 === 0
                ? `${fallbackSub.name}: Pattern Analysis & Important Questions`
                : `${fallbackSub.name}: One-Page Revision & Subject Roadmap Check`,
            duration_mins: 45,
            href:
              slotIdx % 2 === 0
                ? `/exam-centre/important?subject=${encodeURIComponent(fallbackSub.slug)}`
                : `/extras/roadmap?subject=${encodeURIComponent(fallbackSub.slug)}`
          });
          minsUsed += 45;
        } else {
          break;
        }
        slotIdx++;
      }

      days.push({
        day_number: d + 1,
        date_iso: dateIso,
        label: dayLabel,
        focus_theme: focusTheme,
        total_mins: minsUsed,
        tasks
      });
    }

    const title = singleSubject
      ? `${singleSubject.name} — ${planDays}-Day Focused ICSE Study Plan`
      : focusSubjectIds.length > 1
        ? `${subjectPool.map((s) => s.name).slice(0, 3).join(", ")}${
            subjectPool.length > 3 ? ` +${subjectPool.length - 3}` : ""
          } — ${planDays}-Day Study Plan`
        : `All ${subjectPool.length} Subjects — ${planDays}-Day ICSE Board Sprint`;

    const saved = await queryOne<any>(
      `insert into public.study_plans
         (user_id, title, exam_date, daily_hours, focus_subject_ids, plan_days_json, completed_task_ids)
       values ($1, $2, $3::date, $4, $5::jsonb, $6::jsonb, '[]'::jsonb)
       returning *`,
      [
        profile.id,
        title,
        examDateStr,
        dailyHours,
        JSON.stringify(subjectPool.map((s) => s.id)),
        JSON.stringify(days)
      ]
    );

    return NextResponse.json({ plan: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not generate study plan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const planId = String(body?.plan_id || "").trim();
    const taskId = String(body?.task_id || "").trim();
    if (!planId || !taskId) {
      return NextResponse.json({ error: "plan_id and task_id are required" }, { status: 400 });
    }

    const existing = await queryOne<any>(
      `select * from public.study_plans where id = $1 and user_id = $2`,
      [planId, profile.id]
    );
    if (!existing) {
      return NextResponse.json({ error: "Study plan not found" }, { status: 404 });
    }

    const currentCompleted: string[] = Array.isArray(existing.completed_task_ids)
      ? existing.completed_task_ids
      : [];
    const nextCompleted = currentCompleted.includes(taskId)
      ? currentCompleted.filter((x) => x !== taskId)
      : [...currentCompleted, taskId];

    const updated = await queryOne<any>(
      `update public.study_plans
       set completed_task_ids = $2::jsonb, updated_at = now()
       where id = $1 and user_id = $3
       returning *`,
      [planId, JSON.stringify(nextCompleted), profile.id]
    );

    return NextResponse.json({ plan: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not update task progress";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
