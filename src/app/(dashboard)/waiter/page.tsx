"use client";

import { useEffect, useState, useCallback } from "react";
import { Hand, CheckCircle2, BellRing, XCircle, Sparkles, ThumbsUp, CreditCard } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useSocket } from "@/context/SocketContext";
import { Order, RestaurantTable, ServiceRequest } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { playChime } from "@/lib/sound";
import { formatCurrency, timeAgo } from "@/lib/utils";

interface TablePopup {
  tableId: string;
  visitId: string;
  customerId?: string;
  guestName?: string;
  snapshotUrl?: string;
  isReturning: boolean;
  totalVisits: number;
  lastBranchName?: string;
  favouriteDishes?: string[];
  seatedAt: string;
}

interface BriefingData {
  visit: { visitId: string; tableId?: string; guestName?: string };
  staff: { name: string; staffCardId: string };
  customer: { name?: string; customerId: string; totalVisits: number; totalSpending: number; lastBranchName?: string; favouriteDishes?: string[] } | null;
  isReturning: boolean;
  previousOrders: Array<{ orderId: string; branchName?: string; createdAt: string; total: number; items: string[] }>;
  suggestedNewDishes: Array<{ itemId: string; name: string; price: number; prepTimeMinutes: number }>;
}

export default function WaiterDashboardPage() {
  const { socket } = useSocket();
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [readyOrders, setReadyOrders] = useState<Order[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [popup, setPopup] = useState<TablePopup | null>(null);
  const [cardId, setCardId] = useState("ID-104");
  const [briefing, setBriefing] = useState<BriefingData | null>(null);
  const [scanError, setScanError] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [reqRes, ordRes, tblRes] = await Promise.all([
        apiFetch<{ data: ServiceRequest[] }>("/service-requests"),
        apiFetch<{ data: Order[] }>("/orders?status=READY"),
        apiFetch<{ data: RestaurantTable[] }>("/tables"),
      ]);
      setRequests(reqRes.data);
      setReadyOrders(ordRes.data);
      setTables(tblRes.data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!socket) return;
    const onNewReq = (r: ServiceRequest) => {
      playChime("alert");
      setRequests((prev) => [r, ...prev]);
    };
    const onUpdatedReq = (r: ServiceRequest) => {
      setRequests((prev) => prev.map((x) => (x.requestId === r.requestId ? r : x)));
    };
    const onTablePopup = (p: TablePopup) => {
      playChime("alert");
      setPopup(p);
      loadAll();
    };
    socket.on("service-request:new", onNewReq);
    socket.on("service-request:updated", onUpdatedReq);
    socket.on("staff:table-popup", onTablePopup);
    socket.on("order:updated", loadAll);
    socket.on("table:updated", loadAll);
    return () => {
      socket.off("service-request:new", onNewReq);
      socket.off("service-request:updated", onUpdatedReq);
      socket.off("staff:table-popup", onTablePopup);
      socket.off("order:updated", loadAll);
      socket.off("table:updated", loadAll);
    };
  }, [socket, loadAll]);

  const claimWithCard = async (visitId: string) => {
    setScanError("");
    try {
      const res = await apiFetch<{ data: BriefingData }>(`/visits/${visitId}/claim`, {
        method: "POST",
        body: JSON.stringify({ staffCardId: cardId }),
      });
      setBriefing(res.data);
      setPopup(null);
      loadAll();
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Card scan failed");
    }
  };

  const updateRequestStatus = async (requestId: string, status: ServiceRequest["status"]) => {
    await apiFetch(`/service-requests/${requestId}`, {
      method: "PUT",
      body: JSON.stringify({ status }),
    });
    loadAll();
  };

  const markOrderServed = async (orderId: string) => {
    await apiFetch(`/orders/${orderId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status: "SERVED" }),
    });
    loadAll();
  };

  const activeRequests = requests.filter((r) =>
    ["PENDING", "ACKNOWLEDGED", "IN_PROGRESS"].includes(r.status)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Waiter / Staff Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Real-time AI gesture assistance alerts, ready orders & assigned tables
          </p>
        </div>
        <button
          onClick={() =>
            apiFetch("/demo/gesture", {
              method: "POST",
              body: JSON.stringify({ tableId: "T-05", gestureType: "WAVING" }),
            })
          }
          className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600"
        >
          <Sparkles className="h-4 w-4" />
          Simulate Wave Alert
        </button>
      </div>

      {/* Active Assistance Requests */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-red-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Customer Assistance Requests ({activeRequests.length})
            </h2>
          </div>
        </div>

        {activeRequests.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            All customer requests are cleared!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {activeRequests.map((req) => {
              const isThumbsUp = req.gestureType === "THUMBS_UP";
              return (
                <div
                  key={req.requestId}
                  className={`rounded-2xl border-2 p-4 shadow-sm ${
                    req.status === "PENDING"
                      ? isThumbsUp
                        ? "border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20"
                        : "border-red-300 bg-red-50/50 dark:bg-red-950/20"
                      : "border-blue-200 bg-blue-50/30 dark:bg-blue-950/20"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      {isThumbsUp ? (
                        <ThumbsUp className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <Hand className="h-5 w-5 text-red-500" />
                      )}
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {isThumbsUp ? "Customer Feedback" : "Customer Needs Assistance"}
                        </p>
                        <p className="text-base font-bold text-slate-900 dark:text-white">
                          Table {req.tableId}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={req.status} />
                  </div>

                  <div className="my-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <p>
                      <strong>Customer:</strong> {req.customerId || "Guest"}
                    </p>
                    <p>
                      <strong>Detected Gesture:</strong> {req.gestureType.replace("_", " ")} (
                      {Math.round((req.confidence || 0.9) * 100)}%)
                    </p>
                    <p>
                      <strong>Detected:</strong> {timeAgo(req.detectedAt)} • Source: {req.source}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    {req.status === "PENDING" && (
                      <button
                        onClick={() => updateRequestStatus(req.requestId, "ACKNOWLEDGED")}
                        className="flex-1 rounded-xl bg-[#1E88E5] py-2 text-xs font-bold text-white hover:bg-[#0D47A1]"
                      >
                        Acknowledge
                      </button>
                    )}
                    <button
                      onClick={() => updateRequestStatus(req.requestId, "COMPLETED")}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                    </button>
                    <button
                      onClick={() => updateRequestStatus(req.requestId, "DISMISSED")}
                      className="flex items-center justify-center rounded-xl border border-slate-200 px-2.5 py-2 text-slate-500 hover:bg-slate-100"
                      title="Dismiss false detection"
                    >
                      <XCircle className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Orders Ready for Pickup */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">
            Orders Ready for Pickup ({readyOrders.length})
          </h2>
          {readyOrders.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No orders waiting at pass</p>
          ) : (
            <div className="space-y-3">
              {readyOrders.map((ord) => (
                <div
                  key={ord.orderId}
                  className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {ord.orderId} — Table {ord.tableId}
                    </p>
                    <p className="text-xs text-slate-500">
                      {ord.items?.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                    </p>
                  </div>
                  <button
                    onClick={() => markOrderServed(ord.orderId)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Serve
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Occupied Tables (Scan ID Card to Attend)
            </h2>
            <div className="flex items-center gap-1.5">
              <CreditCard className="h-4 w-4 text-[#1E88E5]" />
              <input
                value={cardId}
                onChange={(e) => setCardId(e.target.value)}
                placeholder="ID-104"
                className="w-24 rounded-lg border border-slate-200 px-2 py-1 font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          {scanError && <p className="mb-2 text-xs font-semibold text-red-600">{scanError}</p>}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {tables
              .filter((t) => t.status === "OCCUPIED")
              .map((t) => (
                <button
                  key={t.tableId}
                  onClick={() => t.currentVisit?.visitId && claimWithCard(t.currentVisit.visitId)}
                  className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-left transition hover:border-[#1E88E5] hover:shadow-sm dark:border-blue-900/40 dark:bg-blue-950/20"
                >
                  <p className="text-sm font-bold text-[#0D47A1] dark:text-[#26C6DA]">{t.tableId}</p>
                  <p className="text-[11px] text-slate-500">{t.zone}</p>
                  <p className="mt-1 truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t.currentVisit?.guestName || t.currentVisit?.customerId || "Active"}
                  </p>
                  <p className="mt-1 text-[10px] font-bold text-[#1E88E5]">Tap to Scan & Attend →</p>
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* Live Seated Customer Pop-Up */}
      {popup && (
        <div className="fixed bottom-5 right-5 z-50 w-80 rounded-2xl border-2 border-[#26C6DA] bg-white p-4 shadow-2xl dark:bg-slate-900">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E88E5]">
            Customer Seated & Waiting • {popup.tableId}
          </p>
          <div className="mt-2 flex items-center gap-3">
            {popup.snapshotUrl ? (
              <img src={popup.snapshotUrl} alt="Guest" className="h-12 w-12 rounded-xl object-cover" />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-[#0D47A1]">
                {(popup.guestName || "G").slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1 text-xs">
              <p className="truncate font-bold text-slate-900 dark:text-white">
                {popup.guestName || popup.customerId || "New Guest"}
              </p>
              <p className="text-slate-500">
                {popup.isReturning ? `Returning (${popup.totalVisits} visits)` : "New Customer"} • {timeAgo(popup.seatedAt)}
              </p>
              {popup.lastBranchName && (
                <p className="truncate text-[11px] text-emerald-600">Last: {popup.lastBranchName}</p>
              )}
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => claimWithCard(popup.visitId)}
              className="flex-1 rounded-xl bg-[#1E88E5] py-2 text-xs font-bold text-white"
            >
              Scan ID ({cardId}) & Attend
            </button>
            <button
              onClick={() => setPopup(null)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Customer Briefing Modal after ID Card Scan */}
      {briefing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#1E88E5]">
                  Attended by {briefing.staff.name} ({briefing.staff.staffCardId})
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {briefing.visit.tableId} — {briefing.customer?.name || briefing.visit.guestName || "Guest"}
                </h3>
                <p className="text-xs text-slate-500">
                  {briefing.isReturning
                    ? `Returning across branches (${briefing.customer?.totalVisits} visits • ${formatCurrency(briefing.customer?.totalSpending || 0)})`
                    : "New Customer — Welcome & share menu recommendations!"}
                </p>
              </div>
              <button onClick={() => setBriefing(null)} className="text-xs font-semibold text-slate-400">
                Close
              </button>
            </div>

            {briefing.previousOrders.length > 0 && (
              <div className="space-y-2 rounded-xl bg-emerald-50/60 p-3 text-xs dark:bg-emerald-950/20">
                <p className="font-bold text-emerald-800 dark:text-emerald-300">
                  Previous Orders (Ask: &ldquo;Same order or try something new?&rdquo;)
                </p>
                {briefing.previousOrders.slice(0, 3).map((o) => (
                  <p key={o.orderId} className="text-slate-700 dark:text-slate-200">
                    <strong>{o.branchName}</strong> ({new Date(o.createdAt).toLocaleDateString()}):{" "}
                    {o.items.join(", ")} — {formatCurrency(o.total)}
                  </p>
                ))}
              </div>
            )}

            <div className="space-y-2 rounded-xl bg-blue-50/60 p-3 text-xs dark:bg-blue-950/20">
              <p className="font-bold text-[#0D47A1] dark:text-[#26C6DA]">
                Suggested New Dishes to Recommend
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {briefing.suggestedNewDishes.map((d) => (
                  <div key={d.itemId} className="rounded-lg bg-white px-2.5 py-1.5 dark:bg-slate-800">
                    <p className="font-semibold">{d.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatCurrency(d.price)} • ~{d.prepTimeMinutes}m prep
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
