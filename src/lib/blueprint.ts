import { GoogleGenAI, Type } from "@google/genai";
import { computePatternAnalytics, type ImportantQuestionItem } from "@/lib/analytics";
import { query, queryOne } from "@/lib/db";
import { DIFFICULTY_META, formatMathText, type DifficultyLevel } from "@/lib/utils";
import type { MarkingSchemeStep, QuestionType } from "@/types/database";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export interface MarksSlotCount {
  marks: number;
  count: number;
}

export interface SectionBlueprint {
  section: string;
  offered_marks: number;
  attemptable_marks: number;
  attempt_count: number | null;
  question_count: number;
  marks_breakdown: MarksSlotCount[];
  slots: {
    question_number: string;
    marks: number;
    question_type: QuestionType;
  }[];
}

export interface SubjectPaperBlueprint {
  subject_id: string;
  subject_name: string;
  subject_slug: string;
  cisce_code: string | null;
  reference_paper_id: string;
  reference_paper_title: string;
  reference_paper_year: number;
  reference_doc_type: string;
  total_papers_analyzed: number;
  years_covered: number[];
  total_marks: number;
  duration_mins: number;
  sections: SectionBlueprint[];
}

export interface GeneratedPaperQuestion {
  id: string;
  section: string;
  question_number: string;
  marks: number;
  question_type: string;
  is_competency_based: boolean;
  chapter_name: string | null;
  topic_name: string | null;
  question_text: string;
  options: string[];
  diagram_signed_urls: string[];
  why_high_yield: string;
  reason_badges: string[];
  source_year: number | null;
  source_paper_title: string | null;
  content_origin: "official_cisce" | "ai_practice";
  solution_origin: string;
  board_answer: string | null;
  marking_scheme_steps: MarkingSchemeStep[];
  examiner_comments: string | null;
}

export interface GeneratedImportantPaper {
  id?: string;
  title: string;
  subtitle: string;
  subject_id: string;
  subject_name: string;
  cisce_code: string | null;
  difficulty: DifficultyLevel;
  mode: "official_compiled" | "ai_pattern_paper";
  content_origin: "official_cisce" | "ai_practice";
  total_marks: number;
  duration_mins: number;
  total_papers_analyzed: number;
  years_covered: number[];
  reference_blueprint_title: string;
  overall_competency_pct: number;
  top_focus_chapters: string[];
  sections: {
    section: string;
    offered_marks: number;
    attemptable_marks: number;
    section_marks_label: string;
    instructions: string;
    shared_passage?: string | null;
    questions: GeneratedPaperQuestion[];
  }[];
}

interface RefPaperRow {
  id: string;
  title: string;
  exam_year: number;
  doc_type: string;
  paper_meta: { total_marks?: number; duration_mins?: number } | null;
}

interface RefQuestionRow {
  section: string;
  question_number: string;
  marks: number;
  question_type: QuestionType;
}

const ROMAN_MAP: Record<string, number> = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10,
  xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16, xvii: 17, xviii: 18, xix: 19, xx: 20,
  xxi: 21, xxii: 22, xxiii: 23, xxiv: 24, xxv: 25
};

export function cleanQuestionNumber(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/^(?:question\s*|q+\.?\s*)+/i, "")
    .replace(/\.$/, "")
    .trim();
}

/**
 * Strips leaked source question prefixes like "Question 8 (iii) " or "(v) " from extracted stems.
 */
export function cleanExtractedQuestionText(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/^Question\s+\d+\s*(?:\([ivxlcdma-z0-9]+\)\s*)*[:.\-]?\s*/i, "")
    .replace(/^Q\.?\s*\d+\s*(?:\([ivxlcdma-z0-9]+\)\s*)+[:.\-]?\s*/i, "")
    .trim();
}

function parseQuestionSortKey(raw: string): [number, number, string] {
  const cleaned = cleanQuestionNumber(raw).toLowerCase();
  const mainMatch = cleaned.match(/^(\d+)/);
  const mainNum = mainMatch ? parseInt(mainMatch[1], 10) : 999;

  const subMatch = cleaned.match(/\(([a-z0-9]+)\)/);
  let subNum = 0;
  if (subMatch) {
    const token = subMatch[1];
    if (ROMAN_MAP[token] !== undefined) {
      subNum = ROMAN_MAP[token];
    } else if (/^\d+$/.test(token)) {
      subNum = parseInt(token, 10);
    } else if (token.length === 1) {
      subNum = token.charCodeAt(0) - 96;
    }
  }
  return [mainNum, subNum, cleaned];
}

export function compareQuestionNumbers(a: string, b: string): number {
  const ka = parseQuestionSortKey(a);
  const kb = parseQuestionSortKey(b);
  if (ka[0] !== kb[0]) return ka[0] - kb[0];
  if (ka[1] !== kb[1]) return ka[1] - kb[1];
  return ka[2].localeCompare(kb[2]);
}

/**
 * Strips duplicate MCQ options whether they appear on separate lines OR inline on the same line
 * (e.g. "...underwent: (a) active transport (b) transpiration (c) exosmosis (d) endosmosis").
 */
export function stripDuplicateInlineOptions(text: string, options: string[]): string {
  if (!options || options.length < 2) return text;

  // 1. Strip full-line option blocks
  let cleaned = text
    .split("\n")
    .filter((line) => !/^\([a-d]\)\s+/i.test(line.trim()))
    .join("\n")
    .trim();

  // 2. Strip same-line inline "(a) ... (b) ... (c) ... (d) ..." tail
  const inlineOptIdx = cleaned.search(/\s*\(a\)\s+.+\(b\)\s+/i);
  if (inlineOptIdx > 12) {
    cleaned = cleaned.slice(0, inlineOptIdx).trim();
  }

  return cleaned.length > 0 ? cleaned : text;
}

/**
 * Strips boilerplate CISCE lead-ins before fingerprinting so near-identical questions
 * (like "Name the following: A defect in our eyes..." vs "Give the biological term: A defect in our eye...")
 * are cleanly deduplicated.
 */
function normalizeQuestionFingerprint(text: string, options: string[]): string {
  const stem = cleanExtractedQuestionText(stripDuplicateInlineOptions(text, options))
    .toLowerCase()
    .replace(
      /^(?:name the following|give the biological\s*\/?\s*technical terms? for the following|give a geographical reason for the following|give one reason to explain each of the following|give a reason for each of the following statements|choose the odd (?:one|term) out from (?:the|each of the) following[^:]*|state the exact location of the following)[:.\-\s]*/i,
      ""
    )
    .replace(/\beyes\b/g, "eye")
    .replace(/\bsoils\b/g, "soil")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return stem.slice(0, 120);
}

/**
 * Detects official past questions that cannot be answered standalone because their required
 * diagram, topo map, unseen passage, climate table, or parent sub-part is missing.
 */
function isContextDependentOrphan(q: ImportantQuestionItem): boolean {
  const text = q.question_text || "";
  const lower = text.toLowerCase();

  // 1. Missing diagram / picture / map / geometric figure / circuit / history portrait
  const needsVisual =
    /\b(diagram given below|diagram below|above diagram|picture given below|picture below|following picture|image given below|schematic representation|copy the diagram|map extract|grid square|shaded area labelled|river marked [a-z]|port city marked [a-z]|soil marked as [a-z]|depicted here|shown in the picture|in the given figure|adjoining figure|figure given alongside|figure shown|circuit shown|ray diagram shown|identify the personality|identify the leader|identify the monument|study the picture)\b/i.test(
      text
    );
  if (needsVisual && q.diagram_signed_urls.length === 0) {
    return true;
  }

  // 2. Missing climate data table ("Study the climatic data of station X" without actual numbers)
  if (
    /\bstation\s*x\b/i.test(text) &&
    !/(jan|feb|temp|rainfall).*\d+/i.test(text)
  ) {
    return true;
  }

  // 3. Orphaned sub-parts referencing a missing earlier part (e.g. "mentioned in (a)", "this state", "this method")
  if (
    /\b(mentioned in \([a-z0-9]+\)|mentioned by you|crop mentioned|component mentioned|method mentioned|in this state|by this project|on which river is this project|which of the two,\s*a or b|this form of energy|this method helps|this method may be|why is it called a ['‘]shore-based)/i.test(
      lower
    )
  ) {
    return true;
  }

  // 4. Orphaned Comprehension or Literature extract questions without the passage/extract
  if (
    /\b(in the passage|from the passage|based on the passage|mood of the passage|why did the narrator|what did the narrator|read the extract|in the extract|from the extract|who is the speaker|spoken to whom|where are they at this moment|what does ['‘]it['’] refer to)\b/i.test(
      lower
    ) &&
    text.length < 420
  ) {
    return true;
  }

  return false;
}

/**
 * Computes accurate attemptable marks & instructions for both standard Science/Math papers
 * AND Language papers (Composition 20m/100m offered, Letters 10m/20m offered, Notice & Email 10m compulsory).
 */
function inferSectionAttemptRules(
  secName: string,
  secIdx: number,
  offeredMarks: number,
  marksBreakdown: MarksSlotCount[],
  slotCount: number,
  remainingMarks: number,
  totalMarks: number,
  subjectSlug: string
): { attemptableMarks: number; attemptCount: number | null; customInstruction: string | null } {
  const lowerSec = secName.toLowerCase();

  // English Language / Second Language (Kannada) specific CISCE structure
  if (subjectSlug.includes("english-language") || subjectSlug === "kannada") {
    if (lowerSec.includes("composition") || (marksBreakdown.length === 1 && marksBreakdown[0].marks >= 15 && slotCount >= 3)) {
      const unit = marksBreakdown[0]?.marks || 20;
      return {
        attemptableMarks: unit,
        attemptCount: 1,
        customInstruction: `Write a composition on any ONE of the following (${unit} Marks).`
      };
    }
    if (lowerSec.includes("letter") || (marksBreakdown.length === 1 && marksBreakdown[0].marks === 10 && slotCount === 2)) {
      return {
        attemptableMarks: 10,
        attemptCount: 1,
        customInstruction: "Select any ONE of the following letters (10 Marks)."
      };
    }
    if (lowerSec.includes("notice") || lowerSec.includes("email")) {
      return {
        attemptableMarks: offeredMarks,
        attemptCount: null,
        customInstruction: `Attempt BOTH questions from this section (${offeredMarks} Marks total).`
      };
    }
    if (lowerSec.includes("comprehension") || lowerSec.includes("grammar")) {
      return {
        attemptableMarks: Math.min(offeredMarks, 40),
        attemptCount: null,
        customInstruction: "Read the passage carefully and answer all questions from this section."
      };
    }
  }

  // History & Civics: Part I (30m compulsory) + Part II Sec A Civics (20m of 30m) + Part II Sec B History (30m of 50m)
  if (subjectSlug === "history-civics") {
    if (lowerSec.includes("part i") && !lowerSec.includes("part ii")) {
      return {
        attemptableMarks: Math.min(offeredMarks, 30),
        attemptCount: null,
        customInstruction: "Attempt all questions from Part I (30 Marks compulsory)."
      };
    }
    if (lowerSec.includes("civics") || (secIdx === 1 && offeredMarks >= 25 && offeredMarks <= 35)) {
      return {
        attemptableMarks: Math.min(offeredMarks, 20),
        attemptCount: 2,
        customInstruction: "Attempt any TWO questions from Section A (Civics — 20 Marks)."
      };
    }
    if (lowerSec.includes("history") || (secIdx === 2 && offeredMarks >= 40)) {
      return {
        attemptableMarks: Math.min(offeredMarks, 30),
        attemptCount: 3,
        customInstruction: "Attempt any THREE questions from Section B (History — 30 Marks)."
      };
    }
  }

  // English Literature: Section A (16m MCQs) + Sections B (Drama), C (Prose), D (Poetry) — 1 from each + 1 extra = 64m
  if (subjectSlug === "english-literature") {
    if (secIdx === 0 || lowerSec.includes("section a")) {
      return {
        attemptableMarks: Math.min(offeredMarks, 16),
        attemptCount: null,
        customInstruction: "Attempt all questions from Section A (16 Marks compulsory)."
      };
    }
    return {
      attemptableMarks: Math.min(offeredMarks, 16),
      attemptCount: 1,
      customInstruction:
        "Attempt at least ONE extract from each of Sections B, C, and D, plus ONE additional extract from any section (4 × 16 = 64 Marks)."
    };
  }

  // Standard ICSE 2-section papers (Physics, Chemistry, Biology, Maths, Computer, Geography)
  let attemptableMarks = offeredMarks;
  let attemptCount: number | null = null;

  if (secIdx === 0) {
    attemptableMarks = Math.min(offeredMarks, totalMarks);
  } else if (offeredMarks > remainingMarks && remainingMarks > 0) {
    attemptableMarks = remainingMarks;
    if (marksBreakdown.length === 1 && marksBreakdown[0].marks > 0) {
      const exactCount = Math.round(attemptableMarks / marksBreakdown[0].marks);
      if (exactCount > 0 && exactCount < slotCount) {
        attemptCount = exactCount;
      }
    }
  }

  return { attemptableMarks, attemptCount, customInstruction: null };
}

/**
 * Inspects the subject's uploaded published papers (preferring the latest Specimen Paper,
 * otherwise the most recent Board Paper) to extract the exact deduplicated, naturally sorted
 * section & marks blueprint for that specific ICSE subject.
 */
export async function computeSubjectPaperBlueprint(
  subjectId: string
): Promise<SubjectPaperBlueprint | null> {
  const subject = await queryOne<{
    id: string;
    name: string;
    slug: string;
    cisce_code: string | null;
  }>(`select id, name, slug, cisce_code from public.subjects where id = $1`, [subjectId]);

  if (!subject) return null;

  const papers = await query<RefPaperRow>(
    `select id, title, exam_year, doc_type, paper_meta
     from public.documents
     where subject_id = $1
       and doc_type in ('board_paper', 'specimen_paper')
       and extraction_status = 'published'
     order by
       case when doc_type = 'specimen_paper' then 0 else 1 end asc,
       exam_year desc`,
    [subjectId]
  );

  if (papers.length === 0) return null;

  const refPaper = papers[0];
  const yearsCovered = Array.from(new Set(papers.map((p) => Number(p.exam_year)))).sort(
    (a, b) => a - b
  );

  const refQuestions = await query<RefQuestionRow>(
    `select section, question_number, marks, question_type
     from public.questions
     where document_id = $1
       and review_status = 'published'`,
    [refPaper.id]
  );

  if (refQuestions.length === 0) return null;

  const seenSlots = new Set<string>();
  const sectionOrder: string[] = [];
  const sectionMap = new Map<
    string,
    {
      offered_marks: number;
      marksCount: Map<number, number>;
      slots: { question_number: string; marks: number; question_type: QuestionType }[];
    }
  >();

  for (const rq of refQuestions) {
    let sec = (rq.section || "Section A").trim();
    const cleanedNum = cleanQuestionNumber(rq.question_number);

    // Auto-split English Language papers that were extracted under a single "General" section
    if (
      subject.slug === "english-language" &&
      sec.toLowerCase() === "general"
    ) {
      if (/^1\b/.test(cleanedNum)) sec = "Section A: Composition";
      else if (/^2\b/.test(cleanedNum)) sec = "Section B: Letters";
      else if (/^3\b/.test(cleanedNum)) sec = "Section C: Notice and Email";
      else sec = "Section D: Comprehension and Grammar";
    }

    const slotKey = `${sec.toLowerCase()}::${cleanedNum.toLowerCase()}`;
    if (seenSlots.has(slotKey)) continue;
    seenSlots.add(slotKey);

    const marks = Math.max(1, Number(rq.marks) || 1);

    if (!sectionMap.has(sec)) {
      sectionOrder.push(sec);
      sectionMap.set(sec, {
        offered_marks: 0,
        marksCount: new Map<number, number>(),
        slots: []
      });
    }

    const entry = sectionMap.get(sec)!;
    entry.offered_marks = Math.round((entry.offered_marks + marks) * 10) / 10;
    entry.marksCount.set(marks, (entry.marksCount.get(marks) || 0) + 1);
    entry.slots.push({
      question_number: cleanedNum,
      marks,
      question_type: rq.question_type
    });
  }

  sectionOrder.sort((a, b) => a.localeCompare(b));

  const metaMarks = Number(refPaper.paper_meta?.total_marks) || 0;
  const defaultDur = subject.slug === "mathematics" || subject.slug === "kannada" ? 180 : 120;
  const metaDuration = Number(refPaper.paper_meta?.duration_mins) || defaultDur;

  const rawOfferedSum = sectionOrder.reduce(
    (sum, sec) => sum + (sectionMap.get(sec)?.offered_marks || 0),
    0
  );
  const totalMarks = metaMarks > 0 ? metaMarks : Math.round(rawOfferedSum);

  let remainingMarks = totalMarks;

  const sections: SectionBlueprint[] = sectionOrder.map((sec, idx) => {
    const entry = sectionMap.get(sec)!;
    entry.slots.sort((a, b) => compareQuestionNumbers(a.question_number, b.question_number));

    const marksBreakdown: MarksSlotCount[] = Array.from(entry.marksCount.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([marks, count]) => ({ marks, count }));

    const rules = inferSectionAttemptRules(
      sec,
      idx,
      entry.offered_marks,
      marksBreakdown,
      entry.slots.length,
      remainingMarks,
      totalMarks,
      subject.slug
    );

    remainingMarks = Math.max(0, remainingMarks - rules.attemptableMarks);

    return {
      section: sec,
      offered_marks: entry.offered_marks,
      attemptable_marks: rules.attemptableMarks,
      attempt_count: rules.attemptCount,
      question_count: entry.slots.length,
      marks_breakdown: marksBreakdown,
      slots: entry.slots
    };
  });

  return {
    subject_id: subject.id,
    subject_name: subject.name,
    subject_slug: subject.slug,
    cisce_code: subject.cisce_code,
    reference_paper_id: refPaper.id,
    reference_paper_title: refPaper.title,
    reference_paper_year: Number(refPaper.exam_year),
    reference_doc_type: refPaper.doc_type,
    total_papers_analyzed: papers.length,
    years_covered: yearsCovered,
    total_marks: totalMarks,
    duration_mins: metaDuration,
    sections
  };
}

function difficultyWeightedScore(q: ImportantQuestionItem, difficulty: DifficultyLevel): number {
  let score = q.importance_score;
  if (isContextDependentOrphan(q)) {
    score -= 200;
  }

  if (difficulty === "hard") {
    if (q.is_competency_based) score += 28;
    if (q.question_type === "numerical" || q.question_type === "assertion_reason") score += 22;
    if (q.question_type === "structured" || q.question_type === "diagram") score += 12;
  } else if (difficulty === "easy") {
    if (!q.is_competency_based) score += 24;
    if (q.question_type === "short_answer" || q.question_type === "mcq") score += 12;
    if (q.question_type === "numerical") score -= 12;
  }
  return score;
}

/**
 * Compiles a full subject-pattern question paper from unique, self-contained official past
 * important questions, weighted by the chosen difficulty level (easy / medium / hard).
 */
export async function assembleOfficialImportantPaper(
  subjectId: string,
  difficulty: DifficultyLevel = "medium"
): Promise<GeneratedImportantPaper | null> {
  const [blueprint, analytics] = await Promise.all([
    computeSubjectPaperBlueprint(subjectId),
    computePatternAnalytics(subjectId)
  ]);

  if (!blueprint || analytics.important_questions.length === 0) return null;

  const seenFingerprints = new Set<string>();
  const cleanPool: ImportantQuestionItem[] = [];
  const fallbackOrphanPool: ImportantQuestionItem[] = [];

  for (const q of analytics.important_questions) {
    const fp = normalizeQuestionFingerprint(q.question_text, q.options);
    if (!fp || seenFingerprints.has(fp)) continue;
    seenFingerprints.add(fp);

    if (isContextDependentOrphan(q)) {
      fallbackOrphanPool.push(q);
    } else {
      cleanPool.push(q);
    }
  }

  cleanPool.sort(
    (a, b) => difficultyWeightedScore(b, difficulty) - difficultyWeightedScore(a, difficulty)
  );
  fallbackOrphanPool.sort(
    (a, b) => difficultyWeightedScore(b, difficulty) - difficultyWeightedScore(a, difficulty)
  );

  const usedIds = new Set<string>();

  const findInPool = (
    pool: ImportantQuestionItem[],
    secLower: string,
    targetMarks: number,
    targetType: QuestionType
  ): ImportantQuestionItem | null => {
    let match = pool.find(
      (q) =>
        !usedIds.has(q.id) &&
        q.section.trim().toLowerCase() === secLower &&
        q.marks === targetMarks &&
        q.question_type === targetType
    );

    if (!match) {
      match = pool.find(
        (q) =>
          !usedIds.has(q.id) &&
          q.section.trim().toLowerCase() === secLower &&
          q.marks === targetMarks
      );
    }

    if (!match) {
      match = pool.find((q) => !usedIds.has(q.id) && q.marks === targetMarks);
    }

    return match ?? null;
  };

  const pickBestForSlot = (
    section: string,
    targetMarks: number,
    targetType: QuestionType
  ): ImportantQuestionItem | null => {
    const secLower = section.toLowerCase();

    // Always prefer self-contained questions with no missing diagrams/passages
    let match = findInPool(cleanPool, secLower, targetMarks, targetType);

    if (!match) {
      const candidates = cleanPool.filter((q) => !usedIds.has(q.id));
      candidates.sort(
        (a, b) =>
          Math.abs(a.marks - targetMarks) - Math.abs(b.marks - targetMarks) ||
          difficultyWeightedScore(b, difficulty) - difficultyWeightedScore(a, difficulty)
      );
      if (candidates[0] && Math.abs(candidates[0].marks - targetMarks) <= 1) {
        match = candidates[0];
      }
    }

    // Only touch fallbackOrphanPool if literally no clean question matches this marks slot
    if (!match) {
      match = findInPool(fallbackOrphanPool, secLower, targetMarks, targetType);
    }

    if (!match) {
      const allLeft = [...cleanPool, ...fallbackOrphanPool].filter((q) => !usedIds.has(q.id));
      allLeft.sort(
        (a, b) =>
          Math.abs(a.marks - targetMarks) - Math.abs(b.marks - targetMarks) ||
          difficultyWeightedScore(b, difficulty) - difficultyWeightedScore(a, difficulty)
      );
      match = allLeft[0] ?? null;
    }

    if (match) usedIds.add(match.id);
    return match;
  };

  let remainingMarks = blueprint.total_marks;

  const compiledSections = blueprint.sections.map((secBp, secIdx) => {
    const questions: GeneratedPaperQuestion[] = [];
    let offeredMarks = 0;

    for (const slot of secBp.slots) {
      const picked = pickBestForSlot(secBp.section, slot.marks, slot.question_type);
      if (!picked) continue;

      offeredMarks = Math.round((offeredMarks + picked.marks) * 10) / 10;
      const cleanedText = formatMathText(
        cleanExtractedQuestionText(stripDuplicateInlineOptions(picked.question_text, picked.options))
      );

      questions.push({
        id: picked.id,
        section: secBp.section,
        question_number: cleanQuestionNumber(slot.question_number),
        marks: picked.marks,
        question_type: picked.question_type,
        is_competency_based: picked.is_competency_based,
        chapter_name: picked.chapter_name,
        topic_name: picked.topic_name,
        question_text: cleanedText,
        options: picked.options.map((o) => formatMathText(o)),
        diagram_signed_urls: picked.diagram_signed_urls,
        why_high_yield:
          picked.reason_badges.length > 0
            ? picked.reason_badges.join(" • ")
            : `${picked.priority_tier} (${picked.marks} marks)`,
        reason_badges: picked.reason_badges,
        source_year: picked.exam_year,
        source_paper_title: picked.document_title,
        content_origin: "official_cisce",
        solution_origin: picked.solution_origin,
        board_answer: formatMathText(picked.correct_answer),
        marking_scheme_steps: picked.marking_scheme_steps.map((st) => ({
          ...st,
          expected_point: formatMathText(st.expected_point),
          examiner_tip: st.examiner_tip ? formatMathText(st.examiner_tip) : undefined
        })),
        examiner_comments: picked.examiner_comments
      });
    }

    const rules = inferSectionAttemptRules(
      secBp.section,
      secIdx,
      offeredMarks,
      secBp.marks_breakdown,
      questions.length,
      remainingMarks,
      blueprint.total_marks,
      blueprint.subject_slug
    );
    remainingMarks = Math.max(0, remainingMarks - rules.attemptableMarks);

    const breakdownLabel = secBp.marks_breakdown
      .map((b) => `${b.count} × ${b.marks}m`)
      .join(" + ");

    const sectionMarksLabel =
      rules.attemptableMarks < offeredMarks
        ? `${rules.attemptableMarks} Marks (${offeredMarks} Marks Offered)`
        : `${offeredMarks} Marks`;

    const instructions =
      rules.customInstruction ||
      (secIdx === 0
        ? `Attempt all questions from this section (${breakdownLabel}).`
        : rules.attemptCount
          ? `Attempt any ${rules.attemptCount} questions from this section (${breakdownLabel}).`
          : `Follow the official ${blueprint.subject_name} choice rules for this section (${breakdownLabel}).`);

    return {
      section: secBp.section,
      offered_marks: offeredMarks,
      attemptable_marks: rules.attemptableMarks,
      section_marks_label: sectionMarksLabel,
      instructions,
      shared_passage: null,
      questions
    };
  });

  const diffMeta = DIFFICULTY_META[difficulty];

  return {
    title: `ICSE Class 10 ${blueprint.subject_name} — High-Yield Official Paper (${diffMeta.shortLabel})`,
    subtitle: `Compiled from ${blueprint.total_papers_analyzed} uploaded official paper(s) matching the exact ${blueprint.reference_paper_year} CISCE blueprint • Difficulty: ${diffMeta.label}`,
    subject_id: blueprint.subject_id,
    subject_name: blueprint.subject_name,
    cisce_code: blueprint.cisce_code,
    difficulty,
    mode: "official_compiled",
    content_origin: "official_cisce",
    total_marks: blueprint.total_marks,
    duration_mins: blueprint.duration_mins,
    total_papers_analyzed: blueprint.total_papers_analyzed,
    years_covered: blueprint.years_covered,
    reference_blueprint_title: blueprint.reference_paper_title,
    overall_competency_pct: analytics.overall_competency_pct,
    top_focus_chapters: analytics.upcoming_insights.top_chapter_names,
    sections: compiledSections
  };
}

/**
 * Generates a fresh 2027 Pattern-Based AI Practice Model Paper matching the subject's
 * exact deduplicated CISCE blueprint and chosen difficulty (Easy / Medium / Hard).
 * Includes full unseen comprehension passages when needed and forbids unprovided picture prompts.
 */
export async function generateAiPatternPaper(
  subjectId: string,
  difficulty: DifficultyLevel = "medium"
): Promise<GeneratedImportantPaper> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const [blueprint, analytics] = await Promise.all([
    computeSubjectPaperBlueprint(subjectId),
    computePatternAnalytics(subjectId)
  ]);

  if (!blueprint || analytics.total_questions === 0) {
    throw new Error(
      "Upload and publish at least one official CISCE paper for this subject first."
    );
  }

  const blueprintLines = blueprint.sections.map((sec) => {
    const slotList = sec.slots
      .map((s) => `${s.question_number} (${s.marks}m, ${s.question_type})`)
      .join(", ");
    const breakdown = sec.marks_breakdown.map((b) => `${b.count}×${b.marks}m`).join(" + ");
    const attemptNote = sec.attempt_count
      ? `Attempt any ${sec.attempt_count} = ${sec.attemptable_marks}m`
      : `${sec.attemptable_marks}m compulsory`;
    return `- ${sec.section} [${attemptNote} | Mix: ${breakdown}]: ${slotList}`;
  });

  const topChaptersSummary = analytics.chapters
    .slice(0, 8)
    .map(
      (c) =>
        `- Ch ${c.chapter_number}. ${c.chapter_name}: ${c.weightage_pct}% weightage (${c.total_marks}m, ${c.competency_pct}% competency, ${c.priority_tier})`
    )
    .join("\n");

  const topTopicsSummary = analytics.topics
    .slice(0, 12)
    .map(
      (t) =>
        `- ${t.chapter_name} → ${t.topic_name} (${t.total_marks}m across ${t.years_appeared.length} yr(s), ${t.priority_tier})`
    )
    .join("\n");

  const difficultyDirective =
    difficulty === "hard"
      ? `DIFFICULTY LEVEL: HARD (BOARD CHALLENGE / HOTS — VERY DIFFICULT)
- Make EVERY question genuinely challenging, thought-provoking, and rigorous within the ICSE Class 10 syllabus.
- At least 75% of marks MUST be high-order competency, multi-step numericals with unit-conversion traps, tricky Assertion-Reason, edge-case code tracing / complex multi-condition programming (for Computer Applications), or multi-concept synthesis questions.
- Avoid trivial textbook recall questions; require deep conceptual understanding, careful algebraic/logic steps, and strong exam technique so a student who cracks this paper is ready for the toughest possible CISCE board paper.`
      : difficulty === "easy"
        ? `DIFFICULTY LEVEL: EASY (CONCEPT BUILDER)
- Focus on clear foundational definitions, direct formula applications, single-step numericals, and straightforward conceptual MCQs (~30% competency-based) to help the student lock in core scoring marks cleanly.`
        : `DIFFICULTY LEVEL: MEDIUM (STANDARD 2027 CISCE BOARD LEVEL)
- Match the authentic 2027 CISCE Specimen Paper balance: ~50% competency-based (application, reasoning, multi-step numericals, assertion-reason) and ~50% core conceptual & structured questions.`;

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `You are an expert ICSE Class 10 ${blueprint.subject_name} board paper setter creating a FULL high-yield 2027 practice model paper modeled strictly on the uploaded CISCE paper blueprint and pattern analysis.
This is an "AI practice — pattern-based" practice paper for 2027 preparation (NEVER claiming to be a leaked actual CISCE board paper).

${difficultyDirective}

EXACT SUBJECT BLUEPRINT (from ${blueprint.reference_paper_title}, Maximum Marks: ${blueprint.total_marks}, Time: ${blueprint.duration_mins} mins):
${blueprintLines.join("\n")}

HIGH-WEIGHTAGE CHAPTERS (from ${blueprint.total_papers_analyzed} uploaded official paper(s)):
${topChaptersSummary || "Use standard ICSE Class 10 syllabus chapters."}

MOST RECURRING & HIGH-YIELD TOPICS:
${topTopicsSummary || "Focus on core recurring board concepts."}

STRICT RULES:
1. Follow the EXACT sections, EXACT question count, and EXACT marks per question from the blueprint above.
2. Return question_number WITHOUT a leading "Q" (e.g. "1(i)", "1(ii)", "2(i)", "3", "4" — NEVER "Q1(i)").
3. Use clean plain Unicode math symbols (°, ×, √, μ, Ω, ²) instead of raw LaTeX \\frac{}{} commands.
4. SELF-CONTAINED QUESTIONS ONLY:
   - NEVER write "Study the given picture", "Observe the diagram below", or "Refer to the map extract" because no external images are attached. Describe any scenario completely in text!
   - If this is a Language paper (English Language / Kannada) with a Comprehension section, you MUST include a complete, original 300–450 word unseen reading passage in the section's "shared_passage" field, and ALL comprehension questions in that section MUST refer directly to that exact passage.
   - If this is Geography and a question asks about "Station X" climatic data, include all 12 months of Temp (°C) and Rainfall (cm) right inside the question_text.
   - If this is Kannada (Second Language), write the ENTIRE paper (instructions, unseen passage, questions, options, and board answers) in authentic, grammatically accurate Kannada script (ಕನ್ನಡ) matching CISCE Class 10 Kannada standards.
   - If this is English Literature, include the exact short extract quote (4–8 lines from the prescribed ICSE Class 10 syllabus text) right inside the section's "shared_passage" or at the start of the extract question so students can answer every sub-question directly.
   - If this is Computer Applications, format all Java code snippets cleanly with proper indentation and line breaks.
5. For 1-mark MCQ slots, include 4 clear options in "options" (e.g. ["(a) ...", "(b) ...", "(c) ...", "(d) ..."]) and do NOT repeat the options inside question_text. For non-MCQ slots, leave "options" as [].
6. For EVERY question, provide:
   - why_high_yield: 1 concise phrase referencing the pattern or HOTS skill tested.
   - board_answer: complete ICSE board-standard answer matched to the marks (for MCQs, state the exact winning option letter and text).
   - marking_scheme_steps: step-by-step marking breakdown whose marks sum EXACTLY to that question's marks.`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                section: { type: Type.STRING },
                instructions: { type: Type.STRING },
                shared_passage: { type: Type.STRING },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question_number: { type: Type.STRING },
                      marks: { type: Type.NUMBER },
                      question_type: { type: Type.STRING },
                      is_competency_based: { type: Type.BOOLEAN },
                      chapter_name: { type: Type.STRING },
                      topic_name: { type: Type.STRING },
                      question_text: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      why_high_yield: { type: Type.STRING },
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
                      "question_number",
                      "marks",
                      "question_type",
                      "is_competency_based",
                      "chapter_name",
                      "topic_name",
                      "question_text",
                      "why_high_yield",
                      "board_answer",
                      "marking_scheme_steps"
                    ]
                  }
                }
              },
              required: ["section", "instructions", "questions"]
            }
          }
        },
        required: ["sections"]
      }
    }
  });

  const parsed = JSON.parse(response.text || '{"sections":[]}');
  const rawSections = Array.isArray(parsed.sections) ? parsed.sections : [];

  let remainingMarks = blueprint.total_marks;

  const normalizedSections = rawSections.map((sec: any, sIdx: number) => {
    const bpSec = blueprint.sections[sIdx];
    const secName = String(sec.section || bpSec?.section || `Section ${sIdx + 1}`);
    const qs: GeneratedPaperQuestion[] = (sec.questions || []).map((q: any, qIdx: number) => {
      const opts = Array.isArray(q.options) ? q.options.map((o: any) => formatMathText(String(o))) : [];
      return {
        id: `ai-${sIdx}-${qIdx}`,
        section: secName,
        question_number: cleanQuestionNumber(String(q.question_number || `${qIdx + 1}`)),
        marks: Number(q.marks) || 1,
        question_type: String(q.question_type || "short_answer"),
        is_competency_based: Boolean(q.is_competency_based),
        chapter_name: q.chapter_name ? String(q.chapter_name) : null,
        topic_name: q.topic_name ? String(q.topic_name) : null,
        question_text: formatMathText(
          cleanExtractedQuestionText(stripDuplicateInlineOptions(String(q.question_text || ""), opts))
        ),
        options: opts,
        diagram_signed_urls: [],
        why_high_yield: String(q.why_high_yield || "High-yield recurring pattern"),
        reason_badges: [
          "AI practice — pattern-based",
          DIFFICULTY_META[difficulty].shortLabel,
          ...(q.is_competency_based ? ["Competency-Aligned"] : [])
        ],
        source_year: null,
        source_paper_title: null,
        content_origin: "ai_practice",
        solution_origin: "ai_practice_unverified",
        board_answer: q.board_answer ? formatMathText(String(q.board_answer)) : null,
        marking_scheme_steps: Array.isArray(q.marking_scheme_steps)
          ? q.marking_scheme_steps.map((st: any) => ({
              step: Number(st.step) || 1,
              marks: Number(st.marks) || 1,
              expected_point: formatMathText(String(st.expected_point || "")),
              examiner_tip: st.examiner_tip ? formatMathText(String(st.examiner_tip)) : undefined
            }))
          : [],
        examiner_comments: null
      };
    });

    qs.sort((a, b) => compareQuestionNumbers(a.question_number, b.question_number));

    const offeredMarks = Math.round(qs.reduce((sum, item) => sum + item.marks, 0) * 10) / 10;
    const rules = inferSectionAttemptRules(
      secName,
      sIdx,
      offeredMarks,
      bpSec?.marks_breakdown || [],
      qs.length,
      remainingMarks,
      blueprint.total_marks,
      blueprint.subject_slug
    );
    remainingMarks = Math.max(0, remainingMarks - rules.attemptableMarks);

    const sectionMarksLabel =
      rules.attemptableMarks < offeredMarks
        ? `${rules.attemptableMarks} Marks (${offeredMarks} Marks Offered)`
        : `${offeredMarks} Marks`;

    return {
      section: secName,
      offered_marks: offeredMarks,
      attemptable_marks: rules.attemptableMarks,
      section_marks_label: sectionMarksLabel,
      instructions:
        rules.customInstruction ||
        String(sec.instructions || "Attempt questions as per ICSE board rules."),
      shared_passage: sec.shared_passage ? String(sec.shared_passage).trim() : null,
      questions: qs
    };
  });

  const diffMeta = DIFFICULTY_META[difficulty];

  return {
    title: `ICSE Class 10 ${blueprint.subject_name} — 2027 Model Practice Paper (${diffMeta.shortLabel})`,
    subtitle: `Fresh AI practice paper matching your exact ${blueprint.reference_paper_year} CISCE blueprint across ${blueprint.total_papers_analyzed} uploaded paper(s) • Difficulty: ${diffMeta.label}`,
    subject_id: blueprint.subject_id,
    subject_name: blueprint.subject_name,
    cisce_code: blueprint.cisce_code,
    difficulty,
    mode: "ai_pattern_paper",
    content_origin: "ai_practice",
    total_marks: blueprint.total_marks,
    duration_mins: blueprint.duration_mins,
    total_papers_analyzed: blueprint.total_papers_analyzed,
    years_covered: blueprint.years_covered,
    reference_blueprint_title: blueprint.reference_paper_title,
    overall_competency_pct: analytics.overall_competency_pct,
    top_focus_chapters: analytics.upcoming_insights.top_chapter_names,
    sections: normalizedSections
  };
}
