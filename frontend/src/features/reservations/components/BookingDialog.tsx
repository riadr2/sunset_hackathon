import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDateTime } from "@/shared/lib/format";
import { reservationKeys, roomKeys } from "@/shared/lib/query-keys";
import { QRCodeView } from "@/shared/ui/qrcode";
import type { RankedRoom, Reservation } from "@/shared/types/api";
import { useSession } from "@/stores/session";

const ALL_USAGES = [
  { value: "cours_regulier", fr: "Cours régulier (Priorité 1)", en: "Regular Class (Priority 1)", ar: "درس نظامي (أولوية 1)" },
  { value: "examen", fr: "Examen / Soutenance (Priorité 2)", en: "Exam / Defense (Priority 2)", ar: "امتحان أو مناقشة (أولوية 2)" },
  { value: "evenement", fr: "Manifestation / Club (Priorité 3)", en: "Seminar / Club Event (Priority 3)", ar: "ندوة أو نشاط نادي (أولوية 3)" },
  { value: "reunion", fr: "Réunion (Priorité 4)", en: "Meeting (Priority 4)", ar: "اجتماع (أولوية 4)" },
  { value: "usage_libre", fr: "Usage libre (Priorité 5)", en: "Open Study / Club Use (Priority 5)", ar: "استعمال حر / مراجعة (أولوية 5)" },
];

const SETUPS = [
  { value: "Lecture", fr: "Disposition Cours", en: "Standard Lecture", ar: "ترتيب محاضرة عادي" },
  { value: "Exam 50%", fr: "Espacement Examen (50%)", en: "Exam Spacing (50%)", ar: "تباعد امتحانات (50%)" },
  { value: "Workshop", fr: "Atelier / Groupes", en: "Workshop / Group Tables", ar: "ورشة عمل / مجموعات" },
  { value: "Conference", fr: "Conférence / Séminaire", en: "Conference / Seminar", ar: "مؤتمر / ندوة" },
];

const REQ_EQUIP = [
  { key: "vp", fr: "VP", en: "Projector", ar: "عارض" },
  { key: "tbi", fr: "TBI", en: "TBI", ar: "سبورة ذكية" },
  { key: "clim", fr: "Clim", en: "A/C", ar: "تكييف" },
  { key: "pmr", fr: "PMR", en: "PMR", ar: "ولوج سهل" },
  { key: "reseau", fr: "Réseau", en: "Wi-Fi", ar: "شبكة" },
];

export function BookingDialog({
  room,
  initialDate,
  initialTime,
  initialDuration,
  onClose,
}: {
  room: RankedRoom;
  initialDate?: string;
  initialTime?: string;
  initialDuration?: number;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { user, lang } = useSession();

  const allowedUsages = ALL_USAGES.filter((u) => {
    if (user?.role === "A1") return ["usage_libre", "evenement", "reunion"].includes(u.value);
    if (user?.role === "N4") return ["reunion", "usage_libre"].includes(u.value);
    return true;
  });

  const [usage, setUsage] = useState(allowedUsages[0]?.value || "reunion");
  const [setupLayout, setSetupLayout] = useState("Lecture");
  const [effectif, setEffectif] = useState<number>(Math.min(35, room.capacity_nom));
  const [motive, setMotive] = useState("");
  const [targetRoom, setTargetRoom] = useState(room.code);
  const [reqEquipment, setReqEquipment] = useState<string[]>([]);
  const [date, setDate] = useState(() => {
    if (initialDate) return initialDate;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [timeFrom, setTimeFrom] = useState(initialTime || "10:00");
  const [durationMin, setDurationMin] = useState(initialDuration || 90);
  const [isSeries, setIsSeries] = useState(false);
  const [weeks, setWeeks] = useState(6);

  const [conflictData, setConflictData] = useState<any>(null);
  const [confirmedRes, setConfirmedRes] = useState<Reservation | null>(null);
  const [seriesResult, setSeriesResult] = useState<any>(null);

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
        toast.success(
          lang === "ar"
            ? `تم حجز ${res.created?.length ?? 0} حصص`
            : lang === "fr"
            ? `${res.created?.length ?? 0} occurrences réservées`
            : `${res.created?.length ?? 0} recurring sessions booked`
        );
      } else {
        setConfirmedRes(res as Reservation);
        toast.success(
          res.status === "arbitrage"
            ? lang === "ar"
              ? "طلب ذو أولوية — تم إرساله للتحكيم"
              : lang === "fr"
              ? "Demande prioritaire — arbitrage déclenché"
              : "Priority conflict sent for review"
            : lang === "ar"
            ? `تم تسجيل الحجز #${res.id}`
            : lang === "fr"
            ? `Réservation #${res.id} enregistrée`
            : `Booking #${res.id} submitted`
        );
      }
    },
    onError: (err: any) => {
      if (err.status === 409 && err.detail) {
        setConflictData(err.detail);
      } else {
        toast.error(err.detail?.message || err.detail || "Booking failed");
      }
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div
        className="animate-auth-enter w-full max-w-lg rounded-2xl border border-white/25 bg-[#101922]/85 p-6 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <h2 className="text-base font-semibold">
            {confirmedRes
              ? lang === "ar"
                ? `تأكيد الحجز #${confirmedRes.id}`
                : lang === "fr"
                ? `Confirmation #${confirmedRes.id}`
                : `Booking #${confirmedRes.id}`
              : seriesResult
              ? lang === "ar"
                ? "نتيجة السلسلة الفصلية"
                : lang === "fr"
                ? "Rapport série semestrielle (RE-07)"
                : "Recurring Series Summary"
              : `${lang === "ar" ? "حجز القاعة" : lang === "fr" ? "Réserver" : "Book Room"} · ${targetRoom}`}
          </h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        </div>

        {confirmedRes ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 p-3 text-emerald-200 font-medium">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>
                {confirmedRes.room_code} · {fmtDateTime(confirmedRes.starts_at)} ({confirmedRes.status})
              </span>
            </div>

            <div className="space-y-2 border-s-2 border-white/20 ps-3">
              {confirmedRes.workflow_timeline.map((s, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <span className={s.done ? "font-medium text-white" : "text-white/65"}>
                    {s.done ? "✓ " : "○ "}
                    {s.step}
                  </span>
                  <span className="font-mono text-[11px] text-white/70">
                    {s.at ? fmtDateTime(s.at) : "—"}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-4 rounded-xl border border-white/15 bg-white/[0.06] p-3.5">
              <div className="rounded-lg bg-white p-1.5">
                <QRCodeView value={`${window.location.origin}/verify/${confirmedRes.qr_token}`} size={88} />
              </div>
              <div className="space-y-1">
                <p className="font-mono text-xs font-semibold text-white">
                  {lang === "ar" ? "تصريح الدخول QR" : lang === "fr" ? "QR Code d'accès (RE-08)" : "Room Access QR Pass"}
                </p>
                <p className="font-mono text-[11px] text-white/70">{confirmedRes.qr_token}</p>
                <a
                  href={`/verify/${confirmedRes.qr_token}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block font-medium text-sky-300 hover:underline"
                >
                  {lang === "ar" ? "التحقق من التصريح" : lang === "fr" ? "Vérifier le pass QR" : "Verify pass"} &rarr;
                </a>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-white px-4 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
              >
                {lang === "ar" ? "تم" : lang === "fr" ? "Terminer" : "Done"}
              </button>
            </div>
          </div>
        ) : seriesResult ? (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 p-3 text-emerald-200">
              {seriesResult.created.length} {lang === "ar" ? "حصص محجوزة" : lang === "fr" ? "réservées" : "booked"},{" "}
              {seriesResult.conflicts.length} {lang === "ar" ? "تعارض" : lang === "fr" ? "conflit(s)" : "conflict(s)"}.
            </div>
            {seriesResult.conflicts.length > 0 && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {seriesResult.conflicts.map((c: any, i: number) => (
                  <div key={i} className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-2 text-amber-200 space-y-1">
                    <p>
                      {lang === "fr" ? "Semaine" : "Week"} {c.week} ({fmtDateTime(c.starts_at)}) : {c.reason}
                    </p>
                    {c.alternatives?.length > 0 && (
                      <p className="font-mono text-[10px] text-teal-200">
                        Alternatives : {c.alternatives.map((a: any) => a.room_code).join(", ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="rounded-lg bg-white px-4 py-2 font-semibold text-[#0B141A]">
                {lang === "ar" ? "إغلاق" : lang === "fr" ? "Fermer" : "Close"}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              bookMut.mutate();
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="mb-1 block font-medium text-white/80">
                {lang === "ar" ? "موضوع أو سبب الحجز" : lang === "fr" ? "Motif de la réservation" : "Session title / Purpose"}
              </label>
              <input
                required
                value={motive}
                onChange={(e) => setMotive(e.target.value)}
                placeholder={lang === "ar" ? "مثال: حصة تعويضية" : lang === "fr" ? "ex : Rattrapage Algorithmique" : "e.g. Algorithms makeup session"}
                className="w-full rounded-lg border border-white/20 bg-white/[0.08] px-3 py-2 text-white placeholder:text-white/50 focus:border-white/60 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-white/80">
                  {lang === "ar" ? "نوع النشاط" : lang === "fr" ? "Type d'usage & priorité" : "Booking type"}
                </label>
                <select
                  value={usage}
                  onChange={(e) => setUsage(e.target.value)}
                  className="w-full rounded-lg border border-white/20 bg-[#14202A] px-3 py-2 text-white focus:outline-none"
                >
                  {allowedUsages.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u[lang]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-white/80">
                  {lang === "ar" ? "ترتيب القاعة" : lang === "fr" ? "Disposition" : "Room setup"}
                </label>
                <select
                  value={setupLayout}
                  onChange={(e) => setSetupLayout(e.target.value)}
                  className="w-full rounded-lg border border-white/20 bg-[#14202A] px-3 py-2 text-white focus:outline-none"
                >
                  {SETUPS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s[lang]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              <div>
                <label className="mb-1 block font-medium text-white/80">
                  {lang === "ar" ? `العدد (أقصى ${room.capacity_max})` : lang === "fr" ? `Effectif (max ${room.capacity_max})` : `People (max ${room.capacity_max})`}
                </label>
                <input
                  type="number"
                  min={1}
                  value={effectif}
                  onChange={(e) => setEffectif(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/20 bg-white/[0.08] px-2.5 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-white/80">{lang === "ar" ? "التاريخ" : "Date"}</label>
                <input
                  type="date"
                  dir="ltr"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-white/20 bg-white/[0.08] px-2 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-white/80">{lang === "ar" ? "البدء" : lang === "fr" ? "Début" : "Start"}</label>
                <input
                  type="time"
                  dir="ltr"
                  value={timeFrom}
                  onChange={(e) => setTimeFrom(e.target.value)}
                  className="w-full rounded-lg border border-white/20 bg-white/[0.08] px-2 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-white/80">{lang === "ar" ? "المدة (د)" : "Min"}</label>
                <input
                  type="number"
                  step={15}
                  min={30}
                  max={360}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/20 bg-white/[0.08] px-2 py-2 font-mono text-white"
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block font-medium text-white/80">
                {lang === "ar" ? "التجهيزات المطلوبة" : lang === "fr" ? "Équipements requis (RE-01/02)" : "Required equipment"}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {REQ_EQUIP.map((eq) => {
                  const active = reqEquipment.includes(eq.key);
                  return (
                    <button
                      key={eq.key}
                      type="button"
                      onClick={() => toggleReqEq(eq.key)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                        active ? "border-white bg-white text-[#0B141A] font-semibold" : "border-white/20 bg-white/[0.06] text-white/80 hover:bg-white/15"
                      }`}
                    >
                      {active ? "✓ " : ""}{eq[lang]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2">
              <label className="flex cursor-pointer items-center gap-2 text-white/85">
                <input type="checkbox" checked={isSeries} onChange={(e) => setIsSeries(e.target.checked)} />
                <span>{lang === "ar" ? "تكرار أسبوعي طوال الفصل" : lang === "fr" ? "Récurrence hebdomadaire (semestre)" : "Repeat weekly"}</span>
              </label>
              {isSeries && (
                <div className="flex items-center gap-1.5">
                  <span className="text-white/70">{lang === "ar" ? "أسابيع:" : lang === "fr" ? "Semaines :" : "Weeks:"}</span>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={weeks}
                    onChange={(e) => setWeeks(Number(e.target.value))}
                    className="w-16 rounded border border-white/20 bg-white/10 px-2 py-1 font-mono text-white"
                  />
                </div>
              )}
            </div>

            {conflictData && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-3.5 space-y-2">
                <p className="font-semibold text-amber-200">{conflictData.message}</p>
                <p className="text-[11px] text-white/80">
                  {lang === "ar" ? "قاعات بديلة متوفرة (انقر للاختيار):" : lang === "fr" ? "Alternatives compatibles (cliquez pour choisir) :" : "Compatible alternatives (click to switch):"}
                </p>
                <div className="space-y-1.5">
                  {(conflictData.alternatives || []).slice(0, 3).map((alt: any, idx: number) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => applyAlternative(alt)}
                      className="flex w-full items-center justify-between rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-start hover:border-white/40"
                    >
                      <span className="font-mono font-bold text-sky-300">{alt.room_code}</span>
                      <span className="text-white/80 truncate px-2">{alt.why}</span>
                      <span className="font-mono text-white/70">{alt.starts_at?.slice(11, 16)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-white/15 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/20 px-4 py-2 font-medium text-white/80 hover:bg-white/10"
              >
                {lang === "ar" ? "إلغاء" : lang === "fr" ? "Annuler" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={bookMut.isPending}
                className="rounded-lg bg-white px-4 py-2 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-50"
              >
                {bookMut.isPending
                  ? lang === "ar" ? "جاري التحقق..." : lang === "fr" ? "Vérification..." : "Checking..."
                  : lang === "ar" ? "تأكيد الحجز" : lang === "fr" ? "Confirmer" : "Confirm booking"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
