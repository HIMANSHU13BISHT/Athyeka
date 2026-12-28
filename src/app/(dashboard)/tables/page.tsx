"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import {
  Users,
  Sparkles,
  CheckCircle2,
  Plus,
  Clock,
  Receipt,
  Star,
  UserCheck,
  MapPin,
  ShoppingBag,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useSocket } from "@/context/SocketContext";
import { Customer, MenuItem, RestaurantTable } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, timeAgo } from "@/lib/utils";

interface DetailedVisit {
  visitId: string;
  customerId?: string;
  guestName?: string;
  partySize: number;
  status: string;
  isReturning: boolean;
  arrivalTime: string;
  seatedAt?: string;
  totalBill: number;
  attendedByName?: string;
  attendedById?: string;
  branchName?: string;
  customer?: Partial<Customer> | null;
}

interface DetailedTable extends Omit<RestaurantTable, "currentVisit"> {
  branchId?: string;
  branchName?: string;
  currentVisit?: DetailedVisit | null;
  assignedWaiter?: { name: string; email: string; staffCardId?: string } | null;
}

export default function TablesFloorPlanPage() {
  const { socket } = useSocket();
  const [tables, setTables] = useState<DetailedTable[]>([]);
  const [selected, setSelected] = useState<DetailedTable | null>(null);
  const [activeZone, setActiveZone] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [feedback, setFeedback] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [orderTable, setOrderTable] = useState<DetailedTable | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [newTable, setNewTable] = useState({
    tableId: "",
    name: "",
    capacity: 4,
    zone: "Main Hall",
  });

  const openOrderModal = async (t: DetailedTable) => {
    setSelected(null);
    setOrderTable(t);
    setCart({});
    if (menuItems.length === 0) {
      const m = await apiFetch<{ data: MenuItem[] }>("/menu?available=true");
      setMenuItems(m.data || []);
    }
  };

  const submitTableOrder = async () => {
    if (!orderTable) return;
    const items = Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([itemId, quantity]) => ({ itemId, quantity }));
    if (!items.length) return;
    try {
      const res = await apiFetch<{ data: { orderId: string; total: number }; largeOrderNotice?: string | null }>(
        "/orders",
        {
          method: "POST",
          body: JSON.stringify({
            tableId: orderTable.tableId,
            visitId: orderTable.currentVisit?.visitId,
            items,
          }),
        }
      );
      setFeedback(
        res.largeOrderNotice
          ? `✓ Order ${res.data.orderId} sent to Kitchen KDS (${formatCurrency(res.data.total)})! ⚠ ${res.largeOrderNotice}`
          : `✓ Order ${res.data.orderId} sent to Kitchen KDS (${formatCurrency(res.data.total)})!`
      );
      setOrderTable(null);
      setCart({});
      loadTables();
    } catch (err) {
      setFeedback(`✕ ${err instanceof Error ? err.message : "Order failed"}`);
    }
  };

  const loadTables = useCallback(async () => {
    const res = await apiFetch<{ data: DetailedTable[] }>("/tables");
    setTables(res.data || []);
  }, []);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  useEffect(() => {
    if (!socket) return;
    socket.on("table:updated", loadTables);
    socket.on("visit:updated", loadTables);
    return () => {
      socket.off("table:updated", loadTables);
      socket.off("visit:updated", loadTables);
    };
  }, [socket, loadTables]);

  // Dynamic zones directly from DB records
  const zones = useMemo(
    () => Array.from(new Set(tables.map((t) => t.zone))).sort(),
    [tables]
  );

  const stats = useMemo(() => {
    const available = tables.filter((t) => t.status === "AVAILABLE").length;
    const occupied = tables.filter((t) => t.status === "OCCUPIED").length;
    const reserved = tables.filter((t) => t.status === "RESERVED").length;
    const cleaning = tables.filter((t) => t.status === "CLEANING").length;
    const totalSeats = tables.reduce((s, t) => s + t.capacity, 0);
    return { available, occupied, reserved, cleaning, totalSeats };
  }, [tables]);

  const filteredZones = useMemo(() => {
    return zones.filter((z) => activeZone === "ALL" || z === activeZone);
  }, [zones, activeZone]);

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/tables", { method: "POST", body: JSON.stringify(newTable) });
      setFeedback(`✓ Table ${newTable.tableId.toUpperCase()} added to ${newTable.zone}!`);
      setShowAdd(false);
      setNewTable({ tableId: "", name: "", capacity: 4, zone: newTable.zone });
      loadTables();
    } catch (err) {
      setFeedback(`✕ ${err instanceof Error ? err.message : "Failed to add table"}`);
    }
  };

  const changeStatus = async (tableId: string, status: DetailedTable["status"]) => {
    try {
      await apiFetch(`/tables/${tableId}/status`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });
      setFeedback(`✓ ${tableId} marked ${status}`);
      setSelected(null);
      loadTables();
    } catch (err) {
      setFeedback(`✕ ${err instanceof Error ? err.message : "Failed"}`);
    }
  };

  const closeVisit = async (visitId: string) => {
    try {
      await apiFetch(`/visits/${visitId}/close`, { method: "POST" });
      setFeedback(`✓ Visit ${visitId} checked out & closed!`);
      setSelected(null);
      loadTables();
    } catch (err) {
      setFeedback(`✕ ${err instanceof Error ? err.message : "Failed"}`);
    }
  };

  const generateBill = async (visitId: string) => {
    try {
      const res = await apiFetch<{ data: { billId: string } }>("/bills/generate", {
        method: "POST",
        body: JSON.stringify({ visitId }),
      });
      setFeedback(`✓ Bill ${res.data.billId} generated! Open Bills page to collect payment.`);
      setSelected(null);
    } catch (err) {
      setFeedback(`✕ ${err instanceof Error ? err.message : "Failed"}`);
    }
  };

  const cardTheme = (status: DetailedTable["status"]) => {
    if (status === "OCCUPIED")
      return "border-[#1E88E5] bg-gradient-to-br from-blue-50 to-white dark:from-blue-950/40 dark:to-slate-900";
    if (status === "RESERVED")
      return "border-amber-400 bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/30 dark:to-slate-900";
    if (status === "CLEANING")
      return "border-[#26C6DA] bg-gradient-to-br from-cyan-50 to-white dark:from-cyan-950/30 dark:to-slate-900";
    return "border-emerald-300 bg-gradient-to-br from-emerald-50/70 to-white dark:from-emerald-950/25 dark:to-slate-900";
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Dynamic Floor Plan & Tables
          </h1>
          <p className="text-sm text-slate-500">
            Live occupancy, assigned customer details, staff tracking & instant checkout
          </p>
        </div>
        <button
          onClick={() => setShowAdd((s) => !s)}
          className="inline-flex items-center gap-1.5 self-start rounded-xl bg-[#1E88E5] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0D47A1]"
        >
          <Plus className="h-4 w-4" /> Add New Table
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-[#0D47A1]">
          {feedback}
        </div>
      )}

      {/* Live Summary KPI Pills */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { key: "ALL", label: "Total Tables", value: tables.length, sub: `${stats.totalSeats} seats`, ring: "border-slate-200 text-slate-900" },
          { key: "AVAILABLE", label: "Available", value: stats.available, sub: "Ready to seat", ring: "border-emerald-200 text-emerald-700" },
          { key: "OCCUPIED", label: "Occupied", value: stats.occupied, sub: "Active guests", ring: "border-blue-200 text-[#0D47A1]" },
          { key: "RESERVED", label: "Reserved", value: stats.reserved, sub: "Upcoming", ring: "border-amber-200 text-amber-700" },
          { key: "CLEANING", label: "Cleaning", value: stats.cleaning, sub: "Turnover", ring: "border-cyan-200 text-cyan-700" },
        ].map((k) => (
          <button
            key={k.key}
            onClick={() => setStatusFilter(k.key)}
            className={`rounded-2xl border bg-white p-3.5 text-left transition hover:shadow-sm dark:bg-slate-900 ${k.ring} ${
              statusFilter === k.key ? "ring-2 ring-[#1E88E5]" : ""
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              {k.label}
            </p>
            <p className="mt-1 text-2xl font-bold dark:text-white">{k.value}</p>
            <p className="text-[11px] text-slate-500">{k.sub}</p>
          </button>
        ))}
      </div>

      {/* Add Table Form */}
      {showAdd && (
        <form
          onSubmit={handleCreateTable}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm sm:grid-cols-5 dark:border-slate-700 dark:bg-slate-900"
        >
          <input
            required
            placeholder="ID (e.g. T-21)"
            value={newTable.tableId}
            onChange={(e) => setNewTable({ ...newTable, tableId: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            required
            placeholder="Name (e.g. Rooftop 1)"
            value={newTable.name}
            onChange={(e) => setNewTable({ ...newTable, name: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            required
            placeholder="Zone (custom or existing)"
            list="zone-suggestions"
            value={newTable.zone}
            onChange={(e) => setNewTable({ ...newTable, zone: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <datalist id="zone-suggestions">
            {zones.map((z) => (
              <option key={z} value={z} />
            ))}
            <option value="Rooftop" />
            <option value="VIP Private" />
          </datalist>
          <input
            type="number"
            min={1}
            max={20}
            value={newTable.capacity}
            onChange={(e) => setNewTable({ ...newTable, capacity: Number(e.target.value) })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            Save Table
          </button>
        </form>
      )}

      {/* Dynamic Zone Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setActiveZone("ALL")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
            activeZone === "ALL"
              ? "bg-[#1E88E5] text-white"
              : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          All Zones ({tables.length})
        </button>
        {zones.map((z) => (
          <button
            key={z}
            onClick={() => setActiveZone(z)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              activeZone === z
                ? "bg-[#1E88E5] text-white"
                : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            {z} ({tables.filter((t) => t.zone === z).length})
          </button>
        ))}
      </div>

      {/* Floor Plan Grids */}
      <div className="space-y-5">
        {filteredZones.map((zone) => {
          const zoneTables = tables.filter(
            (t) => t.zone === zone && (statusFilter === "ALL" || t.status === statusFilter)
          );
          if (!zoneTables.length) return null;

          return (
            <div
              key={zone}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#1E88E5]" />
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {zone} Zone
                  </h2>
                </div>
                <span className="text-xs font-medium text-slate-400">
                  {zoneTables.filter((t) => t.status === "OCCUPIED").length} / {zoneTables.length} occupied
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
                {zoneTables.map((t) => {
                  const v = t.currentVisit;
                  const cust = v?.customer;
                  return (
                    <button
                      key={t.tableId}
                      onClick={() => setSelected(t)}
                      className={`group flex flex-col justify-between rounded-2xl border-2 p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${cardTheme(
                        t.status
                      )}`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-base font-extrabold text-slate-900 dark:text-white">
                            {t.tableId}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            <Users className="h-3 w-3" /> {t.capacity}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={t.status} className="text-[10px]" />
                          {cust?.isVip && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                              <Star className="h-2.5 w-2.5" /> VIP
                            </span>
                          )}
                        </div>
                      </div>

                      {v ? (
                        <div className="mt-3 space-y-1 border-t border-slate-200/70 pt-2.5 text-xs dark:border-slate-700/70">
                          <p className="truncate font-bold text-slate-900 dark:text-white">
                            {cust?.name || v.guestName || v.customerId || "Guest"}
                          </p>
                          <p className="font-mono text-[11px] font-semibold text-[#1E88E5]">
                            {v.customerId || v.visitId}
                          </p>
                          <div className="flex items-center justify-between pt-0.5 text-[11px] text-slate-500">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {timeAgo(v.seatedAt || v.arrivalTime)}
                            </span>
                            <span className="font-bold text-emerald-600">
                              {formatCurrency(v.totalBill || 0)}
                            </span>
                          </div>
                          {(v.attendedByName || t.assignedWaiter?.name) && (
                            <p className="truncate text-[10px] text-slate-500">
                              Staff: {v.attendedByName || t.assignedWaiter?.name}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="mt-4 text-[11px] font-medium text-slate-400">
                          {t.status === "AVAILABLE"
                            ? "Ready — click to seat"
                            : t.status === "RESERVED"
                              ? "Reserved — click to manage"
                              : "Cleaning — click when ready"}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Table & Customer Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selected.tableId} — {selected.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {selected.zone} Zone • {selected.capacity} seats
                  {selected.branchName ? ` • ${selected.branchName}` : ""}
                </p>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            {selected.currentVisit ? (
              <div className="space-y-3">
                <div className="space-y-1.5 rounded-xl bg-[#F5F9FF] p-4 text-xs dark:bg-slate-800">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <UserCheck className="h-4 w-4 text-[#1E88E5]" />
                    {selected.currentVisit.customer?.name ||
                      selected.currentVisit.guestName ||
                      "Guest"}
                  </div>
                  <p>
                    <strong>Customer ID:</strong>{" "}
                    <span className="font-mono font-bold text-[#0D47A1] dark:text-[#26C6DA]">
                      {selected.currentVisit.customerId || "Walk-in"}
                    </span>
                  </p>
                  <p>
                    <strong>Visit ID:</strong> {selected.currentVisit.visitId}
                  </p>
                  <p>
                    <strong>Party Size:</strong> {selected.currentVisit.partySize} •{" "}
                    <strong>Seated:</strong>{" "}
                    {timeAgo(selected.currentVisit.seatedAt || selected.currentVisit.arrivalTime)}
                  </p>
                  <p>
                    <strong>Current Bill:</strong>{" "}
                    <span className="font-bold text-emerald-600">
                      {formatCurrency(selected.currentVisit.totalBill || 0)}
                    </span>
                  </p>
                  {selected.currentVisit.attendedByName && (
                    <p>
                      <strong>Attended By:</strong> {selected.currentVisit.attendedByName} (
                      {selected.currentVisit.attendedById})
                    </p>
                  )}
                  {selected.currentVisit.customer?.totalVisits !== undefined && (
                    <p>
                      <strong>History:</strong> {selected.currentVisit.customer.totalVisits} visits •{" "}
                      {formatCurrency(selected.currentVisit.customer.totalSpending || 0)} total spend
                    </p>
                  )}
                  {selected.currentVisit.customer?.lastBranchName && (
                    <p>
                      <strong>Previous Branch:</strong>{" "}
                      {selected.currentVisit.customer.lastBranchName}
                    </p>
                  )}
                  {selected.currentVisit.customer?.favouriteDishes &&
                    selected.currentVisit.customer.favouriteDishes.length > 0 && (
                      <p>
                        <strong>Favourites:</strong>{" "}
                        {selected.currentVisit.customer.favouriteDishes.join(", ")}
                      </p>
                    )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => openOrderModal(selected)}
                    className="flex items-center justify-center gap-1 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-white hover:bg-amber-600"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" /> Order
                  </button>
                  <button
                    onClick={() => generateBill(selected.currentVisit!.visitId)}
                    className="flex items-center justify-center gap-1 rounded-xl bg-[#1E88E5] py-2.5 text-xs font-bold text-white hover:bg-[#0D47A1]"
                  >
                    <Receipt className="h-3.5 w-3.5" /> Bill
                  </button>
                  <button
                    onClick={() => closeVisit(selected.currentVisit!.visitId)}
                    className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Checkout
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {(["AVAILABLE", "RESERVED", "CLEANING"] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => changeStatus(selected.tableId, st)}
                    className="rounded-xl border border-slate-200 py-2 text-xs font-semibold hover:border-[#1E88E5] hover:bg-blue-50"
                  >
                    Mark {st}
                  </button>
                ))}
                <button
                  onClick={() => {
                    apiFetch("/demo/order", {
                      method: "POST",
                      body: JSON.stringify({ tableId: selected.tableId }),
                    }).then(() => {
                      setSelected(null);
                      loadTables();
                    });
                  }}
                  className="flex items-center justify-center gap-1 rounded-xl bg-[#1E88E5] py-2 text-xs font-semibold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Seat Demo
                </button>
              </div>
            )}

            <button
              onClick={() => setSelected(null)}
              className="w-full rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-600"
            >
              Close
            </button>
          </div>
        </div>
      )}
      {/* Place Menu Order Modal (sends straight to Kitchen KDS) */}
      {orderTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Take Order — {orderTable.tableId}
                </h3>
                <p className="text-xs text-slate-500">
                  Order goes straight to Kitchen Display System (KDS)
                </p>
              </div>
              <button
                onClick={() => setOrderTable(null)}
                className="text-xs font-semibold text-slate-400 hover:text-slate-600"
              >
                Close
              </button>
            </div>
            <div className="scrollbar-thin grid flex-1 grid-cols-1 gap-2 overflow-y-auto p-6 sm:grid-cols-2">
              {menuItems.map((item) => {
                const qty = cart[item.itemId] || 0;
                return (
                  <div
                    key={item.itemId}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatCurrency(item.price)} • {item.categoryName}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          setCart((c) => ({ ...c, [item.itemId]: Math.max(0, qty - 1) }))
                        }
                        className="h-7 w-7 rounded-lg border border-slate-200 text-xs font-bold"
                      >
                        -
                      </button>
                      <span className="w-5 text-center text-xs font-bold">{qty}</span>
                      <button
                        onClick={() => setCart((c) => ({ ...c, [item.itemId]: qty + 1 }))}
                        className="h-7 w-7 rounded-lg bg-[#1E88E5] text-xs font-bold text-white"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4 dark:border-slate-800">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {Object.values(cart).reduce((a, b) => a + b, 0)} item(s) •{" "}
                {formatCurrency(
                  menuItems.reduce((sum, m) => sum + (cart[m.itemId] || 0) * m.price, 0)
                )}
              </p>
              <button
                onClick={submitTableOrder}
                className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600"
              >
                Send Order to Kitchen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
