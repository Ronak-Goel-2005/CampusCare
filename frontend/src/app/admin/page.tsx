"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FileCheck, Settings, ShieldAlert, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AnalyticsChart } from "@/components/AnalyticsChart";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { apiFetch } from "@/lib/api";

interface AdminAnalytics {
  totals: {
    users: number;
    applications: number;
    documents: number;
    policy_documents: number;
    approved_policy_documents: number;
  };
  applications_by_status: { name: string; count: number }[];
  applications_by_scheme: { name: string; count: number }[];
  users_by_role: Record<string, number>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminAnalytics>("/admin/analytics");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load admin analytics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <AppShell allowedRoles={["admin"]}>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            Administrator Console
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Portal Governance & Analytics</h1>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link href="/admin/schemes" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft hover:border-blue-300 transition">
            <Settings className="h-5 w-5 text-blue-600 mb-2" />
            <p className="text-sm font-bold text-slate-900">Schemes & Rules</p>
            <p className="text-xs text-slate-500 mt-0.5">Edit schemes and versioned eligibility rules</p>
          </Link>
          <Link href="/admin/policies" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft hover:border-blue-300 transition">
            <FileCheck className="h-5 w-5 text-blue-600 mb-2" />
            <p className="text-sm font-bold text-slate-900">Policy RAG Documents</p>
            <p className="text-xs text-slate-500 mt-0.5">Ingest and approve AI knowledge sources</p>
          </Link>
          <Link href="/admin/users" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft hover:border-blue-300 transition">
            <Users className="h-5 w-5 text-blue-600 mb-2" />
            <p className="text-sm font-bold text-slate-900">Users & Roles</p>
            <p className="text-xs text-slate-500 mt-0.5">Manage students, officers, and admins</p>
          </Link>
          <Link href="/admin/audit" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft hover:border-blue-300 transition">
            <ShieldAlert className="h-5 w-5 text-blue-600 mb-2" />
            <p className="text-sm font-bold text-slate-900">Audit Logs</p>
            <p className="text-xs text-slate-500 mt-0.5">Inspect security & workflow events</p>
          </Link>
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : error || !data ? (
          <ErrorMessage message={error || "Failed to load analytics."} onRetry={load} />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <p className="text-xs text-slate-500">Registered Users</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{data.totals.users}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <p className="text-xs text-slate-500">Total Applications</p>
                <p className="mt-1 text-2xl font-bold text-blue-600">{data.totals.applications}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <p className="text-xs text-slate-500">Private Documents</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{data.totals.documents}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
                <p className="text-xs text-slate-500">Approved Policy Docs</p>
                <p className="mt-1 text-2xl font-bold text-emerald-600">
                  {data.totals.approved_policy_documents} / {data.totals.policy_documents}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <AnalyticsChart title="Applications by Status" data={data.applications_by_status} />
              <AnalyticsChart title="Applications by Scheme" data={data.applications_by_scheme} />
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
