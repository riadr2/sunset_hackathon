import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  Cpu,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  PackageSearch,
  Sparkles,
  Wrench,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { fmtDzd, fmtNum } from "@/shared/lib/format";
import { spaceTypeLabel } from "@/shared/lib/labels";
import { useSession } from "@/stores/session";

const TYPE_COLORS: Record<string, string> = {
  td_tp: "#2dd4bf",
  labo: "#38bdf8",
  amphi: "#a78bfa",
  reunion: "#fbbf24",
  visio: "#f472b6",
  sport: "#34d399",
};

const COPY = {
  fr: {
    title: "Tableau de Bord Campus",
    sub: "Télémétrie temps réel : locaux, réservations, maintenance, examens et services.",
    totalRooms: "Total Espaces",
    available: "opérationnels",
    totalSeats: "Capacité Totale",
    activeBookings: "Créneaux Actifs",
    openFaults: "Tickets Ouverts",
    urgent: "urgents",
    chartTypes: "Répartition par Type",
    chartFaculties: "Salles & Places par Faculté",
    chartWeekly: "Activité Hebdomadaire (Dim – Jeu)",
    chartFaults: "Pipeline Maintenance & Coûts",
    modulesTitle: "État des Modules",
    roomsWord: "salles",
    seatsWord: "places",
    maintWord: "maint.",
    sessionsWord: "séances",
    cards: {
      faults: "Pannes & Maintenance",
      events: "Clubs & Manifestations",
      exams: "Planificateur Examens",
      lost: "Objets Trouvés",
      keys: "Clés & Matériel",
      guard: "Ronde & Fermeture",
      benches: "Paillasses Labos",
      energy: "Suivi Énergie",
    },
  },
  en: {
    title: "Campus Overview Dashboard",
    sub: "Live operational telemetry across all classrooms, bookings, maintenance, exams, and campus services.",
    totalRooms: "Total Campus Spaces",
    available: "operational",
    totalSeats: "Total Seat Capacity",
    activeBookings: "Active Timetable Slots",
    openFaults: "Open Fault Reports",
    urgent: "urgent",
    chartTypes: "Spaces Breakdown by Type",
    chartFaculties: "Rooms & Capacity by Faculty",
    chartWeekly: "Weekly Campus Activity (Sun – Thu)",
    chartFaults: "Maintenance Pipeline & Spend",
    modulesTitle: "Campus Modules Status",
    roomsWord: "rooms",
    seatsWord: "seats",
    maintWord: "in maint.",
    sessionsWord: "sessions",
    cards: {
      faults: "Fault Desk",
      events: "Clubs & Events",
      exams: "Exam Planner",
      lost: "Room Lost & Found",
      keys: "Keys & Gear Desk",
      guard: "Guard Sweep",
      benches: "Research Lab Benches",
      energy: "Energy Use",
    },
  },
  ar: {
    title: "لوحة التحكم الشاملة",
    sub: "مؤشرات حية لجميع القاعات، الحجوزات، الصيانة، الامتحانات ومختلف خدمات القطب الجامعي.",
    totalRooms: "إجمالي الفضاءات",
    available: "جاهزة للعمل",
    totalSeats: "إجمالي المقاعد",
    activeBookings: "الحصص والحجوزات النشطة",
    openFaults: "بلاغات الأعطال المفتوحة",
    urgent: "مستعجل",
    chartTypes: "توزيع الفضاءات حسب النوع",
    chartFaculties: "القاعات والمقاعد حسب الكلية",
    chartWeekly: "النشاط الأسبوعي (الأحد – الخميس)",
    chartFaults: "حالة الصيانة والتكاليف",
    modulesTitle: "حالة وحدات المنصة",
    roomsWord: "قاعة",
    seatsWord: "مقعد",
    maintWord: "بالصيانة",
    sessionsWord: "حصة",
    cards: {
      faults: "مكتب الأعطال",
      events: "النوادي والفعاليات",
      exams: "تنظيم الامتحانات",
      lost: "مفقودات القاعات",
      keys: "سجل المفاتيح والعتاد",
      guard: "جولة المراقبة والغلق",
      benches: "مناضد البحث والمخابر",
      energy: "استهلاك الطاقة",
    },
  },
};

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const { user, lang } = useSession();
  const t = COPY[lang];

  const [hoveredType, setHoveredType] = useState<any | null>(null);
  const [hoveredFac, setHoveredFac] = useState<any | null>(null);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredStage, setHoveredStage] = useState<any | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-dashboard-overview"],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/dashboard/overview", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed");
      return res.json() as Promise<any>;
    },
    refetchInterval: 20_000,
  });

  const typeList = data?.type_breakdown ?? [];
  const facList = data?.faculty_breakdown ?? [];
  const weekly = data?.weekly_load ?? [];
  const tk = data?.tickets ?? {};

  // Donut math for Space Types
  const totalRooms = Math.max(1, data?.rooms_total ?? 1);
  const r = 40;
  const circ = 2 * Math.PI * r;
  let cumDash = 0;
  const typeArcs = typeList.map((item: any) => {
    const dash = (item.count / totalRooms) * circ;
    const offset = -cumDash;
    cumDash += dash;
    return {
      ...item,
      dash,
      offset,
      color: TYPE_COLORS[item.type] || "#94a3b8",
      pct: Math.round((item.count / totalRooms) * 100),
    };
  });

  // Faculty max rooms
  const maxFacRooms = Math.max(1, ...facList.map((f: any) => f.rooms));

  // Weekly curve math
  const maxWk = Math.max(10, ...weekly.map((w: any) => w.total));
  const cW = 360;
  const cH = 104;
  const wkPts = weekly.map((w: any, i: number) => {
    const x = weekly.length > 1 ? (i / (weekly.length - 1)) * cW : cW / 2;
    const y = cH - 10 - (w.total / maxWk) * (cH - 22);
    return { x, y, w };
  });
  const wkCoords = wkPts.map((p: any) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const wkArea = wkCoords.length > 1 ? `M 0,${cH - 10} L ${wkCoords.join(" L ")} L ${cW},${cH - 10} Z` : "";
  const wkLine = wkCoords.length > 1 ? `M ${wkCoords.join(" L ")}` : "";
  const activeWkPt = hoveredDayIdx !== null ? wkPts[hoveredDayIdx] : null;

  // Fault pipeline stages
  const faultStages = [
    { key: "declared", label: "Reported", count: tk.declared ?? 0, bar: "from-rose-400 to-orange-300" },
    { key: "planned", label: "Scheduled", count: tk.planned ?? 0, bar: "from-amber-400 to-yellow-300" },
    { key: "in_progress", label: "Repairing", count: tk.in_progress ?? 0, bar: "from-sky-400 to-cyan-300" },
    { key: "closed", label: "Resolved", count: tk.closed ?? 0, bar: "from-emerald-400 to-teal-300" },
  ];
  const maxFaultStage = Math.max(1, ...faultStages.map((s) => s.count));

  const moduleTiles = data
    ? [
        {
          to: "/faults",
          icon: Wrench,
          title: t.cards.faults,
          metric: `${data.tickets.open} open`,
          sub: `${data.tickets.urgent_open} urgent · ${fmtDzd(data.tickets.total_cost_dzd)}`,
          accent: "text-rose-200 bg-rose-500/20",
        },
        {
          to: "/events",
          icon: CalendarDays,
          title: t.cards.events,
          metric: `${data.bookings.events} events`,
          sub: `${data.bookings.arbitrage} priority dispute(s)`,
          accent: "text-sky-200 bg-sky-500/20",
        },
        {
          to: "/exams",
          icon: GraduationCap,
          title: t.cards.exams,
          metric: `${data.bookings.exam_cohorts} cohorts`,
          sub: `${data.bookings.exams} scheduled hall slots`,
          accent: "text-indigo-200 bg-indigo-500/20",
        },
        {
          to: "/lost-found",
          icon: PackageSearch,
          title: t.cards.lost,
          metric: `${data.lost_found.open} open`,
          sub: `${data.lost_found.returned} returned to owners`,
          accent: "text-amber-200 bg-amber-500/20",
        },
        {
          to: "/keys-gear",
          icon: KeyRound,
          title: t.cards.keys,
          metric: `${data.keys_gear.checked_out} out`,
          sub: `${data.keys_gear.overdue} overdue`,
          accent: "text-teal-200 bg-teal-500/20",
        },
        {
          to: "/guard-sweep",
          icon: ClipboardCheck,
          title: t.cards.guard,
          metric: `${data.guard_sweep.swept_today} swept`,
          sub: `${data.guard_sweep.active_passes} after-hours pass(es)`,
          accent: "text-emerald-200 bg-emerald-500/20",
        },
        {
          to: "/lab-benches",
          icon: Cpu,
          title: t.cards.benches,
          metric: `${data.lab_benches.total} benches`,
          sub: `${data.lab_benches.allocated} allocated across 8 labs`,
          accent: "text-cyan-200 bg-cyan-500/20",
        },
        {
          to: "/energy",
          icon: Zap,
          title: t.cards.energy,
          metric: `${fmtNum(data.energy.est_daily_kwh)} kWh/d`,
          sub: "Schedule-driven lighting & heating",
          accent: "text-amber-200 bg-amber-500/20",
        },
      ]
    : [];

  return (
    <div className="space-y-5 pb-12">
      {/* ================= VIVID EXECUTIVE HERO BANNER ================= */}
      <div className="relative overflow-hidden rounded-3xl border border-white/25 bg-gradient-to-br from-teal-500/25 via-sky-500/15 to-indigo-500/20 p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl">
        <LayoutDashboard className="pointer-events-none absolute -end-6 -bottom-6 size-44 opacity-[0.08] text-white" />

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/15 text-white shadow-lg">
              <LayoutDashboard className="size-7" />
            </div>
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-teal-200">
                UBMA Sidi Amar · {user?.role} · {user?.department}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">{t.title}</h1>
              <p className="max-w-2xl text-xs text-white/80">{t.sub}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/studio")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0B141A] hover:bg-slate-200"
          >
            <CalendarRange className="size-3.5" />
            <span>Booking Studio</span>
          </button>
        </div>

        {/* 4 Primary KPIs */}
        <div className="relative z-10 mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5">
            <span className="text-[11px] text-white/65">{t.totalRooms}</span>
            <p className="font-mono text-xl font-bold text-white">
              {data ? fmtNum(data.rooms_total) : "—"}{" "}
              <span className="text-xs font-normal text-emerald-300">
                ({data?.rooms_available ?? 0} {t.available})
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5">
            <span className="text-[11px] text-white/65">{t.totalSeats}</span>
            <p className="font-mono text-xl font-bold text-white">
              {data ? fmtNum(data.total_seats) : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5">
            <span className="text-[11px] text-white/65">{t.activeBookings}</span>
            <p className="font-mono text-xl font-bold text-teal-200">
              {data ? fmtNum(data.bookings.total_active) : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5">
            <span className="text-[11px] text-white/65">{t.openFaults}</span>
            <p className="font-mono text-xl font-bold text-amber-200">
              {data ? data.tickets.open : "—"}{" "}
              <span className="text-xs font-normal text-rose-300">
                ({data?.tickets.urgent_open ?? 0} {t.urgent})
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* ================= FOUR INTERACTIVE HOVER CHARTS ================= */}
      {!isLoading && data && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Chart 1: Space Types Donut (6 cols) */}
          <div className="lg:col-span-6 rounded-2xl border border-white/20 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/90">{t.chartTypes}</h2>
              <Sparkles className="size-3.5 text-teal-200" />
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <div className="relative flex size-28 shrink-0 items-center justify-center">
                <svg viewBox="0 0 100 100" className="size-28 -rotate-90 overflow-visible">
                  {typeArcs.map((arc: any) => {
                    const isHov = hoveredType?.type === arc.type;
                    return (
                      <circle
                        key={arc.type}
                        cx="50"
                        cy="50"
                        r={r}
                        fill="none"
                        stroke={arc.color}
                        strokeWidth={isHov ? 13 : 10}
                        strokeDasharray={`${arc.dash} ${circ}`}
                        strokeDashoffset={arc.offset}
                        className="cursor-pointer transition-all duration-200"
                        onMouseEnter={() => setHoveredType(arc)}
                        onMouseLeave={() => setHoveredType(null)}
                      />
                    );
                  })}
                </svg>
                <div className="pointer-events-none absolute text-center">
                  <span className="block font-mono text-lg font-bold text-white">
                    {hoveredType ? hoveredType.count : data.rooms_total}
                  </span>
                  <span className="block text-[9px] text-white/70">
                    {hoveredType ? `${hoveredType.pct}%` : t.roomsWord}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 flex-1 text-xs">
                {typeArcs.map((arc: any) => (
                  <div
                    key={arc.type}
                    onMouseEnter={() => setHoveredType(arc)}
                    onMouseLeave={() => setHoveredType(null)}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors ${
                      hoveredType?.type === arc.type ? "bg-white/15" : "hover:bg-white/[0.06]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-white/90 truncate">
                      <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: arc.color }} />
                      <span className="truncate">{spaceTypeLabel(arc.type, lang)}</span>
                    </span>
                    <span className="font-mono font-bold text-white ms-2">{arc.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Chart 2: Rooms & Seats by Faculty Horizontal Bars (6 cols) */}
          <div className="lg:col-span-6 rounded-2xl border border-white/20 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3">
            <div className="flex items-center justify-between min-h-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/90">{t.chartFaculties}</h2>
              {hoveredFac && (
                <span className="font-mono text-[11px] text-teal-200 font-semibold">
                  {fmtNum(hoveredFac.seats)} {t.seatsWord} · {hoveredFac.maintenance} {t.maintWord}
                </span>
              )}
            </div>

            <div className="space-y-2.5 text-xs">
              {facList.map((f: any) => {
                const wPct = Math.max(6, (f.rooms / maxFacRooms) * 100);
                const isHov = hoveredFac?.faculty === f.faculty;
                return (
                  <div
                    key={f.faculty}
                    onMouseEnter={() => setHoveredFac(f)}
                    onMouseLeave={() => setHoveredFac(null)}
                    className={`rounded-xl px-2.5 py-1.5 cursor-pointer transition-all ${
                      isHov ? "bg-white/[0.12] scale-[1.01]" : "hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-semibold text-white truncate">{f.faculty}</span>
                      <span className="font-mono text-white/80">
                        {f.rooms} {t.roomsWord} · {fmtNum(f.seats)} {t.seatsWord}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full bg-gradient-to-r from-teal-400 to-sky-400 transition-all duration-300 ${
                          isHov ? "brightness-125 shadow-[0_0_12px_rgba(45,212,191,0.6)]" : ""
                        }`}
                        style={{ width: `${wPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chart 3: Weekly Activity Crosshair Curve (6 cols) */}
          <div className="lg:col-span-6 rounded-2xl border border-white/20 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3">
            <div className="flex items-center justify-between gap-2 min-h-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/90">{t.chartWeekly}</h2>
              {activeWkPt && (
                <span className="rounded-full border border-white/20 bg-black/40 px-2.5 py-0.5 font-mono text-[10px] text-teal-200">
                  {activeWkPt.w.day} ({activeWkPt.w.date.slice(5)}) · <strong>{activeWkPt.w.total}</strong> {t.sessionsWord}
                </span>
              )}
            </div>

            <svg
              viewBox={`0 0 ${cW} ${cH}`}
              className="w-full h-28 overflow-visible"
              onMouseLeave={() => setHoveredDayIdx(null)}
            >
              <defs>
                <linearGradient id="dashWeekGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.50" />
                  <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.04" />
                </linearGradient>
              </defs>
              <line x1="0" y1="24" x2={cW} y2="24" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
              <line x1="0" y1={cH - 10} x2={cW} y2={cH - 10} stroke="rgba(255,255,255,0.16)" />
              {wkArea && <path d={wkArea} fill="url(#dashWeekGrad)" />}
              {wkLine && <path d={wkLine} fill="none" stroke="#38bdf8" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />}
              {activeWkPt && (
                <line
                  x1={activeWkPt.x}
                  y1="6"
                  x2={activeWkPt.x}
                  y2={cH - 10}
                  stroke="rgba(255,255,255,0.45)"
                  strokeDasharray="3 3"
                />
              )}
              {wkPts.map((pt: any, i: number) => {
                const isHov = hoveredDayIdx === i;
                const sliceW = cW / Math.max(1, wkPts.length);
                return (
                  <g key={i}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHov ? 6 : 3.5}
                      fill={isHov ? "#ffffff" : "#38bdf8"}
                      stroke="#052933"
                      strokeWidth="1.5"
                      className="transition-all duration-150"
                    />
                    <rect
                      x={Math.max(0, pt.x - sliceW / 2)}
                      y="0"
                      width={sliceW}
                      height={cH}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoveredDayIdx(i)}
                    />
                  </g>
                );
              })}
            </svg>

            <div className="flex justify-between font-mono text-[10px] text-white/65" dir="ltr">
              {weekly.map((w: any) => (
                <span key={w.day}>{w.day}</span>
              ))}
            </div>
          </div>

          {/* Chart 4: Maintenance Pipeline & Spend Bars (6 cols) */}
          <div className="lg:col-span-6 rounded-2xl border border-white/20 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3">
            <div className="flex items-center justify-between min-h-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/90">{t.chartFaults}</h2>
              <span className="font-mono text-[11px] text-teal-200 font-semibold">
                {hoveredStage ? `${hoveredStage.label}: ${hoveredStage.count}` : fmtDzd(tk.total_cost_dzd ?? 0)}
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              {faultStages.map((st) => {
                const wPct = Math.max(5, (st.count / maxFaultStage) * 100);
                const isHov = hoveredStage?.key === st.key;
                return (
                  <div
                    key={st.key}
                    onMouseEnter={() => setHoveredStage(st)}
                    onMouseLeave={() => setHoveredStage(null)}
                    className={`rounded-xl px-2.5 py-1.5 cursor-pointer transition-all ${
                      isHov ? "bg-white/[0.12] scale-[1.01]" : "hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-semibold text-white">{st.label}</span>
                      <span className="font-mono font-bold text-white">{st.count}</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full bg-gradient-to-r ${st.bar} transition-all duration-300 ${
                          isHov ? "brightness-125" : ""
                        }`}
                        style={{ width: `${wPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= LIVE OPERATIONS PULSE ACROSS ALL WORKSPACES ================= */}
      {data && (
        <div className="space-y-3">
          <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-white/80 flex items-center gap-2">
            <Building2 className="size-4 text-teal-200" /> {t.modulesTitle}
          </h2>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {moduleTiles.map((card) => {
              const CardIcon = card.icon;
              return (
                <button
                  key={card.to}
                  type="button"
                  onClick={() => navigate(card.to)}
                  className="group rounded-2xl border border-white/20 bg-white/[0.11] p-4 text-start shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl transition-all hover:bg-white/[0.18] hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <div className={`flex size-9 items-center justify-center rounded-xl ${card.accent}`}>
                      <CardIcon className="size-4" />
                    </div>
                    <span className="font-mono text-sm font-bold text-white">{card.metric}</span>
                  </div>
                  <p className="mt-3 text-xs font-semibold text-white group-hover:text-teal-200 transition-colors">
                    {card.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/65 truncate">{card.sub}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
