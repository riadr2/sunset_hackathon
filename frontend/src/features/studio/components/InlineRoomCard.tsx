import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CheckCircle2, Clock, DoorOpen, Eye, Users, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDateTime, fmtTime } from "@/shared/lib/format";
import { floorLabel, spaceTypeLabel } from "@/shared/lib/labels";
import { reservationKeys, roomKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { QRCodeView } from "@/shared/ui/qrcode";
import type { RankedRoom, Reservation } from "@/shared/types/api";
import { useSession } from "@/stores/session";

const ALL_USAGES = [
  { value: "cours_regulier", en: "Regular Class (Priority 1)", ar: "درس نظامي (أولوية 1)" },
  { value: "examen", en: "Exam / Defense (Priority 2)", ar: "امتحان أو مناقشة (أولوية 2)" },
  { value: "evenement", en: "Seminar / Club Event (Priority 3)", ar: "ندوة أو نشاط نادي (أولوية 3)" },
  { value: "reunion", en: "Meeting (Priority 4)", ar: "اجتماع (أولوية 4)" },
  { value: "usage_libre", en: "Open Study / Club Use (Priority 5)", ar: "استعمال حر (أولوية 5)" },
];

const SETUPS = [
  { value: "Lecture", en: "Standard Lecture", ar: "ترتيب محاضرة" },
  { value: "Exam 50%", en: "Exam Spacing (50%)", ar: "تباعد امتحانات (50%)" },
  { value: "Workshop", en: "Workshop / Group Tables", ar: "ورشة عمل" },
  { value: "Conference", en: "Conference / Seminar", ar: "مؤتمر / ندوة" },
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
  const [date, setDate] = useState(initialDate);
  const [timeFrom, setTimeFrom] = useState(initialTime || "09:30");
  const [durationMin, setDurationMin] = useState(90);
  const [isSeries, setIsSeries] = useState(false);
  const [weeks, setWeeks] = useState(6);

  const [conflictData, setConflictData] = useState<any>(null);
  const [confirmedRes, setConfirmedRes] = useState<Reservation | null>(null);
  const [seriesResult, setSeriesResult] = useState<any>(null);

  const bookMut = useMutation({
    mutationFn: () => {
      const startIso = new Date(`${date}T${timeFrom}:00Z`).toISOString();
      const endIso = new Date(new Date(`${date}T${timeFrom}:00Z`).getTime() + durationMin * 60_000).toISOString();
      const baseTitle = motive.trim() || (lang === "ar" ? "حصة دراسية" : "Campus session");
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
        equipment: [],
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
        toast.success(lang === "ar" ? `تم حجز ${res.created?.length ?? 0} حصص` : `${res.created?.length ?? 0} recurring sessions booked`);
      } else {
        setConfirmedRes(res as Reservation);
        toast.success(lang === "ar" ? `تم تسجيل الحجز #${res.id}` : `Booking #${res.id} submitted`);
      }
    },
    onError: (err: any) => {
      if (err.status === 409 && err.detail) setConflictData(err.detail);
      else toast.error(err.detail?.message || err.detail || "Booking failed");
    },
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
                ? lang === "ar" ? `قابلة للاسترجاع (${room.occupant_usage})` : `Reclaimable · Held by ${room.occupant_usage}`
                : isBusy
                ? lang === "ar" ? "قيد الاستخدام" : "In use"
                : lang === "ar" ? "متاحة" : "Available"}
            </span>
            {room.free_now && room.free_until && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-200">
                <Clock className="size-3" /> {lang === "ar" ? "حتى" : "until"} {fmtTime(room.free_until)}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/75">
            <span>
              {room.faculty} · {room.department} · {room.bloc || room.building_code} · {floorLabel(room.floor, lang)}
            </span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-white">
              <Users className="size-3" /> {room.capacity_nom} {lang === "ar" ? "مقعد" : "seats"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs shrink-0">
          <button
            type="button"
            disabled={isMaint}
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
            <span>{lang === "ar" ? "حجز" : "Book"}</span>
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
            <span>{lang === "ar" ? "معاينة" : "Inspect"}</span>
          </button>
        </div>
      </div>

      {expandedMode && (
        <div className="animate-auth-enter border-t border-white/15 bg-black/20 px-4 py-4 sm:px-5 rounded-b-2xl">
          {expandedMode === "inspect" ? (
            <div className="grid gap-5 md:grid-cols-3 text-xs">
              <div className="md:col-span-2 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-teal-200">
                    {lang === "ar" ? "البطاقة التقنية والتجهيزات" : "Room Specifications & Equipment"}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleMode(null)}
                    className="rounded p-1 text-white/55 hover:text-white"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div className="rounded-xl border border-white/15 bg-white/[0.06] p-2.5">
                    <span className="block text-[10px] text-white/55 uppercase">Capacity</span>
                    <span className="font-semibold text-white">{room.capacity_nom} / {room.capacity_max}</span>
                  </div>
                  <div className="rounded-xl border border-white/15 bg-white/[0.06] p-2.5">
                    <span className="block text-[10px] text-white/55 uppercase">Area</span>
                    <span className="font-semibold text-white">{room.surface_m2} m²</span>
                  </div>
                  <div className="rounded-xl border border-white/15 bg-white/[0.06] p-2.5">
                    <span className="block text-[10px] text-white/55 uppercase">Manager</span>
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
                          : "border-white/10 bg-white/[0.03] text-white/35"
                      }`}
                    >
                      {ok ? "✓ " : ""}{k}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-xl border border-white/15 bg-white/[0.06] p-3">
                <div className="rounded-lg bg-white p-1 shrink-0">
                  <QRCodeView value={`${window.location.origin}/salles/${room.code}/porte`} size={78} />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <p className="font-mono text-[11px] font-bold text-white">DOOR DISPLAY</p>
                  <button
                    type="button"
                    onClick={() => window.open(`/salles/${room.code}/porte`, "_blank")}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-300 hover:underline"
                  >
                    <DoorOpen className="size-3.5" />
                    <span>{lang === "ar" ? "فتح شاشة الباب" : "Open kiosk"}</span>
                  </button>
                </div>
              </div>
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
                <button type="button" onClick={() => onToggleMode(null)} className="text-white/60 hover:text-white">
                  <X className="size-4" />
                </button>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.06] p-3">
                <div className="rounded-lg bg-white p-1">
                  <QRCodeView value={`${window.location.origin}/verify/${confirmedRes.qr_token}`} size={72} />
                </div>
                <div>
                  <p className="font-mono font-bold text-white">{confirmedRes.qr_token}</p>
                  <a href={`/verify/${confirmedRes.qr_token}`} target="_blank" rel="noreferrer" className="text-teal-300 hover:underline">
                    {lang === "ar" ? "التحقق من التصريح" : "Verify QR pass"} &rarr;
                  </a>
                </div>
              </div>
            </div>
          ) : seriesResult ? (
            <div className="flex items-center justify-between text-xs text-emerald-200">
              <span>{seriesResult.created.length} sessions booked · {seriesResult.conflicts.length} conflict(s).</span>
              <button type="button" onClick={() => onToggleMode(null)} className="rounded-lg bg-white px-3 py-1 font-semibold text-[#0B141A]">
                Done
              </button>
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
                  {lang === "ar" ? `طلب حجز القاعة ${targetRoom}` : `Reserve ${targetRoom}`}
                </span>
                <button type="button" onClick={() => onToggleMode(null)} className="rounded p-1 text-white/55 hover:text-white">
                  <X className="size-4" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-white/75">{lang === "ar" ? "موضوع الحجز" : "Session title"}</label>
                  <input
                    required
                    value={motive}
                    onChange={(e) => setMotive(e.target.value)}
                    placeholder={lang === "ar" ? "مثال: حصة تعويضية" : "e.g. Algorithms makeup"}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 focus:border-white/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">{lang === "ar" ? "نوع النشاط" : "Booking type"}</label>
                  <GlassSelect
                    value={usage}
                    onChange={setUsage}
                    options={allowedUsages.map((u) => ({ value: u.value, label: lang === "ar" ? u.ar : u.en }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">{lang === "ar" ? "الترتيب" : "Setup"}</label>
                  <GlassSelect
                    value={setupLayout}
                    onChange={setSetupLayout}
                    options={SETUPS.map((s) => ({ value: s.value, label: lang === "ar" ? s.ar : s.en }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="mb-1 block text-white/75">{lang === "ar" ? `العدد (أقصى ${room.capacity_max})` : `Seats (max ${room.capacity_max})`}</label>
                  <input
                    type="number"
                    min={1}
                    value={effectif}
                    onChange={(e) => setEffectif(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">{lang === "ar" ? "التاريخ" : "Date"}</label>
                  <input
                    type="date"
                    dir="ltr"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">{lang === "ar" ? "البداية" : "Start"}</label>
                  <input
                    type="time"
                    dir="ltr"
                    value={timeFrom}
                    onChange={(e) => setTimeFrom(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">{lang === "ar" ? "المدة (د)" : "Duration (min)"}</label>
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

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-white/85">
                    <input type="checkbox" checked={isSeries} onChange={(e) => setIsSeries(e.target.checked)} />
                    <span>{lang === "ar" ? "تكرار أسبوعي" : "Repeat weekly"}</span>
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
                    {lang === "ar" ? "إلغاء" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    disabled={bookMut.isPending}
                    className="rounded-xl bg-white px-4 py-2 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-50"
                  >
                    {bookMut.isPending
                      ? lang === "ar" ? "جاري التحقق..." : "Checking..."
                      : lang === "ar" ? "تأكيد الحجز" : "Confirm booking"}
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
                        <span className="block text-[10px] text-white/70 truncate">{alt.why}</span>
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