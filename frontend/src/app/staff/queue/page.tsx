"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { SearchBar } from "@/components/SearchBar";
import { StatusBadge } from "@/components/StatusBadge";
import { Pagination } from "@/components/Pagination";
import { JourneyHint } from "@/components/JourneyHint";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { apiFetch } from "@/lib/api";
import type { ServiceItem } from "@/types";

interface QueueItem {
  id: string;
  reference_number: string;
  status: string;
  version: number;
  service_slug: string;
  service_name: string;
  student_name: string;
  student_code?: string;
  student_email?: string;
  eligibility_passed?: boolean | null;
  document_count: number;
  submitted_at?: string;
  updated_at: string;
}

export default function StaffQueuePage() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [scheme, setScheme] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ServiceItem[]>("/services?include_inactive=true").then(setServices).catch(() => {});
  }, []);

  const loadQueue = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("page_size", "10");
      params.set("sort", sort);
      if (q.trim()) params.set("q", q.trim());
      if (scheme !== "all") params.set("scheme", scheme);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (dateFrom) params.set("date_from", dateFrom);

      const res = await apiFetch<{ total: number; items: QueueItem[] }>(
        `/staff/queue?${params.toString()}`
      );
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load review queue.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadQueue, 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, q, scheme, statusFilter, dateFrom, sort]);

  return (
    <AppShell allowedRoles={["finance_officer", "admin"]}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Application Review Queue</h1>
          <p className="text-sm text-slate-600 mt-1">
            Find applications that need a decision. Open one to read it, ask for more information, approve, or not approve.
          </p>
        </div>

        <JourneyHint
          happening="These are student applications waiting for finance officer review."
          needToDo="Filter if you need to, then open an application to review it."
          next="On the next page you can start review, ask for more information, or decide."
        />

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft flex flex-wrap items-center gap-3">
          <SearchBar
            id="queue-search"
            name="queue-search"
            value={q}
            onChange={(v) => {
              setPage(1);
              setQ(v);
            }}
            placeholder="Search ref #, student name, or email..."
          />

          <select
            id="scheme-filter"
            name="scheme"
            aria-label="Filter by scheme"
            value={scheme}
            onChange={(e) => {
              setPage(1);
              setScheme(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Schemes</option>
            {services.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            id="status-filter"
            name="status"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="resubmitted">Resubmitted</option>
            <option value="under_review">Under Review</option>
            <option value="needs_information">More Info Needed</option>
            <option value="approved">Approved</option>
            <option value="rejected">Not Approved</option>
          </select>

          <input
            id="submitted-from"
            name="submitted_from"
            type="date"
            aria-label="Submitted from date"
            value={dateFrom}
            onChange={(e) => {
              setPage(1);
              setDateFrom(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />

          <select
            id="queue-sort"
            name="sort"
            aria-label="Sort order"
            value={sort}
            onChange={(e) => setSort(e.target.value as "newest" | "oldest")}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : error ? (
          <ErrorMessage message={error} onRetry={loadQueue} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No applications match your filters"
            description="Adjust the status, scheme, or search filters to view other applications."
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-soft overflow-hidden">
            {/* Compact cards below md */}
            <div className="md:hidden divide-y divide-slate-100">
              {items.map((item) => (
                <article key={item.id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {item.reference_number}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.service_name}</p>
                    <p className="text-xs text-slate-600">
                      {item.student_name}
                      {item.student_email ? ` · ${item.student_email}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-slate-500">
                      {item.document_count} {item.document_count === 1 ? "document" : "documents"} · Submitted{" "}
                      {item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : "—"}
                    </p>
                    <Link
                      href={`/staff/applications/${item.id}`}
                      className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      Review application
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            {/* Table on md and above */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Scheme</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Submitted</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-900">
                        {item.reference_number}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-900">{item.student_name}</p>
                        <p className="text-xs text-slate-500">{item.student_email}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{item.service_name}</td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={`/staff/applications/${item.id}`}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          Review application
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 pb-4">
              <Pagination page={page} pageSize={10} total={total} onPageChange={setPage} />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
