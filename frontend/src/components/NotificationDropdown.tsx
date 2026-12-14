"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { ErrorMessage } from "@/components/ErrorMessage";
import type { NotificationItem } from "@/types";

export function NotificationDropdown() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiFetch<{ unread_count: number; items: NotificationItem[] }>("/notifications");
      setItems(data.items.slice(0, 6));
      setUnreadCount(data.unread_count);
    } catch {
      setLoadError("Could not load notifications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const handleMarkRead = async (id: string) => {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: "POST" });
      await loadNotifications();
    } catch {
      // ignore
    }
  };

  const handleMarkAll = async () => {
    try {
      await apiFetch("/notifications/read-all", { method: "POST" });
      await loadNotifications();
    } catch {
      setLoadError("Could not mark messages as read.");
    }
  };

  if (!user) return null;

  return (
    <div ref={containerRef} className="sm:relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) loadNotifications();
        }}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute inset-x-4 mt-2 max-w-[calc(100vw-2rem)] sm:left-auto sm:right-0 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl z-40 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {loadError ? (
              <div className="p-3">
                <ErrorMessage message={loadError} onRetry={loadNotifications} />
              </div>
            ) : items.length === 0 ? (
              <p role="status" className="p-6 text-center text-xs text-slate-500">
                {loading ? "Loading messages…" : "No messages yet"}
              </p>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 transition ${n.is_read ? "bg-white" : "bg-blue-50/40"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={n.link_url || "/notifications"}
                      onClick={() => {
                        if (!n.is_read) handleMarkRead(n.id);
                        setOpen(false);
                      }}
                      className="text-xs font-semibold text-slate-900 hover:text-blue-700"
                    >
                      {n.title}
                    </Link>
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0 mt-1" />}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">{n.body}</p>
                  <span className="mt-1.5 block text-[11px] text-slate-400">
                    {new Date(n.created_at).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-center">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
