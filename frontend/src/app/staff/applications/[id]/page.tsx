"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, FileWarning, PlayCircle, XCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { DocumentUpload } from "@/components/DocumentUpload";
import { ApplicationTimeline } from "@/components/ApplicationTimeline";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { JourneyHint } from "@/components/JourneyHint";
import { useToast } from "@/components/ToastContext";
import { ApiError, apiFetch } from "@/lib/api";
import type { ApplicationDetail } from "@/types";

type DecisionMode = "request_info" | "approve" | "reject";

export default function StaffApplicationReviewPage() {
  const params = useParams<{ id: string }>();
  const appId = params?.id;
  const { showToast } = useToast();

  const [app, setApp] = useState<ApplicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [acting, setActing] = useState(false);

  const [modalMode, setModalMode] = useState<DecisionMode | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [requestedItem, setRequestedItem] = useState("");
  const [approvedAmount, setApprovedAmount] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const openDecision = (mode: DecisionMode) => {
    setReasonText("");
    setRequestedItem("");
    setApprovedAmount("");
    setAmountError(null);
    setReasonError(null);
    setModalError(null);
    setModalMode(mode);
  };

  const load = async () => {
    if (!appId) return;
    setLoading(true);
    setError(null);
    setConflictMessage(null);
    try {
      const res = await apiFetch<ApplicationDetail>(`/staff/applications/${appId}`);
      setApp(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load application.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId]);

  const handleStartReview = async () => {
    if (!app) return;
    setActing(true);
    try {
      const updated = await apiFetch<ApplicationDetail>(`/staff/applications/${app.id}/start-review`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setApp(updated);
      showToast("Review started.", "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Action failed.", "error");
    } finally {
      setActing(false);
    }
  };

  const handleModalConfirm = async () => {
    if (!app || !modalMode || acting) return;
    const reason = reasonText.trim();
    if (modalMode !== "approve" && reason.length < 5) {
      setReasonError("Enter an explanation with at least 5 characters.");
      return;
    }
    const amount = modalMode === "approve" && approvedAmount !== "" ? Number(approvedAmount) : null;
    if (amount !== null && (!Number.isInteger(amount) || amount <= 0 || amount > (app.max_amount_inr ?? 0))) {
      setAmountError(`Enter a whole amount between ₹1 and ₹${app.max_amount_inr?.toLocaleString("en-IN")}.`);
      return;
    }
    setReasonError(null);
    setAmountError(null);
    setModalError(null);
    setActing(true);
    try {
      if (modalMode === "request_info") {
        const updated = await apiFetch<ApplicationDetail>(
          `/staff/applications/${app.id}/request-info`,
          {
            method: "POST",
            body: JSON.stringify({
              reason,
              requested_items: requestedItem.trim() ? [requestedItem.trim()] : [],
              expected_version: app.version,
            }),
          }
        );
        setApp(updated);
        showToast("Information request sent to student.", "success");
      } else if (modalMode === "approve") {
        const updated = await apiFetch<ApplicationDetail>(`/staff/applications/${app.id}/approve`, {
          method: "POST",
          body: JSON.stringify({
            note: reason || undefined,
            approved_amount_inr: amount,
            expected_version: app.version,
          }),
        });
        setApp(updated);
        showToast("Application approved.", "success");
      } else if (modalMode === "reject") {
        const updated = await apiFetch<ApplicationDetail>(`/staff/applications/${app.id}/reject`, {
          method: "POST",
          body: JSON.stringify({ reason, expected_version: app.version }),
        });
        setApp(updated);
        showToast("Application marked as not approved.", "info");
      }
      setModalMode(null);
      setReasonText("");
      setRequestedItem("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setModalMode(null);
        setConflictMessage("This application changed, please reload before acting.");
      } else {
        setModalError(err instanceof Error ? err.message : "Action failed.");
      }
    } finally {
      setActing(false);
    }
  };

  useEffect(() => {
    if (reasonError) reasonRef.current?.focus();
    if (amountError) amountRef.current?.focus();
  }, [reasonError, amountError]);

  const canStartReview = app && ["submitted", "resubmitted"].includes(app.status);
  const canDecide = app && ["submitted", "under_review", "resubmitted"].includes(app.status);
  const canReject =
    app && ["submitted", "under_review", "resubmitted", "needs_information"].includes(app.status);

  return (
    <AppShell allowedRoles={["finance_officer", "admin"]}>
      <div className="max-w-5xl space-y-6">
        <Link
          href="/staff/queue"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Review Queue
        </Link>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : error || !app ? (
          <ErrorMessage message={error || "Application not found."} onRetry={load} />
        ) : (
          <>
            {/* Header & Officer Actions */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl font-bold text-slate-900">
                    {app.reference_number} · {app.service_name}
                  </h1>
                  <StatusBadge status={app.status} />
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Submitted {app.submitted_at ? new Date(app.submitted_at).toLocaleString() : "—"}
                </p>
                {app.approved_amount_inr != null && (
                  <p className="mt-1 text-sm font-semibold text-emerald-800">
                    Approved amount ₹{app.approved_amount_inr.toLocaleString("en-IN")}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {canStartReview && (
                  <button
                    type="button"
                    disabled={acting || Boolean(conflictMessage)}
                    onClick={handleStartReview}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <PlayCircle className="h-4 w-4" /> Start Review
                  </button>
                )}
                {canDecide && (
                  <button
                    type="button"
                    disabled={acting || Boolean(conflictMessage)}
                    onClick={() => openDecision("request_info")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <FileWarning className="h-4 w-4" /> Request Info
                  </button>
                )}
                {canDecide && (
                  <button
                    type="button"
                    disabled={acting || Boolean(conflictMessage)}
                    onClick={() => openDecision("approve")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Approve
                  </button>
                )}
                {canReject && (
                  <button
                    type="button"
                    disabled={acting || Boolean(conflictMessage)}
                    onClick={() => openDecision("reject")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-4 w-4" /> Reject
                  </button>
                )}
              </div>
            </section>

            {conflictMessage && <ErrorMessage message={conflictMessage} onRetry={load} focusOnError />}
            {canReject && (
              <JourneyHint
                happening="You are reviewing this application for financial support."
                needToDo="Check the student's answers and evidence. Request more information if anything is missing."
                next="The student will receive a notification when you request information or record a decision."
              />
            )}

            {/* Student & Eligibility Detail */}
            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-3">
                <h2 className="text-base font-bold text-slate-900">Student Information</h2>
                {app.student ? (
                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-slate-500">Full Name</dt>
                      <dd className="font-semibold text-slate-900">{app.student.full_name}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Student ID</dt>
                      <dd className="font-semibold text-slate-900">{app.student.student_id || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Email</dt>
                      <dd className="font-semibold text-slate-900 truncate">{app.student.email || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Degree / Branch</dt>
                      <dd className="font-semibold text-slate-900">
                        {app.student.degree || "—"} {app.student.branch ? `· ${app.student.branch}` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Declared Family Income</dt>
                      <dd className="font-semibold text-slate-900">
                        {app.student.annual_family_income !== null && app.student.annual_family_income !== undefined
                          ? `₹${app.student.annual_family_income.toLocaleString("en-IN")}`
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Outstanding Fees</dt>
                      <dd className="font-semibold text-slate-900">
                        {app.student.outstanding_fees !== null && app.student.outstanding_fees !== undefined
                          ? `₹${app.student.outstanding_fees.toLocaleString("en-IN")}`
                          : "—"}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-sm text-slate-500">Student details unavailable.</p>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-3">
                <h2 className="text-base font-bold text-slate-900">Deterministic Eligibility Result</h2>
                {app.eligibility_detail ? (
                  <div className="space-y-2 text-xs">
                    <p className="font-semibold text-slate-900">
                      {app.eligibility_detail.eligible ? "Potentially Eligible" : "Did Not Pass Screening"}
                    </p>
                    <p className="text-slate-500">Checked against scheme rules</p>
                    <p className="text-slate-600">{app.eligibility_detail.result_message}</p>
                    {app.eligibility_detail.failed_conditions.length > 0 && (
                      <ul className="list-disc list-inside text-rose-700 pt-1">
                        {app.eligibility_detail.failed_conditions.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    Eligibility screening status:{" "}
                    {app.eligibility_passed === true
                      ? "Passed"
                      : app.eligibility_passed === false
                      ? "Did not pass"
                      : "Not recorded"}
                  </p>
                )}
              </section>
            </div>

            {/* Application Form Answers */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-3">
              <h2 className="text-base font-bold text-slate-900">Submitted Application Form</h2>
              <dl className="grid gap-4 sm:grid-cols-2 text-sm">
                {Object.entries(app.form_data || {}).map(([key, answer]) => (
                  <div key={key} className="rounded-xl bg-slate-50 p-3 min-w-0">
                    <dt className="text-xs font-semibold text-slate-500 break-words">
                      {app.service_fields.find((field) => field.field_key === key)?.label
                        || key.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase())}
                    </dt>
                    <dd className="mt-1 break-words text-slate-900">{String(answer)}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Documents (Signed URL download only) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
              <DocumentUpload
                applicationId={app.id}
                requiredDocuments={app.required_documents}
                uploadedDocuments={app.documents}
                canEdit={false}
                onUploaded={load}
              />
            </section>

            {/* Timeline */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-4">
              <h2 className="text-base font-bold text-slate-900">Audit & Review Timeline</h2>
              <ApplicationTimeline events={app.timeline} />
            </section>

            {/* Staff Decision Dialog */}
            <ConfirmDialog
              open={modalMode !== null}
              title={
                modalMode === "request_info"
                  ? "Request Additional Information"
                  : modalMode === "approve"
                  ? "Approve Application"
                  : "Mark Application as Not Approved"
              }
              description={
                modalMode === "request_info"
                  ? "The student will receive an in-app notification explaining what is missing and can resubmit on this same application."
                  : modalMode === "approve"
                  ? "Confirm approval for this application."
                  : "Provide a clear explanation for why this application cannot be approved."
              }
              confirmLabel={
                modalMode === "request_info"
                  ? "Send Information Request"
                  : modalMode === "approve"
                  ? "Confirm Approval"
                  : "Confirm Not Approved"
              }
              confirmVariant={modalMode === "reject" ? "danger" : "primary"}
              loading={acting}
              onConfirm={handleModalConfirm}
              onCancel={() => setModalMode(null)}
            >
              <div className="space-y-3">
                {modalMode === "approve" && app.max_amount_inr != null && app.max_amount_inr > 0 && (
                  <div>
                    <label htmlFor="staff-approval-amount" className="mb-1 block text-xs font-semibold text-slate-700">
                      Approved Amount in INR (optional)
                    </label>
                    <input
                      ref={amountRef}
                      id="staff-approval-amount"
                      name="approved_amount_inr"
                      type="number"
                      min={1}
                      max={app.max_amount_inr}
                      step={1}
                      value={approvedAmount}
                      aria-invalid={Boolean(amountError)}
                      aria-describedby={amountError ? "staff-amount-error" : "staff-amount-limit"}
                      onChange={(e) => {
                        setApprovedAmount(e.target.value);
                        setAmountError(null);
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    {amountError ? (
                      <p id="staff-amount-error" role="alert" className="mt-1 text-xs font-medium text-rose-700">
                        {amountError}
                      </p>
                    ) : (
                      <p id="staff-amount-limit" className="mt-1 text-xs text-slate-500">
                        Scheme limit ₹{app.max_amount_inr.toLocaleString("en-IN")}
                      </p>
                    )}
                  </div>
                )}
                {modalMode === "request_info" && (
                  <div>
                    <label
                      htmlFor="staff-requested-item"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Requested Document / Item (optional)
                    </label>
                    <input
                      id="staff-requested-item"
                      name="requested_item"
                      type="text"
                      value={requestedItem}
                      onChange={(e) => setRequestedItem(e.target.value)}
                      placeholder="e.g., Signed Annual Family Income Declaration"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label
                    htmlFor="staff-decision-reason"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {modalMode === "approve" ? "Approval Note (optional)" : "Explanation / Reason *"}
                  </label>
                  <textarea
                    ref={reasonRef}
                    id="staff-decision-reason"
                    name={modalMode === "approve" ? "note" : "reason"}
                    aria-required={modalMode !== "approve"}
                    aria-invalid={Boolean(reasonError)}
                    aria-describedby={reasonError ? "staff-reason-error" : undefined}
                    rows={3}
                    value={reasonText}
                    onChange={(e) => {
                      setReasonText(e.target.value);
                      setReasonError(null);
                    }}
                    placeholder={
                      modalMode === "request_info"
                        ? "Explain exactly what the student needs to upload or clarify..."
                        : modalMode === "reject"
                        ? "Explain why this application could not be approved..."
                        : "Optional note visible to the student..."
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  {reasonError && (
                    <p id="staff-reason-error" role="alert" className="mt-1 text-xs font-medium text-rose-700">
                      {reasonError}
                    </p>
                  )}
                </div>
                {modalError && <ErrorMessage message={modalError} focusOnError />}
              </div>
            </ConfirmDialog>
          </>
        )}
      </div>
    </AppShell>
  );
}
