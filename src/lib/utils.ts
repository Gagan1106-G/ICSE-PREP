import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { DocType, QuestionType, SolutionOrigin } from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  syllabus: "Official Syllabus",
  board_paper: "Board Paper",
  specimen_paper: "Specimen Paper",
  pupil_performance: "Pupil Performance Report"
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq: "MCQ",
  short_answer: "Short Answer",
  numerical: "Numerical",
  diagram: "Diagram / Ray / Circuit",
  give_reason: "Give Reason",
  structured: "Structured",
  assertion_reason: "Assertion–Reason"
};

export const SOLUTION_ORIGIN_META: Record<
  SolutionOrigin,
  { label: string; tone: "neutral" | "official" | "warning" | "verified" }
> = {
  none: { label: "No solution yet", tone: "neutral" },
  official_cisce: { label: "Official CISCE Marking Scheme", tone: "official" },
  ai_unverified: { label: "AI practice — unverified", tone: "warning" },
  admin_verified: { label: "Admin verified", tone: "verified" }
};

export type DifficultyLevel = "easy" | "medium" | "hard";

export const DIFFICULTY_META: Record<
  DifficultyLevel,
  { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
  easy: {
    label: "Easy (Concept Builder)",
    shortLabel: "Easy",
    description: "Direct definitions, single-step numericals & core recall to build confidence.",
    badgeClass: "bg-emerald-50 text-emerald-700 ring-emerald-200/80"
  },
  medium: {
    label: "Medium (Standard Board)",
    shortLabel: "Medium",
    description: "Authentic CISCE board difficulty with ~50% competency & standard application.",
    badgeClass: "bg-amber-50 text-amber-800 ring-amber-200/80"
  },
  hard: {
    label: "Hard (Board Challenge / HOTS)",
    shortLabel: "Hard",
    description:
      "Tough multi-step numericals, tricky edge-case competency & HOTS questions for 95%+ mastery.",
    badgeClass: "bg-rose-50 text-rose-700 ring-rose-200/80"
  }
};

export function formatMarks(marks: number): string {
  const value = Number(marks);
  const formatted = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return `${formatted} ${value === 1 ? "mark" : "marks"}`;
}

/**
 * Cleans raw LaTeX tokens (e.g. \frac{\sin 45^\circ}{\sin 30^\circ}, 42^o, \mu, \times)
 * into clean, readable Unicode math symbols for both web and PDF print output.
 */
export function formatMathText(raw: string | null | undefined): string {
  if (!raw) return "";
  let s = String(raw);

  // Replace \frac{num}{den} cleanly
  s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 / $2");
  // Common trig & math commands
  s = s.replace(/\\(sin|cos|tan|cot|sec|csc|log|ln)\b/g, "$1");
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, "√($1)");
  s = s.replace(/\^\\circ|\^\{\\circ\}|\^o\b/g, "°");
  s = s.replace(/\\circ\b/g, "°");
  s = s.replace(/\\times\b/g, "×");
  s = s.replace(/\\div\b/g, "÷");
  s = s.replace(/\\pm\b/g, "±");
  s = s.replace(/\\leq\b/g, "≤");
  s = s.replace(/\\geq\b/g, "≥");
  s = s.replace(/\\neq\b/g, "≠");
  s = s.replace(/\\approx\b/g, "≈");
  s = s.replace(/\\rightleftharpoons|\\leftrightarrow/g, "⇌");
  s = s.replace(/\\xrightarrow\{([^{}]*)\}/g, "—($1)→");
  s = s.replace(/\\rightarrow|\\to\b/g, "→");
  s = s.replace(/\\uparrow/g, "↑");
  s = s.replace(/\\downarrow/g, "↓");
  s = s.replace(/\^\{2\+\}/g, "²⁺").replace(/\^\{3\+\}/g, "³⁺").replace(/\^\{2-\}/g, "²⁻").replace(/\^\{-\}/g, "⁻").replace(/\^\{\+\}/g, "⁺");
  s = s.replace(/\^2\b|\^\{2\}/g, "²").replace(/\^3\b|\^\{3\}/g, "³");
  s = s.replace(/([A-Za-z\)])_\{?2\}?/g, "$1₂").replace(/([A-Za-z\)])_\{?3\}?/g, "$1₃").replace(/([A-Za-z\)])_\{?4\}?/g, "$1₄");
  s = s.replace(/\\mu\b/g, "μ");
  s = s.replace(/\\lambda\b/g, "λ");
  s = s.replace(/\\Omega\b/g, "Ω");
  s = s.replace(/\\theta\b/g, "θ");
  s = s.replace(/\\alpha\b/g, "α");
  s = s.replace(/\\beta\b/g, "β");
  s = s.replace(/\\gamma\b/g, "γ");
  s = s.replace(/\\Delta\b/g, "Δ");
  s = s.replace(/\\pi\b/g, "π");
  // Strip wrapping $...$ math delimiters
  s = s.replace(/\$([^$]+)\$/g, "$1");
  return s;
}
