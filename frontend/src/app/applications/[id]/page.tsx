"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileCheck2,
  Save,
  Send,
  Star,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { DocumentUpload, documentTypeLabel } from "@/components/DocumentUpload";
import { ApplicationTimeline } from "@/components/ApplicationTimeline";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { JourneyHint } from "@/components/JourneyHint";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { useToast } from "@/components/ToastContext";
import { apiFetch } from "@/lib/api";
import type { ApplicationDetail } from "@/types";

export default function ApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const appId = params?.id;
  const { showToast } = useToast();

  const [app, setApp] = useState<ApplicationDetail | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [resubmitNote, setResubmitNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [reviewStep, setReviewStep] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reviewHeadingRef = useRef<HTMLHeadingElement>(null);
  const submittingRef = useRef(false);

  // Optional post-decision feedback
  const [rating, setRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  const load = async (refreshDocuments = false) => {
    if (!appId) return;
    if (!refreshDocuments) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await apiFetch<ApplicationDetail>(`/applications/${appId}`);
      setApp(data);
      if (refreshDocuments) return;
      const initial: Record<string, string> = {};
      Object.entries(data.form_data || {}).forEach(([k, v]) => {
        initial[k] = v === null || v === undefined ? "" : String(v);
      });
      setFormValues(initial);
      setDeclarationAccepted(data.declaration_accepted);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load application.";
      if (refreshDocuments) showToast(message, "error");
      else setError(message);
    } finally {
      if (!refreshDocuments) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId]);

  useEffect(() => {
    if (reviewStep) {
      reviewHeadingRef.current?.focus();
    }
  }, [reviewStep]);

  const handleSaveDraft = async () => {
    if (!app) return;
    setDraftError(null);
    setSaving(true);
    try {
      const updated = await apiFetch<ApplicationDetail>(`/applications/${app.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          form_data: formValues,
          declaration_accepted: declarationAccepted,
        }),
      });
      setApp(updated);
      showToast("Draft saved.", "success");
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : "Could not save draft.");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!app || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const updated = await apiFetch<ApplicationDetail>(`/applications/${app.id}/submit`, {
        method: "POST",
        body: JSON.stringify({
          declaration_accepted: declarationAccepted,
          form_data: formValues,
        }),
      });
      setApp(updated);
      setReviewStep(false);
      showToast(`Application ${updated.reference_number} submitted!`, "success");
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!app || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const updated = await apiFetch<ApplicationDetail>(`/applications/${app.id}/resubmit`, {
        method: "POST",
        body: JSON.stringify({
          response_note: resubmitNote,
          form_data: formValues,
        }),
      });
      setApp(updated);
      setResubmitNote("");
      showToast("Updated information resubmitted for review.", "success");
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Resubmission failed.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    if (!app) return;
    setSubmitting(true);
    try {
      const updated = await apiFetch<ApplicationDetail>(`/applications/${app.id}/withdraw`, {
        method: "POST",
      });
      setApp(updated);
      setWithdrawOpen(false);
      showToast("Application withdrawn.", "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not withdraw.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!app) return;
    try {
      await apiFetch("/feedback", {
        method: "POST",
        body: JSON.stringify({ rating, comment: feedbackComment, application_id: app.id }),
      });
      setFeedbackSent(true);
      showToast("Thank you for your feedback.", "success");
    } catch {
      showToast("Could not submit feedback.", "error");
    }
  };

  const isDraft = app?.status === "draft";
  const needsInfo = app?.status === "needs_information";
  const canEditDocs = isDraft || needsInfo;
  const requiredDocuments = app?.required_documents.filter((doc) => doc.required) || [];
  const missingMandatoryDocuments = requiredDocuments.filter(
    (requiredDoc) => !app?.documents.some((uploadedDoc) => uploadedDoc.document_type === requiredDoc.key)
  );
  const missingRequiredFields = (app?.service_fields || []).filter((field) => {
    if (!field.required) return false;
    const value = formValues[field.field_key];
    return value === undefined || value.trim() === "";
  });
  const canWithdraw =
    app && ["draft", "submitted", "under_review", "needs_information", "resubmitted"].includes(app.status);

  return (
    <AppShell allowedRoles={["student"]}>
      <div className="max-w-4xl space-y-6">
        <Link
          href="/applications"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to My Applications
        </Link>

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : error || !app ? (
          <ErrorMessage message={error || "Application not found."} onRetry={load} />
        ) : (
          <>
            {/* Status Header Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{app.service_name}</h1>
                    <StatusBadge status={app.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Reference Number:{" "}
                    <span className="font-mono font-semibold text-slate-800">{app.reference_number}</span>
                    {app.submitted_at && ` · Submitted ${new Date(app.submitted_at).toLocaleString()}`}
                  </p>
                </div>

                {canWithdraw && (
                  <button
                    type="button"
                    onClick={() => setWithdrawOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:border-rose-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Withdraw
                  </button>
                )}
              </div>

              {app.approved_amount_inr != null && (
                <p className="text-sm font-semibold text-emerald-800">
                  Approved amount ₹{app.approved_amount_inr.toLocaleString("en-IN")}
                </p>
              )}

              <JourneyHint
                happening={
                  isDraft && reviewStep
                    ? "You are checking your answers before sending this application."
                    : needsInfo && app.open_information_request
                    ? "A Finance Officer has asked for an update."
                    : app.status_headline
                }
                needToDo={
                  isDraft && reviewStep
                    ? "Read the summary, tick the declaration, then confirm."
                    : app.next_action
                }
                next={
                  isDraft && reviewStep
                    ? "A finance officer will review it after you submit. You will get a notification."
                    : isDraft
                    ? "After you submit, an officer reviews your request. This is not an automatic approval."
                    : needsInfo
                    ? "After you resubmit, the officer continues on this same application."
                    : "Watch this page and your notifications for the next update."
                }
              />

              {isDraft && app.eligibility_stale && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-amber-950">
                        Your profile changed, please re-check eligibility
                      </p>
                      <p className="text-xs text-amber-800 mt-0.5">
                        Eligibility will also be re-checked automatically before final submission.
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/services/${app.service_slug}/eligibility`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800"
                  >
                    Re-check Eligibility
                  </Link>
                </div>
              )}
            </section>

            {/* Open Information Request Banner */}
            {needsInfo && app.open_information_request && (
              <section className="rounded-2xl border border-amber-300 bg-amber-50 p-6 space-y-3">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-base font-bold text-amber-950">
                      We need more information from you.
                    </h2>
                    <p className="mt-1 text-sm text-amber-900">{app.open_information_request.reason}</p>
                    {app.open_information_request.requested_items.length > 0 && (
                      <ul className="mt-2 list-disc list-inside text-xs font-semibold text-amber-950">
                        {app.open_information_request.requested_items.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Form Fields Section */}
            {!(isDraft && reviewStep) && (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">Application Details</h2>
                  {isDraft && (
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? "Saving..." : "Save Draft"}
                    </button>
                  )}
                </div>

                {isDraft && draftError && <ErrorMessage message={draftError} focusOnError />}
                <div className="grid gap-4">
                  {app.service_fields.map((field) => {
                    const val = formValues[field.field_key] ?? "";
                    const disabled = !canEditDocs;
                    return (
                      <div key={field.field_key}>
                        <label
                          htmlFor={`field-${field.field_key}`}
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          {field.label} {field.required && "*"}
                        </label>
                        {field.field_type === "textarea" ? (
                          <textarea
                            id={`field-${field.field_key}`}
                            name={field.field_key}
                            aria-required={!disabled && field.required}
                            rows={3}
                            disabled={disabled}
                            value={val}
                            onChange={(e) =>
                              setFormValues((prev) => ({ ...prev, [field.field_key]: e.target.value }))
                            }
                            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm disabled:bg-slate-50"
                          />
                        ) : field.field_type === "select" ? (
                          <select
                            id={`field-${field.field_key}`}
                            name={field.field_key}
                            aria-required={!disabled && field.required}
                            disabled={disabled}
                            value={val}
                            onChange={(e) =>
                              setFormValues((prev) => ({ ...prev, [field.field_key]: e.target.value }))
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm disabled:bg-slate-50"
                          >
                            <option value="">Select an option...</option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            id={`field-${field.field_key}`}
                            name={field.field_key}
                            aria-required={!disabled && field.required}
                            type={field.field_type === "number" ? "number" : field.field_type === "date" ? "date" : "text"}
                            disabled={disabled}
                            value={val}
                            onChange={(e) =>
                              setFormValues((prev) => ({ ...prev, [field.field_key]: e.target.value }))
                            }
                            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm disabled:bg-slate-50"
                          />
                        )}
                        {field.help_text && <p className="mt-1 text-xs text-slate-500">{field.help_text}</p>}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Private Documents */}
            {!(isDraft && reviewStep) && (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
                <DocumentUpload
                  applicationId={app.id}
                  requiredDocuments={app.required_documents}
                  uploadedDocuments={app.documents}
                  canEdit={Boolean(canEditDocs)}
                  onUploaded={() => load(true)}
                />
              </section>
            )}

            {/* Draft Readiness & Review Step */}
            {isDraft && !reviewStep && (
              <section className="rounded-2xl border border-blue-200 bg-blue-50/50 p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">Ready to Review & Submit</h2>
                {requiredDocuments.length > 0 && (
                  <div aria-live="polite" className="rounded-xl border border-slate-200 bg-white p-4">
                    <h3 className="text-sm font-semibold text-slate-900">Mandatory document checklist</h3>
                    <ul className="mt-2 space-y-1 text-sm">
                      {requiredDocuments.map((requiredDoc) => {
                        const uploaded = app.documents.some(
                          (doc) => doc.document_type === requiredDoc.key
                        );
                        return (
                          <li
                            key={requiredDoc.key}
                            className={uploaded ? "text-emerald-700" : "text-rose-700"}
                          >
                            {uploaded ? "Uploaded" : "Missing"}: {requiredDoc.label}
                          </li>
                        );
                      })}
                    </ul>
                    {missingMandatoryDocuments.length > 0 && (
                      <p className="mt-2 text-xs text-rose-700">
                        Upload all mandatory documents before reviewing and submitting.
                      </p>
                    )}
                  </div>
                )}
                {missingRequiredFields.length > 0 && (
                  <p className="text-xs font-medium text-rose-700">
                    Complete required fields before review:{" "}
                    {missingRequiredFields.map((field) => field.label).join(", ")}.
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <p className="text-xs text-slate-500">
                    You will review all entered fields, uploaded documents, and the consent declaration on the next step.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitError(null);
                      setReviewStep(true);
                    }}
                    disabled={
                      missingMandatoryDocuments.length > 0 || missingRequiredFields.length > 0
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Review & Submit
                  </button>
                </div>
              </section>
            )}

            {/* Submission Review & Confirmation Step */}
            {isDraft && reviewStep && (
              <form
                onSubmit={handleSubmit}
                aria-labelledby="review-confirm-heading"
                className="rounded-2xl border border-blue-300 bg-white p-6 shadow-soft space-y-6"
              >
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                    Final Review Step
                  </p>
                  <h2
                    id="review-confirm-heading"
                    ref={reviewHeadingRef}
                    tabIndex={-1}
                    className="mt-1 text-lg font-bold text-slate-900 focus:outline-none"
                  >
                    Review & Confirm Your Application
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Check your details and documents. Tick the declaration, then confirm. You can go back to edit if something is wrong.
                  </p>
                </div>

                {/* Entered Form Fields */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Entered Application Details</h3>
                  {app.service_fields.length === 0 ? (
                    <p className="text-xs text-slate-600">No form fields configured for this scheme.</p>
                  ) : (
                    <dl className="grid gap-3 sm:grid-cols-2 text-sm">
                      {app.service_fields.map((field) => {
                        const rawVal = formValues[field.field_key]?.trim();
                        return (
                          <div key={field.field_key} className="rounded-lg bg-white border border-slate-200/80 p-3">
                            <dt className="text-xs font-semibold text-slate-500">{field.label}</dt>
                            <dd className="mt-1 font-medium text-slate-900 break-words">
                              {rawVal ? rawVal : "Not provided"}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  )}
                </div>

                {/* Uploaded Documents */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Uploaded Supporting Documents</h3>
                  {app.documents.length === 0 ? (
                    <p className="text-xs text-rose-700">No documents uploaded.</p>
                  ) : (
                    <ul className="space-y-2">
                      {app.documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-center justify-between gap-3 rounded-lg bg-white border border-slate-200/80 px-3.5 py-2.5 text-sm"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileCheck2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 truncate">{doc.original_filename}</p>
                              <p className="text-xs text-slate-500">
                                {documentTypeLabel(doc.document_type, app.required_documents)}
                              </p>
                            </div>
                          </div>
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            Uploaded
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Consent & Declaration */}
                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Consent & Declaration</h3>
                  <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer">
                    <input
                      id="application-declaration"
                      name="declaration_accepted"
                      type="checkbox"
                      checked={declarationAccepted}
                      onChange={(e) => setDeclarationAccepted(e.target.checked)}
                      className="mt-1 rounded border-slate-300"
                    />
                    <span>{app.declaration_text}</span>
                  </label>
                </div>

                {submitError && <ErrorMessage message={submitError} focusOnError />}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setSubmitError(null);
                      setReviewStep(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Edit
                  </button>
                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      !declarationAccepted ||
                      missingMandatoryDocuments.length > 0 ||
                      missingRequiredFields.length > 0
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? "Submitting..." : "Confirm and submit"}
                  </button>
                </div>
              </form>
            )}

            {/* Resubmission Box */}
            {needsInfo && (
              <form
                onSubmit={handleResubmit}
                className="rounded-2xl border border-amber-200 bg-white p-6 shadow-soft space-y-4"
              >
                <h2 className="text-base font-bold text-slate-900">Resubmit Requested Information</h2>
                <p className="text-xs text-slate-600">
                  Your original reference number (<span className="font-mono">{app.reference_number}</span>) and
                  application history will be preserved.
                </p>
                <div>
                  <label htmlFor="resubmit-note" className="block text-xs font-semibold text-slate-700 mb-1">
                    Response Note to Finance Officer *
                  </label>
                  <textarea
                    id="resubmit-note"
                    name="resubmit_note"
                    required
                    minLength={3}
                    rows={3}
                    value={resubmitNote}
                    onChange={(e) => setResubmitNote(e.target.value)}
                    placeholder="Explain what documents or updates you added..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                {submitError && <ErrorMessage message={submitError} focusOnError />}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting || resubmitNote.trim().length < 3}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {submitting ? "Resubmitting..." : "Resubmit Application"}
                  </button>
                </div>
              </form>
            )}

            {/* Visual Timeline */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-4">
              <h2 className="text-base font-bold text-slate-900">What has happened so far</h2>
              <ApplicationTimeline events={app.timeline} />
            </section>

            {/* Feedback after decision */}
            {(app.status === "approved" || app.status === "rejected") && !feedbackSent && (
              <form
                onSubmit={handleFeedback}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-3"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Star className="h-4 w-4 text-amber-500" /> Share Portal Feedback
                </h2>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRating(r)}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold border ${
                        rating === r ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      {r} ★
                    </button>
                  ))}
                </div>
                <label htmlFor="feedback-comment" className="block text-xs font-semibold text-slate-700">
                  Additional comments (optional)
                </label>
                <textarea
                  id="feedback-comment"
                  name="comment"
                  rows={2}
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                  placeholder="Optional feedback on clarity and support..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Submit Feedback
                </button>
              </form>
            )}

            <ConfirmDialog
              open={withdrawOpen}
              title="Withdraw this application?"
              description={`This will withdraw ${app.reference_number}. You can start a new application later if needed.`}
              confirmLabel="Withdraw Application"
              confirmVariant="danger"
              loading={submitting}
              onConfirm={handleWithdraw}
              onCancel={() => setWithdrawOpen(false)}
            />
          </>
        )}
      </div>
    </AppShell>
  );
}
