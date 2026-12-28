"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ConciergeBell,
  ChefHat,
  UtensilsCrossed,
  Camera,
  Users,
  Grid3X3,
  BookOpen,
  BarChart3,
  Settings,
  Cpu,
  LogOut,
  Receipt,
  Shield,
  ScrollText,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import { UserRole } from "@/lib/types";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: "Admin Dashboard", href: "/admin", icon: LayoutDashboard, roles: ["SUPER_ADMIN"] },
  { label: "Reception", href: "/reception", icon: ConciergeBell, roles: ["SUPER_ADMIN", "RECEPTION"] },
  { label: "Kitchen KDS", href: "/kitchen", icon: ChefHat, roles: ["SUPER_ADMIN", "KITCHEN"] },
  { label: "Waiter / Staff", href: "/waiter", icon: UtensilsCrossed, roles: ["SUPER_ADMIN", "WAITER"] },
  { label: "AI Camera", href: "/camera", icon: Camera, roles: ["SUPER_ADMIN", "RECEPTION", "WAITER"] },
  { label: "Customers", href: "/customers", icon: Users, roles: ["SUPER_ADMIN", "RECEPTION"] },
  { label: "Floor & Tables", href: "/tables", icon: Grid3X3, roles: ["SUPER_ADMIN", "RECEPTION", "WAITER"] },
  { label: "Menu", href: "/menu", icon: BookOpen, roles: ["SUPER_ADMIN", "RECEPTION", "KITCHEN", "WAITER"] },
  { label: "Bills", href: "/bills", icon: Receipt, roles: ["SUPER_ADMIN", "RECEPTION", "WAITER"] },
  { label: "Roles & Cards", href: "/roles", icon: Shield, roles: ["SUPER_ADMIN"] },
  { label: "Audit Logs", href: "/audit-logs", icon: ScrollText, roles: ["SUPER_ADMIN"] },
  { label: "Analytics", href: "/analytics", icon: BarChart3, roles: ["SUPER_ADMIN"] },
  { label: "Settings", href: "/settings", icon: Settings, roles: ["SUPER_ADMIN"] },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const visibleItems = NAV_ITEMS.filter(
    (item) => !user || user.role === "SUPER_ADMIN" || item.roles.includes(user.role)
  );

  return (
    <aside className="flex h-full w-64 flex-col border-r border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5 dark:border-slate-800">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#1E88E5] to-[#0D47A1] text-white shadow-sm">
          <Cpu className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
            Athyeka Cafe
          </h1>
          <p className="text-[11px] font-medium text-[#1E88E5]">Hospitality OS</p>
        </div>
      </div>

      <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto p-3">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                active
                  ? "bg-[#1E88E5] text-white shadow-sm shadow-blue-500/20"
                  : "text-slate-600 hover:bg-[#F5F9FF] hover:text-[#0D47A1] dark:text-slate-300 dark:hover:bg-slate-800"
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", active ? "text-white" : "text-slate-400")} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="border-t border-slate-100 p-3 dark:border-slate-800">
          <div className="mb-2 flex items-center gap-3 rounded-xl bg-[#F5F9FF] px-3 py-2.5 dark:bg-slate-800/70">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0D47A1] text-xs font-bold text-white">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {user.name}
              </p>
              <p className="truncate text-[10px] font-medium uppercase tracking-wide text-slate-500">
                {user.role.replace("_", " ")}
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-red-50 hover:text-red-600 hover:border-red-200 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-red-950/30"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      )}
    </aside>
  );
}
