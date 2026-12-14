import { redirect } from "next/navigation";

export default function LegacyCampusEligibilityPage({ searchParams }: { searchParams: { service?: string | string[] } }) {
  const service = searchParams.service;
  redirect("/support/find-service" + (typeof service === "string" && service ? "?" + new URLSearchParams({ service }) : ""));
}
