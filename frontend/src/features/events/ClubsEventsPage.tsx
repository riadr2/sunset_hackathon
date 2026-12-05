import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  Clock,
  MapPin,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDate, fmtTime } from "@/shared/lib/format";
import { spaceTypeLabel } from "@/shared/lib/labels";
import { reservationKeys, roomKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { QRCodeView } from "@/shared/ui/qrcode";
import { MANAGER_ROLES, type Reservation } from "@/shared/types/api";
import { useSession } from "@/stores/session";

type EventsTab = "upcoming" | "mine" | "approvals";

const CATEGORIES = [
  { value: "Seminar", en: "Scientific Seminar", ar: "ندوة علمية" },
  { value: "Workshop", en: "Workshop / Training", ar: "ورشة عمل تكوينية" },
  { value: "Hackathon", en: "Hackathon / Tech Event", ar: "هاكاثون / تظاهرة تقنية" },
  { value: "Defense", en: "Thesis Defense", ar: "مناقشة تخرج / دكتوراه" },
  { value: "Club", en: "Student Club Activity", ar: "نشاط نادي طلابي" },
];

const EQUIPMENTS = [
  { key: "vp", en: "Projector", ar: "عارض ضوئي" },
  { key: "tbi", en: "Smartboard", ar: "سبورة ذكية" },
  { key: "clim", en: "A/C", ar: "مكيف هواء" },
  { key: "pmr", en: "Step-free", ar: "ولوج سهل" },
  { key: "reseau", en: "Wi-Fi", ar: "شبكة" },
];

const COPY = {
  fr: {
    title: "Clubs & Manifestations Scientifiques",
    sub: "Colloques, séminaires, soutenances et activités étudiantes à Sidi Amar.",
    newBtn: "Demander une salle",
    closeForm: "Annuler",
    tabUpcoming: "À venir",
    tabMine: "Mes demandes",
    tabApprovals: "En attente de validation",
    searchPh: "Rechercher événement, club ou salle...",
    evTitle: "Titre de l'événement",
    evTitlePh: "ex : Journée Open Source · Atelier IA",
    category: "Catégorie",
    organizer: "Club / Organisateur",
    organizerPh: "ex : Club Scientifique Info",
    attendees: "Participants attendus",
    date: "Date",
    start: "Début",
    duration: "Durée (min)",
    venue: "Choisir une salle disponible",
    noVenue: "Aucune salle libre ne correspond — ajustez le créneau ou la capacité.",
    submit: "Soumettre la demande",
    submitting: "Envoi...",
    detailsBtn: "Lieu & Pass QR",
    hideDetails: "Masquer",
    approve: "Confirmer",
    decline: "Refuser",
    declineReason: "Motif du refus...",
    confirmDecline: "Confirmer le refus",
    cancelReq: "Annuler",
    statusConfirmed: "Confirmée",
    statusPending: "Demandée",
    statusArbitrage: "En arbitrage",
    statusDeclined: "Refusée",
    statusCancelled: "Annulée",
    seats: "places",
    noEvents: "Aucune manifestation dans cette vue.",
    qrLabel: "Pass QR Accès",
    doorDisplay: "Écran porte",
  },
  en: {
    title: "Clubs & Events",
    sub: "Campus seminars, hackathons, thesis defenses, and student club venues across Sidi Amar.",
    newBtn: "Submit Event Request",
    closeForm: "Cancel",
    tabUpcoming: "Upcoming Events",
    tabMine: "My Requests",
    tabApprovals: "Pending Approvals",
    searchPh: "Search event, club, or hall...",
    evTitle: "Event title",
    evTitlePh: "e.g. Open Source Day · Web & AI Workshop",
    category: "Category",
    organizer: "Club / Organizer",
    organizerPh: "e.g. OSCA · Computer Science Club",
    attendees: "Expected attendees",
    date: "Date",
    start: "Start time",
    duration: "Duration (min)",
    venue: "Select available venue",
    noVenue: "No free venue matches these criteria — reduce seats or adjust time.",
    submit: "Submit Event Request",
    submitting: "Submitting...",
    detailsBtn: "Venue & Pass",
    hideDetails: "Hide",
    approve: "Approve",
    decline: "Decline",
    declineReason: "Reason for declining...",
    confirmDecline: "Confirm Decline",
    cancelReq: "Cancel Request",
    statusConfirmed: "Confirmed",
    statusPending: "Pending Approval",
    statusArbitrage: "Priority Review",
    statusDeclined: "Declined",
    statusCancelled: "Cancelled",
    seats: "seats",
    noEvents: "No events match this view.",
    qrLabel: "Event Venue Pass",
    doorDisplay: "Open door display",
  },
  ar: {
    title: "النوادي والفعاليات",
    sub: "الندوات العلمية، الهاكاثونات، مناقشات التخرج ونشاطات النوادي الطلابية بسيدي عمار.",
    newBtn: "طلب حجز فعالية",
    closeForm: "إلغاء",
    tabUpcoming: "الفعاليات القادمة",
    tabMine: "طلباتي",
    tabApprovals: "بانتظار الموافقة",
    searchPh: "بحث عن فعالية، نادي أو مدرج...",
    evTitle: "عنوان الفعالية",
    evTitlePh: "مثال: يوم البرمجيات المفتوحة · ورشة الذكاء الاصطناعي",
    category: "التصنيف",
    organizer: "النادي / الجهة المنظمة",
    organizerPh: "مثال: نادي الإعلام الآلي",
    attendees: "العدد المتوقع للحضور",
    date: "التاريخ",
    start: "وقت البداية",
    duration: "المدة (دقيقة)",
    venue: "اختر القاعة أو المدرج المتاح",
    noVenue: "لا توجد قاعة متاحة بهذه المواصفات — عدّل العدد أو التوقيت.",
    submit: "إرسال طلب الفعالية",
    submitting: "جاري الإرسال...",
    detailsBtn: "التفاصيل والتصريح",
    hideDetails: "إخفاء",
    approve: "موافقة",
    decline: "رفض",
    declineReason: "سبب الرفض...",
    confirmDecline: "تأكيد الرفض",
    cancelReq: "إلغاء الطلب",
    statusConfirmed: "مؤكدة",
    statusPending: "قيد المراجعة",
    statusArbitrage: "مراجعة الأولوية",
    statusDeclined: "مرفوضة",
    statusCancelled: "ملغاة",
    seats: "مقعد",
    noEvents: "لا توجد فعاليات في هذا القسم.",
    qrLabel: "تصريح القاعة للفعالية",
    doorDisplay: "شاشة القاعة",
  },
};

export default function ClubsEventsPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];
  const isManager = user ? MANAGER_ROLES.includes(user.role) : false;
  const canBookEvent = user?.role !== "N4";

  const [tab, setTab] = useState<EventsTab>("upcoming");
  const [q, setQ] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  // Event builder form state
  const [category, setCategory] = useState("Seminar");
  const [evTitle, setEvTitle] = useState("");
  const [organizer, setOrganizer] = useState("");
  const [attendees, setAttendees] = useState(80);
  const [reqEquip, setReqEquip] = useState<string[]>(["vp"]);
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [timeFrom, setTimeFrom] = useState("13:00");
  const [durationMin, setDurationMin] = useState(120);
  const [selectedRoom, setSelectedRoom] = useState("");

  // Inline card expand & decline state
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [decliningId, setDecliningId] = useState<number | null>(null);
  const [declineMotif, setDeclineMotif] = useState("");

  // Fetch all reservations & extract events
  const { data: allReservations, isLoading } = useQuery({
    queryKey: reservationKeys.list({ eventsView: true }),
    queryFn: () => api.reservations({ usage: "evenement" }),
    refetchInterval: 15_000,
  });

  // Live venue matcher when creating an event
  const { data: matchingVenuesRes } = useQuery({
    queryKey: roomKeys.search({
      eventMatcher: true,
      attendees,
      equip: reqEquip.join(","),
      date,
      timeFrom,
    }),
    queryFn: ({ signal }) =>
      api.search(
        {
          min_capacity: attendees || 1,
          equipment: reqEquip.join(",") || undefined,
          date_from: date,
          time_from: timeFrom,
          for_usage: "evenement",
        },
        signal
      ),
    enabled: formOpen,
  });

  // Also fetch all rooms for location lookup on event cards
  const { data: allRoomsRes } = useQuery({
    queryKey: roomKeys.search({ eventLookup: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const roomMap = useMemo(() => {
    const m = new Map<string, any>();
    (allRoomsRes?.data.rooms ?? []).forEach((r) => m.set(r.code, r));
    return m;
  }, [allRoomsRes]);

  const matchingVenues = useMemo(() => {
    const list = (matchingVenuesRes?.data.rooms ?? []).filter(
      (r) => r.status === "disponible" && !r.reclaimable
    );
    // Prioritize amphis, visio, reunion halls for events, sorted closest fit
    return list.sort((a, b) => {
      const score = (tp: string) => (tp === "amphi" || tp === "visio" ? 0 : 1);
      if (score(a.space_type) !== score(b.space_type)) return score(a.space_type) - score(b.space_type);
      return a.capacity_nom - b.capacity_nom;
    });
  }, [matchingVenuesRes]);

  const activeVenueCode =
    matchingVenues.some((v) => v.code === selectedRoom)
      ? selectedRoom
      : matchingVenues[0]?.code || "";

  const eventsList = useMemo(
    () => (allReservations ?? []).filter((r) => r.usage === "evenement" || r.source === "R6"),
    [allReservations]
  );

  const upcomingEvents = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return eventsList.filter((ev) => {
      if (!["confirmee", "demandee", "arbitrage"].includes(ev.status)) return false;
      if (needle) {
        const hay = `${ev.motive} ${ev.group_name} ${ev.room_code} ${ev.teacher}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [eventsList, q]);

  const myEvents = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return eventsList.filter((ev) => {
      if (ev.demandeur !== user?.login) return false;
      if (needle) {
        const hay = `${ev.motive} ${ev.group_name} ${ev.room_code}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [eventsList, user, q]);

  const pendingApprovals = useMemo(
    () => eventsList.filter((ev) => ev.status === "demandee" || ev.status === "arbitrage"),
    [eventsList]
  );

  const createMut = useMutation({
    mutationFn: () => {
      const startIso = new Date(`${date}T${timeFrom}:00Z`).toISOString();
      const endIso = new Date(new Date(`${date}T${timeFrom}:00Z`).getTime() + durationMin * 60_000).toISOString();
      return api.createReservation(
        {
          room_code: activeVenueCode,
          starts_at: startIso,
          ends_at: endIso,
          usage: "evenement",
          effectif: Number(attendees),
          motive: `[${category}] ${evTitle.trim()}`,
          group_name: organizer.trim() || user?.department || "Student Club",
          teacher: user?.name || "",
          equipment: reqEquip,
          source: "R6",
        },
        `ev-${Date.now()}`
      );
    },
    onSuccess: (res) => {
      toast.success(
        lang === "ar"
          ? `تم إرسال طلب الفعالية في ${res.room_code}`
          : `Event request submitted for ${res.room_code}`
      );
      setEvTitle("");
      setOrganizer("");
      setFormOpen(false);
      setExpandedId(res.id);
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Could not submit event"),
  });

  const decideMut = useMutation({
    mutationFn: (p: { id: number; decision: "confirmee" | "refusee" | "annulee"; motif: string }) =>
      api.decideReservation(p.id, p.decision, p.motif),
    onSuccess: (_, vars) => {
      toast.success(
        vars.decision === "confirmee"
          ? lang === "ar" ? "تم اعتماد الفعالية" : "Event approved"
          : vars.decision === "annulee"
          ? lang === "ar" ? "تم إلغاء الطلب" : "Request cancelled"
          : lang === "ar" ? "تم رفض الطلب" : "Event declined"
      );
      setDecliningId(null);
      setDeclineMotif("");
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || err.detail || "Action failed"),
  });

  const toggleEquip = (k: string) =>
    setReqEquip((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  const statusBadge = (status: Reservation["status"]) => {
    if (status === "confirmee")
      return <span className="rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-100">{t.statusConfirmed}</span>;
    if (status === "demandee")
      return <span className="rounded-full bg-amber-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100">{t.statusPending}</span>;
    if (status === "arbitrage")
      return <span className="rounded-full bg-amber-500/30 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100">{t.statusArbitrage}</span>;
    if (status === "refusee")
      return <span className="rounded-full bg-rose-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-rose-100">{t.statusDeclined}</span>;
    return <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-white/70">{t.statusCancelled}</span>;
  };

  const visibleEvents = tab === "upcoming" ? upcomingEvents : tab === "mine" ? myEvents : pendingApprovals;

  return (
    <div className="space-y-5 pb-12">
      {/* ================= HEADER ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
        </div>

        {canBookEvent && (
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0B141A] shadow-sm transition-colors hover:bg-slate-200"
          >
            {formOpen ? <X className="size-4" /> : <Plus className="size-4" />}
            <span>{formOpen ? t.closeForm : t.newBtn}</span>
          </button>
        )}
      </div>

      {/* ================= SMOOTH INLINE EVENT BUILDER ================= */}
      {formOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeVenueCode) return;
            createMut.mutate();
          }}
          className="animate-auth-enter relative z-20 rounded-2xl border border-white/30 bg-white/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl space-y-4 text-xs"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-white/80">{t.evTitle}</label>
              <input
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder={t.evTitlePh}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 focus:border-white/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.category}</label>
              <GlassSelect
                value={category}
                onChange={setCategory}
                options={CATEGORIES.map((c) => ({ value: c.value, label: lang === "ar" ? c.ar : c.en }))}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-white/80">{t.organizer}</label>
              <input
                required
                value={organizer}
                onChange={(e) => setOrganizer(e.target.value)}
                placeholder={t.organizerPh}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-white/80">{t.attendees}</label>
              <input
                type="number"
                min={5}
                max={250}
                value={attendees}
                onChange={(e) => setAttendees(Number(e.target.value))}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 font-mono text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-white/80">{t.date}</label>
              <input
                type="date"
                dir="ltr"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2.5 py-2 font-mono text-white outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1.5 block text-white/80">{t.start}</label>
                <input
                  type="time"
                  dir="ltr"
                  value={timeFrom}
                  onChange={(e) => setTimeFrom(e.target.value)}
                  className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2 py-2 font-mono text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-white/80">{t.duration}</label>
                <input
                  type="number"
                  step={30}
                  min={60}
                  max={480}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2 py-2 font-mono text-white outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {EQUIPMENTS.map((eq) => {
                const active = reqEquip.includes(eq.key);
                return (
                  <button
                    key={eq.key}
                    type="button"
                    onClick={() => toggleEquip(eq.key)}
                    className={`rounded-full border px-3 py-1 font-medium transition-colors ${
                      active
                        ? "border-white bg-white text-[#0B141A] font-semibold"
                        : "border-white/20 bg-white/[0.06] text-white/80 hover:bg-white/15"
                    }`}
                  >
                    {active ? "✓ " : ""}
                    {lang === "ar" ? eq.ar : eq.en}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Venue Picker */}
          <div className="grid gap-3 sm:grid-cols-3 items-end rounded-xl border border-white/15 bg-black/20 p-3.5">
            <div className="sm:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-teal-200 font-medium">
                <Sparkles className="size-3.5" />
                <span>
                  {t.venue} ({matchingVenues.length})
                </span>
              </label>
              {matchingVenues.length > 0 ? (
                <GlassSelect
                  searchable
                  value={activeVenueCode}
                  onChange={setSelectedRoom}
                  options={matchingVenues.map((v) => ({
                    value: v.code,
                    label: `${v.code} · ${spaceTypeLabel(v.space_type, lang)} · ${v.capacity_nom} ${t.seats} (${v.faculty})`,
                  }))}
                />
              ) : (
                <p className="text-amber-200 py-1.5">{t.noVenue}</p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-white/20 px-4 py-2 text-white/80 hover:bg-white/10"
              >
                {t.closeForm}
              </button>
              <button
                type="submit"
                disabled={createMut.isPending || !activeVenueCode}
                className="rounded-xl bg-white px-5 py-2 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-40"
              >
                {createMut.isPending ? t.submitting : t.submit}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ================= TABS + SEARCH BAR ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/20 bg-white/[0.10] p-1 backdrop-blur-2xl text-xs">
          {(
            [
              ["upcoming", `${t.tabUpcoming} (${upcomingEvents.length})`],
              ["mine", `${t.tabMine} (${myEvents.length})`],
              ...(isManager ? ([["approvals", `${t.tabApprovals} (${pendingApprovals.length})`]] as const) : []),
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTab(val as EventsTab)}
              className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
                tab === val ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 backdrop-blur-xl text-xs w-full sm:w-64">
          <Search className="size-3.5 text-white/50" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.searchPh}
            className="w-full bg-transparent text-white placeholder:text-white/40 outline-none"
          />
        </div>
      </div>

      {/* ================= EVENT CARDS ================= */}
      {isLoading ? (
        <p className="py-10 text-center text-xs text-white/60">...</p>
      ) : visibleEvents.length === 0 ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/65 backdrop-blur-2xl">
          {t.noEvents}
        </div>
      ) : (
        <div className="space-y-3 animate-tab-enter">
          {visibleEvents.map((ev) => {
            const roomInfo = roomMap.get(ev.room_code);
            const isExpanded = expandedId === ev.id;
            const isDeclining = decliningId === ev.id;

            return (
              <div
                key={ev.id}
                className="rounded-2xl border border-white/20 bg-white/[0.11] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {/* Calendar Day Pill */}
                    <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-white/20 bg-white/[0.08] py-1.5 font-mono text-white">
                      <CalendarDays className="size-3.5 text-teal-200 mb-0.5" />
                      <span className="text-[10px] font-semibold">{ev.starts_at.slice(5, 10)}</span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                          {ev.room_code}
                        </span>
                        {statusBadge(ev.status)}
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-white/75">
                          <Clock className="size-3" />
                          {fmtTime(ev.starts_at)} – {fmtTime(ev.ends_at)}
                        </span>
                      </div>

                      <p className="text-sm font-semibold text-white">{ev.motive}</p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/65">
                        {ev.group_name && <span>{ev.group_name}</span>}
                        {ev.teacher && <span>· {ev.teacher}</span>}
                        <span className="inline-flex items-center gap-1 font-mono text-white/80">
                          <Users className="size-3" /> {ev.effectif} {t.seats}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isManager && (ev.status === "demandee" || ev.status === "arbitrage") && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            decideMut.mutate({ id: ev.id, decision: "confirmee", motif: "Approved" })
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-400 px-3 py-1.5 font-semibold text-[#0B141A] hover:bg-emerald-300"
                        >
                          <Check className="size-3.5" />
                          <span>{t.approve}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDecliningId(isDeclining ? null : ev.id)}
                          className="rounded-xl border border-rose-300/35 bg-rose-500/20 px-3 py-1.5 font-semibold text-rose-100 hover:bg-rose-500/30"
                        >
                          {t.decline}
                        </button>
                      </>
                    )}

                    {ev.demandeur === user?.login && ev.status !== "annulee" && ev.status !== "refusee" && (
                      <button
                        type="button"
                        onClick={() =>
                          decideMut.mutate({ id: ev.id, decision: "annulee", motif: "Cancelled by requester" })
                        }
                        className="rounded-xl border border-white/20 bg-white/[0.06] px-3 py-1.5 text-rose-200 hover:bg-rose-500/20"
                      >
                        {t.cancelReq}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : ev.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.08] px-3 py-1.5 font-medium text-white hover:bg-white/15"
                    >
                      <QrCode className="size-3.5" />
                      <span>{isExpanded ? t.hideDetails : t.detailsBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Inline Decline Reason Form */}
                {isDeclining && (
                  <div className="animate-auth-enter flex flex-wrap items-center gap-2 rounded-xl border border-rose-300/30 bg-black/25 p-3">
                    <input
                     
                      value={declineMotif}
                      onChange={(e) => setDeclineMotif(e.target.value)}
                      placeholder={t.declineReason}
                      className="flex-1 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-white placeholder:text-white/40 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!declineMotif.trim()) {
                          toast.error(t.declineReason);
                          return;
                        }
                        decideMut.mutate({ id: ev.id, decision: "refusee", motif: declineMotif });
                      }}
                      className="rounded-lg bg-rose-500 px-3.5 py-1.5 font-semibold text-white"
                    >
                      {t.confirmDecline}
                    </button>
                  </div>
                )}

                {/* Smooth Inline Venue Details & QR Pass */}
                {isExpanded && (
                  <div className="animate-auth-enter flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-3.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-teal-200 font-medium">
                        <MapPin className="size-3.5" />
                        <span>
                          {roomInfo ? `${roomInfo.faculty} · ${roomInfo.bloc}` : ev.department}
                        </span>
                      </div>
                      <p className="text-white/75">
                        {fmtDate(ev.starts_at)} · {fmtTime(ev.starts_at)} – {fmtTime(ev.ends_at)}
                      </p>
                      {ev.refus_motif && (
                        <p className="text-rose-200 font-medium">{ev.refus_motif}</p>
                      )}
                      <button
                        type="button"
                        onClick={() => window.open(`/salles/${ev.room_code}/porte`, "_blank")}
                        className="font-semibold text-teal-300 hover:underline"
                      >
                        {t.doorDisplay} &rarr;
                      </button>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.06] p-2.5">
                      <div className="rounded-lg bg-white p-1">
                        <QRCodeView value={`${window.location.origin}/verify/${ev.qr_token}`} size={74} />
                      </div>
                      <div>
                        <p className="font-semibold text-white">{t.qrLabel}</p>
                        <p className="font-mono text-[10px] text-white/65">{ev.qr_token}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}