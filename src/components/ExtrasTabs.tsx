"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookMarked,
  CalendarDays,
  Camera,
  Compass,
  FileSpreadsheet,
  Map,
  Users
} from "lucide-react";

const TABS = [
  { href: "/extras", label: "Mistake Notebook", icon: BookMarked, exact: true },
  { href: "/extras/roadmap", label: "Subject Roadmap", icon: Map, exact: false },
  { href: "/extras/planner", label: "Study Planner", icon: CalendarDays, exact: false },
  { href: "/extras/revision", label: "One-Page Revision", icon: FileSpreadsheet, exact: false },
  { href: "/extras/handwritten", label: "Handwritten OCR", icon: Camera, exact: false },
  { href: "/extras/drills", label: "Diagram & Map Drills", icon: Compass, exact: false },
  { href: "/extras/parent", label: "Parent / Teacher View", icon: Users, exact: false }
];

export function ExtrasTabs() {
  const pathname = usePathname();

  return (
    <div className="no-print flex flex-wrap gap-2">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
              active
                ? "bg-brand-600 text-white shadow-glow"
                : "bg-white/80 text-slate-700 ring-1 ring-slate-200/80 hover:bg-white hover:text-slate-900"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
