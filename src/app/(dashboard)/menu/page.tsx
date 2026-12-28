"use client";

import { useEffect, useState, useCallback } from "react";
import { Search, Clock, Leaf } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { MenuCategory, MenuItem } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

export default function MenuPage() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");

  const loadMenu = useCallback(async () => {
    const params = new URLSearchParams();
    if (activeCategory !== "All") params.set("category", activeCategory);
    if (search) params.set("search", search);
    const [catRes, itemRes] = await Promise.all([
      apiFetch<{ data: MenuCategory[] }>("/menu/categories"),
      apiFetch<{ data: MenuItem[] }>(`/menu?${params.toString()}`),
    ]);
    setCategories(catRes.data);
    setItems(itemRes.data);
  }, [activeCategory, search]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Menu Management</h1>
        <p className="text-sm text-slate-500">
          Browse all dishes, pricing, categories, preparation times & availability
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveCategory("All")}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
              activeCategory === "All"
                ? "bg-[#1E88E5] text-white"
                : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            All Items
          </button>
          {categories.map((c) => (
            <button
              key={c._id}
              onClick={() => setActiveCategory(c.name)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                activeCategory === c.name
                  ? "bg-[#1E88E5] text-white"
                  : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dishes..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div
            key={item._id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-[#1E88E5]">
                  {item.categoryName}
                </span>
                <span className="font-mono text-[11px] text-slate-400">{item.itemId}</span>
              </div>
              <h3 className="mt-2.5 flex items-center gap-1.5 text-base font-bold text-slate-900 dark:text-white">
                {item.name}
                {item.isVegetarian && <Leaf className="h-3.5 w-3.5 text-emerald-500" />}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.description}</p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="text-lg font-bold text-[#0D47A1] dark:text-[#26C6DA]">
                {formatCurrency(item.price)}
              </span>
              <span className="flex items-center gap-1 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" /> {item.prepTimeMinutes}m prep
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
