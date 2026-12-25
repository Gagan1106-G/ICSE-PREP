"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Atom,
  Bell,
  BookOpen,
  Bot,
  ChevronRight,
  FileText,
  Home,
  LogOut,
  Shield,
  Sparkles,
  Wrench
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Profile } from "@/types/database";
import { FocusMonitorClient } from "@/components/FocusMonitorClient";
import { StudyCompanionWidget } from "@/components/StudyCompanionWidget";
import { ThemeToggle } from "@/components/ThemeToggle";

const NAV_ITEMS: Array<{
  href: string;
  label: string;
  icon: any;
  active: boolean;
  badge?: string;
}> = [
  { href: "/", label: "Home", icon: Home, active: true },
  { href: "/exam-centre", label: "Exam Centre", icon: FileText, active: true },
  { href: "/tutor", label: "Tutor", icon: Sparkles, active: true },
  { href: "/chat", label: "Ask AI", icon: Bot, active: true },
  { href: "/extras", label: "Revision & Plan", icon: BookOpen, active: true }
];

export interface SmartNotice {
  id: string;
  title: string;
  body: string;
  href?: string;
  actionLabel?: string;
  tone?: "info" | "warning" | "success";
}

export function AppShell({
  profile,
  notices = [],
  children
}: {
  profile: Profile | null;
  notices?: SmartNotice[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [bellOpen, setBellOpen] = useState(false);

  const activeNotices: SmartNotice[] =
    notices.length > 0
      ? notices
      : profile?.role === "admin"
        ? [
            {
              id: "admin-ready",
              title: "Admin Content Library active",
              body: "Upload official CISCE PDFs for any Class 10 subject or curate safe YouTube videos.",
              href: "/admin/library",
              actionLabel: "Open Library",
              tone: "info"
            }
          ]
        : [
            {
              id: "ask-ai-ready",
              title: "Ask AI Study Chatbot & All 10 Subjects live!",
              body: "Ask doubts in any ICSE subject with saved chat history, photo upload, voice tutor, and flashcards.",
              href: "/chat",
              actionLabel: "Open Ask AI",
              tone: "info"
            }
          ];

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const studentName =
    (profile as any)?.display_name || (profile as any)?.full_name || "Student";

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <header className="sticky top-0 z-30 border-b border-white/70 bg-white/70 backdrop-blur-xl transition-all">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link
            href="/"
            className="group flex items-center gap-2.5 font-display font-bold text-slate-900"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-indigo-600 text-white shadow-glow transition-transform duration-300 group-hover:scale-105 group-hover:rotate-6">
              <Atom className="h-5 w-5" />
            </span>
            <span className="text-sm sm:text-base">ICSE 10 Prep</span>
            <span className="hidden rounded-full bg-brand-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-200/70 sm:inline-block">
              10 Subjects
            </span>
          </Link>

          <nav className="hidden items-center gap-1 rounded-2xl bg-slate-100/70 p-1 backdrop-blur-md md:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isCurrent =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

              if (!item.active) {
                return (
                  <span
                    key={item.href}
                    className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-400"
                    title={`Unlocks in Phase ${item.badge?.replace("P", "")}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </span>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-200",
                    isCurrent
                      ? "bg-white text-brand-700 shadow-sm"
                      : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="relative flex items-center gap-2">
            <ThemeToggle />

            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/80 bg-white/75 text-slate-600 shadow-sm backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white hover:text-brand-600"
                aria-label="Smart notifications"
              >
                <Bell className="h-4 w-4" />
                {activeNotices.length > 0 && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brand-600 ring-2 ring-white" />
                )}
              </button>

              {bellOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setBellOpen(false)} />
                  <div className="glass-panel absolute right-0 top-12 z-50 w-80 rounded-2xl p-3 animate-fade-in-up">
                    <div className="flex items-center justify-between border-b border-slate-200/70 px-2 pb-2">
                      <span className="text-xs font-bold text-slate-900">Smart Notifications</span>
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700">
                        {activeNotices.length} active
                      </span>
                    </div>
                    <div className="mt-2 space-y-2">
                      {activeNotices.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-xl bg-white/80 p-3 text-xs ring-1 ring-slate-200/70 transition hover:bg-white"
                        >
                          <p className="font-semibold text-slate-900">{n.title}</p>
                          <p className="mt-0.5 leading-relaxed text-slate-600">{n.body}</p>
                          {n.href && (
                            <Link
                              href={n.href}
                              onClick={() => setBellOpen(false)}
                              className="mt-2 inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700"
                            >
                              {n.actionLabel || "Open"}
                              <ChevronRight className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {profile?.role === "admin" && (
              <Link
                href="/admin"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5",
                  pathname.startsWith("/admin")
                    ? "bg-slate-900 text-white shadow-sm"
                    : "border border-white/80 bg-white/75 text-slate-800 shadow-sm hover:bg-white"
                )}
              >
                <Shield className="h-3.5 w-3.5" />
                Admin
              </Link>
            )}

            <button
              onClick={handleSignOut}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/80 bg-white/75 text-slate-500 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-white hover:text-rose-600"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8 animate-fade-in-up">
        {children}
      </main>

      <nav className="fixed bottom-3 left-3 right-3 z-30 rounded-2xl border border-white/80 bg-white/80 p-1.5 shadow-glass backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isCurrent =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

            if (!item.active) {
              return (
                <div
                  key={item.href}
                  className="flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] text-slate-400"
                >
                  <Wrench className="h-4 w-4 opacity-50" />
                  <span className="mt-0.5">{item.label}</span>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-semibold transition-all duration-200",
                  isCurrent
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100/70"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="mt-0.5 truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      {profile && (
        <>
          <FocusMonitorClient isLoggedIn={Boolean(profile)} />
          <StudyCompanionWidget studentName={studentName} />
        </>
      )}
    </div>
  );
}