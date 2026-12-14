"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { RecordFilters } from "@/components/RecordFilters";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { CONTACT_WINDOWS, formatSupportDate, SUPPORT_STATUSES, type SupportRequest } from "@/lib/support";

export default function MySupportRequestsPage() {
  const { user } = useAuth();
  const studentId = user?.role === "student" ? user.id : null;
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [withdrawError, setWithdrawError] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [selected, setSelected] = useState<SupportRequest | null>(null);
  const [query, setQuery] = useState("");
  const [service, setService] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    if (!studentId) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    apiFetch<SupportRequest[]>("/support/requests/mine", { signal: controller.signal })
      .then(setRequests)
      .catch((err: Error) => { if (!controller.signal.aborted) setLoadError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt, studentId]);

  useEffect(() => {
    if (loading || loadError || !requests.length) return;
    const requestId = window.location.hash.slice(1);
    if (requestId) document.getElementById(requestId)?.scrollIntoView({ block: "nearest" });
  }, [loading, loadError, requests.length]);

  const withdraw = async () => {
    if (!selected || withdrawing) return;
    setWithdrawing(true);
    setWithdrawError("");
    try {
      const updated = await apiFetch<SupportRequest>("/support/requests/" + selected.id + "/withdraw", { method: "POST" });
      setRequests((items) => items.map((item) => item.id === updated.id ? updated : item));
      setSelected(null);
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : "Could not withdraw your request.");
    } finally {
      setWithdrawing(false);
    }
  };

  const serviceOptions = Array.from(new Map(requests.map((request) => [request.service_slug, request.service_name])))
    .sort((left, right) => left[1].localeCompare(right[1]))
    .map(([value, label]) => ({ value, label }));
  const search = query.trim().toLowerCase();
  const visibleRequests = requests.filter((request) =>
    (service === "all" || request.service_slug === service) &&
    (statusFilter === "all" || request.status === statusFilter) &&
    request.service_name.toLowerCase().includes(search)
  );
  const clearFilters = () => {
    setQuery("");
    setService("all");
    setStatusFilter("all");
  };

  return (
    <AppShell allowedRoles={["student"]}>
      <div className="max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/dashboard" className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-900">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My support
            </Link>
            <h1 className="text-2xl font-bold text-slate-900">Campus support requests</h1>
            <p className="mt-1 text-sm text-slate-600">See updates on your requests for campus welfare services.</p>
          </div>
          <Link href="/support" className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
            Find support <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </header>

        {loading ? <LoadingSkeleton rows={3} /> : loadError ? (
          <ErrorMessage message={loadError} onRetry={() => setAttempt((value) => value + 1)} />
        ) : requests.length === 0 ? (
          <EmptyState title="You have no support requests yet" description="Browse support to find a service and start a request." />
        ) : (
          <>
            <RecordFilters
              query={query}
              onSearch={setQuery}
              placeholder="Search support requests"
              selects={[
                { label: "Service", value: service, onChange: setService, options: [{ value: "all", label: "All services" }, ...serviceOptions] },
                { label: "Status", value: statusFilter, onChange: setStatusFilter, options: [
                  { value: "all", label: "All statuses" },
                  ...Object.entries(SUPPORT_STATUSES).map(([value, { label }]) => ({ value, label })),
                ] },
              ]}
              shown={visibleRequests.length}
              total={requests.length}
              onReset={clearFilters}
            />
            {visibleRequests.length === 0 ? (
              <EmptyState title="No requests match these filters" description="Try another service or status, or clear the filters." />
            ) : (
              <ul className="space-y-4">
                {visibleRequests.map((request) => {
                  const status = SUPPORT_STATUSES[request.status];
                  const canWithdraw = request.status === "submitted" || request.status === "acknowledged";
                  return (
                    <li key={request.id} id={request.id} className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft target:border-blue-500 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <h2 className="text-lg font-semibold text-slate-900">{request.service_name}</h2>
                        <span className={"rounded-full px-3 py-1 text-xs font-semibold " + status.colors}>{status.label}</span>
                      </div>
                      <p className="mt-2 text-sm text-slate-700" role="status">{status.info}</p>
                      <p className="mt-3 text-xs text-slate-600">
                        Requested {formatSupportDate(request.created_at)} · {CONTACT_WINDOWS[request.contact_window]}
                      </p>
                      {canWithdraw && (
                        <button onClick={() => { setWithdrawError(""); setSelected(request); }} type="button" className="mt-4 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                          Withdraw request
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
      <ConfirmDialog
        open={selected !== null}
        title="Withdraw support request?"
        description="This removes your request from the Welfare Desk queue. You can make a new request any time."
        confirmLabel="Withdraw request"
        confirmVariant="danger"
        loading={withdrawing}
        onConfirm={withdraw}
        onCancel={() => setSelected(null)}
      >
        {withdrawError && <ErrorMessage message={withdrawError} />}
      </ConfirmDialog>
    </AppShell>
  );
}
