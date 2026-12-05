import { useMutation } from "@tanstack/react-query";
import {
  ArrowRight,
  Bot,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  DoorOpen,
  GraduationCap,
  HelpCircle,
  KeyRound,
  RotateCcw,
  Sparkles,
  Star,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { BookingDialog } from "@/features/reservations/components/BookingDialog";
import { TicketDialog } from "@/features/tickets/components/TicketDialog";
import { api } from "@/shared/lib/api-client";
import { fmtTime } from "@/shared/lib/format";
import { buildingLabel, floorLabel, spaceTypeLabel } from "@/shared/lib/labels";
import { MarkdownText } from "@/shared/ui/MarkdownText";
import { InteractiveChartCard } from "@/shared/ui/InteractiveChartCard";
import { QRCodeView } from "@/shared/ui/qrcode";
import type { RankedRoom } from "@/shared/types/api";
import { useSession } from "@/stores/session";

interface ThreadMsg {
  role: "user" | "assistant";
  content: string;
  thinkingText?: string;
  tools?: string[];
  engine?: string;
  chart?: any;
}

const COPY = {
  fr: {
    morning: "Bonjour",
    afternoon: "Bon après-midi",
    evening: "Bonsoir",
    title: "Assistant Espaces Sidi Amar",
    sub: "Recherchez une salle, consultez le patrimoine ou demandez à l'assistant de réserver ou signaler une panne.",
    placeholder: "Posez une question ou donnez un ordre — ex : Réserver ELN-43 demain à 10h...",
    thoughtLabel: "Raisonnement",
    thinkingLive: "Réflexion...",
    newTopic: "Nouvelle discussion",
    seats: "places",
    free: "Disponible",
    busy: "Occupée",
    maint: "Maintenance",
    until: "jusqu'à",
    book: "Réserver",
    report: "Signaler panne",
    door: "Écran porte",
    openStudio: "Ouvrir le Studio",
    actionCardTitle: "Proposition d'action — Validation requise",
    actionCardSub: "L'assistant a préparé l'opération suivante. Vérifiez avant exécution :",
    approveBtn: "Approuver & Exécuter",
    executing: "Exécution en cours...",
    dismissBtn: "Ignorer",
    whatCanAiDo: "Que peut faire l'assistant ?",
    cards: [
      { title: "Réserver une salle", example: "BOOK FOR ME : ELN-43", prompt: "Réserve ELN-43 demain à 10h", icon: CalendarPlus },
      { title: "Déclarer une panne", example: "Signaler projecteur HS en AG-B-13", prompt: "Signaler un vidéoprojecteur en panne en AG-B-13", icon: Wrench },
      { title: "Facultés & Campus", example: "Quelles facultés à Sidi Amar ?", prompt: "Quelles facultés composent le pôle Sidi Amar ?", icon: GraduationCap },
      { title: "Clés & Matériel", example: "Emprunter la clé de J24", prompt: "Sortir la clé de la salle J24", icon: KeyRound },
    ],
  },
  en: {
    morning: "Good morning",
    afternoon: "Good afternoon",
    evening: "Good evening",
    title: "Ask Sidi Amar Spaces",
    sub: "Search classrooms, check campus facilities, or instruct the assistant to book and report on your behalf.",
    placeholder: "Ask or instruct — e.g. BOOK FOR ME : ELN-43, or What actions can you execute?",
    thoughtLabel: "Thinking",
    thinkingLive: "Thinking...",
    newTopic: "Clear thread",
    seats: "seats",
    free: "Available",
    busy: "In use",
    maint: "Maintenance",
    until: "until",
    book: "Book",
    report: "Report issue",
    door: "Door display",
    openStudio: "Open in Booking Studio",
    actionCardTitle: "Action Proposal — Approval Required",
    actionCardSub: "The assistant prepared the following operation. Review parameters before execution:",
    approveBtn: "Approve & Execute Action",
    executing: "Executing on campus database...",
    dismissBtn: "Dismiss",
    whatCanAiDo: "What actions can the AI execute?",
    cards: [
      { title: "Instruct to book a room", example: "BOOK FOR ME : ELN-43", prompt: "BOOK FOR ME : ELN-43", icon: CalendarPlus },
      { title: "Instruct to file a report", example: "Report broken projector in AG-B-13", prompt: "Report a broken projector in AG-B-13", icon: Wrench },
      { title: "Check campus history & faculties", example: "What faculties are at Sidi Amar campus?", prompt: "What faculties are located at Sidi Amar campus and when was the university founded?", icon: GraduationCap },
      { title: "Check room keys / custody", example: "Check out physical key for J24", prompt: "Check out physical key for J24", icon: KeyRound },
    ],
  },
  ar: {
    morning: "صباح الخير",
    afternoon: "مساء الخير",
    evening: "مساء الخير",
    title: "اسأل فضاءات سيدي عمار",
    sub: "ابحث عن القاعات، استفسر عن الحرم، أو وجّه المساعد للحجز والتبليغ نيابة عنك بعد موافقتك.",
    placeholder: "اسأل أو وجّه أمراً — مثال: احجز لي القاعة ELN-43، أو ما هي العمليات التي تنفذها؟",
    thoughtLabel: "التفكير",
    thinkingLive: "يفكر...",
    newTopic: "محادثة جديدة",
    seats: "مقعد",
    free: "متاحة",
    busy: "قيد الاستخدام",
    maint: "صيانة",
    until: "حتى",
    book: "حجز",
    report: "تبليغ عن عطل",
    door: "شاشة الباب",
    openStudio: "فتح في استوديو الحجز",
    actionCardTitle: "إجراء مقترح — يتطلب موافقتك",
    actionCardSub: "أعدّ المساعد الإجراء التالي. راجع المعطيات قبل اعتماده:",
    approveBtn: "موافقة وتنفيذ الإجراء",
    executing: "جاري التنفيذ في قاعدة البيانات...",
    dismissBtn: "تراجع",
    whatCanAiDo: "ما هي العمليات التي ينفذها المساعد؟",
    cards: [
      { title: "إجراء حجز مباشر لقاعة", example: "احجز لي القاعة ELN-43", prompt: "احجز لي القاعة ELN-43", icon: CalendarPlus },
      { title: "الإبلاغ المباشر عن عطل", example: "بلّغ عن عطل جهاز العرض في AG-B-13", prompt: "بلّغ عن عطل جهاز العرض في قاعة AG-B-13", icon: Wrench },
      { title: "كليات وتاريخ الجامعة", example: "ما هي كليات سيدي عمار وتاريخ تأسيسها؟", prompt: "ما هي كليات القطب الجامعي سيدي عمار وتاريخ تأسيس الجامعة؟", icon: GraduationCap },
      { title: "عهدة المفاتيح والعتاد", example: "طلب عهدة مفتاح القاعة J24", prompt: "طلب عهدة مفتاح القاعة J24", icon: KeyRound },
    ],
  },
};

export default function AskCampusPage() {
  const navigate = useNavigate();
  const { user, lang } = useSession();
  const t = COPY[lang];

  const [prompt, setPrompt] = useState("");
  const [thread, setThread] = useState<ThreadMsg[]>([]);
  const [prevExtracted, setPrevExtracted] = useState<Record<string, any>>({});
  const [aiResult, setAiResult] = useState<any>(null);
  const [actionResult, setActionResult] = useState<any>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [openThinkMsg, setOpenThinkMsg] = useState<number | null>(null);

  const [bookingCtx, setBookingCtx] = useState<{ room: RankedRoom; date?: string; time?: string; duration?: number } | null>(null);
  const [ticketRoom, setTicketRoom] = useState<{ code: string; name: string } | null>(null);

  const threadScrollRef = useRef<HTMLDivElement>(null);
  const thinkingScrollRef = useRef<HTMLDivElement>(null);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t.morning : hour < 18 ? t.afternoon : t.evening;

  useEffect(() => {
    if (threadScrollRef.current) threadScrollRef.current.scrollTop = threadScrollRef.current.scrollHeight;
    if (thinkingScrollRef.current) thinkingScrollRef.current.scrollTop = thinkingScrollRef.current.scrollHeight;
  }, [thread, isStreaming, openThinkMsg]);

  const submitPrompt = async (text: string) => {
    const clean = text.trim();
    if (!clean || isStreaming) return;

    const apiHist = thread.slice(-6).map((m) => ({ role: m.role, content: m.content }));
    const assistantIndex = thread.length + 1;

    setThread((cur) => [
      ...cur,
      { role: "user", content: clean },
      { role: "assistant", content: "", thinkingText: "" },
    ]);
    setOpenThinkMsg(assistantIndex);
    setPrompt("");
    setActionResult(null);
    setAiResult(null);
    setIsStreaming(true);

    try {
      await api.askCampusStream(
        { prompt: clean, lang, history: apiHist, prev_extracted: prevExtracted, page_context: "/" },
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
            setOpenThinkMsg((openIdx) => (openIdx === assistantIndex ? null : openIdx));
            setThread((cur) => {
              const next = [...cur];
              const idx = next.length - 1;
              const last = next[idx];
              if (last && last.role === "assistant") next[idx] = { ...last, content: (last.content || "") + ev.delta };
              return next;
            });
          } else if (ev.type === "done" && ev.result) {
            setOpenThinkMsg((openIdx) => (openIdx === assistantIndex ? null : openIdx));
            setAiResult(ev.result);
            setPrevExtracted(ev.result.extracted || {});
            setThread((cur) => {
              const next = [...cur];
              const last = next[assistantIndex];
              if (last) {
                next[assistantIndex] = {
                  ...last,
                  content: ev.result.reply || last.content,
                  tools: ev.result.tools_used,
                  engine: ev.result.engine,
                  chart: ev.result.chart,
                };
              }
              return next;
            });
          }
        }
      );
    } catch (err: any) {
      toast.error(typeof err?.detail === "string" ? err.detail : err?.detail?.message || "Stream error");
    } finally {
      setIsStreaming(false);
    }
  };

  const execMut = useMutation({
    mutationFn: (actionObj: any) => api.executeAiAction(actionObj),
    onSuccess: (res) => {
      setActionResult(res);
      toast.success(res.message);
    },
    onError: (err: any) =>
      toast.error(typeof err?.detail === "string" ? err.detail : err?.detail?.message || "Action execution failed"),
  });

  const resetConversation = () => {
    setPrompt("");
    setThread([]);
    setPrevExtracted({});
    setAiResult(null);
    setActionResult(null);
    setOpenThinkMsg(null);
  };

  const hasConversation = thread.length > 0;
  const isActionProposal = !!aiResult?.action?.requires_approval;

  return (
    <div
      className={`mx-auto flex w-full max-w-3xl flex-col transition-all duration-300 ${
        hasConversation ? "pt-2 pb-10" : "min-h-[calc(100dvh-10rem)] justify-center"
      }`}
    >
      <section className="space-y-5">
        <div className="text-center space-y-2">
          <p className="text-xs font-medium text-white/65">
            {greeting}, {user?.name}
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">{t.title}</h1>
          
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitPrompt(prompt);
          }}
          className="siri-ring relative rounded-2xl bg-white/[0.15] p-1.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_24px_60px_rgba(0,0,0,0.3)] backdrop-blur-2xl"
        >
          <div className="flex items-center gap-3 rounded-xl bg-black/25 px-4 py-3">
            <Sparkles className={`size-5 shrink-0 text-teal-200 ${isStreaming ? "animate-pulse" : ""}`} />
            <input
             
              maxLength={400}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={t.placeholder}
              className="flex-1 bg-transparent text-sm sm:text-base text-white placeholder:text-white/45 focus:outline-none"
            />
            {prompt && (
              <button type="button" onClick={() => setPrompt("")} className="rounded-lg p-1 text-white/55 hover:bg-white/10 hover:text-white">
                <X className="size-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={isStreaming || !prompt.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B141A] transition-colors hover:bg-slate-200 disabled:opacity-40"
            >
              <span>Enter</span>
              <ArrowRight className="size-3.5" />
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => void submitPrompt("What actions can you execute for me?")}
            className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/30 bg-teal-400/10 px-3.5 py-1.5 text-xs font-medium text-teal-200 hover:bg-teal-400/20 transition-colors"
          >
            <HelpCircle className="size-3.5" />
            <span>{t.whatCanAiDo}</span>
          </button>
          <button
            type="button"
            onClick={() => void submitPrompt("Affiche le graphique des statistiques d'occupation par type de salle")}
            className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/30 bg-sky-400/10 px-3.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-400/20 transition-colors"
          >
            <span>📊 Taux d'occupation</span>
          </button>
          <button
            type="button"
            onClick={() => void submitPrompt("Donne-moi le graphique des heures de pointe du campus")}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/10 px-3.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-400/20 transition-colors"
          >
            <span>📈 Heures de pointe</span>
          </button>
          <button
            type="button"
            onClick={() => void submitPrompt("Graphique des coûts de maintenance par équipement")}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/30 bg-rose-400/10 px-3.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-400/20 transition-colors"
          >
            <span>🔧 Coûts maintenance</span>
          </button>
        </div>

        {!hasConversation && (
          <div className="grid gap-3 sm:grid-cols-2 pt-2">
            {t.cards.map((c) => {
              const Icon = c.icon;
              return (
                <button
                  key={c.title}
                  type="button"
                  onClick={() => void submitPrompt(c.prompt)}
                  className="group flex items-start gap-3.5 rounded-2xl border border-white/20 bg-white/[0.11] p-4 text-start shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl transition-all hover:bg-white/[0.18]"
                >
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/85 group-hover:bg-white group-hover:text-[#0B141A] transition-colors">
                    <Icon className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{c.title}</p>
                    <p className="mt-0.5 text-[11px] text-white/65 truncate">{c.example}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {hasConversation && (
        <section className="animate-tab-enter mt-5 space-y-4">
          <div className="rounded-2xl border border-white/25 bg-white/[0.14] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.26)] backdrop-blur-2xl space-y-4">
            <div ref={threadScrollRef} className="space-y-3.5 max-h-[46dvh] overflow-y-auto pe-1.5 scroll-smooth">
              {thread.map((msg, i) =>
                msg.role === "user" ? (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-te-xs border border-white/15 bg-white/15 px-3.5 py-2 text-xs font-medium text-white">
                      {msg.content}
                    </div>
                  </div>
                ) : (
                  <div key={i} className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-white/20 text-teal-200">
                      <Bot className="size-3.5" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      {(msg.thinkingText || msg.tools?.length || (isStreaming && i === thread.length - 1)) && (
                        <div>
                          <button
                            type="button"
                            onClick={() => setOpenThinkMsg(openThinkMsg === i ? null : i)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-2.5 py-0.5 font-mono text-[10px] text-teal-200 hover:bg-black/40"
                          >
                            <Sparkles className={`size-2.5 ${isStreaming && i === thread.length - 1 ? "animate-spin" : ""}`} />
                            <span>{isStreaming && i === thread.length - 1 && !msg.content ? t.thinkingLive : t.thoughtLabel}</span>
                            <ChevronDown className={`size-3 transition-transform ${openThinkMsg === i ? "rotate-180" : ""}`} />
                          </button>

                          {openThinkMsg === i && (
                            <div
                              ref={i === thread.length - 1 ? thinkingScrollRef : undefined}
                              className="mt-1.5 rounded-xl border border-white/15 bg-black/30 p-3 font-mono text-[11px] text-teal-100/85 space-y-1 max-h-40 overflow-y-auto whitespace-pre-wrap leading-relaxed scroll-smooth"
                            >
                              {msg.thinkingText || (isStreaming ? "Streaming reasoning tokens..." : "")}
                              {msg.tools?.length ? (
                                <p className="text-sky-200/80 pt-1 border-t border-white/10">
                                  Tools: {msg.tools.join(" · ")}
                                </p>
                              ) : null}
                            </div>
                          )}
                        </div>
                      )}

                      {msg.content && (
                        <MarkdownText content={msg.content} className="text-sm text-white/95" />
                      )}
                      {msg.chart && <InteractiveChartCard chart={msg.chart} lang={lang} />}
                    </div>
                  </div>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3">
              <span className="font-mono text-[10px] text-white/55">
                {"Qwen 2.5 (fine-tuned by @riad.r2)"} · {aiResult?.intent || (isStreaming ? "streaming" : "ready")}
                {aiResult?.tools_used?.length ? ` · tools: ${aiResult.tools_used.join(", ")}` : ""}
              </span>

              <button
                type="button"
                onClick={resetConversation}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/15 hover:text-white ms-auto"
              >
                <RotateCcw className="size-3" />
                <span>{t.newTopic}</span>
              </button>
            </div>
          </div>

          {aiResult && !isStreaming && isActionProposal && !actionResult && (
            <div className="rounded-2xl border border-amber-300/50 bg-amber-400/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-2xl space-y-3.5">
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-6 items-center justify-center rounded-full bg-amber-400 text-black font-mono text-xs font-bold">!</span>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200">{t.actionCardTitle}</h3>
                    <p className="text-[11px] text-white/70">{t.actionCardSub}</p>
                  </div>
                </div>
                <span className="rounded-md border border-white/20 bg-black/30 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                  {aiResult.action.name}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs text-white">
                {Object.entries(aiResult.action.payload || {}).map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-white/15 bg-black/30 p-2.5">
                    <span className="block text-[10px] uppercase text-white/50">{k}</span>
                    <span className="font-semibold truncate block mt-0.5">{String(v)}</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAiResult({ ...aiResult, action: { requires_approval: false } })}
                  className="rounded-lg border border-white/20 px-3.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10"
                >
                  {t.dismissBtn}
                </button>
                <button
                  type="button"
                  disabled={execMut.isPending}
                  onClick={() => execMut.mutate(aiResult.action)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-bold text-[#0B141A] hover:bg-emerald-300 shadow-sm disabled:opacity-50"
                >
                  <Check className="size-3.5" />
                  <span>{execMut.isPending ? t.executing : t.approveBtn}</span>
                </button>
              </div>
            </div>
          )}

          {actionResult && (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/20 p-5 shadow-lg backdrop-blur-2xl space-y-3">
              <div className="flex items-center gap-2.5 text-emerald-200 font-semibold text-sm">
                <CheckCircle2 className="size-5 shrink-0" />
                <span>{actionResult.message}</span>
              </div>
              {actionResult.qr_token && (
                <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-black/25 p-3 text-xs">
                  <div className="rounded-lg bg-white p-1">
                    <QRCodeView value={`${window.location.origin}/verify/${actionResult.qr_token}`} size={84} />
                  </div>
                  <div>
                    <p className="font-mono text-xs font-bold text-white">{actionResult.qr_token}</p>
                    <p className="text-[11px] text-white/70">Access QR Pass issued · Verified on campus door kiosk</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {aiResult && !isStreaming && aiResult.tickets?.length > 0 && (
            <div className="rounded-2xl border border-white/20 bg-white/[0.12] divide-y divide-white/10 backdrop-blur-2xl overflow-hidden">
              {aiResult.tickets.map((tk: any) => (
                <div key={tk.number} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-white">{tk.number}</span>
                      <span className="font-mono text-rose-200">{tk.room_code}</span>
                      <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] uppercase">{tk.status}</span>
                    </div>
                    <p className="mt-0.5 text-white/80 truncate">{tk.description}</p>
                  </div>
                  <span className="font-mono font-semibold text-white/75">{tk.progress}%</span>
                </div>
              ))}
            </div>
          )}

          {aiResult && !isStreaming && aiResult.rooms?.length > 0 && (
            <div className="rounded-2xl border border-white/25 bg-white/[0.14] shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/15 px-4 py-2.5 text-xs text-white/75">
                <span className="font-mono">{aiResult.rooms.length} matching space(s)</span>
                <button type="button" onClick={() => navigate("/studio")} className="inline-flex items-center gap-1 font-medium text-white hover:underline">
                  <span>{t.openStudio}</span>
                  <ArrowRight className="size-3.5" />
                </button>
              </div>

              <div className="divide-y divide-white/10 max-h-[38dvh] overflow-y-auto">
                {aiResult.rooms.map((room: RankedRoom) => {
                  const isMaint = room.status === "maintenance";
                  const isBusy = room.slot_state === "occupe" || (!room.slot_state && !room.free_now);

                  return (
                    <div
                      key={room.code}
                      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors ${
                        room.is_best_match
                          ? "border-s-4 border-s-teal-300 bg-gradient-to-r from-teal-400/20 via-emerald-400/12 to-transparent hover:from-teal-400/25"
                          : "hover:bg-white/[0.08]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {room.is_best_match && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-300 px-2 py-0.5 text-[10px] font-bold text-[#041D24]">
                              <Star className="size-2.5 fill-current" /> Best Match
                            </span>
                          )}
                          <span className="font-mono text-sm font-bold text-white">{room.code}</span>
                          <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/90">
                            {spaceTypeLabel(room.space_type, lang)}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${isMaint ? "bg-rose-500/25 text-rose-100" : isBusy ? "bg-amber-500/25 text-amber-100" : "bg-emerald-500/25 text-emerald-100"}`}>
                            {isMaint ? t.maint : isBusy ? t.busy : t.free}
                          </span>
                          {aiResult.extracted?.time_from ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-200">
                              <Clock className="size-3" /> {aiResult.extracted.date_from} · {aiResult.extracted.time_from}
                              {aiResult.extracted.time_to ? `–${aiResult.extracted.time_to}` : ""}
                            </span>
                          ) : (
                            room.free_now && room.free_until && (
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-200">
                                <Clock className="size-3" /> {t.until} {fmtTime(room.free_until)}
                              </span>
                            )
                          )}
                        </div>
                        {room.best_match_reason && (
                          <p className="mt-1 text-[11px] font-medium text-teal-200">
                            Why: {room.best_match_reason}
                          </p>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/75">
                          <span>{buildingLabel(room.building_code, lang)} · {floorLabel(room.floor, lang)}</span>
                          <span className="inline-flex items-center gap-1 font-mono text-white">
                            <Users className="size-3" /> {room.capacity_nom} {t.seats}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs shrink-0">
                        <button
                          type="button"
                          disabled={isMaint}
                          onClick={() =>
                            setBookingCtx({
                              room,
                              date: aiResult.extracted?.date_from || undefined,
                              time: aiResult.extracted?.time_from || undefined,
                              duration: aiResult.extracted?.duration_min || undefined,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-40"
                        >
                          <CalendarPlus className="size-3.5" />
                          <span>{t.book}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTicketRoom({ code: room.code, name: room.name })}
                          className="rounded-lg border border-white/20 bg-white/[0.06] p-1.5 text-white/80 hover:bg-white/15"
                          title={t.report}
                        >
                          <Wrench className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => window.open(`/salles/${room.code}/porte`, "_blank")}
                          className="rounded-lg border border-white/20 bg-white/[0.06] p-1.5 text-white/80 hover:bg-white/15"
                          title={t.door}
                        >
                          <DoorOpen className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {bookingCtx && (
        <BookingDialog
          room={bookingCtx.room}
          initialDate={bookingCtx.date}
          initialTime={bookingCtx.time}
          initialDuration={bookingCtx.duration}
          onClose={() => setBookingCtx(null)}
        />
      )}

      {ticketRoom && <TicketDialog room={ticketRoom} onClose={() => setTicketRoom(null)} />}
    </div>
  );
}
