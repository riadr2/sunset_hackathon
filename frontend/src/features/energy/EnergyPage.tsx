import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Check, Flame, Lightbulb, Power, Zap } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { fmtDzd, fmtNum } from "@/shared/lib/format";
import { buildingLabel } from "@/shared/lib/labels";
import { useSession } from "@/stores/session";

type EnergyTab = "buildings" | "idle";

const COPY = {
  fr: {
    title: "Suivi Énergétique",
    sub: "Consommation d'éclairage, chauffage et labos pilotée par l'occupation réelle.",
    tabBuildings: "Par Bâtiment",
    tabIdle: "Créneaux Inoccupés",
    kpiDaily: "Charge Journalière Estimée",
    kpiSaveable: "Économie Possible",
    kpiSavings: "Économie Mensuelle Est.",
    chartBuildings: "Charge & Gaspillage par Bâtiment",
    chartEfficiency: "Efficacité Énergétique",
    chartHourly: "Courbe Horaire Campus (08:00 – 18:00)",
    productive: "Usage productif",
    saveable: "Créneaux vides",
    gapInfo: "h creuses entre cours",
    classWindow: "Amplitude",
    powerOffBtn: "Couper",
    powerOffTop: "Tout couper",
    lowUtilBadge: "Sous-utilisé · Regrouper",
    roomsUsed: "salles actives",
    per100: "kWh / 100 m²",
    noAlerts: "Toutes les salles inoccupées ont été coupées.",
  },
  en: {
    title: "Energy Use",
    sub: "Schedule-driven lighting, winter heating, and lab power consumption across Sidi Amar.",
    tabBuildings: "Buildings Usage",
    tabIdle: "Idle Room Gaps",
    kpiDaily: "Estimated Daily Load",
    kpiSaveable: "Saveable in Idle Gaps",
    kpiSavings: "Est. Monthly Savings",
    chartBuildings: "Daily Load & Idle Waste by Building",
    chartEfficiency: "Campus Power Efficiency",
    chartHourly: "Hourly Campus Load Profile (08:00 – 18:00)",
    productive: "Productive Use",
    saveable: "Idle Waste",
    gapInfo: "empty gap between classes",
    classWindow: "Span",
    powerOffBtn: "Power Off",
    powerOffTop: "Power Off All Idle",
    lowUtilBadge: "Low Usage · Consolidate Wing",
    roomsUsed: "rooms active",
    per100: "kWh / 100 m²",
    noAlerts: "All scheduled idle rooms have been powered down.",
  },
  ar: {
    title: "استهلاك الطاقة",
    sub: "متابعة استهلاك الإنارة، التدفئة الشتوية وأجهزة المخابر حسب جدول الحصص بسيدي عمار.",
    tabBuildings: "استهلاك المباني",
    tabIdle: "فترات الفراغ المهدرة",
    kpiDaily: "الحمل اليومي المقدر",
    kpiSaveable: "طاقة قابلة للتوفير",
    kpiSavings: "التوفير الشهري المقدر",
    chartBuildings: "الاستهلاك اليومي والهدر حسب المبنى",
    chartEfficiency: "كفاءة استغلال الطاقة",
    chartHourly: "منحنى الاستهلاك الساعي (08:00 – 18:00)",
    productive: "استغلال فعلي",
    saveable: "هدر فترات الفراغ",
    gapInfo: "ساعات فراغ بين الحصص",
    classWindow: "الفترة",
    powerOffBtn: "إطفاء القاعة",
    powerOffTop: "إطفاء كل الفارغة",
    lowUtilBadge: "استغلال منخفض · يفضل الدمج",
    roomsUsed: "قاعات مستغلة",
    per100: "كيلوواط / 100 م²",
    noAlerts: "تم إطفاء جميع القاعات الفارغة المسجلة.",
  },
};

export default function EnergyPage() {
  const qc = useQueryClient();
  const lang = useSession((s) => s.lang);
  const t = COPY[lang];

  const [tab, setTab] = useState<EnergyTab>("buildings");
  const [hoveredBld, setHoveredBld] = useState<any | null>(null);
  const [hoveredDonut, setHoveredDonut] = useState<"prod" | "waste" | null>(null);
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["energy-overview"],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/energy/overview", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed");
      return res.json() as Promise<any>;
    },
    refetchInterval: 20_000,
  });

  const powerOffMut = useMutation({
    mutationFn: async (codes: string[]) => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/energy/power-off", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ room_codes: codes }),
      });
      return res.json();
    },
    onSuccess: (d) => {
      toast.success(lang === "ar" ? `تم إطفاء ${d.powered_off} قاعة` : `${d.powered_off} room(s) powered off`);
      void qc.invalidateQueries({ queryKey: ["energy-overview"] });
    },
  });

  const buildings = data?.buildings ?? [];
  const idleAlerts = data?.idle_alerts ?? [];
  const totalLoad = Math.max(1, data?.total_daily_kwh ?? 1);
  const wasteLoad = data?.saveable_daily_kwh ?? 0;
  const prodLoad = Math.max(0, Math.round((totalLoad - wasteLoad) * 10) / 10);
  const effPct = Math.max(0, Math.min(100, Math.round(((totalLoad - wasteLoad) / totalLoad) * 100)));
  const maxBldKwh = Math.max(1, ...buildings.map((b: any) => b.daily_kwh));

  const rawHourly = data?.hourly_curve?.length
    ? data.hourly_curve
    : [0.65, 0.92, 1.0, 0.88, 0.42, 0.38, 0.84, 0.91, 0.72, 0.34, 0.18].map((f, idx) => ({
        hour: `${String(8 + idx).padStart(2, "0")}:00`,
        active_kw: Math.round((totalLoad / 10) * f * 10) / 10,
        idle_kw: Math.round((wasteLoad / 8) * (idx === 4 || idx === 5 ? 1.5 : 0.7) * 10) / 10,
      }));

  const maxHourKw = Math.max(10, ...rawHourly.map((h: any) => h.active_kw + h.idle_kw));
  const curveW = 540;
  const curveH = 112;
  const ptsActive = rawHourly.map((h: any, i: number) => {
    const x = rawHourly.length > 1 ? (i / (rawHourly.length - 1)) * curveW : 0;
    const y = curveH - 6 - (h.active_kw / maxHourKw) * (curveH - 18);
    return { x, y, h };
  });
  const ptsIdle = rawHourly.map((h: any, i: number) => {
    const x = rawHourly.length > 1 ? (i / (rawHourly.length - 1)) * curveW : 0;
    const y = curveH - 6 - (h.idle_kw / maxHourKw) * (curveH - 18);
    return { x, y };
  });
  const activeCoordStr = ptsActive.map((p: any) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const idleCoordStr = ptsIdle.map((p: any) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const areaPath =
    activeCoordStr.length > 1
      ? `M 0,${curveH - 6} L ${activeCoordStr.join(" L ")} L ${curveW},${curveH - 6} Z`
      : "";
  const linePath = activeCoordStr.length > 1 ? `M ${activeCoordStr.join(" L ")}` : "";
  const idleLinePath = idleCoordStr.length > 1 ? `M ${idleCoordStr.join(" L ")}` : "";

  const r = 42;
  const circ = 2 * Math.PI * r;
  const prodDash = (effPct / 100) * circ;
  const activeHourPt = hoveredHourIdx !== null ? ptsActive[hoveredHourIdx] : null;
  const activeIdlePt = hoveredHourIdx !== null ? ptsIdle[hoveredHourIdx] : null;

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
            onClick={() => setTab("buildings")}
            className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "buildings" ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
            }`}
          >
            {t.tabBuildings} ({buildings.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("idle")}
            className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "idle" ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
            }`}
          >
            {t.tabIdle} ({idleAlerts.length})
          </button>
        </div>
      </div>

      {/* ================= KPI SUMMARY STRIP ================= */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/20 bg-white/[0.12] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl transition-transform hover:-translate-y-0.5">
          <p className="text-[11px] text-white/70 flex items-center gap-1.5">
            <Zap className="size-3.5 text-teal-300" /> {t.kpiDaily}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-white">
            {data ? `${fmtNum(data.total_daily_kwh)} kWh` : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-300/30 bg-amber-400/[0.12] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl transition-transform hover:-translate-y-0.5">
          <p className="text-[11px] text-amber-100/80 flex items-center gap-1.5">
            <Flame className="size-3.5 text-amber-300" /> {t.kpiSaveable}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-200">
            {data ? `${fmtNum(data.saveable_daily_kwh)} kWh` : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-300/30 bg-emerald-400/[0.12] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl transition-transform hover:-translate-y-0.5">
          <p className="text-[11px] text-emerald-100/80 flex items-center gap-1.5">
            <Lightbulb className="size-3.5 text-emerald-300" /> {t.kpiSavings}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-200">
            {data ? fmtDzd(data.est_monthly_dzd_saved) : "—"}
          </p>
        </div>
      </div>

      {/* ================= INTERACTIVE HOVER CHARTS ================= */}
      {!isLoading && buildings.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left: Interactive Stacked Building Load vs Idle Waste Bar Chart */}
          <div className="lg:col-span-7 rounded-2xl border border-white/20 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 min-h-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/90">
                {t.chartBuildings}
              </h2>

              {hoveredBld ? (
                <div className="animate-auth-enter flex items-center gap-2 rounded-full border border-white/25 bg-black/40 px-3 py-0.5 font-mono text-[11px] text-white">
                  <span className="font-bold text-teal-200">{hoveredBld.code}</span>
                  <span>{Math.round((hoveredBld.daily_kwh - hoveredBld.saveable_kwh) * 10) / 10} kWh</span>
                  {hoveredBld.saveable_kwh > 0 && (
                    <span className="text-amber-300">+{hoveredBld.saveable_kwh} idle</span>
                  )}
                  <span className="text-white/60">({hoveredBld.utilization_pct}%)</span>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-teal-200">
                    <span className="size-2.5 rounded-full bg-teal-300" /> {t.productive}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-200">
                    <span className="size-2.5 rounded-full bg-amber-400" /> {t.saveable}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2 text-xs">
              {buildings.slice(0, 7).map((b: any) => {
                const prodKwh = Math.max(0, b.daily_kwh - b.saveable_kwh);
                const prodW = (prodKwh / maxBldKwh) * 100;
                const wasteW = (b.saveable_kwh / maxBldKwh) * 100;
                const isHov = hoveredBld?.code === b.code;

                return (
                  <div
                    key={b.code}
                    onMouseEnter={() => setHoveredBld(b)}
                    onMouseLeave={() => setHoveredBld(null)}
                    className={`rounded-xl px-2.5 py-1.5 transition-all cursor-pointer ${
                      isHov ? "bg-white/[0.12] scale-[1.01]" : "hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className={`font-mono font-semibold ${isHov ? "text-teal-200" : "text-white"}`}>
                        {b.code}
                      </span>
                      <span className="font-mono text-white/80">{b.daily_kwh} kWh</span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full bg-gradient-to-r from-teal-400 to-sky-400 transition-all duration-300 ${
                          isHov ? "brightness-125 shadow-[0_0_12px_rgba(45,212,191,0.65)]" : ""
                        }`}
                        style={{ width: `${prodW}%` }}
                      />
                      {wasteW > 0 && (
                        <div
                          className={`h-full bg-amber-400 transition-all duration-300 ${
                            isHov ? "brightness-125" : ""
                          }`}
                          style={{ width: `${wasteW}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Interactive Efficiency Donut Ring + Crosshair Hourly Curve */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-2xl border border-white/20 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl">
            <div className="flex items-center gap-5">
              <div className="relative flex size-24 shrink-0 items-center justify-center">
                <svg viewBox="0 0 100 100" className="size-24 -rotate-90 overflow-visible">
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="rgba(251,191,36,0.5)"
                    strokeWidth={hoveredDonut === "waste" ? 13 : 10}
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => setHoveredDonut("waste")}
                    onMouseLeave={() => setHoveredDonut(null)}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="#2dd4bf"
                    strokeWidth={hoveredDonut === "prod" ? 13 : 10}
                    strokeDasharray={`${prodDash} ${circ}`}
                    strokeLinecap="round"
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => setHoveredDonut("prod")}
                    onMouseLeave={() => setHoveredDonut(null)}
                  />
                </svg>
                <div className="pointer-events-none absolute text-center">
                  <span className="block font-mono text-base font-bold text-white">
                    {hoveredDonut === "waste" ? `${100 - effPct}%` : `${effPct}%`}
                  </span>
                  {hoveredDonut && (
                    <span className="block font-mono text-[9px] text-white/75">
                      {hoveredDonut === "waste" ? `${wasteLoad} kWh` : `${prodLoad} kWh`}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <h2 className="font-semibold text-white">{t.chartEfficiency}</h2>
                <p
                  onMouseEnter={() => setHoveredDonut("prod")}
                  onMouseLeave={() => setHoveredDonut(null)}
                  className={`cursor-pointer font-mono transition-colors ${
                    hoveredDonut === "prod" ? "text-teal-200 font-bold" : "text-teal-200/85"
                  }`}
                >
                  {t.productive}: {effPct}% ({prodLoad} kWh)
                </p>
                <p
                  onMouseEnter={() => setHoveredDonut("waste")}
                  onMouseLeave={() => setHoveredDonut(null)}
                  className={`cursor-pointer font-mono transition-colors ${
                    hoveredDonut === "waste" ? "text-amber-200 font-bold" : "text-amber-200/85"
                  }`}
                >
                  {t.saveable}: {100 - effPct}% ({wasteLoad} kWh)
                </p>
              </div>
            </div>

            {/* Interactive Crosshair Hourly Curve */}
            <div className="space-y-2 border-t border-white/12 pt-3">
              <div className="flex items-center justify-between gap-2 min-h-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                  {t.chartHourly}
                </p>
                {activeHourPt && (
                  <span className="rounded-full border border-white/20 bg-black/40 px-2.5 py-0.5 font-mono text-[10px] text-white">
                    <strong className="text-teal-300">{activeHourPt.h.hour}</strong> · {activeHourPt.h.active_kw} kW /{" "}
                    <span className="text-amber-300">{activeHourPt.h.idle_kw} kW</span>
                  </span>
                )}
              </div>

              <svg
                viewBox={`0 0 ${curveW} ${curveH}`}
                className="w-full h-28 overflow-visible"
                onMouseLeave={() => setHoveredHourIdx(null)}
              >
                <defs>
                  <linearGradient id="energyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.50" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.04" />
                  </linearGradient>
                </defs>
                <line x1="0" y1="22" x2={curveW} y2="22" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
                <line x1="0" y1="64" x2={curveW} y2="64" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
                <line x1="0" y1={curveH - 6} x2={curveW} y2={curveH - 6} stroke="rgba(255,255,255,0.16)" />
                {areaPath && <path d={areaPath} fill="url(#energyAreaGrad)" />}
                {linePath && <path d={linePath} fill="none" stroke="#5eead4" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />}
                {idleLinePath && <path d={idleLinePath} fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />}

                {/* Crosshair vertical line on hover */}
                {activeHourPt && activeIdlePt && (
                  <g className="pointer-events-none">
                    <line
                      x1={activeHourPt.x}
                      y1="6"
                      x2={activeHourPt.x}
                      y2={curveH - 6}
                      stroke="rgba(255,255,255,0.45)"
                      strokeDasharray="3 3"
                    />
                    <circle cx={activeIdlePt.x} cy={activeIdlePt.y} r="4.5" fill="#fbbf24" stroke="#052933" strokeWidth="1.5" />
                  </g>
                )}

                {ptsActive.map((pt: any, i: number) => {
                  const isHov = hoveredHourIdx === i;
                  const sliceW = curveW / Math.max(1, ptsActive.length);
                  return (
                    <g key={i}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHov ? 6 : 3}
                        fill={isHov ? "#ffffff" : "#5eead4"}
                        stroke="#052933"
                        strokeWidth={isHov ? 2 : 1.2}
                        className="transition-all duration-150"
                      />
                      {/* Wide invisible hover column for effortless mouse tracking */}
                      <rect
                        x={Math.max(0, pt.x - sliceW / 2)}
                        y="0"
                        width={sliceW}
                        height={curveH}
                        fill="transparent"
                        className="cursor-crosshair"
                        onMouseEnter={() => setHoveredHourIdx(i)}
                      />
                    </g>
                  );
                })}
              </svg>
              <div className="flex justify-between font-mono text-[10px] text-white/55" dir="ltr">
                <span>08:00</span>
                <span>11:00</span>
                <span>14:00</span>
                <span>18:00</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= DETAILED LIST ================= */}
      {isLoading ? (
        <p className="py-10 text-center text-xs text-white/60">...</p>
      ) : tab === "buildings" ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl divide-y divide-white/10 overflow-hidden animate-tab-enter text-xs">
          {buildings.map((b: any) => (
            <div key={b.code} className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-white/[0.04]">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/[0.08] text-teal-200">
                  <Building2 className="size-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-teal-200">{b.code}</span>
                    <span className="font-medium text-white">{buildingLabel(b.code, lang)}</span>
                    {b.consolidation_candidate && (
                      <span className="rounded-full bg-amber-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100">
                        {t.lowUtilBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-white/70 font-mono">
                    {b.used_rooms_count}/{b.rooms_count} {t.roomsUsed} ({b.utilization_pct}%) · {fmtNum(b.area_m2)} m²
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-5 font-mono shrink-0">
                <div className="text-end">
                  <p className="text-sm font-bold text-white">{b.daily_kwh} kWh/day</p>
                  <p className="text-[11px] text-white/60">
                    {b.intensity_per_100m2} {t.per100}
                  </p>
                </div>
                {b.saveable_kwh > 0 && (
                  <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-amber-200 font-semibold">
                    -{b.saveable_kwh} kWh
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : idleAlerts.length === 0 ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/65 backdrop-blur-2xl">
          {t.noAlerts}
        </div>
      ) : (
        <div className="space-y-3 animate-tab-enter">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => powerOffMut.mutate(idleAlerts.map((a: any) => a.room_code))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0B141A] hover:bg-slate-200"
            >
              <Power className="size-3.5" />
              <span>{t.powerOffTop}</span>
            </button>
          </div>

          <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl divide-y divide-white/10 overflow-hidden text-xs">
            {idleAlerts.map((al: any) => (
              <div key={al.room_code} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-white/[0.04]">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                      {al.room_code}
                    </span>
                    <span className="text-white font-medium">{al.department}</span>
                    <span className="rounded-full bg-amber-500/25 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-100">
                      {al.gap_hours}h {t.gapInfo}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-white/70">
                    {t.classWindow}: {al.first_start} – {al.last_end} · -{al.est_waste_kwh} kWh
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => powerOffMut.mutate([al.room_code])}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 font-semibold text-[#0B141A] hover:bg-slate-200 shrink-0"
                >
                  <Check className="size-3.5" />
                  <span>{t.powerOffBtn}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
