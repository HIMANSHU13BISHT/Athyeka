"use client";

import { useState } from "react";
import { Bell, CheckCheck, AlertTriangle, Info, CheckCircle2, Sparkles } from "lucide-react";
import { useSocket } from "@/context/SocketContext";
import { useAuth } from "@/context/AuthContext";
import { timeAgo } from "@/lib/utils";

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const { notifications, unreadCount, markAsRead, markAllRead } = useSocket();
  const { user } = useAuth();

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-[#1E88E5] hover:text-[#1E88E5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        title="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Notifications</h3>
                <p className="text-[11px] text-slate-500">{unreadCount} unread alerts</p>
              </div>
              <button
                onClick={() => markAllRead()}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#1E88E5] hover:bg-blue-50 dark:hover:bg-blue-950/30"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            </div>

            <div className="scrollbar-thin max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {notifications.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No notifications yet
                </div>
              ) : (
                notifications.map((n) => {
                  const isUnread = !user || !n.readBy?.includes(user.id);
                  const Icon =
                    n.severity === "urgent"
                      ? AlertTriangle
                      : n.severity === "success"
                        ? CheckCircle2
                        : Info;
                  const iconColor =
                    n.severity === "urgent"
                      ? "text-red-500 bg-red-50 dark:bg-red-950/40"
                      : n.severity === "success"
                        ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40"
                        : "text-[#1E88E5] bg-blue-50 dark:bg-blue-950/40";

                  return (
                    <button
                      key={n._id}
                      onClick={() => markAsRead(n._id)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                        isUnread ? "bg-blue-50/40 dark:bg-blue-950/10" : ""
                      }`}
                    >
                      <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconColor}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            {n.title}
                          </p>
                          <span className="shrink-0 text-[10px] text-slate-400">
                            {timeAgo(n.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {n.message}
                        </p>
                        {n.isSimulated && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                            <Sparkles className="h-2.5 w-2.5" /> Simulated
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
