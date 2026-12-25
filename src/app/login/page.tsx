"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Atom,
  ArrowRight,
  GraduationCap,
  Loader2,
  Shield,
  ShieldCheck,
  Users
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { UserRole } from "@/types/database";

const ROLE_OPTIONS: Array<{
  value: UserRole;
  label: string;
  hint: string;
  icon: typeof GraduationCap;
}> = [
  { value: "student", label: "Student", hint: "Papers & Study", icon: GraduationCap },
  { value: "admin", label: "Admin", hint: "Upload & Tag PDFs", icon: Shield },
  { value: "parent", label: "Parent", hint: "Progress View", icon: Users }
];

export default function LoginPage() {
  const router = useRouter();
  const { notify } = useToast();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [role, setRole] = useState<UserRole>("admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [adminCode, setAdminCode] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const endpoint = mode === "signin" ? "/api/auth/login" : "/api/auth/signup";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          display_name: displayName,
          role,
          admin_code: adminCode
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Authentication failed");

      const activeRole = json.profile?.role || role;
      notify({
        tone: "success",
        title: `Signed in as ${activeRole.charAt(0).toUpperCase() + activeRole.slice(1)}`,
        description:
          activeRole === "admin"
            ? "Opening the Admin Content Library."
            : "Welcome to ICSE Class 10 Board Prep."
      });

      router.push(activeRole === "admin" ? "/admin/library" : "/");
      router.refresh();
    } catch (err) {
      notify({
        tone: "error",
        title: "Authentication failed",
        description: err instanceof Error ? err.message : "Please check your credentials."
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-brand-500/15 blur-3xl animate-float-slow" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-indigo-500/15 blur-3xl animate-float-slow" />

      <div className="glass-panel relative z-10 w-full max-w-md rounded-3xl p-6 sm:p-8 animate-fade-in-up">
        <div className="mb-6 flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-600 text-white shadow-glow">
            <Atom className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">ICSE Class 10 Prep</h1>
            <p className="text-xs text-slate-500">
              PostgreSQL-backed • Strictly grounded in CISCE PDFs
            </p>
          </div>
        </div>

        <div className="relative mb-5 grid grid-cols-2 rounded-2xl bg-slate-200/60 p-1 text-xs font-semibold">
          <div
            className={`absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-xl bg-white shadow-sm transition-transform duration-300 ease-out ${
              mode === "signup" ? "translate-x-[calc(100%+4px)]" : "translate-x-0"
            }`}
          />
          <button
            type="button"
            onClick={() => setMode("signin")}
            className={`relative z-10 py-2.5 transition-colors ${
              mode === "signin" ? "text-slate-900" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`relative z-10 py-2.5 transition-colors ${
              mode === "signup" ? "text-slate-900" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Continue as
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ROLE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = role === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRole(opt.value)}
                    className={`flex flex-col items-center rounded-2xl border p-2.5 text-center transition-all duration-200 ${
                      active
                        ? "border-brand-500 bg-brand-50/90 text-brand-700 shadow-sm ring-2 ring-brand-500/20"
                        : "border-slate-200/80 bg-white/70 text-slate-600 hover:-translate-y-0.5 hover:bg-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="mt-1 text-xs font-bold">{opt.label}</span>
                    <span className="text-[10px] opacity-75">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="disclosure-content" data-open={role === "admin"}>
            <div className="disclosure-inner">
              <div className="pb-1">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Admin Access Code{" "}
                  <span className="font-normal text-slate-400">(optional in local dev)</span>
                </label>
                <input
                  type="password"
                  value={adminCode}
                  onChange={(e) => setAdminCode(e.target.value)}
                  placeholder="Leave blank if ADMIN_ACCESS_CODE is unset"
                  className="glass-input"
                />
              </div>
            </div>
          </div>

          <div className="disclosure-content" data-open={mode === "signup"}>
            <div className="disclosure-inner">
              <div className="pb-1">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  First Name / Display Name
                </label>
                <input
                  type="text"
                  required={mode === "signup"}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Aarav"
                  className="glass-input"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com"
              className="glass-input"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="glass-input"
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary mt-2 w-full py-3">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                {mode === "signin"
                  ? `Sign In as ${role.charAt(0).toUpperCase() + role.slice(1)}`
                  : `Create ${role.charAt(0).toUpperCase() + role.slice(1)} Account`}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Minimal personal data collected: email and display name only.
        </div>
      </div>
    </div>
  );
}
