"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Calendar, CheckCircle2, Clock, FileText, HandCoins, IndianRupee, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ServiceGuideContent } from "@/components/ServiceGuideContent";
import { ServicePolicyCard } from "@/components/ServicePolicyCard";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { apiFetch } from "@/lib/api";
import { serviceIcon } from "@/lib/service-icons";
import type { ServiceItem } from "@/types";

const CATEGORY_LABELS: Record<string, string> = {
  fee_relief: "Fee Relief",
  continuity_grant: "Continuity Grant",
  fee_extension: "Fee Extension",
  financial_welfare: "Financial Welfare",
};

export default function ServiceDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;
  const Icon = serviceIcon(slug, HandCoins);
  const [service, setService] = useState<ServiceItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<ServiceItem>(`/services/${slug}`);
      setService(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load scheme details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  return (
    <AppShell>
      <div className="max-w-4xl space-y-6">
        <Link href="/services" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Financial Support Catalogue
        </Link>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : error || !service ? (
          <ErrorMessage message={error || "Scheme not found."} onRetry={load} />
        ) : (
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-7 shadow-soft space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {CATEGORY_LABELS[service.category] || "Financial support"}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{service.name}</h1>
              <p className="text-sm text-slate-600 leading-relaxed">{service.description}</p>

              {service.latest_eligibility_check?.is_stale && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-amber-950">
                        Your profile changed, please re-check eligibility
                      </p>
                      <p className="text-xs text-amber-800 mt-0.5">
                        Your previous screening result is outdated because an eligibility-relevant profile detail changed.
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/services/${service.slug}/eligibility`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800"
                  >
                    Re-check Eligibility <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              <dl className="grid gap-4 sm:grid-cols-3 pt-4 border-t border-slate-100 text-sm">
                <div className="flex items-center gap-2 text-slate-700">
                  <Clock className="h-4 w-4 text-blue-600 shrink-0" />
                  <div>
                    <dt className="text-xs text-slate-500">Processing</dt>
                    <dd className="font-semibold">{service.processing_time}</dd>
                  </div>
                </div>
                {service.deadline_date && (
                  <div className="flex items-center gap-2 text-slate-700">
                    <Calendar className="h-4 w-4 text-blue-600 shrink-0" />
                    <div>
                      <dt className="text-xs text-slate-500">Application Deadline</dt>
                      <dd className="font-semibold">{service.deadline_date}</dd>
                    </div>
                  </div>
                )}
                {service.max_amount_inr !== null && service.max_amount_inr !== undefined && (
                  <div className="flex items-center gap-2 text-slate-700">
                    <IndianRupee className="h-4 w-4 text-blue-600 shrink-0" />
                    <div>
                      <dt className="text-xs text-slate-500">Maximum support</dt>
                      <dd className="font-semibold">₹{service.max_amount_inr.toLocaleString("en-IN")}</dd>
                    </div>
                  </div>
                )}
              </dl>

              <div className="flex flex-wrap items-center gap-3 pt-4">
                {service.latest_eligibility_check?.eligible && !service.latest_eligibility_check.is_stale ? (
                  <Link
                    href={`/apply/${service.slug}?check_id=${service.latest_eligibility_check.id}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Continue to application <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <Link
                    href={`/services/${service.slug}/eligibility`}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Check eligibility
                  </Link>
                )}
                <a href="#scheme-requirements" className="px-2.5 py-2 text-sm font-semibold text-blue-700 hover:underline">
                  Eligibility and documents
                </a>
                {service.guide && (
                  <a href="#how-it-works" className="px-2.5 py-2 text-sm font-semibold text-blue-700 hover:underline">
                    What happens next
                  </a>
                )}
                {service.policy && (
                  <a href="#service-policy" className="px-2.5 py-2 text-sm font-semibold text-blue-700 hover:underline">Scheme policy</a>
                )}
              </div>
            </section>

            {service.guide && <ServiceGuideContent guide={service.guide} />}

            <div id="scheme-requirements" className="grid scroll-mt-24 gap-6 md:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
                <h2 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-blue-600" /> Eligibility Criteria
                </h2>
                <ul className="space-y-2.5 text-sm text-slate-700">
                  {(service.eligibility_criteria || []).map((c) => (
                    <li key={c.rule_key} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{c.description}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft">
                <h2 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" /> Required Documents
                </h2>
                <ul className="space-y-2.5 text-sm text-slate-700">
                  {(service.required_documents || []).map((doc) => (
                    <li key={doc.key} className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                      <span className="font-medium">{doc.label}</span>
                      <span className="text-xs font-semibold text-blue-700">
                        {doc.required ? "Mandatory" : "Optional"}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-slate-500">
                  Supported formats: PDF, JPG, JPEG, PNG (max 5 MB per file).
                </p>
              </section>
            </div>
            {service.policy && <ServicePolicyCard policy={service.policy} />}
          </div>
        )}
      </div>
    </AppShell>
  );
}
