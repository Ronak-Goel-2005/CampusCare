"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { APPLICATION_STATUS_OPTIONS, StatusBadge } from "@/components/StatusBadge";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { RecordFilters } from "@/components/RecordFilters";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { ApplicationDetail } from "@/types";

export default function MyApplicationsPage() {
  const [apps, setApps] = useState<ApplicationDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [scheme, setScheme] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const { user } = useAuth();
  const studentId = user?.role === "student" ? user.id : null;

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<ApplicationDetail[]>("/applications/mine");
      setApps(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your applications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (studentId) load();
  }, [studentId]);

  const schemeOptions = Array.from(new Map(apps.map((app) => [app.service_slug, app.service_name])))
    .sort((left, right) => left[1].localeCompare(right[1]))
    .map(([value, label]) => ({ value, label }));
  const search = query.trim().toLowerCase();
  const visibleApps = apps.filter((app) =>
    (scheme === "all" || app.service_slug === scheme) &&
    (statusFilter === "all" || app.status === statusFilter) &&
    [app.service_name, app.reference_number].some((value) => value.toLowerCase().includes(search))
  );
  const clearFilters = () => {
    setQuery("");
    setScheme("all");
    setStatusFilter("all");
  };

  return (
    <AppShell allowedRoles={["student"]}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/dashboard" className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-900">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My support
            </Link>
            <h1 className="text-2xl font-bold text-slate-900">Financial applications</h1>
          </div>
          <Link
            href="/services"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Find Financial Support
          </Link>
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorMessage message={error} onRetry={load} />
        ) : apps.length === 0 ? (
          <EmptyState
            title="No applications yet"
            description="Find a support scheme, check your eligibility, and start an application."
            icon={<FileText className="h-6 w-6" />}
            action={
              <Link
                href="/services"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Browse Schemes
              </Link>
            }
          />
        ) : (
          <>
            <RecordFilters
              query={query}
              onSearch={setQuery}
              placeholder="Search by scheme or reference"
              selects={[
                { label: "Scheme", value: scheme, onChange: setScheme, options: [{ value: "all", label: "All schemes" }, ...schemeOptions] },
                { label: "Status", value: statusFilter, onChange: setStatusFilter, options: [
                  { value: "all", label: "All statuses" }, ...APPLICATION_STATUS_OPTIONS,
                ] },
              ]}
              shown={visibleApps.length}
              total={apps.length}
              onReset={clearFilters}
            />
            {visibleApps.length === 0 ? (
              <EmptyState title="No applications match these filters" description="Try another scheme, status, or reference number." />
            ) : (
              <div className="space-y-4">
                {visibleApps.map((app) => (
                  <div
                    key={app.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-base font-bold text-slate-900">{app.service_name}</h2>
                        <StatusBadge status={app.status} />
                      </div>
                      <p className="text-xs text-slate-500">
                        Reference: <span className="font-mono font-semibold text-slate-700">{app.reference_number}</span> ·{" "}
                        Updated {new Date(app.updated_at).toLocaleString()}
                      </p>
                      <p className="text-sm text-slate-700">{app.status_headline}</p>
                    </div>

                    <Link
                      href={`/applications/${app.id}`}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                        app.status === "needs_information"
                          ? "bg-amber-600 text-white hover:bg-amber-700"
                          : "border border-slate-200 bg-slate-50 text-slate-800 hover:bg-blue-50 hover:text-blue-700"
                      }`}
                    >
                      {app.status === "draft"
                        ? "Resume Draft"
                        : app.status === "needs_information"
                        ? "Provide Requested Info"
                        : "View Application"}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
