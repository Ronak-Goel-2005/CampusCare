"use client";

import { useId } from "react";
import { SearchBar } from "@/components/SearchBar";

interface FilterSelect {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}

export function RecordFilters({
  query,
  onSearch,
  placeholder,
  selects,
  shown,
  total,
  onReset,
}: {
  query: string;
  onSearch: (query: string) => void;
  placeholder: string;
  selects: FilterSelect[];
  shown: number;
  total: number;
  onReset: () => void;
}) {
  const id = useId();
  const filtered = Boolean(query) || selects.some(({ value }) => value !== "all");
  return (
    <section aria-label="Filter records" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
      <div className="flex flex-wrap items-end gap-3">
        <SearchBar id={id + "-search"} value={query} onChange={onSearch} placeholder={placeholder} />
        {selects.map(({ label, value, onChange, options }, index) => (
          <div key={label} className="min-w-[9rem] flex-1 sm:flex-none">
            <label htmlFor={id + "-" + index} className="mb-1 block text-xs font-semibold text-slate-700">{label}</label>
            <select
              id={id + "-" + index}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2 text-sm">
        <p role="status" className="text-slate-600">Showing {shown} of {total}</p>
        {filtered && (
          <button type="button" onClick={onReset} className="font-semibold text-blue-700 hover:underline">
            Clear filters
          </button>
        )}
      </div>
    </section>
  );
}
