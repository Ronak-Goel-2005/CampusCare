"use client";

import React, { useRef, useState } from "react";
import { Download, FileCheck2, Lock, RefreshCw, UploadCloud } from "lucide-react";
import { downloadPrivateDocument, uploadFileWithProgress } from "@/lib/api";
import { useToast } from "@/components/ToastContext";
import type { ApplicationDoc, RequiredDocumentSpec } from "@/types";

const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = [".pdf", ".jpg", ".jpeg", ".png"];

export function documentTypeLabel(key: string, requiredDocuments: RequiredDocumentSpec[]) {
  return requiredDocuments.find((doc) => doc.key === key)?.label
    || (key === "supporting_document" ? "Additional Supporting Evidence" : key.replace(/_/g, " "));
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentUpload({
  applicationId,
  requiredDocuments,
  uploadedDocuments,
  canEdit,
  onUploaded,
}: {
  applicationId: string;
  requiredDocuments: RequiredDocumentSpec[];
  uploadedDocuments: ApplicationDoc[];
  canEdit: boolean;
  onUploaded: () => void;
}) {
  const { showToast } = useToast();
  const [selectedType, setSelectedType] = useState<string>(
    requiredDocuments[0]?.key || "supporting_document"
  );
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    replaceDocId?: string,
    overrideType?: string
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXT.some((ext) => lower.endsWith(ext))) {
      showToast("Only PDF, JPG, JPEG, and PNG files are allowed.", "error");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      showToast("File exceeds the 5 MB size limit.", "error");
      e.target.value = "";
      return;
    }

    const fd = new FormData();
    fd.append("file", file);
    if (!replaceDocId) {
      fd.append("document_type", overrideType || selectedType);
    }

    setUploading(true);
    setProgress(0);
    try {
      const endpoint = replaceDocId
        ? `/documents/${replaceDocId}/replace`
        : `/documents/applications/${applicationId}`;
      await uploadFileWithProgress(endpoint, fd, setProgress);
      showToast(`${file.name} uploaded privately.`, "success");
      onUploaded();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed.", "error");
    } finally {
      setUploading(false);
      setProgress(0);
      e.target.value = "";
    }
  };

  const handleDownload = async (doc: ApplicationDoc) => {
    setDownloadingId(doc.id);
    try {
      await downloadPrivateDocument(doc.id, doc.original_filename);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Download failed.", "error");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Lock className="h-4 w-4 text-blue-600" />
            Private Supporting Documents
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Accepted formats: PDF, JPG, JPEG, PNG (max 5 MB). Stored privately and accessed via short-lived signed URLs.
          </p>
        </div>
      </div>

      {requiredDocuments.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {requiredDocuments.map((req) => {
            const matched = uploadedDocuments.find((d) => d.document_type === req.key);
            return (
              <div
                key={req.key}
                className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 ${
                  matched
                    ? "border-emerald-200 bg-emerald-50/50 text-emerald-900"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <div>
                  <span className="font-semibold block">{req.label}</span>
                  <span className="text-[11px] opacity-80">
                    {matched ? `Uploaded: ${matched.original_filename}` : req.required ? "Mandatory" : "Optional"}
                  </span>
                </div>
                {matched ? (
                  <FileCheck2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <span className="rounded-full bg-white px-2 py-0.5 border border-slate-200 text-[11px] font-medium">
                    Pending
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canEdit && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-700" htmlFor="doc-type-select">
              Document Type:
            </label>
            <select
              id="doc-type-select"
              name="document_type"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="max-w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900"
            >
              {requiredDocuments.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
              <option value="supporting_document">Additional Supporting Evidence</option>
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition"
            >
              <UploadCloud className="h-4 w-4" />
              {uploading ? `Uploading (${progress}%)` : "Choose & Upload File"}
            </button>
          </div>

          {uploading && (
            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>
      )}

      {uploadedDocuments.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {uploadedDocuments.map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-sm">
              <div className="min-w-0 max-w-full">
                <p className="font-medium text-slate-900 truncate">{doc.original_filename}</p>
                <p className="text-xs text-slate-500">
                  {documentTypeLabel(doc.document_type, requiredDocuments)} · {formatBytes(doc.size_bytes)} · Uploaded{" "}
                  {new Date(doc.uploaded_at).toLocaleDateString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={downloadingId === doc.id}
                  onClick={() => handleDownload(doc)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloadingId === doc.id ? "Signing..." : "Download"}
                </button>
                {canEdit && (
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer transition focus-within:ring-2 focus-within:ring-blue-600 focus-within:ring-offset-2">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Replace
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="sr-only"
                      aria-label={`Replace ${doc.original_filename}`}
                      onChange={(e) => handleFileChange(e, doc.id)}
                    />
                  </label>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
