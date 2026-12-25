import { AlertTriangle, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import { cn, SOLUTION_ORIGIN_META } from "@/lib/utils";
import type { ContentOrigin, SolutionOrigin } from "@/types/database";

export function SolutionOriginBadge({ origin }: { origin: SolutionOrigin }) {
  const meta = SOLUTION_ORIGIN_META[origin];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        meta.tone === "official" && "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
        meta.tone === "verified" && "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
        meta.tone === "warning" && "bg-amber-50 text-amber-800 ring-1 ring-amber-300",
        meta.tone === "neutral" && "bg-slate-100 text-slate-600 ring-1 ring-slate-200"
      )}
    >
      {meta.tone === "official" && <ShieldCheck className="h-3.5 w-3.5" />}
      {meta.tone === "verified" && <CheckCircle2 className="h-3.5 w-3.5" />}
      {meta.tone === "warning" && <AlertTriangle className="h-3.5 w-3.5" />}
      {meta.label}
    </span>
  );
}

export function ContentOriginBadge({ origin }: { origin: ContentOrigin }) {
  if (origin === "official") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-white">
        Official CISCE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-medium text-violet-800 ring-1 ring-violet-200">
      <Sparkles className="h-3 w-3" />
      AI practice
    </span>
  );
}
