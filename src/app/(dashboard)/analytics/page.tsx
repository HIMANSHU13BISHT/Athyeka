"use client";

import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

export default function AnalyticsPage() {
  const [range, setRange] = useState("30d");
  const [rev, setRev] = useState<{
    categoryStats: { category: string; quantity: number; revenue: number }[];
    occupancyByZone: { zone: string; total: number; occupied: number; available: number }[];
  } | null>(null);
  const [insights, setInsights] = useState<{
    topCustomers: {
      customerId: string;
      name: string;
      totalVisits: number;
      totalSpending: number;
    }[];
  } | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ data: NonNullable<typeof rev> }>(`/analytics/revenue?range=${range}`),
      apiFetch<{ data: NonNullable<typeof insights> }>(
        `/analytics/customer-insights?range=${range}`
      ),
    ]).then(([r, i]) => {
      setRev(r.data);
      setInsights(i.data);
    });
  }, [range]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Analytics & Reports
          </h1>
          <p className="text-sm text-slate-500">
            Category performance, zone occupancy & highest-value customers
          </p>
        </div>
        <select
          value={range}
          onChange={(e) => setRange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="today">Today</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">
            Revenue by Category
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rev?.categoryStats || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#1E88E5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">
            Table Occupancy by Zone
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rev?.occupancyByZone || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="zone" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="occupied" stackId="a" fill="#1E88E5" radius={[0, 0, 0, 0]} />
                <Bar dataKey="available" stackId="a" fill="#16A34A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
          Top Loyal Customers
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase text-slate-400">
                <th className="py-2">Customer ID</th>
                <th className="py-2">Name</th>
                <th className="py-2 text-right">Visits</th>
                <th className="py-2 text-right">Total Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(insights?.topCustomers || []).map((c) => (
                <tr key={c.customerId}>
                  <td className="py-2.5 font-mono text-xs font-bold text-[#1E88E5]">
                    {c.customerId}
                  </td>
                  <td className="py-2.5 font-semibold text-slate-900 dark:text-white">{c.name}</td>
                  <td className="py-2.5 text-right">{c.totalVisits}</td>
                  <td className="py-2.5 text-right font-bold text-emerald-600">
                    {formatCurrency(c.totalSpending)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
