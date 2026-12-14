"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ErrorMessage } from "@/components/ErrorMessage";
import { apiFetch } from "@/lib/api";
import { authLink, studentDestination } from "@/lib/navigation";

export default function ForgotPasswordPage() {
  const next = studentDestination(useSearchParams().get("next"));
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ message: string; dev_reset_token?: string; dev_note?: string } | null>(null);
  const resetParams = new URLSearchParams();
  if (result?.dev_reset_token) resetParams.set("token", result.dev_reset_token);
  if (next) resetParams.set("next", next);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; dev_reset_token?: string; dev_note?: string }>(
        "/auth/forgot-password",
        { method: "POST", body: JSON.stringify({ email }) }
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request password reset.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell showSidebar={false}>
      <div className="mx-auto max-w-md py-10">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-card space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Forgot Password</h1>
          <p className="text-sm text-slate-600">
            Enter your account email to generate a password reset token.
          </p>

          {error && <ErrorMessage message={error} />}

          {result ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 space-y-2">
              <p className="font-medium">{result.message}</p>
              {result.dev_reset_token && (
                <div className="rounded-lg bg-white p-3 border border-emerald-200 text-xs space-y-1">
                  <p className="text-slate-600">{result.dev_note}</p>
                  <p className="font-mono break-all text-slate-900">{result.dev_reset_token}</p>
                  <Link
                    href={"/reset-password?" + resetParams.toString()}
                    className="inline-block mt-2 font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Continue to Reset Password →
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? "Generating..." : "Request Reset"}
              </button>
            </form>
          )}
          <Link href={authLink("/login", next)} className="inline-block text-sm font-semibold text-blue-700 hover:text-blue-900">
            Back to sign in
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
