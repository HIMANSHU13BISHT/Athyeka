"use client";

import { useEffect, useState, useCallback } from "react";
import { ChefHat, Clock, Flame, CheckCircle2, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useSocket } from "@/context/SocketContext";
import { Order } from "@/lib/types";
import { playChime } from "@/lib/sound";
import { timeAgo } from "@/lib/utils";

const COLUMNS = [
  { key: "NEW", label: "New Orders", statuses: ["PENDING", "CONFIRMED"], accent: "border-t-[#1E88E5]" },
  { key: "PREPARING", label: "Preparing", statuses: ["PREPARING"], accent: "border-t-amber-500" },
  { key: "READY", label: "Ready for Pickup", statuses: ["READY"], accent: "border-t-emerald-500" },
  { key: "COMPLETED", label: "Served / Completed", statuses: ["SERVED", "COMPLETED"], accent: "border-t-slate-400" },
];

export default function KitchenDisplayPage() {
  const { socket } = useSocket();
  const [orders, setOrders] = useState<Order[]>([]);

  const loadOrders = useCallback(async () => {
    try {
      const res = await apiFetch<{ data: Order[] }>("/orders");
      setOrders(res.data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (ord: Order) => {
      playChime("order");
      setOrders((prev) => [ord, ...prev.filter((o) => o.orderId !== ord.orderId)]);
    };
    const onUpdate = (ord: Order) => {
      setOrders((prev) => prev.map((o) => (o.orderId === ord.orderId ? ord : o)));
    };
    socket.on("order:new", onNew);
    socket.on("order:updated", onUpdate);
    return () => {
      socket.off("order:new", onNew);
      socket.off("order:updated", onUpdate);
    };
  }, [socket]);

  const changeStatus = async (orderId: string, status: Order["status"]) => {
    await apiFetch(`/orders/${orderId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status }),
    });
    loadOrders();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <ChefHat className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Kitchen Display System (KDS)
            </h1>
            <p className="text-sm text-slate-500">
              Live order tickets synced instantly via Socket.IO
            </p>
          </div>
        </div>
        <button
          onClick={() =>
            apiFetch("/demo/order", { method: "POST", body: JSON.stringify({ tableId: "T-05" }) })
          }
          className="flex items-center gap-2 rounded-xl bg-[#1E88E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1]"
        >
          <Sparkles className="h-4 w-4" />
          Simulate Incoming Order
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const colOrders = orders.filter((o) => col.statuses.includes(o.status));
          return (
            <div
              key={col.key}
              className={`flex min-h-[60vh] flex-col rounded-2xl border border-slate-200 border-t-4 bg-white/80 p-3 dark:border-slate-800 dark:bg-slate-900/60 ${col.accent}`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">{col.label}</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {colOrders.length}
                </span>
              </div>

              <div className="space-y-3">
                {colOrders.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">No tickets</p>
                ) : (
                  colOrders.map((order) => (
                    <div
                      key={order.orderId}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-sm font-bold text-[#0D47A1] dark:text-[#26C6DA]">
                            {order.orderId}
                          </span>
                          <p className="text-xs font-semibold text-slate-500">
                            Table {order.tableId}
                            {order.customerId ? ` • ${order.customerId}` : ""}
                          </p>
                        </div>
                        <span className="flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          {timeAgo(order.createdAt)}
                        </span>
                      </div>

                      <ul className="my-3 space-y-1.5 border-y border-slate-100 py-2.5 dark:border-slate-800">
                        {order.items?.map((item, idx) => (
                          <li key={idx} className="flex justify-between text-xs">
                            <span className="font-semibold text-slate-800 dark:text-slate-100">
                              {item.quantity}× {item.name}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {order.specialInstructions && (
                        <p className="mb-3 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                          Note: {order.specialInstructions}
                        </p>
                      )}

                      <div className="flex gap-2">
                        {(order.status === "PENDING" || order.status === "CONFIRMED") && (
                          <button
                            onClick={() => changeStatus(order.orderId, "PREPARING")}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-2 text-xs font-bold text-white hover:bg-amber-600"
                          >
                            <Flame className="h-3.5 w-3.5" /> Start Prep
                          </button>
                        )}
                        {order.status === "PREPARING" && (
                          <button
                            onClick={() => changeStatus(order.orderId, "READY")}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Mark Ready
                          </button>
                        )}
                        {order.status === "READY" && (
                          <button
                            onClick={() => changeStatus(order.orderId, "SERVED")}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1E88E5] py-2 text-xs font-bold text-white hover:bg-[#0D47A1]"
                          >
                            Mark Served
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
