"use client";

import { useEffect, useState, useCallback } from "react";
import { UserCheck, UserPlus, Clock, ChevronDown, ChevronUp, Grid3X3 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useSocket } from "@/context/SocketContext";
import { RestaurantTable } from "@/lib/types";
import { formatCurrency, timeAgo } from "@/lib/utils";

interface WaitingPrevOrder {
  orderId: string;
  branchName?: string;
  createdAt: string;
  total: number;
  items: string[];
}

interface WaitingVisitItem {
  _id: string;
  visitId: string;
  customerId?: string;
  guestName?: string;
  partySize: number;
  status: string;
  isReturning: boolean;
  arrivalTime: string;
  branchName?: string;
  customer?: {
    customerId: string;
    name?: string;
    totalVisits: number;
    totalSpending: number;
    favouriteDishes?: string[];
    lastVisitDate?: string;
    lastBranchName?: string;
    snapshotUrl?: string;
  } | null;
  previousOrders?: WaitingPrevOrder[];
}

export function GlobalWaitingPopup() {
  const { socket } = useSocket();
  const [waiting, setWaiting] = useState<WaitingVisitItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [selectedTableByVisit, setSelectedTableByVisit] = useState<Record<string, string>>({});
  const [collapsed, setCollapsed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [vRes, tRes] = await Promise.all([
        apiFetch<{ data: WaitingVisitItem[] }>("/visits/active"),
        apiFetch<{ data: RestaurantTable[] }>("/tables"),
      ]);
      const onlyWaiting = (vRes.data || []).filter((v) => v.status === "WAITING");
      setWaiting(onlyWaiting);
      setTables((tRes.data || []).filter((t) => t.status === "AVAILABLE"));
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadData();
    socket.on("visit:updated", refresh);
    socket.on("table:updated", refresh);
    socket.on("staff:waiting-arrival", () => {
      setCollapsed(false);
      loadData();
    });
    return () => {
      socket.off("visit:updated", refresh);
      socket.off("table:updated", refresh);
      socket.off("staff:waiting-arrival");
    };
  }, [socket, loadData]);

  if (waiting.length === 0) return null;

  const handleAssign = async (visit: WaitingVisitItem) => {
    const tableId = selectedTableByVisit[visit.visitId] || tables[0]?.tableId;
    if (!tableId) return;
    setBusyId(visit.visitId);
    try {
      await apiFetch("/tables/assign", {
        method: "POST",
        body: JSON.stringify({
          tableId,
          visitId: visit.visitId,
          customerId: visit.customerId,
          partySize: visit.partySize,
        }),
      });
      await loadData();
    } catch {
      // ignore
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border-2 border-[#1E88E5] bg-white shadow-2xl dark:bg-slate-900">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="flex w-full items-center justify-between bg-gradient-to-r from-[#0D47A1] to-[#1E88E5] px-4 py-2.5 text-left text-white"
      >
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#26C6DA]" />
          <span className="text-xs font-bold uppercase tracking-wide">
            {waiting.length} Guest{waiting.length > 1 ? "s" : ""} Coming & Waiting
          </span>
        </div>
        {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {!collapsed && (
        <div className="scrollbar-thin max-h-[380px] divide-y divide-slate-100 overflow-y-auto p-3 dark:divide-slate-800">
          {waiting.map((v) => {
            const cust = v.customer;
            const isReturning = v.isReturning || (cust?.totalVisits || 0) >= 2;
            const tableChoice = selectedTableByVisit[v.visitId] || tables[0]?.tableId || "";

            return (
              <div key={v.visitId} className="space-y-2 py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {cust?.snapshotUrl ? (
                      <img
                        src={cust.snapshotUrl}
                        alt="Guest"
                        className="h-10 w-10 shrink-0 rounded-xl object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1E88E5]">
                        {isReturning ? (
                          <UserCheck className="h-5 w-5 text-emerald-600" />
                        ) : (
                          <UserPlus className="h-5 w-5" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          {cust?.name || v.guestName || v.customerId || "Guest"}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                            isReturning
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-blue-100 text-[#0D47A1]"
                          }`}
                        >
                          {isReturning ? "Returned User" : "New User"}
                        </span>
                      </div>
                      <p className="flex items-center gap-1 text-[11px] text-slate-500">
                        <span className="font-mono font-semibold text-[#0D47A1] dark:text-[#26C6DA]">
                          {v.customerId || v.visitId}
                        </span>
                        • <Clock className="h-3 w-3" /> {timeAgo(v.arrivalTime)}
                      </p>
                    </div>
                  </div>
                </div>

                {isReturning && (
                  <div className="space-y-1 rounded-xl bg-emerald-50/70 p-2 text-[11px] text-slate-700 dark:bg-emerald-950/30 dark:text-slate-200">
                    <p>
                      <strong>Visits:</strong> {cust?.totalVisits || 2} •{" "}
                      <strong>Spent:</strong> {formatCurrency(cust?.totalSpending || 0)}
                    </p>
                    {cust?.lastBranchName && (
                      <p>
                        <strong>Previous Branch:</strong> {cust.lastBranchName}
                      </p>
                    )}
                    {cust?.favouriteDishes && cust.favouriteDishes.length > 0 && (
                      <p className="truncate">
                        <strong>Fav:</strong> {cust.favouriteDishes.join(", ")}
                      </p>
                    )}
                    {v.previousOrders && v.previousOrders.length > 0 && (
                      <div className="border-t border-emerald-200/70 pt-1">
                        <p className="font-bold text-emerald-800 dark:text-emerald-300">
                          Previous Order:
                        </p>
                        <p className="truncate">
                          {v.previousOrders[0].items.join(", ")} —{" "}
                          {formatCurrency(v.previousOrders[0].total)}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Grid3X3 className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
                    <select
                      value={tableChoice}
                      onChange={(e) =>
                        setSelectedTableByVisit((prev) => ({ ...prev, [v.visitId]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-7 pr-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                    >
                      {tables.length === 0 ? (
                        <option value="">No table free</option>
                      ) : (
                        tables.map((t) => (
                          <option key={t.tableId} value={t.tableId}>
                            {t.tableId} ({t.capacity} seats)
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <button
                    disabled={!tableChoice || busyId === v.visitId}
                    onClick={() => handleAssign(v)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {busyId === v.visitId ? "..." : "Assign"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
