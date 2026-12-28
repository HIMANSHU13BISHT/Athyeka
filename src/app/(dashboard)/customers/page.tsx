"use client";

import { useEffect, useState, useCallback } from "react";
import { Search, UserPlus, ShieldCheck, ShieldOff, Trash2, History } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Customer, Order, Visit } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, formatDate } from "@/lib/utils";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", consentStatus: "NOT_ASKED" });
  const [historyData, setHistoryData] = useState<{
    customer: Customer;
    visits: Visit[];
    orders: Order[];
  } | null>(null);

  const loadCustomers = useCallback(async () => {
    const q = search ? `?search=${encodeURIComponent(search)}` : "";
    const res = await apiFetch<{ data: Customer[] }>(`/customers${q}`);
    setCustomers(res.data);
  }, [search]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/customers", { method: "POST", body: JSON.stringify(form) });
    setNewOpen(false);
    setForm({ name: "", phone: "", email: "", consentStatus: "NOT_ASKED" });
    loadCustomers();
  };

  const toggleConsent = async (customer: Customer, status: "GRANTED" | "REVOKED") => {
    await apiFetch(`/customers/${customer.customerId}/consent`, {
      method: "POST",
      body: JSON.stringify({ consentStatus: status }),
    });
    loadCustomers();
  };

  const deleteBiometric = async (customerId: string) => {
    await apiFetch(`/customers/${customerId}/biometrics`, { method: "DELETE" });
    loadCustomers();
  };

  const viewHistory = async (customerId: string) => {
    const res = await apiFetch<{ data: NonNullable<typeof historyData> }>(
      `/customers/${customerId}/history`
    );
    setHistoryData(res.data);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Customer Profiles & Consent
          </h1>
          <p className="text-sm text-slate-500">
            Permanent Customer IDs, QR alternatives, visit history & biometric privacy controls
          </p>
        </div>
        <button
          onClick={() => setNewOpen(true)}
          className="flex items-center gap-2 rounded-xl bg-[#1E88E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1]"
        >
          <UserPlus className="h-4 w-4" /> New Customer
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by Customer ID, name, or phone..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-sm outline-none focus:border-[#1E88E5] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-800/40">
                <th className="px-4 py-3">Customer ID</th>
                <th className="px-4 py-3">Name & Contact</th>
                <th className="px-4 py-3">Consent</th>
                <th className="px-4 py-3">Visits</th>
                <th className="px-4 py-3">Total Spend</th>
                <th className="px-4 py-3">Favourites</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {customers.map((c) => (
                <tr key={c._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-[#0D47A1] dark:text-[#26C6DA]">
                    {c.customerId}
                    {c.isVip && (
                      <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                        VIP
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {c.name || "Unnamed Guest"}
                    </p>
                    <p className="text-xs text-slate-500">{c.phone || c.qrCodeToken}</p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={c.consentStatus} />
                  </td>
                  <td className="px-4 py-3 font-medium">{c.totalVisits}</td>
                  <td className="px-4 py-3 font-bold text-emerald-600">
                    {formatCurrency(c.totalSpending)}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-500">
                    {c.favouriteDishes?.join(", ") || "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        onClick={() => viewHistory(c.customerId)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-blue-50 hover:text-[#1E88E5]"
                        title="View History"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>
                      {c.consentStatus !== "GRANTED" ? (
                        <button
                          onClick={() => toggleConsent(c, "GRANTED")}
                          className="rounded-lg border border-emerald-200 p-1.5 text-emerald-600 hover:bg-emerald-50"
                          title="Grant Biometric Consent"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          onClick={() => toggleConsent(c, "REVOKED")}
                          className="rounded-lg border border-amber-200 p-1.5 text-amber-600 hover:bg-amber-50"
                          title="Revoke Consent"
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {c.biometricEnrolled && (
                        <button
                          onClick={() => deleteBiometric(c.customerId)}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                          title="Delete Biometric Template"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Customer Modal */}
      {newOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Create Customer Profile
            </h3>
            <input
              placeholder="Full Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              placeholder="Phone (optional)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={form.consentStatus}
              onChange={(e) => setForm({ ...form, consentStatus: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="NOT_ASKED">Biometric Consent: Not Asked</option>
              <option value="GRANTED">Biometric Consent: Explicitly Granted</option>
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#1E88E5] px-4 py-2 text-xs font-semibold text-white"
              >
                Create Profile
              </button>
            </div>
          </form>
        </div>
      )}

      {/* History Modal */}
      {historyData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[80vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {historyData.customer.name} ({historyData.customer.customerId})
                </h3>
                <p className="text-xs text-slate-500">
                  QR Token: {historyData.customer.qrCodeToken}
                </p>
              </div>
              <button
                onClick={() => setHistoryData(null)}
                className="text-xs font-semibold text-slate-400 hover:text-slate-600"
              >
                Close
              </button>
            </div>
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase text-slate-400">
                Recent Orders ({historyData.orders.length})
              </h4>
              {historyData.orders.map((o) => (
                <div
                  key={o.orderId}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {o.orderId} • Table {o.tableId}
                    </p>
                    <p className="text-slate-500">
                      {formatDate(o.createdAt)} • {o.items?.map((i) => i.name).join(", ")}
                    </p>
                  </div>
                  <span className="font-bold text-emerald-600">{formatCurrency(o.total)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
