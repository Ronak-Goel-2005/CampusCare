"use client";

import React, { useEffect, useRef, useState } from "react";
import { BookOpen, Bot, HelpCircle, Send, Sparkles, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { WELFARE_DESK_EMAIL } from "@/lib/support";
import type { AssistantResponse, PolicyCitation } from "@/types";

interface ChatTurn {
  id: string;
  sender: "user" | "assistant";
  content: string;
  citations?: PolicyCitation[];
  abstained?: boolean;
  provider?: string;
}

const SUGGESTED_PROMPTS = [
  "What documents are needed for Emergency Fee Relief?",
  "How do I request student counselling?",
  "How do I request accessibility and accommodations?",
  "List all approved policies",
];

export function AIAssistantPanel({
  isDrawer = false,
  onClose,
}: {
  isDrawer?: boolean;
  onClose?: () => void;
}) {
  const [question, setQuestion] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const pendingRequest = useRef<AbortController | null>(null);
  const questionInput = useRef<HTMLInputElement>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: "welcome",
      sender: "assistant",
      content:
        "Ask me about campus services or the eligibility rules and documents for financial schemes. I’ll explain what the approved policies say and point you to the next step.",
    },
  ]);

  useEffect(() => () => {
    const controller = pendingRequest.current;
    pendingRequest.current = null;
    controller?.abort();
  }, []);

  const sendQuestion = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (trimmed.length < 3 || pendingRequest.current) return;
    const controller = new AbortController();
    pendingRequest.current = controller;

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      sender: "user",
      content: trimmed,
    };
    setTurns((prev) => [...prev, userTurn]);
    setQuestion("");
    setCancelled(false);
    setLoading(true);

    try {
      const res = await apiFetch<AssistantResponse>("/assistant/query", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({ question: trimmed, session_id: sessionId }),
      });
      if (controller.signal.aborted) return;
      if (res.session_id) setSessionId(res.session_id);
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "assistant",
          content: res.answer,
          citations: res.citations,
          abstained: res.abstained,
          provider: res.provider,
        },
      ]);
    } catch (err) {
      if (controller.signal.aborted) return;
      setTurns((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: "assistant",
          abstained: true,
          content:
            err instanceof Error
              ? `${err.message} You can browse support or contact Student Welfare.`
              : "Assistant unavailable right now. Please contact Student Welfare.",
        },
      ]);
    } finally {
      if (pendingRequest.current === controller) {
        pendingRequest.current = null;
        setLoading(false);
      }
    }
  };

  const cancelQuestion = () => {
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    setLoading(false);
    setCancelled(true);
    questionInput.current?.focus();
  };

  return (
    <div
      className={`flex flex-col bg-white ${
        isDrawer
          ? "h-full w-full max-w-md border-l border-slate-200 shadow-2xl"
          : "rounded-2xl border border-slate-200 shadow-soft h-[620px]"
      }`}
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 bg-gradient-to-r from-blue-50/70 to-white">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">CampusCare Policy Assistant</h3>
            <p className="text-[11px] text-slate-500">Grounded in approved policies · Optional AI helper</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
        {turns.map((turn) => (
          <div
            key={turn.id}
            className={`flex flex-col ${turn.sender === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line break-words ${
                turn.sender === "user"
                  ? "bg-blue-600 text-white"
                  : turn.abstained
                  ? "bg-amber-50 border border-amber-200 text-amber-950"
                  : "bg-white border border-slate-200 text-slate-800 shadow-xs"
              }`}
            >
              {turn.sender === "assistant" && (
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1">
                  <Bot className="h-3.5 w-3.5 text-blue-600" />
                  <span>Policy Assistant</span>
                </div>
              )}
              {turn.content}

              {turn.citations && turn.citations.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <BookOpen className="h-3 w-3" /> Verified Approved Sources
                  </p>
                  {turn.citations.map((c) => (
                    <div
                      key={c.chunk_id}
                      className="rounded-lg bg-slate-50 border border-slate-200/70 p-2 text-xs"
                    >
                      <p className="font-semibold text-slate-800">
                        {c.title} ({c.version_label})
                      </p>
                      <p className="text-slate-600 mt-0.5 line-clamp-2">{c.excerpt}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500 px-2">
            <span className="h-2 w-2 rounded-full bg-blue-600 animate-bounce" />
            <span role="status">Searching approved policy documents…</span>
            <button
              type="button"
              onClick={cancelQuestion}
              className="ml-1 rounded px-2 py-1 font-semibold text-blue-700 hover:bg-blue-50"
            >
              Cancel request
            </button>
          </div>
        )}
        {cancelled && <p role="status" className="px-2 text-xs text-slate-500">Request cancelled.</p>}
      </div>

      <div className="border-t border-slate-200 p-3 bg-white space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendQuestion(prompt)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition text-left"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(question);
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={questionInput}
            id="assistant-question"
            name="assistant-question"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a policy or portal question..."
            aria-label="Ask a policy question"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          <button
            type="submit"
            disabled={loading || question.trim().length < 3}
            aria-label="Send question"
            className="rounded-xl bg-blue-600 p-2.5 text-white hover:bg-blue-700 disabled:opacity-40 transition"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <HelpCircle className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          Human support · Student Welfare Desk · {WELFARE_DESK_EMAIL}
        </p>
      </div>
    </div>
  );
}
