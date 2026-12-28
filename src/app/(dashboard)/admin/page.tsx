"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Users,
  Activity,
  Grid3X3,
  ShoppingBag,
  DollarSign,
  Clock,
  RefreshCw,
  TrendingUp,
  UserCheck,
  Timer,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { apiFetch } from "@/lib/api";
import { useSocket } from "@/context/SocketContext";
import { formatCurrency } from "@/lib/utils";

const COLORS = ["#1E88E5", "#26C6DA", "#16A34A", "#F59E0B", "#0D47A1"];

interface OverviewData {
  totalVisitors: number;
  currentOccupancy: number;
  activeTables: number;
  availableTables: number;
  totalTables: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalRevenue: number;
  avgOrderValue: number;
  returningCustomers: number;
  avgWaitTimeMinutes: number;
  avgServiceResponseSeconds: number;
  avgPrepTimeMinutes: number;
}

export default function AdminDashboardPage() {
  const { socket } = useSocket();
  const [range, setRange] = useState("7d");
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [revenueData, setRevenueData] = useState<{
    dailyRevenue: { date: string; revenue: number; orders: number }[];
    hourlyTraffic: { label: string; visitors: number }[];
    categoryStats: { category: string; quantity: number; revenue: number }[];
    occupancyByZone: { zone: string; total: number; occupied: number; available: number }[];
  } | null>(null);
  const [popularDishes, setPopularDishes] = useState<
    { rank: number; name: string; categoryName: string; totalQuantity: number; totalRevenue: number }[]
  >([]);
  const [customerInsights, setCustomerInsights] = useState<{
    newVsReturning: { name: string; value: number }[];
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, rev, pop, cust] = await Promise.all([
        apiFetch<{ data: OverviewData }>(`/analytics/overview?range=${range}`),
        apiFetch<{ data: NonNullable<typeof revenueData> }>(`/analytics/revenue?range=${range}`),
        apiFetch<{ data: typeof popularDishes }>(`/analytics/popular-dishes?range=${range}&limit=6`),
        apiFetch<{ data: NonNullable<typeof customerInsights> }>(
          `/analytics/customer-insights?range=${range}`
        ),
      ]);
      setOverview(ov.data);
      setRevenueData(rev.data);
      setPopularDishes(pop.data);
      setCustomerInsights(cust.data);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!socket) return;
    const handler = () => loadAll();
    socket.on("analytics:refresh", handler);
    socket.on("order:new", handler);
    socket.on("table:updated", handler);
    return () => {
      socket.off("analytics:refresh", handler);
      socket.off("order:new", handler);
      socket.off("table:updated", handler);
    };
  }, [socket, loadAll]);

  const kpis = overview
    ? [
        { label: "Total Visitors", value: overview.totalVisitors, sub: `${overview.currentOccupancy} inside now`, icon: Users, color: "text-[#1E88E5] bg-blue-50 dark:bg-blue-950/40" },
        { label: "Total Revenue", value: formatCurrency(overview.totalRevenue), sub: `AOV ${formatCurrency(overview.avgOrderValue)}`, icon: DollarSign, color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" },
        { label: "Active Tables", value: `${overview.activeTables} / ${overview.totalTables}`, sub: `${overview.availableTables} available`, icon: Grid3X3, color: "text-[#26C6DA] bg-cyan-50 dark:bg-cyan-950/40" },
        { label: "Total Orders", value: overview.totalOrders, sub: `${overview.pendingOrders} pending • ${overview.completedOrders} done`, icon: ShoppingBag, color: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40" },
        { label: "Returning Guests", value: overview.returningCustomers, sub: "Profiles with 2+ visits", icon: UserCheck, color: "text-blue-700 bg-blue-50 dark:bg-blue-950/40" },
        { label: "Avg Wait Time", value: `${overview.avgWaitTimeMinutes}m`, sub: `Prep avg ${overview.avgPrepTimeMinutes}m`, icon: Clock, color: "text-amber-600 bg-amber-50 dark:bg-amber-950/40" },
        { label: "Gesture Response", value: `${overview.avgServiceResponseSeconds}s`, sub: "Staff acknowledgement avg", icon: Timer, color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" },
        { label: "Live Occupancy", value: overview.currentOccupancy, sub: "Tracked via AI vision", icon: Activity, color: "text-[#1E88E5] bg-blue-50 dark:bg-blue-950/40" },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Admin Command Center
          </h1>
          <p className="text-sm text-slate-500">
            Real-time operational KPIs, AI traffic analytics, and revenue intelligence
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            {[
              { id: "today", label: "Today" },
              { id: "yesterday", label: "Yesterday" },
              { id: "7d", label: "7 Days" },
              { id: "30d", label: "30 Days" },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setRange(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  range === f.id
                    ? "bg-[#1E88E5] text-white"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <button
            onClick={loadAll}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-[#1E88E5] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div
              key={k.label}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {k.label}
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                    {k.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{k.sub}</p>
                </div>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${k.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Revenue Trend</h3>
              <p className="text-xs text-slate-500">Completed & confirmed order totals</p>
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueData?.dailyRevenue || []}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E88E5" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#1E88E5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#1E88E5"
                  strokeWidth={2.5}
                  fill="url(#revGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Hourly Customer Traffic
            </h3>
            <p className="text-xs text-slate-500">AI camera person entries by hour</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueData?.hourlyTraffic || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="visitors" fill="#26C6DA" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">
            New vs Returning
          </h3>
          <p className="mb-4 text-xs text-slate-500">Customer visit mix</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={customerInsights?.newVsReturning || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={4}
                >
                  {(customerInsights?.newVsReturning || []).map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">
            Most Popular Dishes
          </h3>
          <p className="mb-4 text-xs text-slate-500">Calculated live from database order items</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-400 dark:border-slate-800">
                  <th className="py-2 pr-3">Rank</th>
                  <th className="py-2 pr-3">Dish</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3 text-right">Qty Sold</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {popularDishes.map((d) => (
                  <tr key={d.name}>
                    <td className="py-2.5 pr-3">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#1E88E5]">
                        #{d.rank}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-800 dark:text-white">
                      {d.name}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-500">{d.categoryName}</td>
                    <td className="py-2.5 pr-3 text-right font-medium">{d.totalQuantity}</td>
                    <td className="py-2.5 text-right font-bold text-emerald-600">
                      {formatCurrency(d.totalRevenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
