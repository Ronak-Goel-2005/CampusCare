"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { JourneyHint } from "@/components/JourneyHint";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { apiFetch } from "@/lib/api";
import type { NotificationItem } from "@/types";

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ unread_count: number; items: NotificationItem[] }>("/notifications");
      setItems(res.items);
      setUnreadCount(res.unread_count);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: "POST" });
    load();
  };

  const markAllRead = async () => {
    await apiFetch("/notifications/read-all", { method: "POST" });
    load();
  };

  return (
    <AppShell allowedRoles={["student", "finance_officer", "admin", "welfare_coordinator"]}>
      <div className="max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
            <p className="text-sm text-slate-600 mt-1">
              {unreadCount > 0
                ? `${unreadCount} unread ${unreadCount === 1 ? "update" : "updates"}`
                : "You are up to date"}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <CheckCheck className="h-4 w-4 text-blue-600" /> Mark all as read
            </button>
          )}
        </div>

        <JourneyHint
          happening="This list is your messages about applications and reviews."
          needToDo={unreadCount > 0 ? "Open unread items and follow the next step they describe." : "Nothing to do unless a new message arrives."}
          next="If an officer needs something, you will return to the same application to reply."
        />

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorMessage message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No messages yet"
            description="When you apply, or when an officer asks for something or makes a decision, it will show up here."
            icon={<Bell className="h-6 w-6" />}
          />
        ) : (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-soft overflow-hidden">
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-5 flex flex-wrap items-start justify-between gap-4 ${
                  n.is_read ? "bg-white" : "bg-blue-50/40"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-blue-600" />}
                    <h2 className="text-sm font-bold text-slate-900">{n.title}</h2>
                  </div>
                  <p className="text-sm text-slate-600">{n.body}</p>
                  <p className="text-xs text-slate-400">{new Date(n.created_at).toLocaleString()}</p>
                </div>

                <div className="flex items-center gap-2">
                  {n.link_url && (
                    <Link
                      href={n.link_url}
                      onClick={() => {
                        if (!n.is_read) markRead(n.id);
                      }}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      Open application
                    </Link>
                  )}
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      className="rounded-xl px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
