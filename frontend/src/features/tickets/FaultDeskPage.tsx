import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronRight,
  Plus,
  Search,
  Wrench,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDate, fmtDateTime, fmtDzd } from "@/shared/lib/format";
import { reservationKeys, roomKeys, ticketKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { MANAGER_ROLES, type MaintenanceTicket } from "@/shared/types/api";
import { useSession } from "@/stores/session";

type FilterTab = "active" | "resolved" | "contracts";

const EQUIPMENTS = [
  { value: "clim", fr: "Climatisation", en: "Air Conditioning", ar: "مكيف الهواء" },
  { value: "vp", fr: "Vidéoprojecteur (VP)", en: "Projector (Data Show)", ar: "جهاز العرض (Data Show)" },
  { value: "tbi", fr: "Tableau TBI", en: "Smartboard (TBI)", ar: "السبورة التفاعلية" },
  { value: "reseau", fr: "Réseau / Wi-Fi", en: "Network / Wi-Fi", ar: "الشبكة والإنترنت" },
  { value: "electricite", fr: "Électricité / Éclairage", en: "Electrical / Lights", ar: "الكهرباء والإنارة" },
  { value: "sieges", fr: "Chaises & Tables", en: "Chairs & Desks", ar: "الكراسي والطاولات" },
];

const EQ_LABELS: Record<string, { fr: string; en: string; ar: string }> = Object.fromEntries(
  EQUIPMENTS.map((e) => [e.value, { fr: e.fr, en: e.en, ar: e.ar }])
);

const COPY = {
  fr: {
    title: "Pannes & Maintenance",
    sub: "Déclaration mobile avec photo, suivi d'intervention et réception des travaux.",
    reportBtn: "Déclarer une panne",
    closeForm: "Annuler",
    room: "Salle / Local",
    equipment: "Équipement",
    urgency: "Urgence",
    urgencies: [
      { value: "haute", label: "Haute" },
      { value: "moyenne", label: "Moyenne" },
      { value: "basse", label: "Basse" },
    ],
    details: "Description de la panne",
    detailsPh: "ex : Climatiseur en panne et fuite d'eau...",
    attachPhoto: "Photo (mobile / fichier)",
    submit: "Envoyer le signalement",
    submitting: "Envoi...",
    tabActive: "Tickets ouverts",
    tabResolved: "Clôturés",
    tabContracts: "Contrats préventifs",
    secWaiting: "En attente de planification",
    secInProgress: "Interventions planifiées / en cours",
    searchPh: "Rechercher ticket ou salle...",
    scheduleBtn: "Planifier (MA-02)",
    startRepairBtn: "Démarrer (+50%)",
    resolveBtn: "Réceptionner & Clôturer",
    provider: "Prestataire",
    date: "Date",
    time: "Heure",
    hours: "Durée (h)",
    quote: "Devis (DA)",
    budgetCheck: "Validation budgétaire R7 MGx",
    confirmPlan: "Valider & Verrouiller salle",
    finalCost: "Coût final (DA)",
    closeNote: "Note de réception",
    confirmClose: "Réceptionner & Réouvrir",
    impactAlert: "Réservations impactées (alternatives proposées)",
    dueSoon: "Échéance proche",
    addContract: "Ajouter contrat",
    subject: "Objet du contrat",
    freqDays: "Fréquence (jours)",
    roomsCovered: "Salles couvertes",
    saveContract: "Enregistrer",
    noTickets: "Aucun ticket dans cette vue.",
    steps: ["Déclarée", "Planifiée", "Intervention", "Réception"],
  },
  en: {
    title: "Fault Desk",
    sub: "Report room equipment issues and track repairs to completion.",
    reportBtn: "Report an Issue",
    closeForm: "Cancel",
    room: "Room",
    equipment: "Equipment",
    urgency: "Urgency",
    urgencies: [
      { value: "haute", label: "Urgent" },
      { value: "moyenne", label: "Medium" },
      { value: "basse", label: "Low" },
    ],
    details: "What is broken?",
    detailsPh: "e.g. A/C unit is leaking and not cooling...",
    attachPhoto: "Add photo",
    submit: "Submit Report",
    submitting: "Sending...",
    tabActive: "Active Issues",
    tabResolved: "Resolved",
    tabContracts: "Preventive Contracts",
    secWaiting: "Waiting to be Scheduled",
    secInProgress: "Repair in Progress",
    searchPh: "Search ticket or room...",
    scheduleBtn: "Schedule Repair",
    startRepairBtn: "Start Repair",
    resolveBtn: "Mark Resolved",
    provider: "Contractor / Team",
    date: "Date",
    time: "Time",
    hours: "Hours",
    quote: "Est. Cost (DA)",
    budgetCheck: "Run budget pre-check",
    confirmPlan: "Confirm & Lock Room",
    finalCost: "Final Cost (DA)",
    closeNote: "Closing note",
    confirmClose: "Complete & Reopen Room",
    impactAlert: "Impacted Classes Notified",
    dueSoon: "Due Soon",
    addContract: "Add Contract",
    subject: "Maintenance scope",
    freqDays: "Every (days)",
    roomsCovered: "Rooms (comma separated)",
    saveContract: "Save Contract",
    noTickets: "No issues in this section.",
    steps: ["Reported", "Scheduled", "Repairing", "Resolved"],
  },
  ar: {
    title: "مكتب الأعطال والصيانة",
    sub: "الإبلاغ عن أعطال القاعات ومتابعة مراحل الإصلاح.",
    reportBtn: "إبلاغ عن عطل",
    closeForm: "إلغاء",
    room: "القاعة",
    equipment: "التجهيز",
    urgency: "الأولوية",
    urgencies: [
      { value: "haute", label: "مستعجل" },
      { value: "moyenne", label: "متوسط" },
      { value: "basse", label: "عادي" },
    ],
    details: "وصف المشكلة",
    detailsPh: "مثال: المكيف يسرب المياه ولا يبرد...",
    attachPhoto: "إرفاق صورة",
    submit: "إرسال البلاغ",
    submitting: "جاري الإرسال...",
    tabActive: "الأعطال النشطة",
    tabResolved: "المغلقة",
    tabContracts: "الصيانة الوقائية",
    secWaiting: "بانتظار الجدولة",
    secInProgress: "قيد الإصلاح",
    searchPh: "بحث برقم البلاغ أو القاعة...",
    scheduleBtn: "جدولة الإصلاح",
    startRepairBtn: "بدء الإصلاح",
    resolveBtn: "إنهاء وإعادة الفتح",
    provider: "المقاول / الفريق",
    date: "التاريخ",
    time: "الساعة",
    hours: "المدة (س)",
    quote: "التكلفة التقديرية (دج)",
    budgetCheck: "فحص الميزانية المسبق",
    confirmPlan: "تأكيد وقفل القاعة",
    finalCost: "التكلفة النهائية (دج)",
    closeNote: "ملاحظة الإغلاق",
    confirmClose: "إغلاق وفتح القاعة",
    impactAlert: "الحصص المتأثرة (تم إشعارها)",
    dueSoon: "استحقاق قريب",
    addContract: "إضافة عقد",
    subject: "موضوع الصيانة",
    freqDays: "الدورية (أيام)",
    roomsCovered: "القاعات المشمولة",
    saveContract: "حفظ العقد",
    noTickets: "لا توجد بلاغات في هذا القسم.",
    steps: ["التبليغ", "الجدولة", "الإصلاح", "الاستلام"],
  },
};

export default function FaultDeskPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];
  const isManager = user ? (MANAGER_ROLES.includes(user.role) || user.role === "W1") : false;

  const [tab, setTab] = useState<FilterTab>("active");
  const [q, setQ] = useState("");
  const [reportOpen, setReportOpen] = useState(false);

  const [roomCode, setRoomCode] = useState("ELN-43");
  const [equipment, setEquipment] = useState("clim");
  const [urgency, setUrgency] = useState<"haute" | "moyenne" | "basse">("haute");
  const [description, setDescription] = useState("");
  const [photoData, setPhotoData] = useState("");

  const [expandedTicket, setExpandedTicket] = useState<{ number: string; mode: "plan" | "close" } | null>(null);
  const [planDate, setPlanDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [planTime, setPlanTime] = useState("09:30");
  const [planProvider, setPlanProvider] = useState("SARL CLIM-ANNABA");
  const [planQuote, setPlanQuote] = useState(45000);
  const [planHours, setPlanHours] = useState(4);
  const [planBudgetCheck, setPlanBudgetCheck] = useState(true);
  const [impactReport, setImpactReport] = useState<Record<string, any[]>>({});

  const [closeCost, setCloseCost] = useState(25000);
  const [closeNote, setCloseNote] = useState("");

  const [contractFormOpen, setContractFormOpen] = useState(false);
  const [cProvider, setCProvider] = useState("");
  const [cSubject, setCSubject] = useState("");
  const [cDays, setCDays] = useState(90);
  const [cRooms, setCRooms] = useState("ELN-43, AMPHI-01");

  const { data: searchRes } = useQuery({
    queryKey: roomKeys.search({ faultRooms: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const { data: tickets, isLoading } = useQuery({
    queryKey: ticketKeys.list({}),
    queryFn: () => api.tickets(),
    refetchInterval: 15_000,
  });

  const { data: contracts } = useQuery({
    queryKey: ["contracts"],
    queryFn: () => api.contracts(),
    enabled: isManager,
  });

  const rooms = searchRes?.data.rooms ?? [];
  const allTickets = tickets ?? [];

  const matchesSearch = (tk: MaintenanceTicket) => {
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return `${tk.number} ${tk.room_code} ${tk.description} ${tk.equipment} ${tk.provider}`.toLowerCase().includes(needle);
  };

  const waitingTickets = useMemo(
    () => allTickets.filter((x) => x.status === "declared" && matchesSearch(x)),
    [allTickets, q]
  );
  const inProgressTickets = useMemo(
    () => allTickets.filter((x) => (x.status === "planned" || x.status === "in_progress") && matchesSearch(x)),
    [allTickets, q]
  );
  const resolvedTickets = useMemo(
    () => allTickets.filter((x) => x.status === "closed" && matchesSearch(x)),
    [allTickets, q]
  );

  const activeCount = allTickets.filter((x) => x.status !== "closed").length;
  const resolvedCount = allTickets.filter((x) => x.status === "closed").length;

  const createTicketMut = useMutation({
    mutationFn: () =>
      api.createTicket({
        room_code: roomCode,
        equipment,
        urgency,
        description: description.trim() || "Equipment issue reported",
        photo_data: photoData,
      }),
    onSuccess: (res) => {
      toast.success(lang === "ar" ? `تم تسجيل البلاغ ${res.number}` : `Issue reported for ${res.room_code}`);
      setDescription("");
      setPhotoData("");
      setReportOpen(false);
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Failed to submit issue"),
  });

  const planMut = useMutation({
    mutationFn: (num: string) =>
      api.planTicket(num, {
        planned_for: new Date(`${planDate}T${planTime}:00Z`).toISOString(),
        provider: planProvider,
        quote_dzd: Number(planQuote),
        duration_hours: Number(planHours),
        validate_r7_mgx: planBudgetCheck,
      }),
    onSuccess: (res: any) => {
      const impacted = res.impacted_reservations || [];
      if (impacted.length > 0) {
        setImpactReport((prev) => ({ ...prev, [res.ticket.number]: impacted }));
      }
      if (res.ticket?.r7_mgx_status === "refus") {
        toast.error(
          lang === "fr"
            ? `Devis refusé par R7 MGx (> 200 000 DA) — révisez le devis`
            : `Quote refused by R7 MGx (> 200,000 DA) — please revise quote`
        );
      } else {
        toast.success(
          lang === "ar"
            ? `تمت جدولة ${res.ticket.number} وقفل القاعة`
            : lang === "fr"
            ? `Intervention ${res.ticket.number} planifiée — ${res.ticket.room_code} verrouillée`
            : `Repair scheduled for ${res.ticket.room_code} — ${res.ticket.room_code} locked for maintenance`
        );
      }
      setExpandedTicket(null);
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Failed to schedule"),
  });

  const progressMut = useMutation({
    mutationFn: (p: { number: string; progress: number }) =>
      api.progressTicket(p.number, p.progress, "Work in progress"),
    onSuccess: () => {
      toast.success(lang === "ar" ? "بدأ الإصلاح" : "Repair started");
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
    },
  });

  const closeMut = useMutation({
    mutationFn: (num: string) =>
      api.closeTicket(num, Number(closeCost), closeNote.trim() || "Completed"),
    onSuccess: (res) => {
      toast.success(
        lang === "ar"
          ? `تم إغلاق ${res.number} وإعادة فتح ${res.room_code}`
          : `Issue resolved for ${res.room_code} — ${res.room_code} reopened`
      );
      setExpandedTicket(null);
      setCloseNote("");
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
  });

  const contractMut = useMutation({
    mutationFn: () =>
      api.createContract({
        provider: cProvider,
        subject: cSubject,
        frequency_days: Number(cDays),
        covered_rooms: cRooms.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
        last_check_at: new Date().toISOString(),
      }),
    onSuccess: () => {
      toast.success(lang === "ar" ? "تمت إضافة العقد" : "Contract added");
      setCProvider("");
      setCSubject("");
      setContractFormOpen(false);
      void qc.invalidateQueries({ queryKey: ["contracts"] });
    },
  });

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setPhotoData(reader.result as string);
    reader.readAsDataURL(file);
  };

  const renderTicketCard = (tk: MaintenanceTicket) => {
    const isPlanOpen = expandedTicket?.number === tk.number && expandedTicket.mode === "plan";
    const isCloseOpen = expandedTicket?.number === tk.number && expandedTicket.mode === "close";
    const impactedList = impactReport[tk.number] || [];
    const eqText = EQ_LABELS[tk.equipment]?.[lang] || tk.equipment;

    return (
      <div
        key={tk.number}
        className="rounded-2xl border border-white/20 bg-white/[0.11] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3 text-xs"
      >
        {/* Top Summary Row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {tk.photo_data && tk.photo_data.startsWith("data:image") ? (
              <img
                src={tk.photo_data}
                alt=""
                className="size-12 shrink-0 rounded-xl border border-white/20 object-cover"
              />
            ) : (
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.08] text-white/80">
                <Wrench className="size-4" />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-white">{tk.number}</span>
                <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                  {tk.room_code}
                </span>
                {tk.r7_mgx_status !== "none" && (
                  <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    tk.r7_mgx_status === "accord" ? "bg-emerald-500/25 text-emerald-200" : "bg-rose-500/30 text-rose-200"
                  }`}>
                    R7 MGx: {tk.r7_mgx_status}
                  </span>
                )}
                <span className="text-[11px] text-white/65">{fmtDate(tk.created_at)}</span>
                {eqText && <span className="text-[11px] text-white/75">· {eqText}</span>}
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    tk.urgency === "haute"
                      ? "bg-rose-500/25 text-rose-100"
                      : tk.urgency === "moyenne"
                      ? "bg-amber-500/25 text-amber-100"
                      : "bg-emerald-500/25 text-emerald-100"
                  }`}
                >
                  {tk.urgency}
                </span>
              </div>
              <p className="text-sm font-medium text-white">{tk.description}</p>
              <p className="text-[11px] text-white/55">
                {tk.declarer}
                {tk.provider ? ` · ${tk.provider}` : ""}
              </p>
            </div>
          </div>

          {isManager && (tk.final_cost_dzd > 0 || tk.quote_dzd > 0) && (
            <div className="text-end font-mono shrink-0">
              <span className="text-xs font-semibold text-white/85">
                {fmtDzd(tk.final_cost_dzd > 0 ? tk.final_cost_dzd : tk.quote_dzd)}
              </span>
            </div>
          )}
        </div>

        {/* MA-03 Progress % Bar */}
        <div className="space-y-1">
          <div className="flex justify-between font-mono text-[10px] text-white/75">
            <span>{lang === "fr" ? "Avancement travaux" : "Progress"}</span>
            <span>{tk.progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-gradient-to-r from-teal-400 to-emerald-300 transition-all" style={{ width: `${tk.progress}%` }} />
          </div>
        </div>

        {/* Bottom Stepper + Inline Manager Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {t.steps.map((label, idx) => {
              const currentStage =
                tk.status === "closed"
                  ? 3
                  : tk.status === "in_progress"
                  ? 2
                  : tk.status === "planned"
                  ? 1
                  : 0;
              const isDone = idx <= currentStage;
              const stepTime = tk.workflow_timeline?.[idx]?.at;
              return (
                <div key={label} className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] transition-colors ${
                      isDone
                        ? "bg-emerald-500/25 text-emerald-100 font-medium"
                        : "bg-white/[0.06] text-white/45"
                    }`}
                    title={stepTime ? fmtDateTime(stepTime) : ""}
                  >
                    {isDone && <CheckCircle2 className="size-3" />}
                    <span>{label}{stepTime ? ` (${stepTime.slice(11, 16)})` : ""}</span>
                  </span>
                  {idx < 3 && <ChevronRight className="size-3 text-white/25 rtl:rotate-180" />}
                </div>
              );
            })}
          </div>

          {isManager && tk.status !== "closed" && (
            <div className="flex flex-wrap items-center gap-2">
              {tk.status === "declared" && (
                <button
                  type="button"
                  onClick={() => setExpandedTicket(isPlanOpen ? null : { number: tk.number, mode: "plan" })}
                  className="rounded-xl bg-white px-3.5 py-1.5 font-semibold text-[#0B141A] hover:bg-slate-200"
                >
                  {t.scheduleBtn}
                </button>
              )}

              {tk.status === "planned" && (
                <button
                  type="button"
                  onClick={() => progressMut.mutate({ number: tk.number, progress: 50 })}
                  className="rounded-xl bg-teal-300 px-3.5 py-1.5 font-semibold text-[#041D24] hover:bg-teal-200"
                >
                  {t.startRepairBtn}
                </button>
              )}

              {tk.status === "in_progress" && tk.progress < 100 && (
                <button
                  type="button"
                  onClick={() => progressMut.mutate({ number: tk.number, progress: Math.min(100, tk.progress + 25) })}
                  className="rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 font-semibold text-white hover:bg-white/20"
                >
                  +25%
                </button>
              )}

              {tk.status === "in_progress" && (
                <button
                  type="button"
                  onClick={() => {
                    setCloseCost(tk.quote_dzd || 25000);
                    setExpandedTicket(isCloseOpen ? null : { number: tk.number, mode: "close" });
                  }}
                  className="rounded-xl border border-emerald-300/35 bg-emerald-500/25 px-3.5 py-1.5 font-semibold text-emerald-100 hover:bg-emerald-500/35"
                >
                  {t.resolveBtn}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Impacted Reservations Notice */}
        {impactedList.length > 0 && (
          <div className="rounded-xl border border-amber-300/35 bg-amber-400/[0.14] p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-amber-200">
              <AlertTriangle className="size-3.5" />
              <span>
                {t.impactAlert} ({impactedList.length})
              </span>
            </div>
            {impactedList.map((imp: any, i: number) => (
              <p key={i} className="text-[11px] text-white/85">
                #{imp.reservation_id} ({imp.motive}) ·{" "}
                <span className="font-mono text-teal-200">
                  {(imp.alternatives || []).map((a: any) => a.room_code).join(", ") || "—"}
                </span>
              </p>
            ))}
          </div>
        )}

        {/* Smooth Inline Schedule Form */}
        {isPlanOpen && (
          <div className="animate-auth-enter rounded-xl border border-white/20 bg-black/25 p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="mb-1 block text-white/70">{t.date}</label>
                <input
                  type="date"
                  value={planDate}
                  onChange={(e) => setPlanDate(e.target.value)}
                  className="w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-white/70">{t.time}</label>
                <input
                  type="time"
                  value={planTime}
                  onChange={(e) => setPlanTime(e.target.value)}
                  className="w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-white/70">{t.hours}</label>
                <input
                  type="number"
                  min={1}
                  value={planHours}
                  onChange={(e) => setPlanHours(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-white/70">{t.provider}</label>
                <input
                  value={planProvider}
                  onChange={(e) => setPlanProvider(e.target.value)}
                  className="w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-white/70">{t.quote}</label>
                <input
                  type="number"
                  step={5000}
                  value={planQuote}
                  onChange={(e) => setPlanQuote(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 font-mono text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-white/80">
                <input
                  type="checkbox"
                  checked={planBudgetCheck}
                  onChange={(e) => setPlanBudgetCheck(e.target.checked)}
                />
                <span>{t.budgetCheck}</span>
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedTicket(null)}
                  className="rounded-lg border border-white/20 px-3 py-1.5 text-white/75"
                >
                  {t.closeForm}
                </button>
                <button
                  type="button"
                  onClick={() => planMut.mutate(tk.number)}
                  className="rounded-lg bg-white px-4 py-1.5 font-semibold text-[#0B141A]"
                >
                  {t.confirmPlan}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Smooth Inline Close & Reopen Form */}
        {isCloseOpen && (
          <div className="animate-auth-enter flex flex-wrap items-end gap-2.5 rounded-xl border border-emerald-300/30 bg-black/25 p-4">
            <div>
              <label className="mb-1 block text-white/70">{t.finalCost}</label>
              <input
                type="number"
                step={1000}
                value={closeCost}
                onChange={(e) => setCloseCost(Number(e.target.value))}
                className="w-32 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div className="flex-1 min-w-44">
              <label className="mb-1 block text-white/70">{t.closeNote}</label>
              <input
                value={closeNote}
                onChange={(e) => setCloseNote(e.target.value)}
                placeholder="..."
                className="w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-white"
              />
            </div>
            <button
              type="button"
              onClick={() => closeMut.mutate(tk.number)}
              className="rounded-lg bg-emerald-400 px-4 py-1.5 font-semibold text-[#0B141A]"
            >
              {t.confirmClose}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-12">
      {/* ================= CLEAN SINGLE HEADER ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
        </div>

        <button
          type="button"
          onClick={() => setReportOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0B141A] shadow-sm transition-colors hover:bg-slate-200"
        >
          {reportOpen ? <X className="size-4" /> : <Plus className="size-4" />}
          <span>{reportOpen ? t.closeForm : t.reportBtn}</span>
        </button>
      </div>

      {/* ================= SMOOTH INLINE ISSUE REPORTER ================= */}
      {reportOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTicketMut.mutate();
          }}
          className="animate-auth-enter relative z-20 rounded-2xl border border-white/30 bg-white/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl space-y-4 text-xs"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-white/80">{t.room}</label>
              <GlassSelect
                searchable
                value={roomCode}
                onChange={setRoomCode}
                options={rooms.map((r) => ({
                  value: r.code,
                  label: `${r.code} · ${r.department}`,
                }))}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.equipment}</label>
              <GlassSelect
                value={equipment}
                onChange={setEquipment}
                options={EQUIPMENTS.map((eq) => ({
                  value: eq.value,
                  label: eq[lang],
                }))}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.urgency}</label>
              <div className="flex rounded-xl border border-white/20 bg-black/20 p-0.5">
                {t.urgencies.map((u) => (
                  <button
                    key={u.value}
                    type="button"
                    onClick={() => setUrgency(u.value as any)}
                    className={`flex-1 rounded-lg py-1.5 font-medium transition-colors ${
                      urgency === u.value
                        ? u.value === "haute"
                          ? "bg-rose-400 text-[#0B141A] font-semibold"
                          : "bg-white text-[#0B141A] font-semibold"
                        : "text-white/75 hover:text-white"
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 items-start">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-white/80">{t.details}</label>
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.detailsPh}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 focus:border-white/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.attachPhoto}</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/30 bg-white/[0.06] p-3.5 text-white/85 hover:bg-white/[0.12] transition-colors">
                <Camera className="size-4 text-teal-200" />
                <span className="truncate">{t.attachPhoto}</span>
                <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} className="hidden" />
              </label>
              {photoData && (
                <img src={photoData} alt="Preview" className="mt-2 h-20 w-full rounded-xl border border-white/20 object-cover" />
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="rounded-xl border border-white/20 px-4 py-2 text-white/80 hover:bg-white/10"
            >
              {t.closeForm}
            </button>
            <button
              type="submit"
              disabled={createTicketMut.isPending}
              className="rounded-xl bg-rose-500 px-5 py-2 font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
            >
              {createTicketMut.isPending ? t.submitting : t.submit}
            </button>
          </div>
        </form>
      )}

      {/* ================= UNIFIED TABS + SEARCH BAR ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/20 bg-white/[0.10] p-1 backdrop-blur-2xl text-xs">
          {(
            [
              ["active", `${t.tabActive} (${activeCount})`],
              ["resolved", `${t.tabResolved} (${resolvedCount})`],
              ...(isManager ? ([["contracts", t.tabContracts]] as const) : []),
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTab(val as FilterTab)}
              className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
                tab === val ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab !== "contracts" && (
          <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 backdrop-blur-xl text-xs w-full sm:w-64">
            <Search className="size-3.5 text-white/50" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t.searchPh}
              className="w-full bg-transparent text-white placeholder:text-white/40 outline-none"
            />
          </div>
        )}
      </div>

      {/* ================= CLEARLY GROUPED CONTENT ================= */}
      {tab === "contracts" && isManager ? (
        <div className="space-y-4 animate-tab-enter">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setContractFormOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.14] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              <Plus className="size-3.5" />
              <span>{t.addContract}</span>
            </button>
          </div>

          {contractFormOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                contractMut.mutate();
              }}
              className="animate-auth-enter grid gap-3 sm:grid-cols-4 rounded-2xl border border-white/25 bg-white/[0.14] p-4 backdrop-blur-2xl text-xs"
            >
              <input
                required
                value={cProvider}
                onChange={(e) => setCProvider(e.target.value)}
                placeholder={t.provider}
                className="rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 outline-none"
              />
              <input
                required
                value={cSubject}
                onChange={(e) => setCSubject(e.target.value)}
                placeholder={t.subject}
                className="rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 outline-none"
              />
              <input
                type="number"
                min={7}
                value={cDays}
                onChange={(e) => setCDays(Number(e.target.value))}
                placeholder={t.freqDays}
                className="rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 font-mono text-white outline-none"
              />
              <div className="flex gap-2">
                <input
                  value={cRooms}
                  onChange={(e) => setCRooms(e.target.value)}
                  placeholder={t.roomsCovered}
                  className="flex-1 rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 font-mono text-white outline-none"
                />
                <button type="submit" className="rounded-xl bg-white px-3.5 py-2 font-semibold text-[#0B141A]">
                  {t.saveContract}
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-3 md:grid-cols-3 text-xs">
            {(contracts || []).map((c) => (
              <div
                key={c.id}
                className={`rounded-2xl border p-4 backdrop-blur-2xl space-y-2 ${
                  c.is_due_soon
                    ? "border-amber-300/40 bg-amber-400/[0.14]"
                    : "border-white/20 bg-white/[0.11]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <CalendarClock className="size-3.5 text-teal-200" />
                    {c.provider}
                  </span>
                  {c.is_due_soon && (
                    <span className="rounded-full bg-rose-500/30 border border-rose-300/40 px-2 py-0.5 text-[10px] font-semibold text-rose-100">
                      {t.dueSoon}
                    </span>
                  )}
                </div>
                <p className="text-white/85">{c.subject}</p>
                <p className="font-mono text-[11px] text-white/60">
                  {c.covered_rooms.join(", ")} · {fmtDate(c.next_due_at)}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : isLoading ? (
        <p className="py-10 text-center text-xs text-white/60">...</p>
      ) : tab === "active" ? (
        waitingTickets.length === 0 && inProgressTickets.length === 0 ? (
          <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/65 backdrop-blur-2xl">
            {t.noTickets}
          </div>
        ) : (
          <div className="space-y-6 animate-tab-enter">
            {waitingTickets.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="px-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-200">
                  {t.secWaiting} ({waitingTickets.length})
                </h2>
                <div className="space-y-2.5">{waitingTickets.map(renderTicketCard)}</div>
              </section>
            )}

            {inProgressTickets.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="px-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-teal-200">
                  {t.secInProgress} ({inProgressTickets.length})
                </h2>
                <div className="space-y-2.5">{inProgressTickets.map(renderTicketCard)}</div>
              </section>
            )}
          </div>
        )
      ) : resolvedTickets.length === 0 ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/65 backdrop-blur-2xl">
          {t.noTickets}
        </div>
      ) : (
        <div className="space-y-2.5 animate-tab-enter">{resolvedTickets.map(renderTicketCard)}</div>
      )}
    </div>
  );
}
