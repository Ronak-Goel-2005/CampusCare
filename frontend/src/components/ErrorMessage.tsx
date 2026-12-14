"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";

export function ErrorMessage({
  message,
  onRetry,
  focusOnError = false,
}: {
  message: string;
  onRetry?: () => void;
  focusOnError?: boolean;
}) {
  const alertRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusOnError) alertRef.current?.focus();
  }, [focusOnError, message]);

  return (
    <div
      ref={alertRef}
      role="alert"
      tabIndex={focusOnError ? -1 : undefined}
      className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex flex-wrap items-start justify-between gap-3 text-sm text-rose-900"
    >
      <div className="flex items-start gap-3 min-w-0">
        <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
        <p className="font-medium leading-relaxed break-words min-w-0">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 border border-rose-200 hover:bg-rose-100 transition"
        >
          Try again
        </button>
      )}
    </div>
  );
}
