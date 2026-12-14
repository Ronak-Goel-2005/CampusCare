"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EligibilityResultCard } from "@/components/EligibilityResultCard";
import { ErrorMessage } from "@/components/ErrorMessage";
import { JourneyHint } from "@/components/JourneyHint";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { EligibilityResult, ProfileData, ServiceItem } from "@/types";

export default function FinancialEligibilityChecker() {
  const params = useParams<{ slug?: string }>();
  const { user } = useAuth();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [serviceLoadAttempt, setServiceLoadAttempt] = useState(0);
  const [selectedSlug, setSelectedSlug] = useState(params?.slug || "emergency-fee-relief");
  const [enrolled, setEnrolled] = useState(true);
  const [income, setIncome] = useState("320000");
  const [outstandingFees, setOutstandingFees] = useState("42000");
  const [alreadyReceived, setAlreadyReceived] = useState(false);
  const [temporaryDisruption, setTemporaryDisruption] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EligibilityResult | null>(null);
  const [staleSlugs, setStaleSlugs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    setLoadingServices(true);
    setServiceError(null);
    apiFetch<ServiceItem[]>("/services")
      .then((list) => {
        if (!active) return;
        setServices(list);
        setSelectedSlug(list.find((service) => service.slug === params?.slug)?.slug ?? list[0]?.slug ?? "");
      })
      .catch(() => {
        if (active) setServiceError("Could not load financial support schemes.");
      })
      .finally(() => {
        if (active) setLoadingServices(false);
      });
    return () => { active = false; };
  }, [params?.slug, serviceLoadAttempt]);

  useEffect(() => {
    if (!user || user.role !== "student") return;
    apiFetch<ProfileData>("/profiles/me")
      .then((p) => {
        setEnrolled(p.enrolled);
        if (p.annual_family_income !== null && p.annual_family_income !== undefined) {
          setIncome(String(p.annual_family_income));
        }
        if (p.outstanding_fees !== null && p.outstanding_fees !== undefined) {
          setOutstandingFees(String(p.outstanding_fees));
        }
        setAlreadyReceived(p.already_received_benefit);
      })
      .catch(() => {});

    apiFetch<{ service_slug?: string | null; is_stale?: boolean }[]>("/eligibility/history")
      .then((history) => {
        const latestBySlug: Record<string, boolean> = {};
        for (const item of history) {
          if (item.service_slug && !(item.service_slug in latestBySlug)) {
            latestBySlug[item.service_slug] = Boolean(item.is_stale);
          }
        }
        setStaleSlugs(latestBySlug);
      })
      .catch(() => {});
  }, [user]);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlug || loadingServices || serviceError || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<EligibilityResult>(`/eligibility/${selectedSlug}/check`, {
        method: "POST",
        body: JSON.stringify({
          enrolled,
          annual_family_income: Math.max(0, Number(income) || 0),
          outstanding_fees: Math.max(0, Number(outstandingFees) || 0),
          already_received_benefit: alreadyReceived,
          temporary_disruption: temporaryDisruption,
        }),
      });
      setResult(res);
      setStaleSlugs((prev) => ({ ...prev, [selectedSlug]: false }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check eligibility.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-4xl space-y-6">
        <div>
          <Link href={params?.slug ? "/services/" + params.slug : "/services"} className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {params?.slug ? "Back to this scheme" : "Financial support"}
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Financial eligibility checker</h1>
          <p className="mt-1 text-sm text-slate-600">
            See how your answers compare with the financial scheme’s rules before you apply.
          </p>
        </div>

        <JourneyHint
          happening="You are checking whether you appear to qualify for one support scheme."
          needToDo="Choose the scheme, fill in your details, and run the check."
          next="If you may qualify, you can start an application. If not, we will suggest other support."
        />

        {staleSlugs[selectedSlug] && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-2.5"
          >
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Your profile changed, please re-check eligibility
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Run the screening below with your updated profile details.
              </p>
            </div>
          </div>
        )}

        <form
          onSubmit={handleCheck}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-5"
        >
          <div>
            <label htmlFor="scheme-select" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Financial support scheme
            </label>
            <select
              id="scheme-select"
              name="scheme"
              value={selectedSlug}
              disabled={loadingServices || Boolean(serviceError) || services.length === 0}
              onChange={(e) => {
                setSelectedSlug(e.target.value);
                setResult(null);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            >
              {(loadingServices || serviceError || !services.length) && (
                <option value={selectedSlug}>
                  {loadingServices ? "Loading schemes…" : "No schemes available"}
                </option>
              )}
              {services.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
            {serviceError && (
              <div className="mt-2">
                <ErrorMessage
                  message={serviceError}
                  onRetry={() => setServiceLoadAttempt((attempt) => attempt + 1)}
                />
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="income-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Annual Family Income (INR)
              </label>
              <input
                id="income-input"
                name="annual_family_income"
                type="number"
                min={0}
                required
                value={income}
                onChange={(e) => setIncome(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="fees-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Current Outstanding Fees (INR)
              </label>
              <input
                id="fees-input"
                name="outstanding_fees"
                type="number"
                min={0}
                required
                value={outstandingFees}
                onChange={(e) => setOutstandingFees(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center gap-2.5 text-sm text-slate-700">
              <input
                id="eligibility-enrolled"
                name="enrolled"
                type="checkbox"
                checked={enrolled}
                onChange={(e) => setEnrolled(e.target.checked)}
                className="rounded border-slate-300"
              />
              I am currently enrolled for this academic year
            </label>

            <label className="flex items-center gap-2.5 text-sm text-slate-700">
              <input
                id="eligibility-already-received"
                name="already_received_benefit"
                type="checkbox"
                checked={alreadyReceived}
                onChange={(e) => setAlreadyReceived(e.target.checked)}
                className="rounded border-slate-300"
              />
              I have already received this benefit during the current academic year
            </label>

            <label className="flex items-center gap-2.5 text-sm text-slate-700">
              <input
                id="eligibility-temporary-disruption"
                name="temporary_disruption"
                type="checkbox"
                checked={temporaryDisruption}
                onChange={(e) => setTemporaryDisruption(e.target.checked)}
                className="rounded border-slate-300"
              />
              I am experiencing a documented temporary financial disruption
            </label>
          </div>

          {error && <ErrorMessage message={error} focusOnError />}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || loadingServices || Boolean(serviceError) || !selectedSlug}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? "Checking rules..." : "Run Eligibility Screening"}
            </button>
          </div>
        </form>

        {result && <EligibilityResultCard result={result} />}
      </div>
    </AppShell>
  );
}
