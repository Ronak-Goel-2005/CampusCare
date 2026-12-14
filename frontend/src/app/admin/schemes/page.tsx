"use client";

import React, { useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { useToast } from "@/components/ToastContext";
import { apiFetch } from "@/lib/api";
import type { ServiceItem } from "@/types";

export default function AdminSchemesPage() {
  const { showToast } = useToast();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selected, setSelected] = useState<ServiceItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Editable scheme fields
  const [name, setName] = useState("");
  const [shortSummary, setShortSummary] = useState("");
  const [description, setDescription] = useState("");
  const [processingTime, setProcessingTime] = useState("");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [isActive, setIsActive] = useState(true);

  // Editable income limit shortcut for quick rule versioning
  const [incomeRuleLimit, setIncomeRuleLimit] = useState("400000");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<ServiceItem[]>("/admin/services");
      setServices(list);
      if (list[0]) selectService(list[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load schemes.");
    } finally {
      setLoading(false);
    }
  };

  const selectService = (srv: ServiceItem) => {
    setSelected(srv);
    setName(srv.name);
    setShortSummary(srv.short_summary);
    setDescription(srv.description);
    setProcessingTime(srv.processing_time);
    setDeadlineDate(srv.deadline_date || "");
    setMaxAmount(srv.max_amount_inr !== null && srv.max_amount_inr !== undefined ? String(srv.max_amount_inr) : "");
    setIsActive(srv.is_active);
    const incRule = srv.eligibility_criteria?.find((r) => r.field_key === "annual_family_income");
    if (incRule && incRule.expected_value !== undefined) {
      setIncomeRuleLimit(String(incRule.expected_value));
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await apiFetch(`/admin/services/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name,
          short_summary: shortSummary,
          description,
          category: selected.category,
          processing_time: processingTime,
          deadline_date: deadlineDate || null,
          max_amount_inr: maxAmount ? Number(maxAmount) : null,
          required_documents: selected.required_documents,
          declaration_text:
            selected.declaration_text || "I declare that the information I submitted is accurate.",
          is_active: isActive,
        }),
      });
      showToast("Scheme updated.", "success");
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handlePublishNewRuleVersion = async () => {
    if (!selected) return;
    const existing = selected.eligibility_criteria || [];
    const updatedRules = existing.map((r) => ({
      rule_key: r.rule_key,
      field_key: r.field_key,
      operator: r.operator,
      expected_value:
        r.field_key === "annual_family_income" ? Number(incomeRuleLimit) : r.expected_value,
      pass_message:
        r.field_key === "annual_family_income"
          ? `Annual family income satisfies the ₹${Number(incomeRuleLimit).toLocaleString("en-IN")} limit.`
          : r.description,
      failure_message:
        r.field_key === "annual_family_income"
          ? `Annual family income must be ₹${Number(incomeRuleLimit).toLocaleString("en-IN")} or below.`
          : r.failure_message,
    }));

    setSaving(true);
    try {
      const res = await apiFetch<{ version: number }>(`/admin/services/${selected.id}/rules`, {
        method: "POST",
        body: JSON.stringify({
          notes: "Updated via Admin Schemes & Rules console",
          rules: updatedRules,
        }),
      });
      showToast(`Published Eligibility Rule Set v${res.version}.`, "success");
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to publish rule version.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell allowedRoles={["admin"]}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manage Schemes & Eligibility Rules</h1>
          <p className="text-sm text-slate-600 mt-1">
            Edit scheme details, manage availability, and publish eligibility rules.
          </p>
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorMessage message={error} onRetry={load} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-2">
              {services.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectService(s)}
                  className={`w-full text-left rounded-2xl border p-4 transition ${
                    selected?.id === s.id
                      ? "border-blue-500 bg-blue-50/60"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{s.name}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        s.is_active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {s.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Rule Set v{s.active_rule_set_version || 1}
                  </p>
                </button>
              ))}
            </div>

            {selected && (
              <div className="lg:col-span-2 space-y-6">
                <form
                  onSubmit={handleSaveScheme}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-4"
                >
                  <h2 className="text-base font-bold text-slate-900">Edit Scheme Details</h2>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Scheme Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Short Summary</label>
                    <input
                      type="text"
                      value={shortSummary}
                      onChange={(e) => setShortSummary(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Description</label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Processing Time</label>
                      <input
                        type="text"
                        value={processingTime}
                        onChange={(e) => setProcessingTime(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Deadline Date</label>
                      <input
                        type="date"
                        value={deadlineDate}
                        onChange={(e) => setDeadlineDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Max Amount (INR)</label>
                      <input
                        type="number"
                        value={maxAmount}
                        onChange={(e) => setMaxAmount(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                    />
                    Scheme is active and visible to students
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      <Save className="h-4 w-4" /> Save Scheme
                    </button>
                  </div>
                </form>

                {/* Versioned Deterministic Eligibility Rules */}
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900">
                      Active Eligibility Rules (v{selected.active_rule_set_version || 1})
                    </h2>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-700">
                    {(selected.eligibility_criteria || []).map((r) => (
                      <li key={r.rule_key} className="rounded-xl bg-slate-50 px-3.5 py-2.5 flex justify-between gap-3">
                        <span>{r.description}</span>
                        <span className="font-mono text-slate-500">
                          {r.field_key} {r.operator} {String(r.expected_value)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {selected.eligibility_criteria?.some((r) => r.field_key === "annual_family_income") && (
                    <div className="border-t border-slate-100 pt-4 flex flex-wrap items-end gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Update Income Ceiling (INR) & Publish New Version
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={incomeRuleLimit}
                          onChange={(e) => setIncomeRuleLimit(e.target.value)}
                          className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handlePublishNewRuleVersion}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" /> Publish New Rule Version
                      </button>
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
