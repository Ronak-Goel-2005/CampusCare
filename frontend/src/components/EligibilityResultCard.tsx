"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, LifeBuoy, ShieldAlert, XCircle } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { authLink } from "@/lib/navigation";
import type { EligibilityResult } from "@/types";

const DEFAULT_WELFARE_CONTACT =
  "Student Welfare Desk · Room 104, Admin Block · welfare-desk@example.edu";

function extractEmail(contactText: string): string {
  const match = contactText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match ? match[0] : "welfare-desk@example.edu";
}

export function EligibilityResultCard({
  result,
  showApplyCta = true,
}: {
  result: EligibilityResult;
  showApplyCta?: boolean;
}) {
  const { user } = useAuth();
  const applyPath = `/apply/${result.service_slug}${result.check_id ? `?check_id=${result.check_id}` : ""}`;
  const alternatives = result.alternative_services || [];
  const welfareContact = result.welfare_office_contact || DEFAULT_WELFARE_CONTACT;
  const welfareEmail = extractEmail(welfareContact);
  return (
    <section
      aria-label="Deterministic eligibility screening result"
      className={`rounded-2xl border p-6 shadow-soft ${
        result.eligible
          ? "border-emerald-200 bg-emerald-50/40"
          : "border-rose-200 bg-rose-50/40"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {result.eligible ? (
            <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="h-6 w-6 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-bold text-slate-900">
                {result.eligible ? "Potentially Eligible" : "Not Eligible"}
              </h3>
              <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                Checked against current scheme rules
              </span>
            </div>
            <p className="mt-1.5 text-sm font-medium text-slate-800">{result.result_message}</p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
            Passed Conditions ({result.passed_conditions.length})
          </h4>
          {result.passed_conditions.length === 0 ? (
            <p className="text-xs text-slate-500">No conditions passed.</p>
          ) : (
            <ul className="space-y-2">
              {result.passed_conditions.map((c) => (
                <li key={c.rule_key} className="flex items-start gap-2 text-sm text-slate-700">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{c.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-rose-700 mb-3">
            Failed Conditions ({result.failed_conditions.length})
          </h4>
          {result.failed_conditions.length === 0 ? (
            <p className="text-xs text-slate-500">All scheme rules passed.</p>
          ) : (
            <ul className="space-y-2">
              {result.failed_conditions.map((c) => (
                <li key={c.rule_key} className="flex items-start gap-2 text-sm text-rose-800">
                  <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{c.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/70">
        <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldAlert className="h-3.5 w-3.5 text-slate-400" />
          A finance officer reviews applications after this preliminary check.
        </p>

        {showApplyCta && result.eligible && (!user || user.role === "student") && (
          <Link
            href={user ? applyPath : authLink("/login", applyPath)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition"
          >
            {user ? "Start application" : "Sign in to apply"} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {!result.eligible && (
        <div className="mt-5 space-y-4">
          <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Other Active Schemes You May Be Eligible For
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Suggested from your current answers and the other active schemes (no AI).
              </p>
            </div>
            {alternatives.length === 0 ? (
              <p className="text-xs text-slate-600">
                No other active financial schemes matched all screening rules for these inputs.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {alternatives.map((alt) => (
                  <li
                    key={alt.service_slug}
                    className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900">
                          {alt.service_name}
                        </span>
                        <span className="rounded-full bg-white border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                          Potentially Eligible · Matches current rules
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{alt.short_summary}</p>
                    </div>
                    <Link
                      href={`/services/${alt.service_slug}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition"
                    >
                      View scheme <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl bg-white border border-blue-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <LifeBuoy className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-slate-900">Need human guidance?</h4>
                <p className="text-xs text-slate-600 mt-0.5">{welfareContact}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`mailto:${welfareEmail}?subject=CampusCare%20Financial%20Support%20Guidance`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
              >
                Contact welfare office
              </a>
              <Link
                href="/services"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Browse all schemes
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
