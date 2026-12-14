"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ClipboardList, HandCoins } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CampusSupportCard } from "@/components/CampusSupportCard";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { SearchBar } from "@/components/SearchBar";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { authLink } from "@/lib/navigation";
import { SUPPORT_AREAS, SUPPORT_AREA_KEYS, type SupportService } from "@/lib/support";

const SEARCH_STOP_WORDS = new Set([
  "a", "am", "an", "cannot", "cant", "feel", "feeling", "for", "getting",
  "help", "i", "im", "in", "me", "my", "need", "to", "with",
]);
const FINANCE_TERMS = [
  "afford", "deadline", "dues", "extension", "fee", "fees", "financial", "grant",
  "hardship", "money", "more", "pay", "payment", "relief", "scholarship", "time", "tuition",
];

export default function SupportCataloguePage() {
  const { user } = useAuth();
  const [services, setServices] = useState<SupportService[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiFetch<SupportService[]>("/support/services", { signal: controller.signal })
      .then(setServices)
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  const terms = (query.toLowerCase().replace(/[’']/g, "").match(/[a-z0-9]+/g) ?? [])
    .filter((term) => !SEARCH_STOP_WORDS.has(term));
  const browsingAreas = query.trim() === "" && category === "all";
  const searchingCampusServices = !browsingAreas && category !== "financial";
  const matches = services.filter((service) => {
    if (category !== "all" && service.category !== category) return false;
    const words = [
      SUPPORT_AREAS[service.category].label, service.name, service.summary, ...service.topics, ...service.keywords,
    ].join(" ").toLowerCase().match(/[a-z0-9]+/g) ?? [];
    return terms.every((term) => words.some((word) => word.startsWith(term)));
  });
  const showFinancialSupport = (category === "all" || category === "financial") &&
    terms.every((term) => FINANCE_TERMS.some((word) => word.startsWith(term)));
  const showCampusResults = searchingCampusServices && !loading && !error;
  const noResults = !showFinancialSupport &&
    (category === "financial" || (showCampusResults && matches.length === 0));

  return (
    <AppShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-white p-6 shadow-soft sm:p-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">What can we help you with today?</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
              CampusCare is the student support portal. Find help with wellbeing, studies, accessibility,
              health, food, housing, or fees. You can explore services and policies, then sign in to request
              help and track what happens next.
            </p>
            <Link href="/support/find-service" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
              Find the right service <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          {(!user || user.role === "student") && (
            <Link href={user ? "/dashboard" : authLink("/login", "/dashboard")} className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50">
              <ClipboardList className="h-4 w-4" aria-hidden="true" /> {user ? "My support" : "Track my support"}
            </Link>
          )}
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <SearchBar value={query} onChange={setQuery} placeholder="Search support, e.g. counselling or fees" />
          <select
            aria-label="Filter by support area"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800"
          >
            <option value="all">All support areas</option>
            {Object.entries(SUPPORT_AREAS).map(([value, area]) => (
              <option key={value} value={value}>{area.label}</option>
            ))}
            <option value="financial">Financial support</option>
          </select>
        </div>

        {searchingCampusServices && (loading ? <LoadingSkeleton rows={3} /> : error ? (
          <ErrorMessage message={error} onRetry={() => setAttempt((value) => value + 1)} />
        ) : null)}
        {noResults && (
          <EmptyState title="No support matches your search" description="Try a shorter search or choose another support area." />
        )}

        {(browsingAreas || showFinancialSupport || (showCampusResults && matches.length > 0)) && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {browsingAreas && SUPPORT_AREA_KEYS.map((key) => (
              <CampusSupportCard
                key={key}
                area={key}
                href={"/support/areas/" + key}
                name={SUPPORT_AREAS[key].label}
                summary={SUPPORT_AREAS[key].summary}
                action="Browse services"
              />
            ))}
            {showCampusResults && matches.map((service) => (
              <CampusSupportCard
                key={service.slug}
                area={service.category}
                href={"/support/" + service.slug}
                name={service.name}
                summary={service.summary}
                action="View service"
                showAreaLabel
                serviceSlug={service.slug}
              />
            ))}
            {showFinancialSupport && (
              <Link href="/services" className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-soft transition hover:border-blue-300 hover:shadow-card">
                <div className="flex items-center gap-3">
                  <span className="rounded-xl bg-teal-50 p-2.5 text-teal-800"><HandCoins className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="text-xs font-semibold text-slate-600">Financial support</span>
                </div>
                <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-blue-700">I need help paying my fees</h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">Explore fee relief, grants, and extra time to pay. Check eligibility and apply online.</p>
                <p className="mt-5 flex items-center gap-1.5 text-sm font-semibold text-blue-700">
                  Browse financial schemes <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </p>
              </Link>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
