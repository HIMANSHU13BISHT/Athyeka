import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number, symbol = "$"): string {
  return `${symbol}${Number(value || 0).toFixed(2)}`;
}

export function formatTime(dateInput?: string | Date): string {
  if (!dateInput) return "--:--";
  const d = new Date(dateInput);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatDate(dateInput?: string | Date): string {
  if (!dateInput) return "—";
  const d = new Date(dateInput);
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

export function timeAgo(dateInput?: string | Date): string {
  if (!dateInput) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}
