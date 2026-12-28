"use client";

import { useEffect, useState, useCallback } from "react";
import { Shield, UserPlus, CreditCard } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { UserRole } from "@/lib/types";

interface StaffRow {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  staffCardId?: string;
  branchId?: string;
  assignedZones?: string[];
}

interface BranchRow {
  branchId: string;
  name: string;
  city: string;
}

export default function RolesManagementPage() {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "WAITER" as UserRole,
    staffCardId: "",
    branchId: "BR-01",
  });
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    const [sRes, bRes] = await Promise.all([
      apiFetch<{ data: StaffRow[] }>("/roles/staff"),
      apiFetch<{ data: BranchRow[] }>("/branches"),
    ]);
    setStaff(sRes.data);
    setBranches(bRes.data);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/roles/staff", { method: "POST", body: JSON.stringify(form) });
      setMsg("✓ Staff account & ID card created!");
      setForm({ name: "", email: "", role: "WAITER", staffCardId: "", branchId: "BR-01" });
      loadData();
    } catch (err) {
      setMsg(`✕ ${err instanceof Error ? err.message : "Failed"}`);
    }
  };

  const updateField = async (id: string, patch: Partial<StaffRow>) => {
    await apiFetch(`/roles/staff/${id}`, { method: "PUT", body: JSON.stringify(patch) });
    loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Role, Staff & ID Card Management
        </h1>
        <p className="text-sm text-slate-500">
          Assign RBAC roles, restaurant branches, and scannable Staff ID cards (e.g. ID-104)
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-[#0D47A1]">
          {msg}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <input
          required
          placeholder="Staff Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        />
        <input
          required
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        />
        <input
          placeholder="Card ID (e.g. ID-106)"
          value={form.staffCardId}
          onChange={(e) => setForm({ ...form, staffCardId: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        />
        <select
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="WAITER">WAITER</option>
          <option value="RECEPTION">RECEPTION</option>
          <option value="KITCHEN">KITCHEN</option>
          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
        </select>
        <select
          value={form.branchId}
          onChange={(e) => setForm({ ...form, branchId: e.target.value })}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          {branches.map((b) => (
            <option key={b.branchId} value={b.branchId}>
              {b.branchId} — {b.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1E88E5] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1]"
        >
          <UserPlus className="h-4 w-4" /> Add Staff
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-800/40">
              <th className="px-4 py-3">Staff</th>
              <th className="px-4 py-3">ID Card</th>
              <th className="px-4 py-3">Branch</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {staff.map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-3">
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    <Shield className="h-3.5 w-3.5 text-[#1E88E5]" /> {s.name}
                  </p>
                  <p className="text-xs text-slate-500">{s.email}</p>
                </td>
                <td className="px-4 py-3 font-mono text-xs font-bold text-[#0D47A1] dark:text-[#26C6DA]">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 dark:bg-blue-950/40">
                    <CreditCard className="h-3 w-3" /> {s.staffCardId || "Unassigned"}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs">{s.branchId || "BR-01"}</td>
                <td className="px-4 py-3">
                  <select
                    value={s.role}
                    onChange={(e) => updateField(s._id, { role: e.target.value as UserRole })}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                    <option value="RECEPTION">RECEPTION</option>
                    <option value="KITCHEN">KITCHEN</option>
                    <option value="WAITER">WAITER</option>
                  </select>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => updateField(s._id, { active: !s.active })}
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      s.active
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {s.active ? "Active" : "Disabled"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
