import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  Armchair,
  BookOpen,
  Building2,
  CheckCircle2,
  ChefHat,
  Cpu,
  Droplets,
  Dumbbell,
  Edit2,
  Flame,
  Layers,
  Library,
  Monitor,
  Plus,
  Search,
  ShieldCheck,
  ShowerHead,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
  Trophy,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { TicketDialog } from "@/features/tickets/components/TicketDialog";
import { fmtDzd, fmtNum } from "@/shared/lib/format";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { MANAGER_ROLES } from "@/shared/types/api";
import { useSession } from "@/stores/session";

export type FacilityKind = "restaurant" | "library" | "sports";

const CATEGORIES = ["Infrastructure", "Equipment", "Furniture", "Safety"] as const;
const CONDITIONS = [
  { value: "good", fr: "Bon", en: "Good", ar: "جيد" },
  { value: "fair", fr: "Moyen", en: "Fair", ar: "مقبول" },
  { value: "faulty", fr: "En panne", en: "Faulty", ar: "معطل" },
];

const HERO_THEMES: Record<
  FacilityKind,
  { grad: string; accent: string; badge: string }
> = {
  restaurant: {
    grad: "from-amber-500/25 via-orange-500/15 to-teal-500/20",
    accent: "text-amber-200",
    badge: "bg-amber-400/25 text-amber-100 border-amber-300/35",
  },
  library: {
    grad: "from-sky-500/25 via-indigo-500/15 to-teal-500/20",
    accent: "text-sky-200",
    badge: "bg-sky-400/25 text-sky-100 border-sky-300/35",
  },
  sports: {
    grad: "from-emerald-500/25 via-teal-500/15 to-cyan-500/20",
    accent: "text-emerald-200",
    badge: "bg-emerald-400/25 text-emerald-100 border-emerald-300/35",
  },
};

function zoneIcon(zoneName: string, kind: FacilityKind) {
  const low = zoneName.toLowerCase();
  if (kind === "restaurant") {
    if (low.includes("kitchen") || low.includes("prep")) return ChefHat;
    if (low.includes("cold") || low.includes("pantry")) return Snowflake;
    if (low.includes("dish") || low.includes("hygiene")) return Droplets;
    return UtensilsCrossed;
  }
  if (kind === "library") {
    if (low.includes("archive") || low.includes("stack")) return Archive;
    if (low.includes("digital") || low.includes("catalog")) return Monitor;
    if (low.includes("periodical") || low.includes("binding")) return Layers;
    return BookOpen;
  }
  if (low.includes("pitch") || low.includes("outdoor")) return Sun;
  if (low.includes("fitness") || low.includes("martial")) return Dumbbell;
  if (low.includes("locker") || low.includes("shower")) return ShowerHead;
  return Trophy;
}

function categoryMeta(cat: string) {
  if (cat === "Infrastructure")
    return { icon: Building2, cls: "bg-sky-500/20 text-sky-200 border-sky-300/30", bar: "from-sky-400 to-cyan-300" };
  if (cat === "Equipment")
    return { icon: Cpu, cls: "bg-teal-500/20 text-teal-200 border-teal-300/30", bar: "from-teal-400 to-emerald-300" };
  if (cat === "Furniture")
    return { icon: Armchair, cls: "bg-indigo-500/20 text-indigo-200 border-indigo-300/30", bar: "from-indigo-400 to-sky-300" };
  return { icon: ShieldCheck, cls: "bg-amber-500/20 text-amber-200 border-amber-300/30", bar: "from-amber-400 to-orange-300" };
}

const COPY = {
  fr: {
    area: "Surface totale",
    capacity: "Capacité",
    built: "Construction",
    valuation: "Valeur Patrimoine",
    healthTitle: "État des Équipements",
    valChartTitle: "Valeur par Catégorie",
    zonesTitle: "Espaces & Zones",
    seats: "places",
    assetsTitle: "Inventaire Patrimoine",
    addAsset: "Ajouter équipement",
    editAsset: "Modifier équipement",
    closeForm: "Annuler",
    searchPh: "Rechercher équipement ou zone...",
    allZones: "Toutes les zones",
    zoneLabel: "Zone / Espace",
    assetLabel: "Désignation",
    catLabel: "Catégorie",
    qtyLabel: "Qté",
    condLabel: "État",
    valLabel: "Valeur Est. (DA)",
    noteLabel: "Observation",
    saveBtn: "Enregistrer",
    reportBtn: "Signaler panne",
    openIssues: "Tickets de maintenance ouverts",
    noAssets: "Aucun équipement correspondant.",
    confirmDel: "Supprimer cet équipement de l'inventaire ?",
    healthy: "Bon état",
  },
  en: {
    area: "Total Surface",
    capacity: "Capacity",
    built: "Built Year",
    valuation: "Patrimony Value",
    healthTitle: "Asset Condition Health",
    valChartTitle: "Valuation by Category",
    zonesTitle: "Physical Spaces & Zones",
    seats: "seats",
    assetsTitle: "Patrimony & Equipment Registry",
    addAsset: "Add Asset",
    editAsset: "Edit Asset",
    closeForm: "Cancel",
    searchPh: "Search asset or zone...",
    allZones: "All Zones",
    zoneLabel: "Zone / Sub-space",
    assetLabel: "Asset / Equipment name",
    catLabel: "Category",
    qtyLabel: "Qty",
    condLabel: "Condition",
    valLabel: "Est. Value (DA)",
    noteLabel: "Condition note (optional)",
    saveBtn: "Save Asset",
    reportBtn: "Report Fault",
    openIssues: "Open Maintenance Tickets",
    noAssets: "No assets match this filter.",
    confirmDel: "Remove this asset from the registry?",
    healthy: "Healthy",
  },
  ar: {
    area: "المساحة الإجمالية",
    capacity: "الاستيعاب",
    built: "سنة البناء",
    valuation: "قيمة الممتلكات",
    healthTitle: "الحالة العامة للتجهيزات",
    valChartTitle: "توزيع القيمة حسب الفئة",
    zonesTitle: "الفضاءات والأجنحة الفرعية",
    seats: "مقعد",
    assetsTitle: "جرد الممتلكات والتجهيزات",
    addAsset: "إضافة تجهيز",
    editAsset: "تعديل تجهيز",
    closeForm: "إلغاء",
    searchPh: "بحث في الممتلكات أو الفضاءات...",
    allZones: "جميع الأجنحة",
    zoneLabel: "الجناح / الفضاء",
    assetLabel: "اسم التجهيز / الممتلك",
    catLabel: "الفئة",
    qtyLabel: "الكمية",
    condLabel: "الحالة",
    valLabel: "القيمة التقديرية (دج)",
    noteLabel: "ملاحظة حول الحالة (اختياري)",
    saveBtn: "حفظ التجهيز",
    reportBtn: "الإبلاغ عن عطل",
    openIssues: "بلاغات الصيانة المفتوحة",
    noAssets: "لا توجد ممتلكات مطابقة.",
    confirmDel: "حذف هذا العنصر من سجل الممتلكات؟",
    healthy: "سليم",
  },
};

export default function FacilityPatrimonyPage({ kind }: { kind: FacilityKind }) {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];
  const isManager = user ? MANAGER_ROLES.includes(user.role) || (kind === "library" && user.role === "FLIB") || (kind === "sports" && user.role === "FSPO") || (kind === "restaurant" && user.role === "FRES") : false;

  const [zoneFilter, setZoneFilter] = useState("");
  const [q, setQ] = useState("");
  const [ticketOpen, setTicketOpen] = useState(false);

  // Interactive chart hover states
  const [hoveredCond, setHoveredCond] = useState<"good" | "fair" | "faulty" | null>(null);
  const [hoveredCat, setHoveredCat] = useState<any | null>(null);
  const [hoveredActIdx, setHoveredActIdx] = useState<number | null>(null);

  // Smooth inline Asset Editor
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [fZone, setFZone] = useState("");
  const [fName, setFName] = useState("");
  const [fCat, setFCat] = useState("Equipment");
  const [fQty, setFQty] = useState(1);
  const [fCond, setFCond] = useState("good");
  const [fVal, setFVal] = useState(100000);
  const [fNote, setFNote] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["facility", kind],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/facilities/${kind}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed");
      return res.json() as Promise<any>;
    },
    refetchInterval: 15_000,
  });

  const zones = data?.zones ?? [];
  const assets = data?.assets ?? [];
  const catBreakdown = data?.category_breakdown ?? [];
  const activityPoints = data?.activity?.points ?? [];

  const filteredAssets = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return assets.filter((a: any) => {
      if (zoneFilter && a.zone_name !== zoneFilter) return false;
      if (needle) {
        return `${a.asset_name} ${a.zone_name} ${a.category} ${a.notes}`.toLowerCase().includes(needle);
      }
      return true;
    });
  }, [assets, zoneFilter, q]);

  const saveMut = useMutation({
    mutationFn: async () => {
      const token = useSession.getState().token;
      const url = editingId
        ? `/api/v1/facilities/assets/${editingId}`
        : `/api/v1/facilities/${kind}/assets`;
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          zone_name: fZone || zones[0]?.name || "Main Hall",
          asset_name: fName,
          category: fCat,
          quantity: Number(fQty),
          condition: fCond,
          estimated_value_dzd: Number(fVal),
          notes: fNote,
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      return res.json();
    },
    onSuccess: () => {
      toast.success(editingId ? "Asset updated" : "Asset added");
      setEditorOpen(false);
      setEditingId(null);
      void qc.invalidateQueries({ queryKey: ["facility", kind] });
    },
    onError: () => toast.error("Action restricted to managers"),
  });

  const quickConditionMut = useMutation({
    mutationFn: async ({ id, condition }: { id: number; condition: string }) => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/facilities/assets/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ condition }),
      });
      return res.json();
    },
    onSuccess: () => {
      toast.success("Condition updated");
      void qc.invalidateQueries({ queryKey: ["facility", kind] });
    },
  });

  const delMut = useMutation({
    mutationFn: async (id: number) => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/facilities/assets/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json();
    },
    onSuccess: () => {
      toast.success("Asset removed");
      void qc.invalidateQueries({ queryKey: ["facility", kind] });
    },
  });

  const openNew = () => {
    setEditingId(null);
    setFZone(zones[0]?.name || "");
    setFName("");
    setFCat("Equipment");
    setFQty(1);
    setFCond("good");
    setFVal(150000);
    setFNote("");
    setEditorOpen(true);
  };

  const openEdit = (a: any) => {
    setEditingId(a.id);
    setFZone(a.zone_name);
    setFName(a.asset_name);
    setFCat(a.category);
    setFQty(a.quantity);
    setFCond(a.condition);
    setFVal(a.estimated_value_dzd);
    setFNote(a.notes || "");
    setEditorOpen(true);
  };

  const HeroIcon = kind === "restaurant" ? UtensilsCrossed : kind === "library" ? Library : Trophy;
  const theme = HERO_THEMES[kind];
  const title = data ? (lang === "ar" ? data.title_ar : data.title_en) : "";
  const subtitle = data ? (lang === "ar" ? data.subtitle_ar : data.subtitle_en) : "";

  // Chart 1: Condition Donut math
  const totalAssets = Math.max(1, data?.total_assets ?? 1);
  const goodCnt = data?.good_count ?? 0;
  const fairCnt = data?.fair_count ?? 0;
  const faultyCnt = data?.faulty_count ?? 0;
  const goodPct = Math.round((goodCnt / totalAssets) * 100);
  const fairPct = Math.round((fairCnt / totalAssets) * 100);
  const faultyPct = Math.max(0, 100 - goodPct - fairPct);
  const r = 40;
  const circ = 2 * Math.PI * r;
  const goodDash = (goodCnt / totalAssets) * circ;
  const fairDash = (fairCnt / totalAssets) * circ;
  const faultyDash = (faultyCnt / totalAssets) * circ;

  // Chart 2: Max Category Value
  const maxCatVal = Math.max(1, ...catBreakdown.map((c: any) => c.value_dzd));

  // Chart 3: Activity Curve SVG
  const maxAct = Math.max(1, ...activityPoints.map((pt: any) => pt.val));
  const cW = 360;
  const cH = 96;
  const actPts = activityPoints.map((pt: any, i: number) => {
    const x = activityPoints.length > 1 ? (i / (activityPoints.length - 1)) * cW : cW / 2;
    const y = cH - 8 - (pt.val / maxAct) * (cH - 20);
    return { x, y, pt };
  });
  const actCoordStr = actPts.map((p: any) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const actArea = actCoordStr.length > 1 ? `M 0,${cH - 8} L ${actCoordStr.join(" L ")} L ${cW},${cH - 8} Z` : "";
  const actLine = actCoordStr.length > 1 ? `M ${actCoordStr.join(" L ")}` : "";
  const activeActPt = hoveredActIdx !== null ? actPts[hoveredActIdx] : null;

  return (
    <div className="space-y-5 pb-12">
      {/* ================= VIVID ARCHITECTURAL HERO BANNER ================= */}
      <div
        className={`relative overflow-hidden rounded-3xl border border-white/25 bg-gradient-to-br ${theme.grad} p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl`}
      >
        {/* Subtle decorative background emblem */}
        <HeroIcon className="pointer-events-none absolute -end-6 -bottom-6 size-44 opacity-[0.09] text-white" />

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/15 text-white shadow-lg">
              <HeroIcon className="size-7" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${theme.badge}`}>
                  {data?.code || kind.toUpperCase()}
                </span>
                {data?.location && (
                  <span className="font-mono text-[11px] text-white/75">{data.location}</span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">{title}</h1>
              <p className="max-w-2xl text-xs text-white/80">{subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTicketOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/40 bg-rose-500/25 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500/40 transition-colors"
          >
            <Wrench className="size-3.5" />
            <span>{t.reportBtn}</span>
          </button>
        </div>

        {/* 4 Clean Hero Metrics */}
        <div className="relative z-10 mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5">
            <span className="text-[11px] text-white/65">{t.area}</span>
            <p className="font-mono text-lg font-bold text-white">{data ? `${fmtNum(data.surface_m2)} m²` : "—"}</p>
          </div>
          <div className="rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5">
            <span className="text-[11px] text-white/65">{t.capacity}</span>
            <p className="font-mono text-lg font-bold text-white">{data ? `${fmtNum(data.capacity)} ${t.seats}` : "—"}</p>
          </div>
          <div className="rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5">
            <span className="text-[11px] text-white/65">{t.built}</span>
            <p className="font-mono text-lg font-bold text-white">{data?.built_year ?? "—"}</p>
          </div>
          <div className="rounded-xl border border-white/15 bg-black/25 px-3.5 py-2.5">
            <span className="text-[11px] text-white/65">{t.valuation}</span>
            <p className={`font-mono text-base font-bold ${theme.accent}`}>
              {data ? fmtDzd(data.total_asset_value_dzd) : "—"}
            </p>
          </div>
        </div>
      </div>

      {/* ================= THREE INTERACTIVE STATISTICS CHARTS ================= */}
      {!isLoading && data && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Chart 1: Interactive Condition Health Donut (4 cols) */}
          <div className="lg:col-span-4 rounded-2xl border border-white/20 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/90">{t.healthTitle}</h2>
              <Sparkles className="size-3.5 text-teal-200" />
            </div>

            <div className="flex items-center gap-4">
              <div className="relative flex size-24 shrink-0 items-center justify-center">
                <svg viewBox="0 0 100 100" className="size-24 -rotate-90 overflow-visible">
                  <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
                  {goodCnt > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke="#34d399"
                      strokeWidth={hoveredCond === "good" ? 13 : 10}
                      strokeDasharray={`${goodDash} ${circ}`}
                      strokeDashoffset={0}
                      className="cursor-pointer transition-all duration-200"
                      onMouseEnter={() => setHoveredCond("good")}
                      onMouseLeave={() => setHoveredCond(null)}
                    />
                  )}
                  {fairCnt > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth={hoveredCond === "fair" ? 13 : 10}
                      strokeDasharray={`${fairDash} ${circ}`}
                      strokeDashoffset={-goodDash}
                      className="cursor-pointer transition-all duration-200"
                      onMouseEnter={() => setHoveredCond("fair")}
                      onMouseLeave={() => setHoveredCond(null)}
                    />
                  )}
                  {faultyCnt > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke="#fb7185"
                      strokeWidth={hoveredCond === "faulty" ? 13 : 10}
                      strokeDasharray={`${faultyDash} ${circ}`}
                      strokeDashoffset={-(goodDash + fairDash)}
                      className="cursor-pointer transition-all duration-200"
                      onMouseEnter={() => setHoveredCond("faulty")}
                      onMouseLeave={() => setHoveredCond(null)}
                    />
                  )}
                </svg>
                <div className="pointer-events-none absolute text-center">
                  <span className="block font-mono text-base font-bold text-white">
                    {hoveredCond === "fair"
                      ? `${fairPct}%`
                      : hoveredCond === "faulty"
                      ? `${faultyPct}%`
                      : `${goodPct}%`}
                  </span>
                  <span className="block text-[9px] text-white/70">
                    {hoveredCond ? hoveredCond : t.healthy}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs flex-1">
                {(
                  [
                    ["good", goodCnt, "text-emerald-200", "bg-emerald-400"],
                    ["fair", fairCnt, "text-amber-200", "bg-amber-400"],
                    ["faulty", faultyCnt, "text-rose-200", "bg-rose-400"],
                  ] as const
                ).map(([key, cnt, textCls, dotCls]) => (
                  <div
                    key={key}
                    onMouseEnter={() => setHoveredCond(key)}
                    onMouseLeave={() => setHoveredCond(null)}
                    className={`flex items-center justify-between rounded-lg px-2 py-1 cursor-pointer transition-colors ${
                      hoveredCond === key ? "bg-white/15" : "hover:bg-white/[0.06]"
                    }`}
                  >
                    <span className={`inline-flex items-center gap-1.5 ${textCls}`}>
                      <span className={`size-2 rounded-full ${dotCls}`} />
                      {CONDITIONS.find((c) => c.value === key)?.[lang]}
                    </span>
                    <span className="font-mono font-bold text-white">{cnt}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Chart 2: Interactive Patrimony Valuation Bars by Category (4 cols) */}
          <div className="lg:col-span-4 rounded-2xl border border-white/20 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3">
            <div className="flex items-center justify-between min-h-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/90">{t.valChartTitle}</h2>
              {hoveredCat && (
                <span className="font-mono text-[10px] text-teal-200 font-semibold">
                  {hoveredCat.count} items · {fmtDzd(hoveredCat.value_dzd)}
                </span>
              )}
            </div>

            <div className="space-y-2.5 text-xs">
              {catBreakdown.map((c: any) => {
                const meta = categoryMeta(c.category);
                const CatIcon = meta.icon;
                const wPct = Math.max(4, (c.value_dzd / maxCatVal) * 100);
                const isHov = hoveredCat?.category === c.category;

                return (
                  <div
                    key={c.category}
                    onMouseEnter={() => setHoveredCat(c)}
                    onMouseLeave={() => setHoveredCat(null)}
                    className={`rounded-xl px-2 py-1 cursor-pointer transition-all ${
                      isHov ? "bg-white/[0.12] scale-[1.01]" : "hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="inline-flex items-center gap-1.5 text-white font-medium">
                        <CatIcon className="size-3.5 text-teal-200" />
                        {c.category}
                      </span>
                      <span className="font-mono text-white/80">{fmtDzd(c.value_dzd)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full bg-gradient-to-r ${meta.bar} transition-all duration-300 ${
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

          {/* Chart 3: Interactive Facility Peak Activity Crosshair Curve (4 cols) */}
          <div className="lg:col-span-4 rounded-2xl border border-white/20 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl flex flex-col justify-between space-y-2">
            <div className="flex items-center justify-between gap-2 min-h-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/90">
                {lang === "ar" ? data.activity.title_ar : data.activity.title_en}
              </h2>
              {activeActPt && (
                <span className="rounded-full border border-white/20 bg-black/40 px-2 py-0.5 font-mono text-[10px] text-teal-200">
                  {activeActPt.pt.label} · <strong>{activeActPt.pt.val}</strong> {data.activity.unit}
                </span>
              )}
            </div>

            <svg
              viewBox={`0 0 ${cW} ${cH}`}
              className="w-full h-24 overflow-visible"
              onMouseLeave={() => setHoveredActIdx(null)}
            >
              <defs>
                <linearGradient id={`facGrad-${kind}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.50" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.04" />
                </linearGradient>
              </defs>
              <line x1="0" y1="24" x2={cW} y2="24" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
              <line x1="0" y1={cH - 8} x2={cW} y2={cH - 8} stroke="rgba(255,255,255,0.16)" />
              {actArea && <path d={actArea} fill={`url(#facGrad-${kind})`} />}
              {actLine && <path d={actLine} fill="none" stroke="#5eead4" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
              {activeActPt && (
                <line
                  x1={activeActPt.x}
                  y1="6"
                  x2={activeActPt.x}
                  y2={cH - 8}
                  stroke="rgba(255,255,255,0.45)"
                  strokeDasharray="3 3"
                />
              )}
              {actPts.map((pt: any, i: number) => {
                const isHov = hoveredActIdx === i;
                const sliceW = cW / Math.max(1, actPts.length);
                return (
                  <g key={i}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHov ? 5.5 : 3}
                      fill={isHov ? "#ffffff" : "#5eead4"}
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
                      onMouseEnter={() => setHoveredActIdx(i)}
                    />
                  </g>
                );
              })}
            </svg>

            <div className="flex justify-between font-mono text-[10px] text-white/60" dir="ltr">
              {activityPoints.filter((_: any, i: number) => i === 0 || i === Math.floor(activityPoints.length / 2) || i === activityPoints.length - 1).map((pt: any) => (
                <span key={pt.label}>{pt.label}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= PHYSICAL SUB-ZONES WITH VIVID ICONS & SHARE BARS ================= */}
      <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-white/85 flex items-center gap-2">
          <Layers className="size-4 text-teal-200" /> {t.zonesTitle}
        </h2>

        <div className="grid gap-3 sm:grid-cols-5">
          {zones.map((z: any) => {
            const active = zoneFilter === z.name;
            const ZIcon = zoneIcon(z.name, kind);
            const areaPct = data?.surface_m2 ? Math.round((z.area_m2 / data.surface_m2) * 100) : 20;

            return (
              <button
                key={z.name}
                type="button"
                onClick={() => setZoneFilter(active ? "" : z.name)}
                className={`group rounded-xl border p-3.5 text-start transition-all text-xs space-y-2 ${
                  active
                    ? "border-teal-300 bg-teal-400/20 text-white scale-[1.02]"
                    : "border-white/15 bg-black/25 text-white/85 hover:bg-white/[0.08] hover:-translate-y-0.5"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-teal-200 group-hover:bg-white/20">
                    <ZIcon className="size-4" />
                  </div>
                  <span className="font-mono text-[10px] text-white/55">{areaPct}%</span>
                </div>

                <p className="font-semibold leading-snug">{z.name}</p>
                <div className="space-y-1">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                    <div className="h-full bg-teal-300/80" style={{ width: `${Math.max(8, areaPct)}%` }} />
                  </div>
                  <p className="font-mono text-[10px] text-white/65">
                    {fmtNum(z.area_m2)} m² {z.seats > 0 ? `· ${z.seats} ${t.seats}` : ""}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= OPEN TICKETS STRIP ================= */}
      {data?.open_tickets?.length > 0 && (
        <div className="rounded-2xl border border-amber-300/35 bg-amber-400/[0.12] p-4 backdrop-blur-2xl space-y-1.5 text-xs">
          <p className="font-semibold text-amber-200 flex items-center gap-1.5">
            <AlertTriangle className="size-4" /> {t.openIssues} ({data.open_tickets.length})
          </p>
          {data.open_tickets.map((tk: any) => (
            <p key={tk.number} className="text-white/85">
              <span className="font-mono text-amber-200 me-2">[{tk.status}]</span>
              {tk.description}
            </p>
          ))}
        </div>
      )}

      {/* ================= PATRIMONY & EQUIPMENT REGISTRY ================= */}
      <div className="space-y-3 text-xs">
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Flame className="size-4 text-teal-200" /> {t.assetsTitle} ({filteredAssets.length})
            </h2>

            <div className="w-48">
              <GlassSelect
                value={zoneFilter}
                onChange={setZoneFilter}
                options={[
                  { value: "", label: t.allZones },
                  ...zones.map((z: any) => ({ value: z.name, label: z.name })),
                ]}
              />
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 backdrop-blur-xl w-48">
              <Search className="size-3.5 text-white/50" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t.searchPh}
                className="w-full bg-transparent text-white placeholder:text-white/40 outline-none"
              />
            </div>
          </div>

          {isManager && (
            <button
              type="button"
              onClick={() => (editorOpen ? setEditorOpen(false) : openNew())}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
            >
              {editorOpen ? <X className="size-4" /> : <Plus className="size-4" />}
              <span>{editorOpen ? t.closeForm : t.addAsset}</span>
            </button>
          )}
        </div>

        {/* Smooth Inline Asset Editor */}
        {editorOpen && isManager && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate();
            }}
            className="animate-auth-enter relative z-20 rounded-2xl border border-white/30 bg-white/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-2">
              <h3 className="text-sm font-semibold text-white">{editingId ? t.editAsset : t.addAsset}</h3>
              <button type="button" onClick={() => setEditorOpen(false)} className="text-white/70 hover:text-white">
                <X className="size-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-white/75">{t.zoneLabel}</label>
                <GlassSelect
                  value={fZone}
                  onChange={setFZone}
                  options={zones.map((z: any) => ({ value: z.name, label: z.name }))}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-white/75">{t.assetLabel}</label>
                <input
                  required
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4 items-end">
              <div>
                <label className="mb-1 block text-white/75">{t.catLabel}</label>
                <GlassSelect
                  value={fCat}
                  onChange={setFCat}
                  options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-white/75">{t.qtyLabel}</label>
                <input
                  type="number"
                  min={1}
                  value={fQty}
                  onChange={(e) => setFQty(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 font-mono text-white outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-white/75">{t.condLabel}</label>
                <GlassSelect
                  value={fCond}
                  onChange={setFCond}
                  options={CONDITIONS.map((c) => ({ value: c.value, label: lang === "ar" ? c.ar : c.en }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-white/75">{t.valLabel}</label>
                <input
                  type="number"
                  step={10000}
                  min={0}
                  value={fVal}
                  onChange={(e) => setFVal(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 font-mono text-white outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                value={fNote}
                onChange={(e) => setFNote(e.target.value)}
                placeholder={t.noteLabel}
                className="flex-1 rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 outline-none"
              />
              <button
                type="submit"
                disabled={saveMut.isPending}
                className="rounded-xl bg-white px-5 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
              >
                {t.saveBtn}
              </button>
            </div>
          </form>
        )}

        {/* Assets List with Vivid Category Icon Badges */}
        {isLoading ? (
          <p className="py-10 text-center text-white/60">...</p>
        ) : filteredAssets.length === 0 ? (
          <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-white/65 backdrop-blur-2xl">
            {t.noAssets}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl divide-y divide-white/10 overflow-hidden">
            {filteredAssets.map((a: any) => {
              const cat = categoryMeta(a.category);
              const CatIcon = cat.icon;
              return (
                <div
                  key={a.id}
                  className={`flex flex-wrap items-center justify-between gap-3 p-4 transition-colors ${
                    a.condition === "faulty" ? "bg-rose-500/[0.14]" : "hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${cat.cls}`}>
                      <CatIcon className="size-4" />
                    </div>

                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-teal-200">
                          {a.category}
                        </span>
                        <span className="text-white/75">{a.zone_name}</span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            a.condition === "good"
                              ? "bg-emerald-500/25 text-emerald-100"
                              : a.condition === "fair"
                              ? "bg-amber-500/25 text-amber-100"
                              : "bg-rose-500/30 text-rose-100"
                          }`}
                        >
                          {a.condition === "good" && <CheckCircle2 className="size-3" />}
                          <span>{CONDITIONS.find((c) => c.value === a.condition)?.[lang] || a.condition}</span>
                        </span>
                      </div>

                      <p className="text-sm font-semibold text-white">
                        {a.asset_name} <span className="font-mono text-xs text-white/65 ms-1">×{a.quantity}</span>
                      </p>
                      {a.notes && <p className="text-[11px] text-white/65">{a.notes}</p>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <span className="font-mono font-semibold text-white">{fmtDzd(a.estimated_value_dzd)}</span>

                    {isManager && (
                      <div className="flex items-center gap-1.5">
                        {a.condition !== "good" && (
                          <button
                            type="button"
                            onClick={() => quickConditionMut.mutate({ id: a.id, condition: "good" })}
                            className="rounded-lg border border-emerald-300/30 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-100"
                          >
                            Good
                          </button>
                        )}
                        {a.condition !== "faulty" && (
                          <button
                            type="button"
                            onClick={() => quickConditionMut.mutate({ id: a.id, condition: "faulty" })}
                            className="rounded-lg border border-rose-300/30 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100"
                          >
                            Faulty
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
                        >
                          <Edit2 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(t.confirmDel)) delMut.mutate(a.id);
                          }}
                          className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {ticketOpen && data && (
        <TicketDialog
          room={{ code: data.code, name: title }}
          onClose={() => {
            setTicketOpen(false);
            void qc.invalidateQueries({ queryKey: ["facility", kind] });
          }}
        />
      )}
    </div>
  );
}
