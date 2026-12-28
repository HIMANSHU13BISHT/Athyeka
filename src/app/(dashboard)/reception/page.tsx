"use client";

import { useEffect, useState, useCallback } from "react";
import {
  UserPlus,
  Sparkles,
  Grid3X3,
  Clock,
  Star,
  CheckCircle2,
  ShoppingBag,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useSocket } from "@/context/SocketContext";
import { Customer, MenuItem, RestaurantTable, Visit } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, timeAgo } from "@/lib/utils";

interface ArrivalEvent {
  customer?: Customer | null;
  suggestedTable?: RestaurantTable | null;
  isReturning: boolean;
  isSimulated?: boolean;
  confidence?: number;
  detectedAt: string;
}

export default function ReceptionPage() {
  const { socket } = useSocket();
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [latestArrival, setLatestArrival] = useState<ArrivalEvent | null>(null);

  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [partySize, setPartySize] = useState(2);
  const [targetTableId, setTargetTableId] = useState("");
  const [message, setMessage] = useState("");

  // Quick order modal state
  const [orderModalTable, setOrderModalTable] = useState<RestaurantTable | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});

  const loadData = useCallback(async () => {
    try {
      const [t, v, c, m] = await Promise.all([
        apiFetch<{ data: RestaurantTable[] }>("/tables"),
        apiFetch<{ data: Visit[] }>("/visits/active"),
        apiFetch<{ data: Customer[] }>("/customers"),
        apiFetch<{ data: MenuItem[] }>("/menu?available=true"),
      ]);
      setTables(t.data);
      setVisits(v.data);
      setCustomers(c.data);
      setMenuItems(m.data);
      const firstAvail = t.data.find((tb) => tb.status === "AVAILABLE");
      if (firstAvail && !targetTableId) setTargetTableId(firstAvail.tableId);
    } catch {
      // ignore
    }
  }, [targetTableId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!socket) return;
    socket.on("table:updated", loadData);
    socket.on("visit:updated", loadData);
    socket.on("customer:arrival", (evt: ArrivalEvent) => {
      setLatestArrival(evt);
      if (evt.customer?.customerId) setSelectedCustomerId(evt.customer.customerId);
      if (evt.suggestedTable?.tableId) setTargetTableId(evt.suggestedTable.tableId);
    });
    return () => {
      socket.off("table:updated", loadData);
      socket.off("visit:updated", loadData);
      socket.off("customer:arrival");
    };
  }, [socket, loadData]);

  const availableTables = tables.filter((t) => t.status === "AVAILABLE");
  const occupiedTables = tables.filter((t) => t.status === "OCCUPIED");
  const waitingQueue = visits.filter((v) => v.status === "WAITING");

  const handleAssignTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTableId) return;
    try {
      await apiFetch("/tables/assign", {
        method: "POST",
        body: JSON.stringify({
          tableId: targetTableId,
          customerId: selectedCustomerId || undefined,
          guestName: guestName || undefined,
          partySize,
        }),
      });
      setMessage(`✓ Seated at ${targetTableId} successfully!`);
      setGuestName("");
      setSelectedCustomerId("");
      setLatestArrival(null);
      loadData();
    } catch (err) {
      setMessage(`✕ ${err instanceof Error ? err.message : "Failed to assign"}`);
    }
  };

  const handleAddToQueue = async () => {
    try {
      await apiFetch("/visits", {
        method: "POST",
        body: JSON.stringify({
          customerId: selectedCustomerId || undefined,
          guestName: guestName || "Walk-in Guest",
          partySize,
        }),
      });
      setMessage("✓ Added guest to waiting queue");
      loadData();
    } catch (err) {
      setMessage(`✕ ${err instanceof Error ? err.message : "Failed"}`);
    }
  };

  const handleSeatFromQueue = async (visit: Visit) => {
    const firstAvail = availableTables[0];
    if (!firstAvail) {
      setMessage("✕ No tables currently available");
      return;
    }
    await apiFetch("/tables/assign", {
      method: "POST",
      body: JSON.stringify({
        tableId: firstAvail.tableId,
        visitId: visit.visitId,
        partySize: visit.partySize,
      }),
    });
    setMessage(`✓ Seated ${visit.guestName || visit.customerId} at ${firstAvail.tableId}`);
    loadData();
  };

  const handleSubmitOrder = async () => {
    if (!orderModalTable) return;
    const items = Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, quantity]) => ({ itemId, quantity }));
    if (!items.length) return;
    try {
      const res = await apiFetch<{ largeOrderNotice?: string | null }>("/orders", {
        method: "POST",
        body: JSON.stringify({
          tableId: orderModalTable.tableId,
          items,
        }),
      });
      setMessage(
        res.largeOrderNotice
          ? `✓ Order sent for ${orderModalTable.tableId}! ⚠ ${res.largeOrderNotice}`
          : `✓ Order sent to Kitchen for ${orderModalTable.tableId}!`
      );
      setOrderModalTable(null);
      setCart({});
      loadData();
    } catch (err) {
      setMessage(`✕ ${err instanceof Error ? err.message : "Order failed"}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Reception Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Live arrivals, returning guest recognition, waiting queue & table seating
          </p>
        </div>
        <button
          onClick={() =>
            apiFetch("/demo/arrival", { method: "POST", body: JSON.stringify({ returning: true }) })
          }
          className="flex items-center gap-2 rounded-xl bg-[#1E88E5] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0D47A1]"
        >
          <Sparkles className="h-4 w-4" />
          Simulate Returning Arrival
        </button>
      </div>

      {message && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-[#0D47A1]">
          {message}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Available Tables", value: availableTables.length, icon: Grid3X3, color: "text-emerald-600 bg-emerald-50" },
          { label: "Occupied Tables", value: occupiedTables.length, icon: Users, color: "text-[#1E88E5] bg-blue-50" },
          { label: "Waiting Queue", value: waitingQueue.length, icon: Clock, color: "text-amber-600 bg-amber-50" },
          { label: "Active Visits", value: visits.length, icon: CheckCircle2, color: "text-[#26C6DA] bg-cyan-50" },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <p className="text-xs font-semibold text-slate-400">{s.label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{s.value}</p>
              </div>
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${s.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Returning Customer Arrival Banner */}
      {latestArrival && latestArrival.customer && (
        <div className="rounded-2xl border-2 border-[#26C6DA] bg-gradient-to-r from-cyan-50 to-blue-50 p-5 shadow-sm dark:from-cyan-950/30 dark:to-blue-950/30">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-500" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#0D47A1]">
                  Returning Customer Identified{" "}
                  {latestArrival.isSimulated ? "(Simulated Demo)" : ""}
                </span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {latestArrival.customer.name} ({latestArrival.customer.customerId})
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {latestArrival.customer.totalVisits} past visits • Total Spend{" "}
                {formatCurrency(latestArrival.customer.totalSpending)} • Favourites:{" "}
                <strong>{latestArrival.customer.favouriteDishes?.join(", ") || "None"}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2">
              {latestArrival.suggestedTable && (
                <span className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1E88E5] shadow-sm">
                  Suggested: {latestArrival.suggestedTable.tableId}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Seat Customer Form */}
        <form
          onSubmit={handleAssignTable}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[#1E88E5]" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Seat Customer / Create Visit
            </h2>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              Existing Customer (optional)
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Walk-in / New Guest</option>
              {customers.map((c) => (
                <option key={c.customerId} value={c.customerId}>
                  {c.customerId} — {c.name || "Guest"} ({c.totalVisits} visits)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              Guest Name (for walk-ins)
            </label>
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="e.g., Jordan Lee"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">Party Size</label>
              <input
                type="number"
                min={1}
                max={20}
                value={partySize}
                onChange={(e) => setPartySize(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">Table</label>
              <select
                value={targetTableId}
                onChange={(e) => setTargetTableId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {availableTables.map((t) => (
                  <option key={t.tableId} value={t.tableId}>
                    {t.tableId} ({t.capacity} seats • {t.zone})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-xl bg-[#1E88E5] py-2.5 text-sm font-semibold text-white hover:bg-[#0D47A1]"
            >
              Assign Table
            </button>
            <button
              type="button"
              onClick={handleAddToQueue}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              + Queue
            </button>
          </div>
        </form>

        {/* Waiting Queue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">
            Waiting Queue ({waitingQueue.length})
          </h2>
          {waitingQueue.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No guests waiting</p>
          ) : (
            <div className="space-y-3">
              {waitingQueue.map((v) => (
                <div
                  key={v.visitId}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900/40 dark:bg-amber-950/20"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {v.guestName || v.customerId || "Guest"}
                    </p>
                    <p className="text-xs text-slate-500">
                      Party of {v.partySize} • {timeAgo(v.arrivalTime)} • {v.visitId}
                    </p>
                  </div>
                  <button
                    onClick={() => handleSeatFromQueue(v)}
                    className="rounded-lg bg-[#1E88E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
                  >
                    Seat Now
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Occupied Tables Quick Order */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">
            Active Tables ({occupiedTables.length})
          </h2>
          <div className="scrollbar-thin max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {occupiedTables.map((t) => (
              <div
                key={t.tableId}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {t.tableId}
                    </span>
                    <StatusBadge status={t.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t.currentVisit?.guestName || t.currentVisit?.customerId || "Active Guest"} •{" "}
                    {formatCurrency(t.currentVisit?.totalBill || 0)}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setOrderModalTable(t);
                    setCart({});
                  }}
                  className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Order
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Create Order Modal */}
      {orderModalTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Create Order — {orderModalTable.tableId}
              </h3>
              <button
                onClick={() => setOrderModalTable(null)}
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
                {Object.values(cart).reduce((a, b) => a + b, 0)} item(s) selected
              </p>
              <button
                onClick={handleSubmitOrder}
                className="rounded-xl bg-[#1E88E5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D47A1]"
              >
                Send to Kitchen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
