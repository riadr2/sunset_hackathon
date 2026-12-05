import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CheckCircle2, Clock, DoorOpen, Eye, Users, Wrench, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDateTime, fmtDzd, fmtTime } from "@/shared/lib/format";
import { floorLabel, spaceTypeLabel } from "@/shared/lib/labels";
import { reservationKeys, roomKeys, ticketKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { QRCodeView } from "@/shared/ui/qrcode";
import { MANAGER_ROLES, type RankedRoom, type Reservation } from "@/shared/types/api";
import { useSession } from "@/stores/session";

const ALL_USAGES = [
  { value: "cours_regulier", fr: "Cours régulier (Priorité 1)", en: "Regular Class (Priority 1)", ar: "درس نظامي (أولوية 1)" },
  { value: "examen", fr: "Examen / Soutenance (Priorité 2)", en: "Exam / Defense (Priority 2)", ar: "امتحان أو مناقشة (أولوية 2)" },
  { value: "evenement", fr: "Manifestation / Club (Priorité 3)", en: "Seminar / Club Event (Priority 3)", ar: "ندوة أو نشاط نادي (أولوية 3)" },
  { value: "reunion", fr: "Réunion (Priorité 4)", en: "Meeting (Priority 4)", ar: "اجتماع (أولوية 4)" },
  { value: "usage_libre", fr: "Usage libre (Priorité 5)", en: "Open Study / Club Use (Priority 5)", ar: "استعمال حر (أولوية 5)" },
];

const SETUPS = [
  { value: "Lecture", fr: "Disposition Cours", en: "Standard Lecture", ar: "ترتيب محاضرة" },
  { value: "Exam 50%", fr: "Espacement Examen (50%)", en: "Exam Spacing (50%)", ar: "تباعد امتحانات (50%)" },
  { value: "Workshop", fr: "Atelier / Groupes", en: "Workshop / Group Tables", ar: "ورشة عمل" },
  { value: "Conference", fr: "Conférence / Séminaire", en: "Conference / Seminar", ar: "مؤتمر / ندوة" },
];

const REQ_EQUIP = [
  { key: "vp", fr: "VP", en: "Projector", ar: "عارض" },
  { key: "tbi", fr: "TBI", en: "TBI", ar: "سبورة ذكية" },
  { key: "clim", fr: "Clim", en: "A/C", ar: "تكييف" },
  { key: "pmr", fr: "Accès PMR", en: "PMR", ar: "ولوج سهل" },
  { key: "reseau", fr: "Réseau", en: "Wi-Fi", ar: "شبكة" },
];

export type CardExpandedMode = null | "inspect" | "book";

export function InlineRoomCard({
  room,
  expandedMode,
  onToggleMode,
  initialDate,
  initialTime,
  initialUsage,
}: {
  room: RankedRoom;
  expandedMode: CardExpandedMode;
  onToggleMode: (mode: CardExpandedMode) => void;
  initialDate: string;
  initialTime: string;
  initialUsage?: string;
}) {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const isManager = user ? MANAGER_ROLES.includes(user.role) : false;

  const isMaint = room.status === "maintenance";
  const isReclaimable = room.slot_state === "reclaimable" || !!room.reclaimable;
  const isBusy = room.slot_state === "occupe" || (!room.slot_state && !room.free_now && !isReclaimable);

  const allowedUsages = ALL_USAGES.filter((u) => {
    if (user?.role === "A1") return ["usage_libre", "evenement", "reunion"].includes(u.value);
    if (user?.role === "N4") return ["reunion", "usage_libre"].includes(u.value);
    return true;
  });

  const [usage, setUsage] = useState(
    initialUsage && allowedUsages.some((u) => u.value === initialUsage)
      ? initialUsage
      : allowedUsages[0]?.value || "reunion"
  );
  const [setupLayout, setSetupLayout] = useState("Lecture");
  const [effectif, setEffectif] = useState<number>(Math.min(35, room.capacity_nom));
  const [motive, setMotive] = useState("");
  const [targetRoom, setTargetRoom] = useState(room.code);
  const [reqEquipment, setReqEquipment] = useState<string[]>([]);
  const [date, setDate] = useState(initialDate);
  const [timeFrom, setTimeFrom] = useState(initialTime || "09:30");
  const [durationMin, setDurationMin] = useState(90);
  const [isSeries, setIsSeries] = useState(false);
  const [weeks, setWeeks] = useState(6);

  const [conflictData, setConflictData] = useState<any>(null);
  const [confirmedRes, setConfirmedRes] = useState<Reservation | null>(null);
  const [seriesResult, setSeriesResult] = useState<any>(null);
  const [resolvedWeeks, setResolvedWeeks] = useState<Record<number, string>>({});

  const { data: roomDetail } = useQuery({
    queryKey: roomKeys.detail(room.code),
    queryFn: () => api.room(room.code),
    enabled: expandedMode === "inspect",
  });

  const { data: roomTickets = [] } = useQuery({
    queryKey: ticketKeys.list({ room_code: room.code }),
    queryFn: () => api.tickets({ room_code: room.code }),
    enabled: expandedMode === "inspect" && isManager,
  });

  const toggleReqEq = (k: string) =>
    setReqEquipment((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  const bookMut = useMutation({
    mutationFn: () => {
      const startIso = new Date(`${date}T${timeFrom}:00Z`).toISOString();
      const endIso = new Date(new Date(`${date}T${timeFrom}:00Z`).getTime() + durationMin * 60_000).toISOString();
      const baseTitle = motive.trim() || (lang === "ar" ? "حصة دراسية" : lang === "fr" ? "Séance campus" : "Campus session");
      const fullMotive = setupLayout === "Lecture" ? baseTitle : `${baseTitle} [${setupLayout}]`;
      const payload = {
        room_code: targetRoom,
        starts_at: startIso,
        ends_at: endIso,
        usage,
        effectif: Number(effectif),
        motive: fullMotive,
        group_name: "Group A",
        teacher: user?.name || "",
        equipment: reqEquipment,
      };
      if (isSeries) {
        return api.createSeries({ ...payload, weeks: Number(weeks), source: "UI" });
      }
      return api.createReservation(payload, `ui-${Date.now()}`);
    },
    onSuccess: (res: any) => {
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.stats() });
      setConflictData(null);

      if (isSeries) {
        setSeriesResult(res);
        setResolvedWeeks({});
        toast.success(
          lang === "ar"
            ? `تم حجز ${res.created?.length ?? 0} حصص`
            : lang === "fr"
            ? `${res.created?.length ?? 0} occurrences réservées (RE-07)`
            : `${res.created?.length ?? 0} recurring sessions booked`
        );
      } else {
        setConfirmedRes(res as Reservation);
        toast.success(
          res.status === "arbitrage"
            ? lang === "fr"
              ? "Arbitrage déclenché (RE-04)"
              : lang === "ar"
              ? "طلب ذو أولوية — تحكيم"
              : "Arbitration opened (RE-04)"
            : lang === "ar"
            ? `تم تسجيل الحجز #${res.id}`
            : lang === "fr"
            ? `Réservation #${res.id} enregistrée`
            : `Booking #${res.id} submitted`
        );
      }
    },
    onError: (err: any) => {
      if (err.status === 409 && err.detail) setConflictData(err.detail);
      else toast.error(err.detail?.message || err.detail || "Booking failed");
    },
  });

  const resolveConflictMut = useMutation({
    mutationFn: ({ week, alt }: { week: number; alt: any }) =>
      api.createReservation({
        room_code: alt.room_code,
        starts_at: alt.starts_at,
        ends_at: alt.ends_at,
        usage,
        effectif: Number(effectif),
        motive: motive.trim() || (lang === "fr" ? `Résolution série S${week}` : `Series W${week} resolution`),
        group_name: "Group A",
        teacher: user?.name || "",
        equipment: reqEquipment,
        source: "UI",
      }).then((res) => ({ week, alt, res })),
    onSuccess: ({ week, alt }) => {
      setResolvedWeeks((prev) => ({ ...prev, [week]: alt.room_code }));
      toast.success(
        lang === "fr"
          ? `Conflit S${week} résolu -> ${alt.room_code}`
          : `Week ${week} conflict resolved -> ${alt.room_code}`
      );
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Could not resolve conflict"),
  });

  const applyAlternative = (alt: any) => {
    setTargetRoom(alt.room_code);
    if (alt.starts_at) {
      setDate(alt.starts_at.slice(0, 10));
      setTimeFrom(alt.starts_at.slice(11, 16));
    }
    setConflictData(null);
  };

  return (
    <div
      className={`rounded-2xl border transition-all duration-300 backdrop-blur-2xl ${
        expandedMode
          ? "border-white/35 bg-white/[0.18] shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.32)]"
          : "border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] hover:bg-white/[0.15]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-white">{room.code}</span>
            <span className="rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white">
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
              {isMaint
                ? lang === "ar" ? "صيانة" : "Maintenance"
                : isReclaimable
                ? lang === "ar" ? `قابلة للاسترجاع (${room.occupant_usage})` : lang === "fr" ? `Prioritaire sur ${room.occupant_usage}` : `Reclaimable · Held by ${room.occupant_usage}`
                : isBusy
                ? lang === "ar" ? "قيد الاستخدام" : lang === "fr" ? "Occupée" : "In use"
                : lang === "ar" ? "متاحة" : lang === "fr" ? "Disponible" : "Available"}
            </span>
            {room.fit_pct != null && (
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  room.fit_pct >= 75
                    ? "border border-emerald-300/35 bg-emerald-500/20 text-emerald-200"
                    : room.fit_pct >= 45
                    ? "border border-sky-300/35 bg-sky-500/20 text-sky-200"
                    : "border border-amber-300/35 bg-amber-500/20 text-amber-200"
                }`}
              >
                {room.fit_pct}%{" "}
                {room.fit_pct >= 75
                  ? lang === "ar" ? "تطابق مثالي" : lang === "fr" ? "Optimal" : "Optimal Fit"
                  : room.fit_pct >= 45
                  ? lang === "ar" ? "جيد" : lang === "fr" ? "Adaptée" : "Good Fit"
                  : lang === "ar" ? "أكبر من الحاجة" : lang === "fr" ? "Surdimensionnée" : "Over-sized"}
              </span>
            )}
            {room.free_now && room.free_until && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-200">
                <Clock className="size-3" /> {lang === "ar" ? "حتى" : lang === "fr" ? "jusqu'à" : "until"} {fmtTime(room.free_until)}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
            <span>
              {room.faculty} · {room.department} · {room.bloc || room.building_code} · {floorLabel(room.floor, lang)}
            </span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-white">
              <Users className="size-3" /> {room.capacity_nom} {lang === "ar" ? "مقعد" : "places"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {room.equipment?.vp && (
              <span className="rounded-md border border-sky-300/30 bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-200">
                {lang === "ar" ? "عارض ضوئي" : lang === "fr" ? "Vidéoprojecteur" : "Projector"}
              </span>
            )}
            {room.equipment?.tbi && (
              <span className="rounded-md border border-violet-300/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-200">
                TBI
              </span>
            )}
            {room.equipment?.clim && (
              <span className="rounded-md border border-cyan-300/30 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-medium text-cyan-200">
                {lang === "ar" ? "تكييف" : "Clim"}
              </span>
            )}
            {room.equipment?.pmr && (
              <span className="rounded-md border border-emerald-300/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                {lang === "ar" ? "ولوج PMR" : lang === "fr" ? "Accès PMR" : "PMR Step-Free"}
              </span>
            )}
            {room.equipment?.reseau && (
              <span className="rounded-md border border-blue-300/30 bg-blue-500/15 px-2 py-0.5 text-[10px] font-medium text-blue-200">
                {lang === "ar" ? "شبكة" : lang === "fr" ? "Réseau" : "Wi-Fi"}
              </span>
            )}
            {room.equipment?.whiteboard && (
              <span className="rounded-md border border-teal-300/30 bg-teal-500/15 px-2 py-0.5 text-[10px] font-medium text-teal-200">
                {lang === "ar" ? "سبورة بيضاء" : lang === "fr" ? "Tableau blanc" : "Whiteboard"}
              </span>
            )}
            {room.equipment?.chalkboard && (
              <span className="rounded-md border border-amber-300/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                {lang === "ar" ? "سبورة طباشير" : lang === "fr" ? "Tableau noir" : "Chalkboard"}
              </span>
            )}
            {room.software_tags &&
              room.software_tags
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
                .map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-indigo-300/30 bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] text-indigo-200"
                  >
                    {tag}
                  </span>
                ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs shrink-0">
          <button
            type="button"
            disabled={isMaint && !isManager}
            onClick={() => {
              setConfirmedRes(null);
              setSeriesResult(null);
              setConflictData(null);
              onToggleMode(expandedMode === "book" ? null : "book");
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold transition-colors disabled:opacity-40 ${
              expandedMode === "book"
                ? "bg-teal-300 text-[#041D24]"
                : "bg-white text-[#0B141A] hover:bg-slate-200"
            }`}
          >
            <CalendarPlus className="size-3.5" />
            <span>{lang === "ar" ? "حجز" : lang === "fr" ? "Réserver" : "Book"}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleMode(expandedMode === "inspect" ? null : "inspect")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-medium transition-colors ${
              expandedMode === "inspect"
                ? "border-white bg-white/25 text-white"
                : "border-white/20 bg-white/[0.07] text-white/85 hover:bg-white/15"
            }`}
          >
            <Eye className="size-3.5" />
            <span>{lang === "ar" ? "معاينة" : lang === "fr" ? "Fiche salle" : "Inspect"}</span>
          </button>
        </div>
      </div>

      {expandedMode && (
        <div className="animate-auth-enter border-t border-white/15 bg-black/20 px-4 py-4 sm:px-5 rounded-b-2xl space-y-4">
          {expandedMode === "inspect" ? (
            <div className="space-y-4 text-xs">
              <div className="grid gap-5 md:grid-cols-3">
                <div className="md:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-teal-200">
                      {lang === "ar" ? "البطاقة التقنية والتجهيزات" : lang === "fr" ? "Fiche technique & équipements (SA-02)" : "Room Specifications & Equipment"}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleMode(null)}
                      className="rounded p-1 text-white/70 hover:text-white"
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono">
                    <div className="rounded-xl border border-white/15 bg-white/[0.06] p-2.5">
                      <span className="block text-[10px] text-white/70 uppercase">{lang === "fr" ? "Capacité" : "Capacity"}</span>
                      <span className="font-semibold text-white">{room.capacity_nom} / {room.capacity_max}</span>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-white/[0.06] p-2.5">
                      <span className="block text-[10px] text-white/70 uppercase">{lang === "fr" ? "Surface" : "Area"}</span>
                      <span className="font-semibold text-white">{room.surface_m2} m²</span>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-white/[0.06] p-2.5">
                      <span className="block text-[10px] text-white/70 uppercase">{lang === "fr" ? "Responsable" : "Manager"}</span>
                      <span className="font-semibold text-white truncate block">{room.manager}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {Object.entries(room.equipment).map(([k, ok]) => (
                      <span
                        key={k}
                        className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] uppercase ${
                          ok
                            ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                            : "border-white/15 bg-white/[0.03] text-white/55"
                        }`}
                      >
                        {ok ? "✓ " : ""}
                        {({ vp: "VP", whiteboard: "Tableau blanc", chalkboard: "Tableau noir", tbi: "TBI", clim: "Clim", pmr: "Accès PMR", reseau: "Réseau" } as Record<string, string>)[k] || k}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3.5 rounded-xl border border-white/15 bg-white/[0.06] p-3">
                  <div className="rounded-lg bg-white p-1 shrink-0">
                    <QRCodeView value={`${window.location.origin}/salles/${room.code}/porte`} size={78} />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <p className="font-mono text-[11px] font-bold text-white">QR PORTE</p>
                    <button
                      type="button"
                      onClick={() => window.open(`/salles/${room.code}/porte`, "_blank")}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-300 hover:underline"
                    >
                      <DoorOpen className="size-3.5" />
                      <span>{lang === "ar" ? "فتح شاشة الباب" : lang === "fr" ? "Page porte publique" : "Open kiosk"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* MA-05 Maintenance History & Cumulative Costs */}
              {isManager && (
                <div className="rounded-xl border border-white/15 bg-black/25 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-teal-200">
                      <Wrench className="size-3.5" />
                      {lang === "ar"
                        ? "سجل الصيانة والتكاليف (MA-05)"
                        : lang === "fr"
                        ? "Historique des interventions & coûts cumulés (MA-05)"
                        : "Maintenance History & Cumulative Cost (MA-05)"}
                    </span>
                    <span className="font-mono font-bold text-amber-200">
                      {fmtDzd(roomDetail?.total_maintenance_cost_dzd ?? 0)}
                    </span>
                  </div>
                  {roomTickets.length === 0 ? (
                    <p className="text-[11px] text-white/65">
                      {lang === "fr" ? "Aucune intervention enregistrée pour ce local." : "No maintenance interventions recorded."}
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {roomTickets.map((tk) => (
                        <div key={tk.number} className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-b border-white/5 pb-1 last:border-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-white">{tk.number}</span>
                            <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] uppercase text-white/90">{tk.status}</span>
                            <span className="text-white/80 truncate">{tk.description}</span>
                          </div>
                          <span className="font-mono text-white/80 shrink-0">
                            {tk.final_cost_dzd > 0 ? fmtDzd(tk.final_cost_dzd) : tk.quote_dzd > 0 ? fmtDzd(tk.quote_dzd) : "—"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : confirmedRes ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-emerald-200">
                  <CheckCircle2 className="size-4" />
                  <span>
                    #{confirmedRes.id} · {confirmedRes.room_code} · {fmtDateTime(confirmedRes.starts_at)} ({confirmedRes.status})
                  </span>
                </div>
                <button type="button" onClick={() => onToggleMode(null)} className="text-white/70 hover:text-white">
                  <X className="size-4" />
                </button>
              </div>

              {/* W1 Timestamped Workflow Timeline */}
              <div className="rounded-xl border border-white/15 bg-black/25 p-3 space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-teal-200">
                  {lang === "fr" ? "Timeline Workflow W1 (horodatée)" : "Workflow W1 Timeline"}
                </p>
                <div className="space-y-1 border-s-2 border-white/20 ps-3">
                  {(confirmedRes.workflow_timeline || []).map((st, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={st.done ? "font-medium text-emerald-200" : "text-white/65"}>
                        {st.done ? "✓ " : "○ "}
                        {st.step} {st.actor ? `(${st.actor})` : ""}
                      </span>
                      <span className="font-mono text-[10px] text-white/70">
                        {st.at ? fmtDateTime(st.at) : "À venir"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.06] p-3">
                <div className="rounded-lg bg-white p-1">
                  <QRCodeView value={`${window.location.origin}/verify/${confirmedRes.qr_token}`} size={72} />
                </div>
                <div>
                  <p className="font-mono font-bold text-white">{confirmedRes.qr_token}</p>
                  <a href={`/verify/${confirmedRes.qr_token}`} target="_blank" rel="noreferrer" className="text-teal-300 hover:underline">
                    {lang === "ar" ? "التحقق من التصريح" : lang === "fr" ? "Vérifier le pass QR (RE-08)" : "Verify QR pass"} &rarr;
                  </a>
                </div>
              </div>
            </div>
          ) : seriesResult ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-200">
                  {seriesResult.created.length} {lang === "fr" ? "occurrences réservées" : "sessions booked"} ·{" "}
                  {seriesResult.conflicts.length} {lang === "fr" ? "conflit(s) listé(s) (RE-07)" : "conflict(s)"}
                </span>
                <button type="button" onClick={() => onToggleMode(null)} className="rounded-lg bg-white px-3 py-1 font-semibold text-[#0B141A]">
                  {lang === "fr" ? "Fermer" : "Done"}
                </button>
              </div>

              {seriesResult.conflicts.length > 0 && (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {seriesResult.conflicts.map((c: any) => {
                    const resolvedRoom = resolvedWeeks[c.week];
                    return (
                      <div key={c.week} className="rounded-xl border border-amber-300/35 bg-amber-500/15 p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-amber-100">
                            {lang === "fr" ? `Semaine ${c.week}` : `Week ${c.week}`} · {fmtDateTime(c.starts_at)}
                          </span>
                          {resolvedRoom ? (
                            <span className="rounded-full bg-emerald-500/30 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-100">
                              ✓ {resolvedRoom}
                            </span>
                          ) : (
                            <span className="text-[11px] text-white/80">{c.reason}</span>
                          )}
                        </div>
                        {!resolvedRoom && c.alternatives?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {c.alternatives.map((alt: any, idx: number) => (
                              <button
                                key={idx}
                                type="button"
                                disabled={resolveConflictMut.isPending}
                                onClick={() => resolveConflictMut.mutate({ week: c.week, alt })}
                                className="rounded-lg border border-white/25 bg-black/30 px-2.5 py-1 font-mono text-[11px] text-teal-200 hover:bg-white/20"
                              >
                                {lang === "fr" ? "Affecter" : "Assign"} {alt.room_code} ({alt.starts_at?.slice(11, 16)})
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                bookMut.mutate();
              }}
              className="space-y-3.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-teal-200">
                  {lang === "ar" ? `طلب حجز القاعة ${targetRoom}` : lang === "fr" ? `Réserver ${targetRoom}` : `Reserve ${targetRoom}`}
                </span>
                <button type="button" onClick={() => onToggleMode(null)} className="rounded p-1 text-white/70 hover:text-white">
                  <X className="size-4" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-white/80">{lang === "ar" ? "موضوع الحجز" : lang === "fr" ? "Motif" : "Session title"}</label>
                  <input
                    required
                    value={motive}
                    onChange={(e) => setMotive(e.target.value)}
                    placeholder={lang === "ar" ? "مثال: حصة تعويضية" : lang === "fr" ? "ex : Rattrapage Algo" : "e.g. Algorithms makeup"}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/50 focus:border-white/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/80">{lang === "ar" ? "نوع النشاط" : lang === "fr" ? "Type d'usage" : "Booking type"}</label>
                  <GlassSelect
                    value={usage}
                    onChange={setUsage}
                    options={allowedUsages.map((u) => ({ value: u.value, label: u[lang] }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/80">{lang === "ar" ? "الترتيب" : lang === "fr" ? "Disposition" : "Setup"}</label>
                  <GlassSelect
                    value={setupLayout}
                    onChange={setSetupLayout}
                    options={SETUPS.map((s) => ({ value: s.value, label: s[lang] }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="mb-1 block text-white/80">{lang === "ar" ? `العدد (أقصى ${room.capacity_max})` : lang === "fr" ? `Effectif (max ${room.capacity_max})` : `Seats (max ${room.capacity_max})`}</label>
                  <input
                    type="number"
                    min={1}
                    value={effectif}
                    onChange={(e) => setEffectif(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/80">{lang === "ar" ? "التاريخ" : "Date"}</label>
                  <input
                    type="date"
                    dir="ltr"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/80">{lang === "ar" ? "البداية" : lang === "fr" ? "Début" : "Start"}</label>
                  <input
                    type="time"
                    dir="ltr"
                    value={timeFrom}
                    onChange={(e) => setTimeFrom(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/80">{lang === "ar" ? "المدة (د)" : lang === "fr" ? "Durée (min)" : "Duration (min)"}</label>
                  <input
                    type="number"
                    step={15}
                    min={30}
                    max={360}
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 font-mono text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-white/75 me-1">
                  {lang === "fr" ? "Équipements requis :" : lang === "ar" ? "التجهيزات المطلوبة :" : "Required:"}
                </span>
                {REQ_EQUIP.map((eq) => {
                  const active = reqEquipment.includes(eq.key);
                  return (
                    <button
                      key={eq.key}
                      type="button"
                      onClick={() => toggleReqEq(eq.key)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                        active ? "border-white bg-white text-[#0B141A] font-semibold" : "border-white/20 bg-white/[0.06] text-white/80 hover:bg-white/15"
                      }`}
                    >
                      {active ? "✓ " : ""}{eq[lang]}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-white/85">
                    <input type="checkbox" checked={isSeries} onChange={(e) => setIsSeries(e.target.checked)} />
                    <span>{lang === "ar" ? "تكرار أسبوعي" : lang === "fr" ? "Série hebdomadaire (RE-07)" : "Repeat weekly"}</span>
                  </label>
                  {isSeries && (
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={weeks}
                      onChange={(e) => setWeeks(Number(e.target.value))}
                      className="w-16 rounded-lg border border-white/20 bg-white/10 px-2 py-1 font-mono text-white"
                    />
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleMode(null)}
                    className="rounded-xl border border-white/20 px-3.5 py-2 text-white/80 hover:bg-white/10"
                  >
                    {lang === "ar" ? "إلغاء" : lang === "fr" ? "Annuler" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    disabled={bookMut.isPending}
                    className="rounded-xl bg-white px-4 py-2 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-50"
                  >
                    {bookMut.isPending
                      ? lang === "ar" ? "جاري التحقق..." : lang === "fr" ? "Vérification..." : "Checking..."
                      : lang === "ar" ? "تأكيد الحجز" : lang === "fr" ? "Confirmer" : "Confirm booking"}
                  </button>
                </div>
              </div>

              {conflictData && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-3 space-y-2">
                  <p className="font-semibold text-amber-200">{conflictData.message}</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    {(conflictData.alternatives || []).slice(0, 3).map((alt: any, idx: number) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => applyAlternative(alt)}
                        className="rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-start hover:border-white/40"
                      >
                        <span className="block font-mono font-bold text-teal-300">{alt.room_code}</span>
                        <span className="block text-[10px] text-white/75 truncate">{alt.why}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      )}
    </div>
  );
}
