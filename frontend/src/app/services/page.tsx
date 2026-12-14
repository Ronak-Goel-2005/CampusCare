"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SearchBar } from "@/components/SearchBar";
import { ServiceCard } from "@/components/ServiceCard";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { apiFetch } from "@/lib/api";
import type { ServiceItem } from "@/types";

const CATEGORIES = [
  { value: "all", label: "All Categories" },
  { value: "fee_relief", label: "Fee Relief" },
  { value: "continuity_grant", label: "Continuity Grant" },
  { value: "fee_extension", label: "Fee Extension" },
];

export default function ServicesCataloguePage() {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadServices = async (qVal: string, catVal: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (qVal.trim()) params.set("q", qVal.trim());
      if (catVal !== "all") params.set("category", catVal);
      const res = await apiFetch<ServiceItem[]>(`/services?${params.toString()}`);
      setServices(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load financial support catalogue.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadServices(query, category);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, category]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link href="/support" className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-900">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All support areas
            </Link>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Financial Support Schemes</h1>
            <p className="mt-1 max-w-xl text-sm text-slate-600">
              If you’re struggling to pay college fees or a financial setback is affecting your studies, start here.
              Explore fee relief, a continuity grant, or more time to pay.
            </p>
          </div>
          <Link href="/services/eligibility" className="rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50">
            Eligibility checker
          </Link>
        </div>

        <section aria-labelledby="financial-overview" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6">
          <h2 id="financial-overview" className="text-lg font-semibold text-slate-900">How financial support works</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            Open a scheme to see what it covers, who can apply, and which documents to prepare. Use the eligibility checker
            to review the criteria, then sign in to apply. You can follow your application and respond to requests
            for documents in My support.
          </p>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="Search by scheme name, fee relief, continuity, extension..."
          />
          <select
            id="category-filter"
            name="category"
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorMessage message={error} onRetry={() => loadServices(query, category)} />
        ) : services.length === 0 ? (
          <EmptyState
            title="No matching support found"
            description="Try a shorter search, such as “fees”, or choose All Categories."
            action={
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                }}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Reset Filters
              </button>
            }
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <ServiceCard key={s.id} service={s} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
