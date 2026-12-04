import { useMutation } from "@tanstack/react-query";
import {
  ArrowRight,
  Bot,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  DoorOpen,
  GraduationCap,
  HelpCircle,
  KeyRound,
  RotateCcw,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { BookingDialog } from "@/features/reservations/components/BookingDialog";
import { TicketDialog } from "@/features/tickets/components/TicketDialog";
import { api } from "@/shared/lib/api-client";
import { fmtTime } from "@/shared/lib/format";
import { buildingLabel, floorLabel, spaceTypeLabel } from "@/shared/lib/labels";
import { QRCodeView } from "@/shared/ui/qrcode";
import type { RankedRoom } from "@/shared/types/api";
import { useSession } from "@/stores/session";

const COPY = {
  en: {
    morning: "Good morning",
    afternoon: "Good afternoon",
    evening: "Good evening",
    title: "Ask Sidi Amar Spaces",
    sub: "Search classrooms, check campus facilities, or instruct the assistant to book and report on your behalf.",
    placeholder: "Ask or instruct — e.g. BOOK FOR ME : ELN-43, or What actions can you execute?",
    thinking: "Analyzing UBMA campus knowledge...",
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
    eq: { vp: "Projector", tbi: "Smartboard", clim: "A/C", pmr: "Step-free", reseau: "Wi-Fi" } as Record<string, string>,
    cards: [
      {
        title: "Instruct to book a room",
        example: "BOOK FOR ME : ELN-43",
        prompt: "BOOK FOR ME : ELN-43",
        icon: CalendarPlus,
      },
      {
        title: "Instruct to file a report",
        example: "Report broken projector in AG-B-13",
        prompt: "Report a broken projector in AG-B-13",
        icon: Wrench,
      },
      {
        title: "Check campus history & faculties",
        example: "What faculties are at Sidi Amar campus?",
        prompt: "What faculties are located at Sidi Amar campus and when was the university founded?",
        icon: GraduationCap,
      },
      {
        title: "Check room keys / custody",
        example: "Check out physical key for J24",
        prompt: "Check out physical key for J24",
        icon: KeyRound,
      },
    ],
  },
  ar: {
    morning: "صباح الخير",
    afternoon: "مساء الخير",
    evening: "مساء الخير",
    title: "اسأل فضاءات سيدي عمار",
    sub: "ابحث عن القاعات، استفسر عن الحرم، أو وجّه المساعد للحجز والتبليغ نيابة عنك بعد موافقتك.",
    placeholder: "اسأل أو وجّه أمراً — مثال: احجز لي القاعة ELN-43، أو ما هي العمليات التي تنفذها؟",
    thinking: "جاري تحليل معلومات جامعة باجي مختار...",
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
    eq: { vp: "عارض", tbi: "سبورة ذكية", clim: "مكيف", pmr: "ولوج سهل", reseau: "شبكة" } as Record<string, string>,
    cards: [
      {
        title: "إجراء حجز مباشر لقاعة",
        example: "احجز لي القاعة ELN-43",
        prompt: "احجز لي القاعة ELN-43",
        icon: CalendarPlus,
      },
      {
        title: "الإبلاغ المباشر عن عطل",
        example: "بلّغ عن عطل جهاز العرض في AG-B-13",
        prompt: "بلّغ عن عطل جهاز العرض في قاعة AG-B-13",
        icon: Wrench,
      },
      {
        title: "كليات وتاريخ الجامعة",
        example: "ما هي كليات سيدي عمار وتاريخ تأسيسها؟",
        prompt: "ما هي كليات القطب الجامعي سيدي عمار وتاريخ تأسيس الجامعة؟",
        icon: GraduationCap,
      },
      {
        title: "عهدة المفاتيح والعتاد",
        example: "طلب عهدة مفتاح القاعة J24",
        prompt: "طلب عهدة مفتاح القاعة J24",
        icon: KeyRound,
      },
    ],
  },
};

export default function AskCampusPage() {
  const navigate = useNavigate();
  const { user, lang } = useSession();
  const t = COPY[lang];

  const [prompt, setPrompt] = useState("");
  const [thread, setThread] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [prevExtracted, setPrevExtracted] = useState<Record<string, any>>({});
  const [aiResult, setAiResult] = useState<any>(null);
  const [actionResult, setActionResult] = useState<any>(null);
  const [isStreaming, setIsStreaming] = useState(false);

  const [bookingCtx, setBookingCtx] = useState<{ room: RankedRoom; date?: string; time?: string; duration?: number } | null>(null);
  const [ticketRoom, setTicketRoom] = useState<{ code: string; name: string } | null>(null);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t.morning : hour < 18 ? t.afternoon : t.evening;

  const askMut = useMutation({
    mutationFn: async ({ q, hist, prev }: { q: string; hist: { role: "user" | "assistant"; content: string }[]; prev: Record<string, any> }) => {
      const [res] = await Promise.all([
        api.askCampus(q, lang, hist, prev),
        new Promise((r) => window.setTimeout(r, 1050)),
      ]);
      return res;
    },
    onSuccess: (res, vars) => {
      setAiResult(res);
      setActionResult(null);
      setPrevExtracted(res.extracted || {});
      setPrompt("");

      const baseThread = [
        ...vars.hist.slice(-6),
        { role: "user" as const, content: vars.q },
      ];
      const fullReply: string = res.reply || "";
      const words = fullReply.split(" ");
      setIsStreaming(true);
      let idx = 0;

      setThread([...baseThread, { role: "assistant" as const, content: "" }]);
      const timer = window.setInterval(() => {
        idx += 2;
        const chunk = words.slice(0, idx).join(" ");
        setThread([...baseThread, { role: "assistant" as const, content: chunk }]);
        if (idx >= words.length) {
          window.clearInterval(timer);
          setIsStreaming(false);
        }
      }, 28);
    },
    onError: (err: any) =>
      toast.error(typeof err?.detail === "string" ? err.detail : err?.detail?.message || `Error ${err?.status || "Network"}`),
  });

  const execMut = useMutation({
    mutationFn: (actionObj: any) => api.executeAiAction(actionObj),
    onSuccess: (res) => {
      setActionResult(res);
      toast.success(res.message);
    },
    onError: (err: any) =>
      toast.error(typeof err?.detail === "string" ? err.detail : err?.detail?.message || "Action execution failed"),
  });

  const submitPrompt = (text: string) => {
    const clean = text.trim();
    if (!clean || askMut.isPending) return;
    askMut.mutate({ q: clean, hist: thread, prev: prevExtracted });
  };

  const resetConversation = () => {
    setPrompt("");
    setThread([]);
    setPrevExtracted({});
    setAiResult(null);
    setActionResult(null);
  };

  const hasResult = !!aiResult || thread.length > 0 || askMut.isPending;
  const isActionProposal = !!aiResult?.action?.requires_approval;

  return (
    <div
      className={`mx-auto flex w-full max-w-3xl flex-col transition-all duration-300 ${
        hasResult ? "pt-2 pb-8" : "min-h-[calc(100dvh-10rem)] justify-center"
      }`}
    >
      {/* ================= HERO STAGE ================= */}
      <section className="space-y-6">
        <div className="text-center space-y-2">
          <p className="text-xs font-medium text-white/65">
            {greeting}, {user?.name}
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            {t.title}
          </h1>
          {!hasResult && <p className="mx-auto max-w-lg text-sm text-white/75">{t.sub}</p>}
        </div>

        {/* Siri-Style Frosted Prompt Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPrompt(prompt);
          }}
          className="siri-ring relative rounded-2xl bg-white/[0.15] p-1.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_24px_60px_rgba(0,0,0,0.3)] backdrop-blur-2xl"
        >
          <div className="flex items-center gap-3 rounded-xl bg-black/25 px-4 py-3">
            <Sparkles className={`size-5 shrink-0 text-teal-200 ${askMut.isPending ? "animate-pulse" : ""}`} />
            <input
              autoFocus
              maxLength={300}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={t.placeholder}
              className="flex-1 bg-transparent text-sm sm:text-base text-white placeholder:text-white/45 focus:outline-none"
            />
            {prompt && (
              <button
                type="button"
                onClick={() => setPrompt("")}
                className="rounded-lg p-1 text-white/55 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={askMut.isPending || !prompt.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B141A] transition-colors hover:bg-slate-200 disabled:opacity-40"
            >
              <span>Enter</span>
              <ArrowRight className="size-3.5" />
            </button>
          </div>
        </form>

        {/* Quick Capabilities Trigger */}
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => submitPrompt("What actions can you execute for me?")}
            className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/30 bg-teal-400/10 px-3.5 py-1.5 text-xs font-medium text-teal-200 hover:bg-teal-400/20 transition-colors"
          >
            <HelpCircle className="size-3.5" />
            <span>{t.whatCanAiDo}</span>
          </button>
        </div>

        {/* Idle 2x2 Quick Action Cards */}
        {!hasResult && (
          <div className="grid gap-3 sm:grid-cols-2 pt-2">
            {t.cards.map((c) => {
              const Icon = c.icon;
              return (
                <button
                  key={c.title}
                  type="button"
                  onClick={() => submitPrompt(c.prompt)}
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

      {/* ================= THINKING SHIMMER ================= */}
      {askMut.isPending && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-white/20 bg-white/[0.12] px-5 py-4 text-xs text-white/80 backdrop-blur-2xl">
          <span className="size-2 rounded-full bg-teal-300 animate-ping" />
          <span>{t.thinking}</span>
        </div>
      )}

      {/* ================= EXECUTIVE CONVERSATION & ACTIONS ================= */}
      {aiResult && !askMut.isPending && (
        <section className="animate-tab-enter mt-5 space-y-4">
          {/* Conversation Thread */}
          <div className="rounded-2xl border border-white/25 bg-white/[0.14] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.26)] backdrop-blur-2xl space-y-4">
            <div className="space-y-3 max-h-56 overflow-y-auto pe-1">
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
                    <p className="text-sm text-white/95 leading-relaxed whitespace-pre-line">{msg.content}</p>
                  </div>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3">
              <span className="font-mono text-[10px] text-white/55">
                {aiResult.engine || "UBMA Spaces AI"} · {aiResult.intent}{aiResult.tools_used?.length ? ` · tools: ${aiResult.tools_used.join(", ")}` : ""}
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

          {/* ================= DEDICATED ACTION PROPOSAL CARD (MANDATORY APPROVAL) ================= */}
          {!isStreaming && isActionProposal && !actionResult && (
            <div className="rounded-2xl border border-amber-300/50 bg-amber-400/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-2xl space-y-3.5">
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-6 items-center justify-center rounded-full bg-amber-400 text-black font-mono text-xs font-bold">
                    !
                  </span>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200">
                      {t.actionCardTitle}
                    </h3>
                    <p className="text-[11px] text-white/70">{t.actionCardSub}</p>
                  </div>
                </div>
                <span className="rounded-md border border-white/20 bg-black/30 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                  {aiResult.action.name}
                </span>
              </div>

              {/* Action Parameter Details */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs text-white">
                {Object.entries(aiResult.action.payload || {}).map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-white/15 bg-black/30 p-2.5">
                    <span className="block text-[10px] uppercase text-white/50">{k}</span>
                    <span className="font-semibold truncate block mt-0.5">{String(v)}</span>
                  </div>
                ))}
              </div>

              {/* Decision Buttons */}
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

          {/* Action Execution Receipt */}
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

          {/* Open Fault Tickets Returned */}
          {!isStreaming && aiResult.tickets?.length > 0 && (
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

          {/* Matching Rooms Spotlight List */}
          {!isStreaming && aiResult.rooms?.length > 0 && (
            <div className="rounded-2xl border border-white/25 bg-white/[0.14] shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/15 px-4 py-2.5 text-xs text-white/75">
                <span className="font-mono">{aiResult.rooms.length} matching space(s)</span>
                <button
                  type="button"
                  onClick={() => navigate("/studio")}
                  className="inline-flex items-center gap-1 font-medium text-white hover:underline"
                >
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
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-white/[0.08]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white">{room.code}</span>
                          <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/90">
                            {spaceTypeLabel(room.space_type, lang)}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isMaint
                                ? "bg-rose-500/25 text-rose-100"
                                : isBusy
                                ? "bg-amber-500/25 text-amber-100"
                                : "bg-emerald-500/25 text-emerald-100"
                            }`}
                          >
                            {isMaint ? t.maint : isBusy ? t.busy : t.free}
                          </span>
                          {aiResult.extracted?.time_from ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-200">
                              <Clock className="size-3" /> {aiResult.extracted.date_from} · {aiResult.extracted.time_from}
                              {aiResult.extracted.time_to ? `–${aiResult.extracted.time_to}` : ""}
                            </span>
                          ) : (
                            room.free_now &&
                            room.free_until && (
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-200">
                                <Clock className="size-3" /> {t.until} {fmtTime(room.free_until)}
                              </span>
                            )
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/75">
                          <span>
                            {buildingLabel(room.building_code, lang)} · {floorLabel(room.floor, lang)}
                          </span>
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
