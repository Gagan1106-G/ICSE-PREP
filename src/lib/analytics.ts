import { query } from "@/lib/db";
import { getStorageApiUrl, storageFileExistsSync } from "@/lib/storage";
import type { MarkingSchemeStep, QuestionType, SolutionOrigin } from "@/types/database";

export interface ChapterAnalysisItem {
  chapter_id: string;
  chapter_number: number;
  chapter_name: string;
  subject_name: string;
  total_marks: number;
  avg_marks_per_paper: number;
  weightage_pct: number;
  question_count: number;
  competency_count: number;
  competency_pct: number;
  years_appeared: number[];
  marks_by_year: Record<number, number>;
  priority_tier: "High Priority" | "Medium Priority" | "Occasional";
}

export interface TopicAnalysisItem {
  topic_id: string;
  topic_name: string;
  chapter_id: string;
  chapter_name: string;
  subject_name: string;
  total_marks: number;
  question_count: number;
  years_appeared: number[];
  competency_count: number;
  diagram_count: number;
  priority_score: number;
  priority_tier: "Must-Master" | "High Yield" | "Good to Revise";
}

export interface QuestionTypeStat {
  question_type: QuestionType;
  count: number;
  total_marks: number;
  marks_pct: number;
}

export interface YearTrendItem {
  exam_year: number;
  paper_count: number;
  has_specimen: boolean;
  total_marks: number;
  question_count: number;
  competency_marks: number;
  competency_pct: number;
  numerical_count: number;
  diagram_count: number;
}

export interface ImportantQuestionItem {
  id: string;
  document_id: string;
  document_title: string;
  subject_name: string;
  exam_year: number;
  section: string;
  question_number: string;
  question_text: string;
  marks: number;
  question_type: QuestionType;
  is_competency_based: boolean;
  options: string[];
  correct_answer: string | null;
  marking_scheme_steps: MarkingSchemeStep[];
  solution_origin: SolutionOrigin;
  examiner_comments: string | null;
  diagram_signed_urls: string[];
  chapter_id: string | null;
  chapter_name: string | null;
  topic_id: string | null;
  topic_name: string | null;
  importance_score: number;
  priority_tier: "Must-Master" | "High Yield" | "Good to Revise";
  reason_badges: string[];
}

export interface SubjectPatternAnalytics {
  total_papers: number;
  board_paper_count: number;
  specimen_paper_count: number;
  years_covered: number[];
  total_questions: number;
  total_marks: number;
  overall_competency_pct: number;
  specimen_competency_pct: number | null;
  chapters: ChapterAnalysisItem[];
  topics: TopicAnalysisItem[];
  question_types: QuestionTypeStat[];
  year_trends: YearTrendItem[];
  important_questions: ImportantQuestionItem[];
  upcoming_insights: {
    top_chapters_share_pct: number;
    top_chapter_names: string[];
    dominant_question_types: string[];
    competency_trend_note: string;
    high_recurrence_topics: string[];
  };
}

interface RawPaperRow {
  id: string;
  subject_id: string;
  subject_name: string;
  doc_type: string;
  exam_year: number;
  title: string;
}

interface RawQuestionRow {
  id: string;
  document_id: string;
  document_title: string;
  doc_type: string;
  subject_id: string;
  subject_name: string;
  chapter_id: string | null;
  chapter_number: number | null;
  chapter_name: string | null;
  topic_id: string | null;
  topic_name: string | null;
  exam_year: number;
  section: string;
  question_number: string;
  question_text: string;
  marks: number;
  question_type: QuestionType;
  is_competency_based: boolean;
  options: string[] | null;
  correct_answer: string | null;
  marking_scheme_steps: MarkingSchemeStep[] | null;
  solution_origin: SolutionOrigin;
  examiner_comments: string | null;
  diagram_paths: string[] | null;
}

/**
 * Pure code-computed pattern analysis strictly from stored official published papers.
 * Never fabricates statistics, past years, or examiner trends.
 */
export async function computePatternAnalytics(
  subjectId: string | null
): Promise<SubjectPatternAnalytics> {
  const [papers, questions] = await Promise.all([
    query<RawPaperRow>(
      subjectId
        ? `select d.id, d.subject_id, s.name as subject_name, d.doc_type, d.exam_year, d.title
           from public.documents d
           join public.subjects s on s.id = d.subject_id
           where d.doc_type in ('board_paper', 'specimen_paper')
             and d.extraction_status = 'published'
             and d.subject_id = $1
           order by d.exam_year asc`
        : `select d.id, d.subject_id, s.name as subject_name, d.doc_type, d.exam_year, d.title
           from public.documents d
           join public.subjects s on s.id = d.subject_id
           where d.doc_type in ('board_paper', 'specimen_paper')
             and d.extraction_status = 'published'
           order by d.exam_year asc`,
      subjectId ? [subjectId] : []
    ),
    query<RawQuestionRow>(
      subjectId
        ? `select q.id, q.document_id, d.title as document_title, d.doc_type,
                  q.subject_id, s.name as subject_name,
                  q.chapter_id, c.chapter_number, c.name as chapter_name,
                  q.topic_id, t.name as topic_name,
                  q.exam_year, q.section, q.question_number, q.question_text,
                  q.marks, q.question_type, q.is_competency_based, q.options,
                  q.correct_answer, q.marking_scheme_steps, q.solution_origin,
                  q.examiner_comments, q.diagram_paths
           from public.questions q
           join public.documents d on d.id = q.document_id
           join public.subjects s on s.id = q.subject_id
           left join public.chapters c on c.id = q.chapter_id
           left join public.topics t on t.id = q.topic_id
           where q.review_status = 'published'
             and d.extraction_status = 'published'
             and d.doc_type in ('board_paper', 'specimen_paper')
             and q.subject_id = $1`
        : `select q.id, q.document_id, d.title as document_title, d.doc_type,
                  q.subject_id, s.name as subject_name,
                  q.chapter_id, c.chapter_number, c.name as chapter_name,
                  q.topic_id, t.name as topic_name,
                  q.exam_year, q.section, q.question_number, q.question_text,
                  q.marks, q.question_type, q.is_competency_based, q.options,
                  q.correct_answer, q.marking_scheme_steps, q.solution_origin,
                  q.examiner_comments, q.diagram_paths
           from public.questions q
           join public.documents d on d.id = q.document_id
           join public.subjects s on s.id = q.subject_id
           left join public.chapters c on c.id = q.chapter_id
           left join public.topics t on t.id = q.topic_id
           where q.review_status = 'published'
             and d.extraction_status = 'published'
             and d.doc_type in ('board_paper', 'specimen_paper')`,
      subjectId ? [subjectId] : []
    )
  ]);

  const totalPapers = papers.length;
  const boardPaperCount = papers.filter((p) => p.doc_type === "board_paper").length;
  const specimenPaperCount = papers.filter((p) => p.doc_type === "specimen_paper").length;
  const yearsCovered = Array.from(new Set(papers.map((p) => Number(p.exam_year)))).sort(
    (a, b) => a - b
  );

  let totalMarks = 0;
  let totalCompetencyMarks = 0;
  let specimenMarks = 0;
  let specimenCompetencyMarks = 0;

  const chapterAgg = new Map<
    string,
    {
      chapter_id: string;
      chapter_number: number;
      chapter_name: string;
      subject_name: string;
      total_marks: number;
      question_count: number;
      competency_count: number;
      years: Set<number>;
      marks_by_year: Record<number, number>;
    }
  >();

  const topicAgg = new Map<
    string,
    {
      topic_id: string;
      topic_name: string;
      chapter_id: string;
      chapter_name: string;
      subject_name: string;
      total_marks: number;
      question_count: number;
      years: Set<number>;
      competency_count: number;
      diagram_count: number;
    }
  >();

  const typeAgg = new Map<QuestionType, { count: number; total_marks: number }>();
  const yearAgg = new Map<
    number,
    {
      paperIds: Set<string>;
      has_specimen: boolean;
      total_marks: number;
      question_count: number;
      competency_marks: number;
      numerical_count: number;
      diagram_count: number;
    }
  >();

  for (const q of questions) {
    const marks = Math.max(0, Number(q.marks) || 0);
    const yr = Number(q.exam_year);
    totalMarks += marks;
    if (q.is_competency_based) totalCompetencyMarks += marks;
    if (q.doc_type === "specimen_paper") {
      specimenMarks += marks;
      if (q.is_competency_based) specimenCompetencyMarks += marks;
    }

    // Chapter aggregation
    if (q.chapter_id && q.chapter_name) {
      const existing = chapterAgg.get(q.chapter_id) ?? {
        chapter_id: q.chapter_id,
        chapter_number: Number(q.chapter_number) || 0,
        chapter_name: q.chapter_name,
        subject_name: q.subject_name,
        total_marks: 0,
        question_count: 0,
        competency_count: 0,
        years: new Set<number>(),
        marks_by_year: {}
      };
      existing.total_marks += marks;
      existing.question_count += 1;
      if (q.is_competency_based) existing.competency_count += 1;
      existing.years.add(yr);
      existing.marks_by_year[yr] = Math.round(((existing.marks_by_year[yr] || 0) + marks) * 10) / 10;
      chapterAgg.set(q.chapter_id, existing);
    }

    // Topic aggregation
    if (q.topic_id && q.topic_name && q.chapter_id && q.chapter_name) {
      const existing = topicAgg.get(q.topic_id) ?? {
        topic_id: q.topic_id,
        topic_name: q.topic_name,
        chapter_id: q.chapter_id,
        chapter_name: q.chapter_name,
        subject_name: q.subject_name,
        total_marks: 0,
        question_count: 0,
        years: new Set<number>(),
        competency_count: 0,
        diagram_count: 0
      };
      existing.total_marks += marks;
      existing.question_count += 1;
      existing.years.add(yr);
      if (q.is_competency_based) existing.competency_count += 1;
      if ((q.diagram_paths?.length ?? 0) > 0 || q.question_type === "diagram") {
        existing.diagram_count += 1;
      }
      topicAgg.set(q.topic_id, existing);
    }

    // Question type aggregation
    const tStat = typeAgg.get(q.question_type) ?? { count: 0, total_marks: 0 };
    tStat.count += 1;
    tStat.total_marks += marks;
    typeAgg.set(q.question_type, tStat);

    // Year trend aggregation
    const yStat = yearAgg.get(yr) ?? {
      paperIds: new Set<string>(),
      has_specimen: false,
      total_marks: 0,
      question_count: 0,
      competency_marks: 0,
      numerical_count: 0,
      diagram_count: 0
    };
    yStat.paperIds.add(q.document_id);
    if (q.doc_type === "specimen_paper") yStat.has_specimen = true;
    yStat.total_marks += marks;
    yStat.question_count += 1;
    if (q.is_competency_based) yStat.competency_marks += marks;
    if (q.question_type === "numerical") yStat.numerical_count += 1;
    if ((q.diagram_paths?.length ?? 0) > 0 || q.question_type === "diagram") {
      yStat.diagram_count += 1;
    }
    yearAgg.set(yr, yStat);
  }

  // Finalize Chapters sorted by total_marks desc
  const rawChapters = Array.from(chapterAgg.values()).sort((a, b) => b.total_marks - a.total_marks);
  const chapters: ChapterAnalysisItem[] = rawChapters.map((ch, idx) => {
    const weightagePct = totalMarks > 0 ? Math.round((ch.total_marks / totalMarks) * 1000) / 10 : 0;
    const avgMarksPerPaper =
      totalPapers > 0 ? Math.round((ch.total_marks / totalPapers) * 10) / 10 : 0;
    const priorityTier =
      idx < Math.max(2, Math.ceil(rawChapters.length * 0.35))
        ? "High Priority"
        : idx < Math.ceil(rawChapters.length * 0.7)
          ? "Medium Priority"
          : "Occasional";

    return {
      chapter_id: ch.chapter_id,
      chapter_number: ch.chapter_number,
      chapter_name: ch.chapter_name,
      subject_name: ch.subject_name,
      total_marks: Math.round(ch.total_marks * 10) / 10,
      avg_marks_per_paper: avgMarksPerPaper,
      weightage_pct: weightagePct,
      question_count: ch.question_count,
      competency_count: ch.competency_count,
      competency_pct:
        ch.question_count > 0 ? Math.round((ch.competency_count / ch.question_count) * 100) : 0,
      years_appeared: Array.from(ch.years).sort((a, b) => a - b),
      marks_by_year: ch.marks_by_year,
      priority_tier: priorityTier
    };
  });

  const chapterRankMap = new Map(chapters.map((c) => [c.chapter_id, c]));

  // Finalize Topics sorted by deterministic priority score
  const rawTopics = Array.from(topicAgg.values())
    .map((tp) => {
      const yearsArr = Array.from(tp.years).sort((a, b) => a - b);
      const priorityScore =
        yearsArr.length * 30 + Math.round(tp.total_marks * 4) + tp.competency_count * 5;
      return { ...tp, yearsArr, priorityScore };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const topics: TopicAnalysisItem[] = rawTopics.map((tp, idx) => {
    const tier: TopicAnalysisItem["priority_tier"] =
      tp.yearsArr.length >= 2 || idx < Math.max(3, Math.ceil(rawTopics.length * 0.25))
        ? "Must-Master"
        : idx < Math.ceil(rawTopics.length * 0.65)
          ? "High Yield"
          : "Good to Revise";

    return {
      topic_id: tp.topic_id,
      topic_name: tp.topic_name,
      chapter_id: tp.chapter_id,
      chapter_name: tp.chapter_name,
      subject_name: tp.subject_name,
      total_marks: Math.round(tp.total_marks * 10) / 10,
      question_count: tp.question_count,
      years_appeared: tp.yearsArr,
      competency_count: tp.competency_count,
      diagram_count: tp.diagram_count,
      priority_score: tp.priorityScore,
      priority_tier: tier
    };
  });

  const topicRankMap = new Map(topics.map((t) => [t.topic_id, t]));

  // Finalize Question Types
  const questionTypes: QuestionTypeStat[] = Array.from(typeAgg.entries())
    .map(([question_type, st]) => ({
      question_type,
      count: st.count,
      total_marks: Math.round(st.total_marks * 10) / 10,
      marks_pct: totalMarks > 0 ? Math.round((st.total_marks / totalMarks) * 1000) / 10 : 0
    }))
    .sort((a, b) => b.total_marks - a.total_marks);

  // Finalize Year Trends
  const yearTrends: YearTrendItem[] = Array.from(yearAgg.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([exam_year, st]) => ({
      exam_year,
      paper_count: st.paperIds.size,
      has_specimen: st.has_specimen,
      total_marks: Math.round(st.total_marks * 10) / 10,
      question_count: st.question_count,
      competency_marks: Math.round(st.competency_marks * 10) / 10,
      competency_pct:
        st.total_marks > 0 ? Math.round((st.competency_marks / st.total_marks) * 100) : 0,
      numerical_count: st.numerical_count,
      diagram_count: st.diagram_count
    }));

  // Rank Important Questions deterministically
  const importantQuestions: ImportantQuestionItem[] = questions
    .map((q) => {
      const chInfo = q.chapter_id ? chapterRankMap.get(q.chapter_id) : null;
      const tpInfo = q.topic_id ? topicRankMap.get(q.topic_id) : null;
      const marks = Number(q.marks) || 1;

      let score = marks * 10;
      const reasons: string[] = [];

      if (tpInfo && tpInfo.years_appeared.length >= 2) {
        score += tpInfo.years_appeared.length * 18;
        reasons.push(`Recurring Topic (${tpInfo.years_appeared.length} yrs)`);
      } else if (tpInfo && tpInfo.priority_tier === "Must-Master") {
        score += 18;
        reasons.push("High-Yield Topic");
      }

      if (chInfo && chInfo.priority_tier === "High Priority") {
        score += 15;
        reasons.push(`Top Chapter (${chInfo.weightage_pct}% wt.)`);
      }

      if (q.is_competency_based) {
        score += 16;
        reasons.push("Competency-Aligned");
      }

      if (marks >= 3) {
        score += 12;
        reasons.push(`${marks}-Mark Board Core`);
      }

      if (q.doc_type === "specimen_paper") {
        score += 14;
        reasons.push("2027 Specimen Blueprint");
      }

      if ((q.diagram_paths?.length ?? 0) > 0) {
        score += 8;
        reasons.push("Diagram-Based");
      }

      const priorityTier: ImportantQuestionItem["priority_tier"] =
        score >= 60 ? "Must-Master" : score >= 35 ? "High Yield" : "Good to Revise";

      return {
        id: q.id,
        document_id: q.document_id,
        document_title: q.document_title,
        subject_name: q.subject_name,
        exam_year: Number(q.exam_year),
        section: q.section,
        question_number: q.question_number,
        question_text: q.question_text,
        marks,
        question_type: q.question_type,
        is_competency_based: Boolean(q.is_competency_based),
        options: Array.isArray(q.options) ? q.options : [],
        correct_answer: q.correct_answer,
        marking_scheme_steps: Array.isArray(q.marking_scheme_steps) ? q.marking_scheme_steps : [],
        solution_origin: q.solution_origin,
        examiner_comments: q.examiner_comments,
        diagram_signed_urls: (q.diagram_paths || [])
          .filter((p) => storageFileExistsSync("question-diagrams", p))
          .map((p) => getStorageApiUrl("question-diagrams", p)),
        chapter_id: q.chapter_id,
        chapter_name: q.chapter_name,
        topic_id: q.topic_id,
        topic_name: q.topic_name,
        importance_score: score,
        priority_tier: priorityTier,
        reason_badges: reasons.slice(0, 3)
      };
    })
    .sort((a, b) => b.importance_score - a.importance_score || b.marks - a.marks);

  const overallCompetencyPct =
    totalMarks > 0 ? Math.round((totalCompetencyMarks / totalMarks) * 100) : 0;
  const specimenCompetencyPct =
    specimenMarks > 0 ? Math.round((specimenCompetencyMarks / specimenMarks) * 100) : null;

  const topChapters = chapters.slice(0, Math.min(4, chapters.length));
  const topChaptersSharePct = Math.round(
    topChapters.reduce((sum, c) => sum + c.weightage_pct, 0)
  );

  const competencyTrendNote =
    specimenCompetencyPct !== null
      ? `Uploaded Specimen Paper allocates ${specimenCompetencyPct}% of marks to competency-based questions vs. ${overallCompetencyPct}% overall across your library.`
      : yearTrends.length >= 2
        ? `Competency-based marks moved from ${yearTrends[0].competency_pct}% (${yearTrends[0].exam_year}) to ${yearTrends[yearTrends.length - 1].competency_pct}% (${yearTrends[yearTrends.length - 1].exam_year}).`
        : `${overallCompetencyPct}% of marks in your uploaded paper(s) are competency-based. Upload more years + the 2027 Specimen Paper to sharpen multi-year trend detection.`;

  return {
    total_papers: totalPapers,
    board_paper_count: boardPaperCount,
    specimen_paper_count: specimenPaperCount,
    years_covered: yearsCovered,
    total_questions: questions.length,
    total_marks: Math.round(totalMarks * 10) / 10,
    overall_competency_pct: overallCompetencyPct,
    specimen_competency_pct: specimenCompetencyPct,
    chapters,
    topics,
    question_types: questionTypes,
    year_trends: yearTrends,
    important_questions: importantQuestions,
    upcoming_insights: {
      top_chapters_share_pct: topChaptersSharePct,
      top_chapter_names: topChapters.map((c) => c.chapter_name),
      dominant_question_types: questionTypes.slice(0, 3).map((qt) => qt.question_type),
      competency_trend_note: competencyTrendNote,
      high_recurrence_topics: topics.slice(0, 5).map((t) => t.topic_name)
    }
  };
}
