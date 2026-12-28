"use client";

import { useEffect, useState, useCallback } from "react";
import { ScrollText, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface AuditEntry {
  _id: string;
  action: string;
  entityType: string;
  entityId?: string;
  actorName: string;
  actorRole: string;
  branchId?: string;
  summary: string;
  createdAt: string;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [entityType, setEntityType] = useState("ALL");

  const loadLogs = useCallback(async () => {
    const q = entityType !== "ALL" ? `?entityType=${entityType}` : "";
    const res = await apiFetch<{ data: AuditEntry[] }>(`/audit-logs${q}`);
    setLogs(res.data);
  }, [entityType]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Audit Logs</h1>
          <p className="text-sm text-slate-500">
            Track every staff ID card claim, bill payment, role update, table & branch action
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="ALL">All Entities</option>
            <option value="VISIT">Visits / Claims</option>
            <option value="BILL">Bills</option>
            <option value="TABLE">Tables</option>
            <option value="USER">Roles / Staff</option>
            <option value="BRANCH">Branches</option>
          </select>
          <button
            onClick={loadLogs}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-800/40">
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Branch</th>
              <th className="px-4 py-3">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-400">
                  No audit events recorded yet
                </td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l._id}>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-[#0D47A1]">
                      <ScrollText className="h-3 w-3" /> {l.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <strong>{l.actorName}</strong>{" "}
                    <span className="text-slate-400">({l.actorRole})</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{l.branchId || "—"}</td>
                  <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                    {l.summary}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
