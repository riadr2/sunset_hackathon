import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bot, Check, CheckCircle2, Sparkles, Terminal, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { QRCodeView } from "@/shared/ui/qrcode";
import { useSession } from "@/stores/session";

export function CopilotDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const { user, lang } = useSession();

  const [prompt, setPrompt] = useState("");
  const [thread, setThread] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [prevExtracted, setPrevExtracted] = useState<Record<string, any>>({});
  const [result, setResult] = useState<any>(null);
  const [actionReceipt, setActionReceipt] = useState<any>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const askMut = useMutation({
    mutationFn: (q: string) => api.askCampus(q, lang, thread.slice(-6), prevExtracted, pathname),
    onSuccess: (res, q) => {
      setResult(res);
      setActionReceipt(null);
      setPrevExtracted(res.extracted || {});
      setThread((prev) => [...prev.slice(-6), { role: "user", content: q }, { role: "assistant", content: res.reply }]);
      setPrompt("");
    },
    onError: (err: any) => toast.error(err?.detail?.message || "AI request failed"),
  });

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
              <Sparkles className="size-4" />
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

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {thread.length === 0 && (
            <div className="space-y-2 pt-4">
              <p className="text-white/65">Suggested for this page:</p>
              {hints.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => askMut.mutate(h)}
                  className="block w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-start text-white/90 hover:bg-white/15"
                >
                  {h}
                </button>
              ))}
            </div>
          )}

          {thread.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex items-start gap-2"}>
              {m.role === "assistant" && (
                <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-teal-200">
                  <Bot className="size-3.5" />
                </div>
              )}
              <div
                className={
                  m.role === "user"
                    ? "max-w-[85%] rounded-2xl bg-white/15 px-3 py-2 text-white"
                    : "rounded-2xl border border-white/10 bg-black/25 px-3 py-2 text-white/95 whitespace-pre-line leading-relaxed"
                }
              >
                {m.content}
              </div>
            </div>
          ))}

          {askMut.isPending && (
            <div className="flex items-center gap-2 text-teal-200 py-2">
              <span className="size-2 rounded-full bg-teal-300 animate-ping" />
              <span>Running live campus tools...</span>
            </div>
          )}

          {result?.tools_used?.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <Terminal className="size-3 text-white/50" />
              {result.tools_used.map((tname: string) => (
                <span key={tname} className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-teal-200">
                  {tname}
                </span>
              ))}
            </div>
          )}

          {result?.action?.requires_approval && !actionReceipt && (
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
            if (!prompt.trim() || askMut.isPending) return;
            askMut.mutate(prompt.trim());
          }}
          className="border-t border-white/15 p-3 flex items-center gap-2"
        >
          <input
            autoFocus
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask or command anything on this page..."
            className="flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/40 outline-none"
          />
          <button
            type="submit"
            disabled={askMut.isPending || !prompt.trim()}
            className="rounded-xl bg-white p-2 text-[#0B141A] disabled:opacity-40"
          >
            <ArrowRight className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
