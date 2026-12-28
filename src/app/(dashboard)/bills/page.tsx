"use client";

import { useEffect, useState, useCallback } from "react";
import { Receipt, Printer, CheckCircle2, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useSocket } from "@/context/SocketContext";
import { Visit } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency } from "@/lib/utils";

interface BillLineItem {
  orderId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface BillRecord {
  _id: string;
  billId: string;
  visitId: string;
  customerId?: string;
  customerName?: string;
  tableId: string;
  branchId: string;
  branchName: string;
  orders: string[];
  lineItems?: BillLineItem[];
  subtotal: number;
  discount: number;
  tax: number;
  tip: number;
  total: number;
  paymentMethod: "CASH" | "CARD" | "UPI" | "PENDING";
  paymentStatus: "UNPAID" | "PAID" | "CANCELLED";
  paidAt?: string;
  createdAt: string;
}

export default function BillsPage() {
  const { socket } = useSocket();
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [activeVisits, setActiveVisits] = useState<Visit[]>([]);
  const [selectedVisitId, setSelectedVisitId] = useState("");
  const [tip, setTip] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [msg, setMsg] = useState("");
  const [printBill, setPrintBill] = useState<BillRecord | null>(null);

  const loadData = useCallback(async () => {
    const [bRes, vRes] = await Promise.all([
      apiFetch<{ data: BillRecord[] }>("/bills"),
      apiFetch<{ data: Visit[] }>("/visits/active"),
    ]);
    setBills(bRes.data);
    const seatedVisits = vRes.data.filter((v) => v.status !== "WAITING");
    setActiveVisits(seatedVisits);
    if (!selectedVisitId && seatedVisits.length > 0) {
      const withOrders = seatedVisits.find((v) => (v.totalBill || 0) > 0) || seatedVisits[0];
      setSelectedVisitId(withOrders.visitId);
    }
  }, [selectedVisitId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!socket) return;
    socket.on("bill:updated", loadData);
    socket.on("visit:updated", loadData);
    socket.on("order:new", loadData);
    socket.on("order:updated", loadData);
    return () => {
      socket.off("bill:updated", loadData);
      socket.off("visit:updated", loadData);
      socket.off("order:new", loadData);
      socket.off("order:updated", loadData);
    };
  }, [socket, loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVisitId) return;
    try {
      await apiFetch("/bills/generate", {
        method: "POST",
        body: JSON.stringify({ visitId: selectedVisitId, tip, discount }),
      });
      setMsg(`✓ Bill generated for ${selectedVisitId}`);
      setTip(0);
      setDiscount(0);
      loadData();
    } catch (err) {
      setMsg(`✕ ${err instanceof Error ? err.message : "Failed"}`);
    }
  };

  const handlePay = async (billId: string, paymentMethod: "CASH" | "CARD" | "UPI") => {
    try {
      await apiFetch(`/bills/${billId}/pay`, {
        method: "PUT",
        body: JSON.stringify({ paymentMethod, closeVisit: true }),
      });
      setMsg(`✓ Bill ${billId} paid via ${paymentMethod} & table released!`);
      loadData();
    } catch (err) {
      setMsg(`✕ ${err instanceof Error ? err.message : "Failed"}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Bill Management</h1>
        <p className="text-sm text-slate-500">
          Generate bills from table orders, collect payments, print invoices & auto-close visits
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-[#0D47A1]">
          {msg}
        </div>
      )}

      <form
        onSubmit={handleGenerate}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="min-w-[220px] flex-1">
          <label className="mb-1 block text-xs font-semibold text-slate-500">Active Visit / Table</label>
          <select
            value={selectedVisitId}
            onChange={(e) => setSelectedVisitId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            {activeVisits.map((v) => (
              <option key={v.visitId} value={v.visitId}>
                {v.tableId || "Walk-in"} — {v.guestName || v.customerId} •{" "}
                {(v.totalBill || 0) > 0
                  ? `${formatCurrency(v.totalBill || 0)} (Ready to Bill)`
                  : "No menu orders yet"}
              </option>
            ))}
          </select>
        </div>
        <div className="w-28">
          <label className="mb-1 block text-xs font-semibold text-slate-500">Discount ($)</label>
          <input
            type="number"
            min={0}
            step={0.5}
            value={discount}
            onChange={(e) => setDiscount(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div className="w-28">
          <label className="mb-1 block text-xs font-semibold text-slate-500">Tip ($)</label>
          <input
            type="number"
            min={0}
            step={0.5}
            value={tip}
            onChange={(e) => setTip(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <button
          type="submit"
          className="flex items-center gap-1.5 rounded-xl bg-[#1E88E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D47A1]"
        >
          <Plus className="h-4 w-4" /> Generate Bill
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-800/40">
                <th className="px-4 py-3">Bill ID</th>
                <th className="px-4 py-3">Table / Branch</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {bills.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-400">
                    No bills generated yet
                  </td>
                </tr>
              ) : (
                bills.map((b) => (
                  <tr key={b._id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#0D47A1] dark:text-[#26C6DA]">
                      {b.billId}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <strong>{b.tableId}</strong>
                      <p className="text-slate-500">{b.branchName}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {b.customerName || b.customerId || "Guest"}
                      </p>
                      <p className="text-slate-400">
                        {b.orders.length > 0
                          ? `${b.orders.join(", ")} (${b.lineItems?.length || 0} item${(b.lineItems?.length || 0) === 1 ? "" : "s"})`
                          : b.visitId}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-600">
                      {formatCurrency(b.total)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={b.paymentStatus === "PAID" ? "COMPLETED" : "PENDING"}
                      />
                      {b.paymentMethod !== "PENDING" && (
                        <span className="ml-1.5 text-[10px] font-semibold text-slate-500">
                          {b.paymentMethod}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        {b.paymentStatus === "UNPAID" && (
                          <>
                            <button
                              onClick={() => handlePay(b.billId, "CASH")}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              Cash
                            </button>
                            <button
                              onClick={() => handlePay(b.billId, "CARD")}
                              className="rounded-lg bg-[#1E88E5] px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              Card
                            </button>
                            <button
                              onClick={() => handlePay(b.billId, "UPI")}
                              className="rounded-lg bg-[#26C6DA] px-2.5 py-1 text-[11px] font-bold text-slate-900"
                            >
                              UPI
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => setPrintBill(b)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="View Receipt"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {printBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-6 text-sm shadow-2xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 font-bold">
                <Receipt className="h-4 w-4 text-[#1E88E5]" /> Athyeka Cafe
              </div>
              <span className="font-mono text-xs font-semibold text-slate-500">{printBill.billId}</span>
            </div>
            <div className="space-y-1.5 text-xs">
              <p><strong>Table:</strong> {printBill.tableId}</p>
              <p><strong>Customer:</strong> {printBill.customerName || printBill.customerId || "Guest"}</p>
              <p><strong>Orders:</strong> {printBill.orders.join(", ") || "—"}</p>
              {printBill.lineItems && printBill.lineItems.length > 0 && (
                <div className="mt-2 space-y-1 rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Menu Items Ordered</p>
                  {printBill.lineItems.map((it, idx) => (
                    <div key={idx} className="flex justify-between gap-2">
                      <span className="truncate">
                        {it.quantity}× {it.name}
                      </span>
                      <span className="shrink-0 font-semibold">{formatCurrency(it.lineTotal)}</span>
                    </div>
                  ))}
                </div>
              )}
              <hr className="my-2" />
              <div className="flex justify-between"><span>Subtotal (Menu)</span><span>{formatCurrency(printBill.subtotal)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span>-{formatCurrency(printBill.discount)}</span></div>
              <div className="flex justify-between"><span>Tax</span><span>{formatCurrency(printBill.tax)}</span></div>
              <div className="flex justify-between"><span>Tip</span><span>{formatCurrency(printBill.tip)}</span></div>
              <div className="flex justify-between pt-1 text-sm font-bold"><span>Total</span><span>{formatCurrency(printBill.total)}</span></div>
            </div>
            {printBill.paymentStatus === "PAID" && (
              <p className="flex items-center justify-center gap-1 rounded-lg bg-emerald-50 py-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> PAID ({printBill.paymentMethod}) — Thank you!
              </p>
            )}
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => window.print()}
                className="flex-1 rounded-xl bg-[#1E88E5] py-2 text-xs font-bold text-white"
              >
                Print Receipt
              </button>
              <button
                onClick={() => setPrintBill(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
