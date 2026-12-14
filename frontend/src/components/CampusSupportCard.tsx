import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { serviceIcon } from "@/lib/service-icons";
import { SUPPORT_AREAS, type SupportArea } from "@/lib/support";

export function CampusSupportCard({
  area,
  href,
  name,
  summary,
  action,
  showAreaLabel,
  serviceSlug,
}: {
  area: SupportArea;
  href: string;
  name: string;
  summary: string;
  action: string;
  showAreaLabel?: boolean;
  serviceSlug?: string;
}) {
  const { icon, colors, label } = SUPPORT_AREAS[area];
  const Icon = serviceIcon(serviceSlug, icon);

  return (
    <Link
      href={href}
      className="group flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-5 shadow-soft transition hover:border-blue-300 hover:shadow-card"
    >
      <div className="flex items-center gap-3">
        <span className={"rounded-xl p-2.5 " + colors}><Icon className="h-5 w-5" aria-hidden="true" /></span>
        {showAreaLabel && <span className="text-xs font-semibold text-slate-600">{label}</span>}
      </div>
      <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-blue-700">{name}</h2>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{summary}</p>
      <p className="mt-5 flex items-center gap-1.5 text-sm font-semibold text-blue-700">
        {action} <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </p>
    </Link>
  );
}
