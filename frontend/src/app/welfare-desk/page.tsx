"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { CONTACT_WINDOWS, formatSupportDate, SUPPORT_STATUSES, type DeskRequest, type SupportRequest } from "@/lib/support";

export default function WelfareDeskPage() {
  const { user } = useAuth();
  const coordinatorId = user?.role === "welfare_coordinator" ? user.id : null;
  const [requests, setRequests] = useState<DeskRequest[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    if (!coordinatorId) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiFetch<DeskRequest[]>("/support/desk/requests", { signal: controller.signal })
      .then(setRequests)
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt, coordinatorId]);

  const updateRequest = async (request: DeskRequest) => {
    if (pending) return;
    const action = request.status === "submitted" ? "acknowledge" : "complete";
    setPending(request.id);
    setActionError("");
    setNotice("");
    try {
      const updated = await apiFetch<SupportRequest>("/support/desk/requests/" + request.id + "/" + action, { method: "POST" });
      setRequests((items) => action === "acknowledge"
        ? items.map((item) => item.id === updated.id ? { ...item, ...updated } : item)
        : items.filter((item) => item.id !== updated.id));
      setNotice(action === "acknowledge" ? "Request marked as reviewed." : "Request closed.");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update the request.");
    } finally {
      setPending(null);
    }
  };

  const refresh = () => {
    setActionError("");
    setAttempt((value) => value + 1);
  };

  return (
    <AppShell allowedRoles={["welfare_coordinator"]}>
      <div className="max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Welfare Desk</h1>
            <p className="mt-1 text-sm text-slate-600">Review student support requests and close them after follow-up.</p>
          </div>
          <button type="button" onClick={refresh} disabled={loading || pending !== null} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            Refresh queue
          </button>
        </header>

        {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {actionError && <ErrorMessage message={actionError} onRetry={refresh} />}
        {loading ? <LoadingSkeleton rows={3} /> : error ? (
          <ErrorMessage message={error} onRetry={refresh} />
        ) : requests.length === 0 ? (
          <EmptyState title="No open requests" description="New student requests will appear here." />
        ) : (
          <ul className="space-y-4">
            {requests.map((request) => {
              const status = SUPPORT_STATUSES[request.status];
              return (
                <li key={request.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold text-slate-900">{request.service_name}</h2>
                    <span className={"rounded-full px-3 py-1 text-xs font-semibold " + status.colors}>{status.label}</span>
                  </div>
                  <p className="mt-2 break-all text-sm text-slate-700">{request.student_email}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    Requested {formatSupportDate(request.created_at)} · {CONTACT_WINDOWS[request.contact_window]}
                  </p>
                  <button
                    type="button"
                    disabled={pending !== null}
                    onClick={() => updateRequest(request)}
                    className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {pending === request.id ? "Updating…" : request.status === "submitted" ? "Mark as reviewed" : "Mark follow-up complete"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
