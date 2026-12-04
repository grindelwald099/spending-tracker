import type { Category } from "./types";

export const CATEGORY_META: Record<Category, { color: string; badge: string; icon: string }> = {
  Food: { color: "#f59e0b", badge: "bg-amber-50 text-amber-700 ring-amber-600/20", icon: "🍽️" },
  Transportation: { color: "#3b82f6", badge: "bg-blue-50 text-blue-700 ring-blue-600/20", icon: "🚗" },
  Entertainment: { color: "#a855f7", badge: "bg-purple-50 text-purple-700 ring-purple-600/20", icon: "🎬" },
  Shopping: { color: "#ec4899", badge: "bg-pink-50 text-pink-700 ring-pink-600/20", icon: "🛍️" },
  Bills: { color: "#10b981", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", icon: "🧾" },
  Other: { color: "#64748b", badge: "bg-slate-100 text-slate-700 ring-slate-600/20", icon: "📦" },
};
