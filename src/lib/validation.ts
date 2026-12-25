import type { MarkingSchemeStep } from "@/types/database";

/**
 * Ensures step-wise marking scheme steps sum cleanly to the question's marks
 * (rounded to 0.5-mark increments standard in ICSE marking).
 */
export function normalizeStepMarks(
  rawSteps: MarkingSchemeStep[] | undefined,
  questionMarks: number
): MarkingSchemeStep[] {
  const target = Math.max(0.5, Number(questionMarks) || 1);
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) return [];

  const cleaned = rawSteps
    .filter((s) => s && typeof s.expected_point === "string" && s.expected_point.trim().length > 0)
    .map((s, idx) => ({
      step: idx + 1,
      marks: Math.max(0.5, Math.round((Number(s.marks) || 0.5) * 2) / 2),
      expected_point: s.expected_point.trim(),
      ...(s.examiner_tip ? { examiner_tip: s.examiner_tip.trim() } : {})
    }));

  if (cleaned.length === 0) return [];

  const sum = cleaned.reduce((acc, s) => acc + s.marks, 0);
  const diff = Math.round((target - sum) * 2) / 2;

  if (Math.abs(diff) > 0.01) {
    const last = cleaned[cleaned.length - 1];
    if (last.marks + diff >= 0.5) {
      last.marks = Math.round((last.marks + diff) * 2) / 2;
    } else {
      // Redistribute evenly in 0.5-mark steps
      const base = Math.max(0.5, Math.floor((target / cleaned.length) * 2) / 2);
      let remaining = target;
      for (let i = 0; i < cleaned.length; i++) {
        if (i === cleaned.length - 1) {
          cleaned[i].marks = Math.max(0.5, Math.round(remaining * 2) / 2);
        } else {
          cleaned[i].marks = base;
          remaining -= base;
        }
      }
    }
  }

  return cleaned;
}

export interface AutoVerifyInput {
  question_text: string;
  marks: number;
  chapter_id: string | null;
  has_syllabus: boolean;
  has_diagram: boolean;
  diagram_cropped: boolean;
  marking_scheme_steps: MarkingSchemeStep[];
  correct_answer: string | null;
}

/**
 * Deterministic auto-verification check.
 * Questions with zero flags are auto-verified so admins only inspect exceptions.
 */
export function evaluateQuestionAutoVerification(input: AutoVerifyInput): {
  auto_verified: boolean;
  flags: string[];
} {
  const flags: string[] = [];

  if (!input.question_text || input.question_text.trim().length < 10) {
    flags.push("Question text looks unusually short — verify against PDF");
  }

  if (input.has_syllabus && !input.chapter_id) {
    flags.push("Could not auto-match syllabus chapter — pick chapter");
  }

  if (input.has_diagram && !input.diagram_cropped) {
    flags.push("Diagram detected on PDF — auto-crop failed, upload manually");
  }

  if (!input.correct_answer && input.marking_scheme_steps.length === 0) {
    flags.push("Missing step-wise answer");
  } else if (input.marking_scheme_steps.length > 0) {
    const sum = input.marking_scheme_steps.reduce((acc, s) => acc + Number(s.marks || 0), 0);
    if (Math.abs(sum - Number(input.marks)) > 0.1) {
      flags.push(`Step marks (${sum}) do not equal question marks (${input.marks})`);
    }
  }

  return {
    auto_verified: flags.length === 0,
    flags
  };
}
