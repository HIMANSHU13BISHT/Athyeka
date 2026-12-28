"use client";

import { useState, useEffect } from "react";
import { Menu, Volume2, VolumeX, Moon, Sun, Sparkles, Wifi, WifiOff } from "lucide-react";
import { useSocket } from "@/context/SocketContext";
import { NotificationCenter } from "./NotificationCenter";
import { DemoSimulatorModal } from "@/components/DemoSimulatorModal";

export function Topbar({ onMenuClick }: { onMenuClick: () => void }) {
  const { connected } = useSocket();
  const [muted, setMuted] = useState(false);
  const [dark, setDark] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  useEffect(() => {
    setMuted(localStorage.getItem("smartserve_muted") === "true");
    const isDark = localStorage.getItem("smartserve_theme") === "dark";
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStorage.setItem("smartserve_muted", String(next));
  };

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem("smartserve_theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  };

  return (
    <>
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white px-4 lg:px-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuClick}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 lg:hidden dark:border-slate-700 dark:text-slate-300"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:flex ${
              connected
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
            }`}
          >
            {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {connected ? "Real-time Live" : "Reconnecting..."}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setDemoOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1E88E5] to-[#26C6DA] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Demo Simulator</span>
          </button>

          <button
            onClick={toggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-[#1E88E5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            title={muted ? "Unmute alerts" : "Mute alerts"}
          >
            {muted ? <VolumeX className="h-4 w-4 text-red-500" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-[#1E88E5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            title="Toggle theme"
          >
            {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          <NotificationCenter />
        </div>
      </header>

      <DemoSimulatorModal open={demoOpen} onClose={() => setDemoOpen(false)} />
    </>
  );
}
