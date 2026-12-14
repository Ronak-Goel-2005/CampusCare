"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AnalyticsChart } from "@/components/AnalyticsChart";
import { StatusBadge } from "@/components/StatusBadge";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { apiFetch } from "@/lib/api";

interface StaffDashboardData {
  counts: {
    new_applications: number;
    pending_reviews: number;
    needs_information: number;
    approved: number;
    rejected: number;
    total_non_draft: number;
  };
  status_breakdown: Record<string, number>;
  recent_activity: {
    id: string;
    application_id: string;
    reference_number: string;
    service_name: string;
    action: string;
    to_status: string;
    note?: string;
    actor_name: string;
    created_at: string;
  }[];
}

export default function StaffDashboardPage() {
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<StaffDashboardData>("/staff/dashboard");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load staff dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const chartData = data
    ? Object.entries(data.status_breakdown).map(([name, count]) => ({
        name: name.replace("_", " "),
        count,
      }))
    : [];

  return (
    <AppShell allowedRoles={["finance_officer", "admin"]}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Finance Officer Workspace
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Review Dashboard</h1>
          </div>
          <Link
            href="/staff/queue"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <ClipboardList className="h-4 w-4" /> Open Review Queue <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : error || !data ? (
          <ErrorMessage message={error || "Failed to load data."} onRetry={load} />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <p className="text-xs font-medium text-slate-500">New / Resubmitted</p>
                <p className="mt-2 text-2xl font-bold text-blue-600">{data.counts.new_applications}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <p className="text-xs font-medium text-slate-500">Under Review</p>
                <p className="mt-2 text-2xl font-bold text-indigo-600">{data.counts.pending_reviews}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <p className="text-xs font-medium text-slate-500">Needs Info</p>
                <p className="mt-2 text-2xl font-bold text-amber-600">{data.counts.needs_information}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <p className="text-xs font-medium text-slate-500">Approved</p>
                <p className="mt-2 text-2xl font-bold text-emerald-600">{data.counts.approved}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <p className="text-xs font-medium text-slate-500">Rejected</p>
                <p className="mt-2 text-2xl font-bold text-rose-600">{data.counts.rejected}</p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <AnalyticsChart title="Applications by Workflow State (Live DB)" data={chartData} />

              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
                <h2 className="text-base font-bold text-slate-900 mb-4">Recent Workflow Activity</h2>
                {data.recent_activity.length === 0 ? (
                  <p className="text-sm text-slate-500">No activity recorded yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {data.recent_activity.slice(0, 7).map((act) => (
                      <li key={act.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                        <div>
                          <Link
                            href={`/staff/applications/${act.application_id}`}
                            className="font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {act.reference_number} · {act.service_name}
                          </Link>
                          <p className="text-slate-600 mt-0.5">
                            {act.actor_name}: {act.note || act.action}
                          </p>
                        </div>
                        <StatusBadge status={act.to_status} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
