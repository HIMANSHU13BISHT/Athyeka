"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Cpu, ArrowRight, ShieldCheck, Camera, Hand, BarChart3 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const DEMO_ACCOUNTS = [
  { label: "Super Admin", email: "admin@smartserve.ai", desc: "Full ecosystem & analytics" },
  { label: "Reception", email: "reception@smartserve.ai", desc: "Arrivals, queue & tables" },
  { label: "Kitchen KDS", email: "kitchen@smartserve.ai", desc: "Live order preparation" },
  { label: "Waiter / Staff", email: "waiter@smartserve.ai", desc: "Gesture alerts & serving" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("admin@smartserve.ai");
  const [password, setPassword] = useState("smartserve123");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login, defaultRouteForRole } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(email, password);
      router.push(defaultRouteForRole(user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F5F9FF] dark:bg-slate-950">
      {/* Brand showcase panel */}
      <div className="hidden w-1/2 flex-col justify-between bg-gradient-to-br from-[#0D47A1] via-[#1565C0] to-[#1E88E5] p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
            <Cpu className="h-6 w-6 text-[#26C6DA]" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Athyeka Cafe</h1>
            <p className="text-xs text-blue-100">Intelligent Restaurant Ecosystem</p>
          </div>
        </div>

        <div className="space-y-6">
          <h2 className="text-4xl font-bold leading-tight">
            Hospitality powered by <span className="text-[#26C6DA]">Computer Vision</span> & real-time operations.
          </h2>
          <p className="max-w-lg text-sm leading-relaxed text-blue-100">
            Unify reception arrivals, consent-based customer recognition, YOLO occupancy tracking,
            MediaPipe gesture alerts, Kitchen Display System, and live revenue analytics.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-2">
            {[
              { icon: Camera, title: "Live Vision Tracking", desc: "Duplicate-free entry counting" },
              { icon: Hand, title: "Gesture Assistance", desc: "Waving & raised hand alerts" },
              { icon: ShieldCheck, title: "Consent-First AI", desc: "Encrypted biometric privacy" },
              { icon: BarChart3, title: "Live BI Analytics", desc: "Real-time MongoDB metrics" },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                  <Icon className="mb-2 h-5 w-5 text-[#26C6DA]" />
                  <p className="text-sm font-semibold">{f.title}</p>
                  <p className="text-xs text-blue-100">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-blue-200">
          SmartServe AI Enterprise Demo • Ready for live client presentations
        </p>
      </div>

      {/* Login Form */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1 text-center lg:text-left">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Sign in to Athyeka Cafe
            </h2>
            <p className="text-sm text-slate-500">
              Select a demo role or enter your staff credentials
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#1E88E5] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-[#1E88E5] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E88E5] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0D47A1] disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Quick Demo Role Switcher (password: smartserve123)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("smartserve123");
                  }}
                  className={`rounded-xl border p-3 text-left transition ${
                    email === acc.email
                      ? "border-[#1E88E5] bg-blue-50/70 dark:bg-blue-950/30"
                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{acc.label}</p>
                  <p className="text-[11px] text-slate-500">{acc.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
