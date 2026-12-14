"use client";

import { AppShell } from "@/components/AppShell";
import { AIAssistantPanel } from "@/components/AIAssistantPanel";

export default function AssistantPage() {
  return (
    <AppShell>
      <div className="max-w-4xl space-y-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            Retrieval-Augmented Policy Helper
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">CampusCare Policy Assistant</h1>
          <p className="mt-1 text-sm text-slate-600">
            Ask about approved policies for campus services and financial schemes.
            The assistant cites approved sources and abstains whenever verified evidence is unavailable.
          </p>
        </div>
        <AIAssistantPanel />
      </div>
    </AppShell>
  );
}
