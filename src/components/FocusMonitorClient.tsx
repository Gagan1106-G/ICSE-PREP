"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

function getContextLabel(pathname: string): { isStudyRoute: boolean; label: string } {
  if (pathname.startsWith("/chat")) return { isStudyRoute: true, label: "Ask AI Study Chatbot" };
  if (pathname.startsWith("/tutor/")) return { isStudyRoute: true, label: "AI Tutor Lesson & Voice Viva" };
  if (pathname === "/tutor") return { isStudyRoute: true, label: "AI Tutor Hub" };
  if (pathname.startsWith("/exam-centre/tests/")) return { isStudyRoute: true, label: "Timed Board Test" };
  if (pathname.startsWith("/exam-centre/model-papers")) return { isStudyRoute: true, label: "CISCE Model Papers" };
  if (pathname.startsWith("/exam-centre/important")) return { isStudyRoute: true, label: "High-Yield Important Questions" };
  if (pathname.startsWith("/exam-centre/patterns")) return { isStudyRoute: true, label: "Pattern Analysis" };
  if (pathname.startsWith("/exam-centre")) return { isStudyRoute: true, label: "Exam Centre" };
  if (pathname.startsWith("/extras/roadmap")) return { isStudyRoute: true, label: "Subject Mastery Roadmap" };
  if (pathname.startsWith("/extras/planner")) return { isStudyRoute: true, label: "Study Planner" };
  if (pathname.startsWith("/extras/revision")) return { isStudyRoute: true, label: "One-Page Revision Sheets" };
  if (pathname.startsWith("/extras/handwritten")) return { isStudyRoute: true, label: "Handwritten Answer OCR" };
  if (pathname.startsWith("/extras/drills")) return { isStudyRoute: true, label: "Diagram & Map Drills" };
  if (pathname === "/extras") return { isStudyRoute: true, label: "Mistake Notebook" };
  if (pathname.startsWith("/papers")) return { isStudyRoute: true, label: "Official Past Papers" };
  return { isStudyRoute: false, label: "Dashboard" };
}

export function FocusMonitorClient({ isLoggedIn }: { isLoggedIn: boolean }) {
  const pathname = usePathname() || "/";
  const sessionIdRef = useRef<string>("");
  const startedAtRef = useRef<number>(0);
  const hiddenAtRef = useRef<number | null>(null);
  const totalAwayMsRef = useRef<number>(0);
  const tabSwitchesRef = useRef<number>(0);
  const idleNotifiedRef = useRef<boolean>(false);
  const lastActivityRef = useRef<number>(Date.now());
  const activeContextRef = useRef<string>("Study Mode");
  const activePathRef = useRef<string>(pathname);
  const sessionActiveRef = useRef<boolean>(false);

  const [pillState, setPillState] = useState<{
    active: boolean;
    label: string;
    minutes: number;
    switches: number;
  }>({
    active: false,
    label: "",
    minutes: 0,
    switches: 0
  });

  function postEvent(payload: Record<string, any>, useBeacon = false) {
    if (!isLoggedIn) return;
    const body = JSON.stringify(payload);
    if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
      const blob = new Blob([body], { type: "text/plain;charset=UTF-8" });
      navigator.sendBeacon("/api/focus/events", blob);
      return;
    }
    fetch("/api/focus/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true
    }).catch(() => {});
  }

  // Track entering & leaving study routes
  useEffect(() => {
    if (!isLoggedIn) return;
    // Do not monitor the Parent View itself as a student study session
    if (pathname.startsWith("/extras/parent") || pathname.startsWith("/admin") || pathname.startsWith("/login")) {
      if (sessionActiveRef.current) {
        const focusedMins = Math.max(
          1,
          Math.round((Date.now() - startedAtRef.current - totalAwayMsRef.current) / 60000)
        );
        postEvent({
          session_id: sessionIdRef.current,
          event_type: "session_end",
          page_path: activePathRef.current,
          context_label: activeContextRef.current,
          tab_switch_count: tabSwitchesRef.current,
          focused_minutes: focusedMins,
          details: "Exited learning mode"
        });
        sessionActiveRef.current = false;
      }
      setPillState((prev) => ({ ...prev, active: false }));
      return;
    }

    const ctx = getContextLabel(pathname);
    activePathRef.current = pathname;
    activeContextRef.current = ctx.label;

    if (ctx.isStudyRoute && !sessionActiveRef.current) {
      sessionIdRef.current = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      startedAtRef.current = Date.now();
      totalAwayMsRef.current = 0;
      tabSwitchesRef.current = 0;
      idleNotifiedRef.current = false;
      lastActivityRef.current = Date.now();
      sessionActiveRef.current = true;

      setPillState({
        active: true,
        label: ctx.label,
        minutes: 0,
        switches: 0
      });

      postEvent({
        session_id: sessionIdRef.current,
        event_type: "session_start",
        page_path: pathname,
        context_label: ctx.label,
        details: `Started learning in ${ctx.label}`
      });

      window.dispatchEvent(
        new CustomEvent("icse-focus-event", {
          detail: { type: "session_start", label: ctx.label, tabSwitches: 0 }
        })
      );
    } else if (ctx.isStudyRoute && sessionActiveRef.current) {
      setPillState((prev) => ({ ...prev, active: true, label: ctx.label }));
    } else if (!ctx.isStudyRoute) {
      setPillState((prev) => ({ ...prev, active: false }));
    }
  }, [pathname, isLoggedIn]);

  // Tab switching, idle timer, live focus pill ticker, and tab close beacon
  useEffect(() => {
    if (!isLoggedIn) return;

    function handleVisibilityChange() {
      if (!sessionActiveRef.current) return;
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        tabSwitchesRef.current += 1;
        setPillState((prev) => ({ ...prev, switches: tabSwitchesRef.current }));
        postEvent({
          session_id: sessionIdRef.current,
          event_type: "tab_switch",
          page_path: activePathRef.current,
          context_label: activeContextRef.current,
          tab_switch_count: tabSwitchesRef.current,
          details: `Switched away from ${activeContextRef.current}`
        });
      } else if (hiddenAtRef.current) {
        const awaySec = Math.max(1, Math.round((Date.now() - hiddenAtRef.current) / 1000));
        totalAwayMsRef.current += Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = null;
        lastActivityRef.current = Date.now();

        if (awaySec >= 4) {
          postEvent({
            session_id: sessionIdRef.current,
            event_type: "returned_focus",
            page_path: activePathRef.current,
            context_label: activeContextRef.current,
            away_seconds: awaySec,
            tab_switch_count: tabSwitchesRef.current,
            details: `Returned after ${awaySec}s away`
          });

          window.dispatchEvent(
            new CustomEvent("icse-focus-event", {
              detail: {
                type: "returned_focus",
                awaySeconds: awaySec,
                tabSwitches: tabSwitchesRef.current,
                label: activeContextRef.current
              }
            })
          );
        }
      }
    }

    function markActivity() {
      lastActivityRef.current = Date.now();
      idleNotifiedRef.current = false;
    }

    function handlePageHide() {
      if (!sessionActiveRef.current) return;
      const focusedMins = Math.max(
        1,
        Math.round((Date.now() - startedAtRef.current - totalAwayMsRef.current) / 60000)
      );
      postEvent(
        {
          session_id: sessionIdRef.current,
          event_type: "session_end",
          page_path: activePathRef.current,
          context_label: activeContextRef.current,
          tab_switch_count: tabSwitchesRef.current,
          focused_minutes: focusedMins,
          details: "Closed or left study window"
        },
        true
      );
      sessionActiveRef.current = false;
    }

    const idleInterval = window.setInterval(() => {
      if (!sessionActiveRef.current || document.hidden) return;
      const mins = Math.max(
        0,
        Math.floor((Date.now() - startedAtRef.current - totalAwayMsRef.current) / 60000)
      );
      setPillState((prev) =>
        prev.active ? { ...prev, minutes: mins, switches: tabSwitchesRef.current } : prev
      );

      const idleMs = Date.now() - lastActivityRef.current;
      // 3 minutes of zero interaction triggers an inactivity alert
      if (idleMs >= 180000 && !idleNotifiedRef.current) {
        idleNotifiedRef.current = true;
        postEvent({
          session_id: sessionIdRef.current,
          event_type: "idle_warning",
          page_path: activePathRef.current,
          context_label: activeContextRef.current,
          tab_switch_count: tabSwitchesRef.current,
          details: "No study interaction detected for 3+ minutes"
        });
        window.dispatchEvent(
          new CustomEvent("icse-focus-event", {
            detail: {
              type: "idle_warning",
              tabSwitches: tabSwitchesRef.current,
              label: activeContextRef.current
            }
          })
        );
      }
    }, 15000);

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);
    window.addEventListener("mousemove", markActivity, { passive: true });
    window.addEventListener("keydown", markActivity, { passive: true });
    window.addEventListener("touchstart", markActivity, { passive: true });

    return () => {
      window.clearInterval(idleInterval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handlePageHide);
      window.removeEventListener("mousemove", markActivity);
      window.removeEventListener("keydown", markActivity);
      window.removeEventListener("touchstart", markActivity);
    };
  }, [isLoggedIn]);

  if (!isLoggedIn || !pillState.active) return null;

  return (
    <div
      className="no-print fixed bottom-20 left-4 z-30 hidden items-center gap-2 rounded-full border border-emerald-200/80 bg-white/90 px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-md backdrop-blur-md sm:inline-flex md:bottom-5"
      title={`Active Study Focus Monitor: ${pillState.label}`}
    >
      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
      <span>
        Focus: {pillState.minutes}m
        {pillState.switches > 0
          ? ` • ${pillState.switches} switch${pillState.switches === 1 ? "" : "es"}`
          : " • Zero Distractions"}
      </span>
    </div>
  );
}
