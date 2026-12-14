"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ClipboardList, HandCoins } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { RecordFilters } from "@/components/RecordFilters";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatSupportDate, SUPPORT_STATUSES, type SupportRequest } from "@/lib/support";
import type { ApplicationDetail } from "@/types";

const CLOSED_APPLICATIONS = new Set(["approved", "rejected", "withdrawn"]);

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const studentId = user?.role === "student" ? user.id : null;
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [applications, setApplications] = useState<ApplicationDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    if (!studentId) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    Promise.all([
      apiFetch<SupportRequest[]>("/support/requests/mine", { signal: controller.signal }),
      apiFetch<ApplicationDetail[]>("/applications/mine", { signal: controller.signal }),
    ]).then(([supportRequests, financialApplications]) => {
      if (controller.signal.aborted) return;
      setRequests(supportRequests);
      setApplications(financialApplications);
    }).catch((err: Error) => {
      if (!controller.signal.aborted) setError(err.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [attempt, studentId]);

  const activity = [
    ...requests.map((request) => ({
      kind: "request" as const,
      record: request,
      closed: request.status === "completed" || request.status === "withdrawn",
      actionNeeded: false,
    })),
    ...applications.map((application) => ({
      kind: "application" as const,
      record: application,
      closed: CLOSED_APPLICATIONS.has(application.status),
      actionNeeded: application.status === "needs_information" || application.status === "draft",
    })),
  ];
  const openRequests = activity.filter((item) => item.kind === "request" && !item.closed).length;
  const openApplications = activity.filter((item) => item.kind === "application" && !item.closed).length;
  const search = query.trim().toLowerCase();
  const visibleActivity = activity.filter((item) => {
    const matchesType = kind === "all" || kind === item.kind;
    const matchesStatus = statusFilter === "all" ||
      (statusFilter === "action" ? item.actionNeeded : item.closed === (statusFilter === "closed"));
    const matchesSearch = item.record.service_name.toLowerCase().includes(search) ||
      (item.kind === "application" && item.record.reference_number.toLowerCase().includes(search));
    return matchesType && matchesStatus && matchesSearch;
  }).sort((left, right) => Date.parse(right.record.updated_at) - Date.parse(left.record.updated_at));

  const clearFilters = () => {
    setQuery("");
    setKind("all");
    setStatusFilter("all");
  };

  return (
    <AppShell allowedRoles={["student"]}>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-white p-6 shadow-soft">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">My support</h1>
            <p className="mt-2 text-sm text-slate-600">Pick up where you left off and see what needs your attention.</p>
          </div>
          <Link href="/support" className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
            Find support <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
            <div className="flex items-center gap-2.5">
              <ClipboardList className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Campus support requests</h2>
            </div>
            {!loading && !error && <p className="mt-2 text-sm text-slate-600">{openRequests} open · {requests.length} total</p>}
            <Link href="/support/requests" className="mt-auto inline-flex items-center gap-1.5 pt-3 text-sm font-semibold text-blue-700 hover:text-blue-900">
              View all support requests <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </section>
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
            <div className="flex items-center gap-2.5">
              <HandCoins className="h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Financial applications</h2>
            </div>
            {!loading && !error && <p className="mt-2 text-sm text-slate-600">{openApplications} open · {applications.length} total</p>}
            <Link href="/applications" className="mt-auto inline-flex items-center gap-1.5 pt-3 text-sm font-semibold text-blue-700 hover:text-blue-900">
              View all financial applications <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </section>
        </div>

        <section aria-labelledby="activity-title" className="space-y-4">
          <h2 id="activity-title" className="text-xl font-semibold text-slate-900">My activity</h2>
          {loading ? <LoadingSkeleton rows={3} /> : error ? (
            <ErrorMessage message={error} onRetry={() => setAttempt((value) => value + 1)} />
          ) : activity.length === 0 ? (
            <EmptyState title="Your support activity will appear here" description="Find a service to send a request or start an application." />
          ) : (
            <>
              <RecordFilters
                query={query}
                onSearch={setQuery}
                placeholder="Search by service or reference"
                selects={[
                  { label: "Type", value: kind, onChange: setKind, options: [
                    { value: "all", label: "All types" },
                    { value: "request", label: "Campus support" },
                    { value: "application", label: "Financial applications" },
                  ] },
                  { label: "Status", value: statusFilter, onChange: setStatusFilter, options: [
                    { value: "all", label: "All statuses" },
                    { value: "open", label: "Open" },
                    { value: "action", label: "Needs my action" },
                    { value: "closed", label: "Closed" },
                  ] },
                ]}
                shown={visibleActivity.length}
                total={activity.length}
                onReset={clearFilters}
              />
              {visibleActivity.length === 0 ? (
                <EmptyState title="No activity matches these filters" description="Try a different search, type, or status." />
              ) : (
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft">
                  {visibleActivity.map((item) => {
                    const href = item.kind === "request" ? "/support/requests#" + item.record.id : "/applications/" + item.record.id;
                    const label = item.kind === "request" ? "Campus support" : item.record.reference_number;
                    return (
                      <li key={item.kind + "-" + item.record.id}>
                        <Link href={href} className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 hover:bg-blue-50/50 focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-blue-600 sm:px-5">
                          <div className="min-w-0">
                            <h3 className="font-semibold text-slate-900">{item.record.service_name}</h3>
                            <p className="mt-1 text-xs text-slate-600">{label} · Updated {formatSupportDate(item.record.updated_at)}</p>
                          </div>
                          <span className="flex items-center gap-2.5">
                            {item.kind === "request" ? (
                              <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + SUPPORT_STATUSES[item.record.status].colors}>
                                {SUPPORT_STATUSES[item.record.status].label}
                              </span>
                            ) : <StatusBadge status={item.record.status} />}
                            <ArrowRight className="h-4 w-4 text-blue-700" aria-hidden="true" />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
