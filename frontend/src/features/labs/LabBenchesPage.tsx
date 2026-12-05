import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Cpu, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { fmtDate, fmtTime } from "@/shared/lib/format";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { useSession } from "@/stores/session";

type BenchTab = "benches" | "mine";

const LAB_FILTERS = ["", "LRI", "LABGED", "LASE", "LISCO", "LRS", "LR3MI", "EcoSTAq", "LASA"];

const COPY = {
  fr: {
    title: "Paillasses & Laboratoires",
    sub: "Réservation de postes et instruments spécialisés dans les 8 laboratoires UBMA.",
    tabBenches: "Paillasses",
    tabMine: "Mes réservations",
    allLabs: "Les 8 Laboratoires",
    readyOnly: "Disponibles",
    searchPh: "Rechercher poste, labo ou équipement...",
    inUse: "En cours",
    allocated: "Réservée",
    until: "jusqu'à",
    bookBtn: "Réserver",
    closeForm: "Annuler",
    date: "Date",
    start: "Début",
    duration: "Min",
    purpose: "Objet de l'expérience",
    purposePh: "ex : Test acquisition signal",
    confirmBook: "Confirmer",
    cancelBtn: "Annuler",
    noBenches: "Aucun poste correspondant.",
    noBookings: "Aucune réservation de paillasse.",
  },
  en: {
    title: "Research & Lab Benches",
    sub: "Book specialized workstations and instruments across UBMA's 8 verified research laboratories.",
    tabBenches: "Lab Benches",
    tabMine: "My Bench Bookings",
    allLabs: "All 8 Research Labs",
    readyOnly: "Ready Only",
    searchPh: "Search bench, lab, or instrument...",
    inUse: "In Use",
    allocated: "Allocated",
    until: "until",
    bookBtn: "Book Bench",
    closeForm: "Cancel",
    date: "Date",
    start: "Start",
    duration: "Min",
    purpose: "Research purpose / experiment",
    purposePh: "e.g. Signal acquisition test",
    confirmBook: "Confirm Booking",
    cancelBtn: "Cancel",
    noBenches: "No benches match this filter.",
    noBookings: "You have no bench bookings yet.",
  },
  ar: {
    title: "مناضد البحث والمخابر",
    sub: "حجز الأجهزة والمحطات المتخصصة عبر مخابر البحث الثمانية المعتمدة بجامعة باجي مختار.",
    tabBenches: "مناضد المخابر",
    tabMine: "حجوزاتي",
    allLabs: "كل المخابر (8)",
    readyOnly: "المتاحة فقط",
    searchPh: "بحث عن جهاز أو مخبر...",
    inUse: "قيد الاستخدام",
    allocated: "محجوزة",
    until: "حتى",
    bookBtn: "حجز المنضدة",
    closeForm: "إلغاء",
    date: "التاريخ",
    start: "البداية",
    duration: "المدة (د)",
    purpose: "غرض البحث / التجربة",
    purposePh: "مثال: تجربة معالجة الإشارة",
    confirmBook: "تأكيد الحجز",
    cancelBtn: "إلغاء",
    noBenches: "لا توجد مناضد مطابقة.",
    noBookings: "ليس لديك حجوزات للمناضد بعد.",
  },
};

export default function LabBenchesPage() {
  const qc = useQueryClient();
  const lang = useSession((s) => s.lang);
  const t = COPY[lang];

  const [tab, setTab] = useState<BenchTab>("benches");
  const [labFilter, setLabFilter] = useState("");
  const [readyOnly, setReadyOnly] = useState(false);
  const [q, setQ] = useState("");

  const [bookingBenchId, setBookingBenchId] = useState<number | null>(null);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeFrom, setTimeFrom] = useState("10:00");
  const [durationMin, setDurationMin] = useState(90);
  const [purpose, setPurpose] = useState("");

  const { data: benches = [], isLoading } = useQuery({
    queryKey: ["lab-benches", labFilter],
    queryFn: async () => {
      const token = useSession.getState().token;
      const usp = labFilter ? `?lab_code=${encodeURIComponent(labFilter)}` : "";
      const res = await fetch(`/api/v1/lab-benches${usp}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json() as Promise<any[]>;
    },
    refetchInterval: 15_000,
  });

  const { data: myBookings = [] } = useQuery({
    queryKey: ["lab-benches-mine"],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/lab-benches/my-bookings", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json() as Promise<any[]>;
    },
    refetchInterval: 15_000,
  });

  const isBenchAllocated = (b: any) =>
    !!b.in_use_now || (b.upcoming_bookings?.length ?? 0) > 0;

  const visibleBenches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return benches.filter((b) => {
      if (readyOnly && isBenchAllocated(b)) return false;
      if (needle) {
        return `${b.lab_code} ${b.lab_name} ${b.bench_name} ${b.equipment_spec} ${b.room_code}`
          .toLowerCase()
          .includes(needle);
      }
      return true;
    });
  }, [benches, readyOnly, q]);

  const bookMut = useMutation({
    mutationFn: async (benchId: number) => {
      const token = useSession.getState().token;
      const s = new Date(`${date}T${timeFrom}:00Z`);
      const e = new Date(s.getTime() + durationMin * 60_000);
      const res = await fetch("/api/v1/lab-benches/book", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          bench_id: benchId,
          starts_at: s.toISOString(),
          ends_at: e.toISOString(),
          purpose,
          safety_attested: true,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Booking rejected");
      }
      return res.json();
    },
    onSuccess: (res) => {
      toast.success(`Booked ${res.bench_name}`);
      setBookingBenchId(null);
      setPurpose("");
      void qc.invalidateQueries({ queryKey: ["lab-benches"] });
      void qc.invalidateQueries({ queryKey: ["lab-benches-mine"] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const cancelMut = useMutation({
    mutationFn: async (id: number) => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/lab-benches/bookings/${id}/cancel`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json();
    },
    onSuccess: () => {
      toast.success("Booking cancelled");
      void qc.invalidateQueries({ queryKey: ["lab-benches"] });
      void qc.invalidateQueries({ queryKey: ["lab-benches-mine"] });
    },
  });

  return (
    <div className="space-y-5 pb-12">
      {/* ================= HEADER & TABS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/20 bg-white/[0.10] p-1 backdrop-blur-2xl text-xs">
          <button
            type="button"
            onClick={() => setTab("benches")}
            className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "benches" ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
            }`}
          >
            {t.tabBenches} ({benches.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("mine")}
            className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "mine" ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
            }`}
          >
            {t.tabMine} ({myBookings.filter((x) => x.status === "active").length})
          </button>
        </div>
      </div>

      {/* ================= FILTER BAR ================= */}
      {tab === "benches" && (
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/[0.12] p-3.5 backdrop-blur-2xl text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-52">
              <GlassSelect
                value={labFilter}
                onChange={setLabFilter}
                options={LAB_FILTERS.map((l) => ({
                  value: l,
                  label: l === "" ? t.allLabs : l,
                }))}
              />
            </div>

            <button
              type="button"
              onClick={() => setReadyOnly((v) => !v)}
              className={`rounded-xl border px-3 py-2 font-medium transition-colors ${
                readyOnly
                  ? "border-emerald-300/60 bg-emerald-500/25 text-emerald-100 font-semibold"
                  : "border-white/20 bg-white/[0.06] text-white/80 hover:bg-white/15"
              }`}
            >
              {t.readyOnly}
            </button>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 w-full sm:w-64">
            <Search className="size-3.5 text-white/50" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t.searchPh}
              className="w-full bg-transparent text-white placeholder:text-white/40 outline-none"
            />
          </div>
        </div>
      )}

      {/* ================= CONTENT ================= */}
      {tab === "mine" ? (
        myBookings.length === 0 ? (
          <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/65 backdrop-blur-2xl">
            {t.noBookings}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl divide-y divide-white/10 animate-tab-enter text-xs">
            {myBookings.map((bk) => (
              <div key={bk.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                      {bk.lab_code}
                    </span>
                    <span className="font-mono text-white/80">{bk.room_code}</span>
                    <span className="font-mono text-white/75">
                      {fmtDate(bk.starts_at)} · {fmtTime(bk.starts_at)}–{fmtTime(bk.ends_at)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white">{bk.bench_name}</p>
                  <p className="text-white/70">{bk.purpose}</p>
                </div>

                {bk.status === "active" && (
                  <button
                    type="button"
                    onClick={() => cancelMut.mutate(bk.id)}
                    className="rounded-xl border border-white/20 bg-white/[0.06] px-3 py-1.5 text-rose-200 hover:bg-rose-500/20"
                  >
                    {t.cancelBtn}
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      ) : isLoading ? (
        <p className="py-10 text-center text-xs text-white/60">...</p>
      ) : visibleBenches.length === 0 ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/65 backdrop-blur-2xl">
          {t.noBenches}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl divide-y divide-white/10 overflow-hidden animate-tab-enter text-xs">
          {visibleBenches.map((b) => {
            const allocated = isBenchAllocated(b);
            const firstBk = b.upcoming_bookings?.[0];
            const isBooking = bookingBenchId === b.id;

            return (
              <div
                key={b.id}
                className={`p-4 space-y-3 transition-colors ${
                  allocated ? "bg-rose-500/[0.18]" : "hover:bg-white/[0.04]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/20 ${
                        allocated ? "bg-rose-500/25 text-rose-200" : "bg-white/[0.08] text-teal-200"
                      }`}
                    >
                      <Cpu className="size-4" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                          {b.lab_code}
                        </span>
                        <span className="font-mono text-[11px] text-white/70">{b.room_code}</span>
                        {allocated && (
                          <span className="rounded-full bg-rose-500/35 border border-rose-300/40 px-2.5 py-0.5 text-[10px] font-semibold text-rose-100">
                            {b.in_use_now
                              ? `${t.inUse}${b.in_use_until ? ` · ${t.until} ${fmtTime(b.in_use_until)}` : ""}`
                              : `${t.allocated}${firstBk ? ` · ${fmtDate(firstBk.starts_at)} ${fmtTime(firstBk.starts_at)}–${fmtTime(firstBk.ends_at)}` : ""}`}
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-white">{b.bench_name}</p>
                      <p className="text-white/75">{b.equipment_spec}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setBookingBenchId(isBooking ? null : b.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 font-semibold text-[#0B141A] hover:bg-slate-200 shrink-0"
                  >
                    {isBooking ? <X className="size-3.5" /> : <CalendarPlus className="size-3.5" />}
                    <span>{isBooking ? t.closeForm : t.bookBtn}</span>
                  </button>
                </div>

                {isBooking && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      bookMut.mutate(b.id);
                    }}
                    className="animate-auth-enter rounded-xl border border-white/20 bg-black/25 p-4 space-y-3"
                  >
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-white/75">{t.purpose}</label>
                        <input
                          required
                          value={purpose}
                          onChange={(e) => setPurpose(e.target.value)}
                          placeholder={t.purposePh}
                          className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-white/75">{t.date}</label>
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
                          <label className="mb-1 block text-white/75">{t.start}</label>
                          <input
                            type="time"
                            dir="ltr"
                            value={timeFrom}
                            onChange={(e) => setTimeFrom(e.target.value)}
                            className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2 py-2 font-mono text-white outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-white/75">{t.duration}</label>
                          <input
                            type="number"
                            step={15}
                            min={30}
                            max={360}
                            value={durationMin}
                            onChange={(e) => setDurationMin(Number(e.target.value))}
                            className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2 py-2 font-mono text-white outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setBookingBenchId(null)}
                        className="rounded-xl border border-white/20 px-4 py-1.5 text-white/80"
                      >
                        {t.closeForm}
                      </button>
                      <button
                        type="submit"
                        disabled={bookMut.isPending}
                        className="rounded-xl bg-white px-4 py-1.5 font-semibold text-[#0B141A] hover:bg-slate-200"
                      >
                        {t.confirmBook}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
