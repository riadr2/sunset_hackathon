import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bot, Check, CheckCircle2, ChevronDown, Sparkles, Terminal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { MarkdownText } from "@/shared/ui/MarkdownText";
import { QRCodeView } from "@/shared/ui/qrcode";
import { useSession } from "@/stores/session";

interface CopilotMsg {
  role: "user" | "assistant";
  content: string;
  thinkingText?: string;
  tools?: string[];
}

export function CopilotDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const { user, lang } = useSession();

  const [prompt, setPrompt] = useState("");
  const [thread, setThread] = useState<CopilotMsg[]>([]);
  const [prevExtracted, setPrevExtracted] = useState<Record<string, any>>({});
  const [result, setResult] = useState<any>(null);
  const [actionReceipt, setActionReceipt] = useState<any>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [openThinkIdx, setOpenThinkIdx] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const thinkingScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    if (thinkingScrollRef.current) thinkingScrollRef.current.scrollTop = thinkingScrollRef.current.scrollHeight;
  }, [thread, open, isStreaming, openThinkIdx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const askStream = async (q: string) => {
    const clean = q.trim();
    if (!clean || isStreaming) return;

    const apiHist = thread.slice(-6).map((m) => ({ role: m.role, content: m.content }));
    const assistantIndex = thread.length + 1;

    setThread((cur) => [
      ...cur,
      { role: "user", content: clean },
      { role: "assistant", content: "", thinkingText: "" },
    ]);
    setOpenThinkIdx(assistantIndex);
    setPrompt("");
    setActionReceipt(null);
    setResult(null);
    setIsStreaming(true);

    try {
      await api.askCampusStream(
        { prompt: clean, lang, history: apiHist, prev_extracted: prevExtracted, page_context: pathname },
        (ev) => {
          if (ev.type === "thinking_delta") {
            setThread((cur) => {
              const next = [...cur];
              const idx = next.length - 1;
              const last = next[idx];
              if (last && last.role === "assistant") next[idx] = { ...last, thinkingText: (last.thinkingText || "") + ev.delta };
              return next;
            });
          } else if (ev.type === "reply_delta") {
            setOpenThinkIdx((openIdx) => (openIdx === assistantIndex ? null : openIdx));
            setThread((cur) => {
              const next = [...cur];
              const idx = next.length - 1;
              const last = next[idx];
              if (last && last.role === "assistant") next[idx] = { ...last, content: (last.content || "") + ev.delta };
              return next;
            });
          } else if (ev.type === "done" && ev.result) {
            setOpenThinkIdx((openIdx) => (openIdx === assistantIndex ? null : openIdx));
            setResult(ev.result);
            setPrevExtracted(ev.result.extracted || {});
            setThread((cur) => {
              const next = [...cur];
              const last = next[assistantIndex];
              if (last) {
                next[assistantIndex] = {
                  ...last,
                  content: ev.result.reply || last.content,
                  tools: ev.result.tools_used,
                };
              }
              return next;
            });
          }
        }
      );
    } catch (err: any) {
      toast.error(err?.detail?.message || "AI request failed");
    } finally {
      setIsStreaming(false);
    }
  };

  const execMut = useMutation({
    mutationFn: (actionObj: any) => api.executeAiAction(actionObj),
    onSuccess: (res) => {
      setActionReceipt(res);
      toast.success(res.message);
      void qc.invalidateQueries();
    },
    onError: (err: any) => toast.error(err?.detail?.message || err?.detail || "Action denied"),
  });

  if (!open) return null;

  const pageHints: Record<string, string[]> = {
    "/energy": ["How much energy can we save today?", "Power off the top 2 idle rooms"],
    "/faults": ["List all urgent open faults", "Report broken projector in ELN-43"],
    "/keys-gear": ["Who has overdue keys or projectors?", "Check out room key for J24"],
    "/exams": ["Show Informatique L3 exam schedule", "Find an exam hall for 110 students Sunday at 08:30"],
    "/facility/restaurant": ["What equipment is faulty in the restaurant?"],
    "/vault": ["Show live campus overview", "Put LAB-08 back to disponible"],
  };
  const hints = pageHints[pathname] || [
    "Find a free room tomorrow at 10am for 40 students",
    "What actions can you execute?",
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        className="animate-auth-enter flex h-full w-full max-w-md flex-col border-s border-white/25 bg-[#0C1520]/85 text-white shadow-2xl backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/15 p-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-xl bg-teal-400/20 text-teal-200">
              <Sparkles className={`size-4 ${isStreaming ? "animate-pulse" : ""}`} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">Campus AI Copilot</h3>
              <p className="font-mono text-[10px] text-white/60">
                {user?.role} · {pathname} {result?.engine ? `· ${result.engine}` : ""}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 text-xs scroll-smooth">
          {thread.length === 0 && (
            <div className="space-y-2 pt-4">
              <p className="text-white/65">Suggested for this page:</p>
              {hints.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => void askStream(h)}
                  className="block w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-start text-white/90 hover:bg-white/15"
                >
                  {h}
                </button>
              ))}
            </div>
          )}

          {thread.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl bg-white/15 px-3 py-2 text-white">{m.content}</div>
              </div>
            ) : (
              <div key={i} className="flex items-start gap-2">
                <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-teal-200">
                  <Bot className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  {(m.thinkingText || m.tools?.length || (isStreaming && i === thread.length - 1)) && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setOpenThinkIdx(openThinkIdx === i ? null : i)}
                        className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/25 px-2 py-0.5 font-mono text-[10px] text-teal-200"
                      >
                        <Sparkles className={`size-2.5 ${isStreaming && i === thread.length - 1 ? "animate-spin" : ""}`} />
                        <span>{isStreaming && i === thread.length - 1 && !m.content ? "Thinking..." : "Thinking"}</span>
                        <ChevronDown className={`size-3 transition-transform ${openThinkIdx === i ? "rotate-180" : ""}`} />
                      </button>

                      {openThinkIdx === i && (
                        <div
                          ref={i === thread.length - 1 ? thinkingScrollRef : undefined}
                          className="mt-1 rounded-xl border border-white/15 bg-black/35 p-2.5 font-mono text-[10px] text-teal-100/85 max-h-36 overflow-y-auto whitespace-pre-wrap leading-relaxed scroll-smooth"
                        >
                          {m.thinkingText || "Streaming reasoning..."}
                        </div>
                      )}
                    </div>
                  )}

                  {m.content && (
                    <div className="rounded-2xl border border-white/10 bg-black/25 px-3 py-2 text-white/95">
                      <MarkdownText content={m.content} className="text-xs" />
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          {result?.tools_used?.length > 0 && !isStreaming && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <Terminal className="size-3 text-white/50" />
              {result.tools_used.map((tname: string) => (
                <span key={tname} className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-teal-200">
                  {tname}
                </span>
              ))}
            </div>
          )}

          {!isStreaming && result?.action?.requires_approval && !actionReceipt && (
            <div className="rounded-xl border border-amber-300/45 bg-amber-400/15 p-3.5 space-y-2.5">
              <p className="font-mono text-[10px] font-bold uppercase text-amber-200">
                Action Approval Required · {result.action.name}
              </p>
              <div className="space-y-1 font-mono text-[11px] text-white/85">
                {Object.entries(result.action.payload || {}).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-white/55">{k}:</span>
                    <span className="truncate">{String(v)}</span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={execMut.isPending}
                onClick={() => execMut.mutate(result.action)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-400 py-2 font-bold text-[#0B141A] hover:bg-emerald-300"
              >
                <Check className="size-3.5" />
                <span>{execMut.isPending ? "Executing..." : "Approve & Execute"}</span>
              </button>
            </div>
          )}

          {actionReceipt && (
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/20 p-3 space-y-2">
              <div className="flex items-center gap-2 text-emerald-200 font-semibold">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>{actionReceipt.message}</span>
              </div>
              {actionReceipt.qr_token && (
                <div className="inline-block rounded-lg bg-white p-1">
                  <QRCodeView value={`${window.location.origin}/verify/${actionReceipt.qr_token}`} size={72} />
                </div>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askStream(prompt);
          }}
          className="border-t border-white/15 p-3 flex items-center gap-2"
        >
          <input
           
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask or command anything on this page..."
            className="flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/40 outline-none"
          />
          <button
            type="submit"
            disabled={isStreaming || !prompt.trim()}
            className="rounded-xl bg-white p-2 text-[#0B141A] disabled:opacity-40"
          >
            <ArrowRight className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
