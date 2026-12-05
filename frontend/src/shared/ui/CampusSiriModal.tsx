import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  RotateCcw,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { MarkdownText } from "@/shared/ui/MarkdownText";
import { InteractiveChartCard } from "@/shared/ui/InteractiveChartCard";
import { QRCodeView } from "@/shared/ui/qrcode";
import { useSession } from "@/stores/session";

interface SiriMsg {
  role: "user" | "assistant";
  content: string;
  thinkingText?: string;
  tools?: string[];
  chart?: any;
}

export function CampusSiriModal({
  open,
  onClose,
  triggerRef,
}: {
  open: boolean;
  onClose: () => void;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
}) {
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const { user, lang } = useSession();

  const [prompt, setPrompt] = useState("");
  const [thread, setThread] = useState<SiriMsg[]>([]);
  const [prevExtracted, setPrevExtracted] = useState<Record<string, any>>({});
  const [result, setResult] = useState<any>(null);
  const [actionReceipt, setActionReceipt] = useState<any>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [openThinkIdx, setOpenThinkIdx] = useState<number | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; originX: number }>({
    top: 76,
    left: 20,
    width: 420,
    originX: 320,
  });

  const bubbleRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const thinkingScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const updateAnchorPosition = useCallback(() => {
    const vw = window.innerWidth;
    const width = Math.min(420, vw - 24);
    const btn = triggerRef?.current;
    if (!btn) {
      setCoords({ top: 76, left: Math.max(12, vw - width - 20), width, originX: width - 48 });
      return;
    }
    const r = btn.getBoundingClientRect();
    const top = Math.round(r.bottom + 10);
    const btnCenterX = r.left + r.width / 2;
    // Center near the button while clamping safely inside viewport edges
    const idealLeft = btnCenterX - width * 0.72;
    const left = Math.round(Math.max(12, Math.min(vw - width - 12, idealLeft)));
    const originX = Math.round(Math.max(24, Math.min(width - 24, btnCenterX - left)));
    setCoords({ top, left, width, originX });
  }, [triggerRef]);

  useLayoutEffect(() => {
    if (!open) return;
    updateAnchorPosition();
    window.addEventListener("resize", updateAnchorPosition);
    window.addEventListener("scroll", updateAnchorPosition, true);
    return () => {
      window.removeEventListener("resize", updateAnchorPosition);
      window.removeEventListener("scroll", updateAnchorPosition, true);
    };
  }, [open, updateAnchorPosition]);

  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 210);
  }, [isClosing, onClose]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (bubbleRef.current && !bubbleRef.current.contains(target)) {
        if (triggerRef?.current && triggerRef.current.contains(target)) return;
        handleClose();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, handleClose, triggerRef]);

  useEffect(() => {
    if (open && !isClosing) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 140);
      return () => window.clearTimeout(t);
    }
  }, [open, isClosing]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    if (thinkingScrollRef.current) thinkingScrollRef.current.scrollTop = thinkingScrollRef.current.scrollHeight;
  }, [thread, open, isStreaming, openThinkIdx]);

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
              if (last && last.role === "assistant") {
                next[idx] = { ...last, thinkingText: (last.thinkingText || "") + ev.delta };
              }
              return next;
            });
          } else if (ev.type === "reply_delta") {
            setOpenThinkIdx((cur) => (cur === assistantIndex ? null : cur));
            setThread((cur) => {
              const next = [...cur];
              const idx = next.length - 1;
              const last = next[idx];
              if (last && last.role === "assistant") {
                next[idx] = { ...last, content: (last.content || "") + ev.delta };
              }
              return next;
            });
          } else if (ev.type === "done" && ev.result) {
            setOpenThinkIdx((cur) => (cur === assistantIndex ? null : cur));
            setResult(ev.result);
            setPrevExtracted(ev.result.extracted || {});
            setThread((cur) => {
              const next = [...cur];
              const idx = next.length - 1;
              const last = next[idx];
              if (last && last.role === "assistant") {
                next[idx] = {
                  ...last,
                  content: ev.result.reply || last.content,
                  tools: ev.result.tools_used,
                  chart: ev.result.chart,
                };
              }
              return next;
            });
          }
        }
      );
    } catch (err: any) {
      toast.error(err?.detail?.message || "UBMA AI request failed");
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

  if (!open && !isClosing) return null;

const pageHints: Record<string, string[]> = {
    "/studio": ["Find 3 free rooms for 40 students tomorrow morning", "Which room is best fit for Informatique L3?"],
    "/energy": ["How much energy can we save today in idle gaps?", "Power off top idle rooms"],
    "/faults": ["List all urgent open repair tickets", "Report broken projector in ELN-43"],
    "/keys-gear": ["Who currently has overdue keys or mics?", "Check out room key for J24"],
    "/exams": ["Show Informatique L3 exam schedule", "Find an exam hall for 110 students Sunday 08:30"],
    "/facility/restaurant": ["What equipment is marked faulty in the restaurant?"],
    "/vault": ["Show live campus telemetry overview", "Set LAB-08 status back to disponible"],
  };
  const hints = pageHints[pathname] || [
    "Find a free room tomorrow for 40 students with projector",
    "What actions can you execute for my role?",
  ];

  return createPortal(
    <div
      ref={bubbleRef}
      style={{
        top: coords.top,
        left: coords.left,
        width: coords.width,
        transformOrigin: `${coords.originX}px -8px`,
      }}
      className={`fixed z-50 flex flex-col overflow-hidden rounded-3xl border border-white/30 bg-white/[0.16] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.42),0_24px_64px_rgba(0,0,0,0.45)] backdrop-blur-2xl backdrop-saturate-150 ${
        isStreaming ? "siri-solving-ring" : "siri-ring"
      } ${isClosing ? "animate-siri-bubble-out pointer-events-none" : "animate-siri-bubble-in"}`}
    >
      {/* Frosted Liquid Glass Header */}
      <div className="flex items-center justify-between border-b border-white/15 bg-white/[0.08] px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-6 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-teal-200">
            <Sparkles className="size-3.5" />
          </div>

          <div className="min-w-0">
            <span className="block text-xs font-bold tracking-tight text-white">UBMA AI</span>
            <p className="font-mono text-[9px] text-white/65 truncate">
              Qwen 2.5 (fine-tuned by @riad.r2)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {thread.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setThread([]);
                setPrevExtracted({});
                setResult(null);
                setActionReceipt(null);
              }}
              className="rounded-lg p-1.5 text-white/70 hover:bg-white/15 hover:text-white transition-colors"
              title="Clear conversation"
            >
              <RotateCcw className="size-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-white/70 hover:bg-white/15 hover:text-white transition-colors"
            title="Close (Esc)"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Conversation Stream */}
      <div
        ref={scrollRef}
        className="max-h-[48dvh] min-h-[110px] overflow-y-auto p-4 space-y-3 text-xs scroll-smooth"
      >
        {thread.length === 0 && (
          <div className="space-y-2 py-0.5">
            <p className="text-[11px] text-white/75 font-medium">Ask me about this workspace:</p>
            <div className="space-y-1.5">
              {hints.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => void askStream(h)}
                  className="flex w-full items-center justify-between rounded-xl border border-white/20 bg-white/[0.10] p-2.5 text-start text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] hover:bg-white/[0.20] transition-all"
                >
                  <span className="leading-snug">{h}</span>
                  <ArrowRight className="size-3 text-teal-200 shrink-0 ms-2" />
                </button>
              ))}
            </div>
          </div>
        )}

        {thread.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-te-xs border border-white/25 bg-white/20 px-3.5 py-2 text-white shadow-xs font-medium">
                {m.content}
              </div>
            </div>
          ) : (
            <div key={i} className="flex items-start gap-2.5">
              <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-teal-100">
                <Bot className="size-3.5" />
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                {(m.thinkingText || (isStreaming && i === thread.length - 1)) && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setOpenThinkIdx(openThinkIdx === i ? null : i)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 px-2.5 py-0.5 font-mono text-[10px] text-teal-100 hover:bg-black/40 transition-colors"
                    >
                      <Sparkles
                        className={`size-2.5 text-teal-200 ${
                          isStreaming && i === thread.length - 1 ? "animate-spin" : ""
                        }`}
                      />
                      <span>
                        {isStreaming && i === thread.length - 1 && !m.content ? "Thinking..." : "Thinking"}
                      </span>
                      <ChevronDown
                        className={`size-3 transition-transform ${openThinkIdx === i ? "rotate-180" : ""}`}
                      />
                    </button>

                    {openThinkIdx === i && (
                      <div
                        ref={i === thread.length - 1 ? thinkingScrollRef : undefined}
                        className="mt-1.5 rounded-xl border border-white/15 bg-black/30 p-3 font-mono text-[10px] text-teal-50/90 max-h-36 overflow-y-auto whitespace-pre-wrap leading-relaxed scroll-smooth"
                      >
                        {m.thinkingText || "Analyzing live campus data..."}
                      </div>
                    )}
                  </div>
                )}

                {m.content && (
                  <div className="rounded-2xl border border-white/20 bg-black/20 p-3 text-white leading-relaxed">
                    <MarkdownText content={m.content} className="text-xs" />
                    {m.chart && <InteractiveChartCard chart={m.chart} lang={lang} />}
                  </div>
                )}
              </div>
            </div>
          )
        )}

        {result?.tools_used?.length > 0 && !isStreaming && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <Terminal className="size-3 text-white/60" />
            {result.tools_used.map((tname: string) => (
              <span
                key={tname}
                className="rounded-md border border-white/20 bg-white/15 px-2 py-0.5 font-mono text-[10px] text-teal-100"
              >
                {tname}
              </span>
            ))}
          </div>
        )}

        {!isStreaming && result?.action?.requires_approval && !actionReceipt && (
          <div className="rounded-2xl border border-amber-300/45 bg-amber-400/20 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase text-amber-100">
                Approval Required · {result.action.name}
              </span>
              <span className="rounded bg-black/30 px-2 py-0.5 font-mono text-[9px] text-white">
                Role: {user?.role}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px] text-white">
              {Object.entries(result.action.payload || {}).map(([k, v]) => (
                <div key={k} className="rounded-lg bg-black/25 p-2">
                  <span className="block text-[9px] uppercase text-white/60">{k}</span>
                  <span className="truncate block font-semibold">{String(v)}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={execMut.isPending}
              onClick={() => execMut.mutate(result.action)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-400 py-2 font-bold text-[#0B141A] hover:bg-emerald-300 transition-colors text-xs"
            >
              <Check className="size-3.5" />
              <span>{execMut.isPending ? "Executing..." : "Approve & Execute Action"}</span>
            </button>
          </div>
        )}

        {actionReceipt && (
          <div className="rounded-2xl border border-emerald-300/45 bg-emerald-500/20 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-emerald-100 font-semibold">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{actionReceipt.message}</span>
            </div>
            {actionReceipt.qr_token && (
              <div className="inline-block rounded-xl bg-white p-1">
                <QRCodeView value={`${window.location.origin}/verify/${actionReceipt.qr_token}`} size={70} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Liquid Glass Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askStream(prompt);
        }}
        className="border-t border-white/15 bg-black/20 p-3 flex items-center gap-2"
      >
        <input
          ref={inputRef}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask UBMA AI anything..."
          className="flex-1 bg-transparent px-2.5 py-1 text-xs text-white placeholder:text-white/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isStreaming || !prompt.trim()}
          className="inline-flex size-7 items-center justify-center rounded-xl bg-white text-[#0B141A] hover:bg-slate-200 disabled:opacity-40 transition-colors shadow-xs"
        >
          <ArrowRight className="size-3.5" />
        </button>
      </form>
    </div>,
    document.body
  );
}
