"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, FilePlus2, XCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ErrorMessage } from "@/components/ErrorMessage";
import { useToast } from "@/components/ToastContext";
import { apiFetch } from "@/lib/api";

interface PolicyDocItem {
  id: string;
  title: string;
  source_name: string;
  version_label: string;
  approved: boolean;
  chunk_count: number;
  raw_text: string;
  created_at: string;
}

export default function AdminPoliciesPage() {
  const { showToast } = useToast();
  const [docs, setDocs] = useState<PolicyDocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [versionLabel, setVersionLabel] = useState("v1.0");
  const [rawText, setRawText] = useState("");
  const [approvedOnCreate, setApprovedOnCreate] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<PolicyDocItem[]>("/admin/policies");
      setDocs(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load policy documents.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/admin/policies", {
        method: "POST",
        body: JSON.stringify({
          title,
          source_name: sourceName,
          version_label: versionLabel,
          raw_text: rawText,
          approved: approvedOnCreate,
        }),
      });
      setTitle("");
      setSourceName("");
      setRawText("");
      showToast("Policy document ingested and chunked.", "success");
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Ingestion failed.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleApprove = async (doc: PolicyDocItem) => {
    try {
      await apiFetch(`/admin/policies/${doc.id}/approve`, {
        method: "POST",
        body: JSON.stringify({ approved: !doc.approved }),
      });
      showToast(doc.approved ? "Policy marked unapproved." : "Policy approved for AI RAG.", "info");
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update approval.", "error");
    }
  };

  return (
    <AppShell allowedRoles={["admin"]}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Policy Documents & RAG Sources</h1>
          <p className="text-sm text-slate-600 mt-1">
            Only approved policy documents are retrieved by the CampusCare AI Policy Assistant.
          </p>
        </div>

        <form
          onSubmit={handleIngest}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-soft space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FilePlus2 className="h-4 w-4 text-blue-600" /> Ingest New Policy Document
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Document Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Source Filename (e.g. FeePolicy.txt)"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Version (v1.0)"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <textarea
            rows={4}
            required
            minLength={20}
            placeholder="Paste policy text here. Backend will split into chunks and compute embeddings if Gemini is configured..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={approvedOnCreate}
                onChange={(e) => setApprovedOnCreate(e.target.checked)}
              />
              Mark as approved immediately
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? "Ingesting..." : "Ingest & Chunk Policy"}
            </button>
          </div>
        </form>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorMessage message={error} onRetry={load} />
        ) : (
          <div className="space-y-3">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft flex flex-wrap items-start justify-between gap-4"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-900">{doc.title}</h3>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        doc.approved ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {doc.approved ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                      {doc.approved ? "Approved for RAG" : "Unapproved"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {doc.source_name} · {doc.version_label} · {doc.chunk_count} chunks
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2">{doc.raw_text}</p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleApprove(doc)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-700"
                >
                  {doc.approved ? "Revoke Approval" : "Approve Document"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
