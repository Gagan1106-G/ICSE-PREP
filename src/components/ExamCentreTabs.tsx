import Link from "next/link";
import { BarChart3, ClipboardCheck, FileText, Flame, Sparkles } from "lucide-react";

export function ExamCentreTabs({
  activeTab,
  subjectSlug
}: {
  activeTab: "papers" | "analysis" | "important" | "model" | "reports";
  subjectSlug?: string;
}) {
  const qs = subjectSlug && subjectSlug !== "all" ? `?subject=${encodeURIComponent(subjectSlug)}` : "";

  const tabClass = (isActive: boolean) =>
    `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold transition ${
      isActive
        ? "bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-sm"
        : "bg-white/80 text-slate-700 ring-1 ring-slate-200/70 hover:bg-white"
    }`;

  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      <Link href={`/exam-centre${qs}`} className={tabClass(activeTab === "papers")}>
        <FileText className="h-3.5 w-3.5" />
        Past Papers
      </Link>

      <Link href={`/exam-centre/analysis${qs}`} className={tabClass(activeTab === "analysis")}>
        <BarChart3 className="h-3.5 w-3.5" />
        Pattern Analysis
      </Link>

      <Link href={`/exam-centre/important${qs}`} className={tabClass(activeTab === "important")}>
        <Flame className="h-3.5 w-3.5" />
        Important Questions
      </Link>

      <Link href={`/exam-centre/model-papers${qs}`} className={tabClass(activeTab === "model")}>
        <Sparkles className="h-3.5 w-3.5" />
        Model Papers
      </Link>

      <Link href={`/exam-centre/reports${qs}`} className={tabClass(activeTab === "reports")}>
        <ClipboardCheck className="h-3.5 w-3.5" />
        Test Reports
      </Link>
    </div>
  );
}
