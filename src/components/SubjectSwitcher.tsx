import Link from "next/link";
import { BookOpen } from "lucide-react";
import type { Subject } from "@/types/database";

export function SubjectSwitcher({
  basePath,
  subjects,
  activeSlug,
  allowAll = true
}: {
  basePath: string;
  subjects: Subject[];
  activeSlug: string;
  allowAll?: boolean;
}) {
  return (
    <div className="glass-card flex items-center gap-1.5 overflow-x-auto rounded-2xl p-2">
      <span className="hidden items-center gap-1 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 sm:inline-flex">
        <BookOpen className="h-3.5 w-3.5" />
        Subject
      </span>

      {allowAll && (
        <Link
          href={basePath}
          className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
            activeSlug === "all"
              ? "bg-slate-900 text-white shadow-sm"
              : "bg-white/75 text-slate-600 hover:bg-white hover:text-slate-900"
          }`}
        >
          All Subjects
        </Link>
      )}

      {subjects.map((sub) => {
        const isActive = activeSlug === sub.slug;
        return (
          <Link
            key={sub.id}
            href={`${basePath}?subject=${encodeURIComponent(sub.slug)}`}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
              isActive
                ? "bg-brand-600 text-white shadow-sm"
                : "bg-white/75 text-slate-600 hover:bg-white hover:text-slate-900"
            }`}
          >
            {sub.name}
          </Link>
        );
      })}
    </div>
  );
}
