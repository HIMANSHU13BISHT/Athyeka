"use client";

import { useState } from "react";
import { X, Sparkles, UserPlus, ShoppingBag, Hand, ThumbsUp, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface DemoSimulatorModalProps {
  open: boolean;
  onClose: () => void;
}

export function DemoSimulatorModal({ open, onClose }: DemoSimulatorModalProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [tableId, setTableId] = useState("T-05");
  const [log, setLog] = useState<string[]>([]);

  if (!open) return null;

  const pushLog = (msg: string) =>
    setLog((prev) => [`${new Date().toLocaleTimeString()} — ${msg}`, ...prev].slice(0, 8));

  const runAction = async (key: string, label: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      pushLog(`✓ ${label}`);
    } catch (err) {
      pushLog(`✕ ${err instanceof Error ? err.message : "Action failed"}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1E88E5] dark:bg-blue-950/60">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Live Demo Simulation Controller
              </h2>
              <p className="text-xs text-slate-500">
                Triggers real backend APIs & Socket.IO events (labeled as Simulated)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="flex items-center justify-between rounded-xl bg-[#F5F9FF] px-4 py-3 dark:bg-slate-800/60">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Target Table for Simulation
            </span>
            <select
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {Array.from({ length: 20 }, (_, i) => `T-${String(i + 1).padStart(2, "0")}`).map(
                (t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              disabled={!!busy}
              onClick={() =>
                runAction("returning", "Returning customer arrival emitted to Reception", async () => {
                  await apiFetch("/demo/arrival", {
                    method: "POST",
                    body: JSON.stringify({ returning: true }),
                  });
                })
              }
              className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1E88E5] hover:bg-blue-50/40 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-blue-950/20"
            >
              <UserPlus className="mt-0.5 h-5 w-5 text-[#1E88E5]" />
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-white">
                  1. Returning Arrival
                </p>
                <p className="text-xs text-slate-500">Camera entry + consented match</p>
              </div>
            </button>

            <button
              disabled={!!busy}
              onClick={() =>
                runAction("order", `Demo order sent to Kitchen for ${tableId}`, async () => {
                  await apiFetch("/demo/order", {
                    method: "POST",
                    body: JSON.stringify({ tableId }),
                  });
                })
              }
              className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1E88E5] hover:bg-blue-50/40 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-blue-950/20"
            >
              <ShoppingBag className="mt-0.5 h-5 w-5 text-emerald-600" />
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-white">
                  2. Send Order to KDS
                </p>
                <p className="text-xs text-slate-500">Seats table + creates live order</p>
              </div>
            </button>

            <button
              disabled={!!busy}
              onClick={() =>
                runAction("wave", `Waving gesture alert sent for ${tableId}`, async () => {
                  await apiFetch("/demo/gesture", {
                    method: "POST",
                    body: JSON.stringify({ tableId, gestureType: "WAVING" }),
                  });
                })
              }
              className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-amber-400 hover:bg-amber-50/50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-amber-950/20"
            >
              <Hand className="mt-0.5 h-5 w-5 text-amber-500" />
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-white">
                  3. Simulate Wave Gesture
                </p>
                <p className="text-xs text-slate-500">Urgent Waiter assistance alert</p>
              </div>
            </button>

            <button
              disabled={!!busy}
              onClick={() =>
                runAction("thumbs", `Thumbs-up feedback logged for ${tableId}`, async () => {
                  await apiFetch("/demo/gesture", {
                    method: "POST",
                    body: JSON.stringify({ tableId, gestureType: "THUMBS_UP" }),
                  });
                })
              }
              className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-cyan-400 hover:bg-cyan-50/50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-cyan-950/20"
            >
              <ThumbsUp className="mt-0.5 h-5 w-5 text-[#26C6DA]" />
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-white">
                  4. Simulate Thumbs Up
                </p>
                <p className="text-xs text-slate-500">Positive customer feedback</p>
              </div>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              Simulation Event Log
            </div>
            {log.length === 0 ? (
              <p className="text-xs text-slate-400">
                Click any action above to push live events to Reception, Kitchen, Waiter, and Admin dashboards.
              </p>
            ) : (
              <ul className="space-y-1 text-xs font-mono text-slate-600 dark:text-slate-300">
                {log.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
