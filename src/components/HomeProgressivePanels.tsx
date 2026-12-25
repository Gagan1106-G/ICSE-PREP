"use client";

import { useState } from "react";
import { ChevronDown, ShieldCheck, Sparkles, Layers, CheckCircle2, Clock } from "lucide-react";

const ROADMAP = [
  { phase: "Phase 1", title: "Content Library, Paper Browser & All 10 ICSE Subjects (incl. Kannada)", status: "live" },
  { phase: "Phase 2", title: "AI Tutor (0–100%), Female/Male Voice Viva, 1M–4M Flashcards & Safe Videos", status: "live" },
  { phase: "Phase 3", title: "Code-Computed Pattern Analysis & Important Questions", status: "live" },
  { phase: "Phase 4", title: "Model Papers (Easy/Medium/Hard), Timed Tests, Reports & Mark Disputes", status: "live" },
  { phase: "Phase 5", title: "Mistake Notebook, Subject Roadmap, Per-Subject Planner & 1-Page Sheets", status: "live" },
  { phase: "Phase 6", title: "Handwritten Answer OCR Grading, Diagram & Map Drills, Viva Parent View & PWA", status: "live" }
];

export function HomeProgressivePanels({
  isAdmin,
  publishedPapers
}: {
  isAdmin: boolean;
  publishedPapers: number;
}) {
  const [openGuide, setOpenGuide] = useState(false);
  const [openRoadmap, setOpenRoadmap] = useState(false);

  return (
    <div className="space-y-3">
      {/* Contextual Smart Banner */}
      {publishedPapers === 0 && (
        <div className="glass-card flex flex-col gap-2 rounded-2xl border-brand-200/80 bg-gradient-to-r from-brand-50/80 to-indigo-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">
                {isAdmin
                  ? "Ready for your first official CISCE PDF"
                  : "Library is waiting for official CISCE PDFs"}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {isAdmin
                  ? "Start by uploading any ICSE Class 10 Syllabus or Board Paper PDF in Admin → Content Library."
                  : "Sign out and select Admin on the login screen to unlock PDF uploads and the Tag Review Workbench."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Progressive Disclosure Accordion 1 */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenGuide((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-white/60"
        >
          <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            How 100% Grounded ICSE Prep Works
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform duration-300 ${
              openGuide ? "rotate-180" : ""
            }`}
          />
        </button>
        <div className="disclosure-content" data-open={openGuide}>
          <div className="disclosure-inner">
            <div className="grid gap-3 border-t border-slate-200/60 px-5 py-4 text-xs text-slate-600 sm:grid-cols-3">
              <div className="rounded-xl bg-white/70 p-3 ring-1 ring-slate-200/70">
                <p className="font-semibold text-slate-900">1. Official Documents Only</p>
                <p className="mt-1 leading-relaxed">
                  Past papers, syllabus chapters, and examiner comments come strictly from uploaded
                  CISCE PDFs.
                </p>
              </div>
              <div className="rounded-xl bg-white/70 p-3 ring-1 ring-slate-200/70">
                <p className="font-semibold text-slate-900">2. Code-Computed Analytics</p>
                <p className="mt-1 leading-relaxed">
                  Chapter weightage, heatmaps, and important question rankings are calculated
                  directly from PostgreSQL — zero invented numbers.
                </p>
              </div>
              <div className="rounded-xl bg-white/70 p-3 ring-1 ring-slate-200/70">
                <p className="font-semibold text-slate-900">3. Clear AI Labels &amp; Disputes</p>
                <p className="mt-1 leading-relaxed">
                  Any AI-drafted paper or subjective grading is clearly labeled{" "}
                  <strong>AI practice</strong> — and students can dispute any AI-graded mark for a
                  second-pass review.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Progressive Disclosure Accordion 2 */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenRoadmap((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-white/60"
        >
          <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
            <Layers className="h-4 w-4 text-brand-600" />
            Complete Platform (Phases 1–6 Live)
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform duration-300 ${
              openRoadmap ? "rotate-180" : ""
            }`}
          />
        </button>
        <div className="disclosure-content" data-open={openRoadmap}>
          <div className="disclosure-inner">
            <ul className="space-y-2 border-t border-slate-200/60 px-5 py-4 text-xs">
              {ROADMAP.map((item) => (
                <li
                  key={item.phase}
                  className="flex items-center justify-between rounded-xl bg-white/70 px-3.5 py-2.5 ring-1 ring-slate-200/60"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    {item.status === "live" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Clock className="h-4 w-4 text-slate-400" />
                    )}
                    <strong className="text-slate-900">{item.phase}:</strong> {item.title}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      item.status === "live"
                        ? "bg-emerald-50 text-emerald-700"
                        : item.status === "next"
                          ? "bg-brand-50 text-brand-700"
                          : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {item.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
