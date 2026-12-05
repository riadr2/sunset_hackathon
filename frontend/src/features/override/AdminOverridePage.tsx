import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Monitor,
  Projector,
  Search,
  Sliders,
  Snowflake,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtTime } from "@/shared/lib/format";
import { buildingLabel, spaceTypeLabel } from "@/shared/lib/labels";
import { roomKeys, ticketKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { useSession } from "@/stores/session";

const EQUIP_KEYS = [
  { key: "vp", short: "VP", fr: "Vidéoprojecteur", en: "Projector (VP)", ar: "عارض ضوئي", icon: Projector },
  { key: "whiteboard", short: "Blanc", fr: "Tableau blanc", en: "Whiteboard", ar: "سبورة بيضاء", icon: Monitor },
  { key: "chalkboard", short: "Noir", fr: "Tableau noir", en: "Chalkboard", ar: "سبورة طباشير", icon: Monitor },
  { key: "clim", short: "Clim", fr: "Climatisation", en: "A/C (Clim)", ar: "مكيف هواء", icon: Snowflake },
  { key: "tbi", short: "TBI", fr: "Tableau TBI", en: "Smartboard", ar: "سبورة ذكية", icon: Sliders },
  { key: "reseau", short: "Réseau", fr: "Réseau / Wi-Fi", en: "Network / Wi-Fi", ar: "شبكة", icon: Sparkles },
] as const;

type EqKey = (typeof EQUIP_KEYS)[number]["key"];
type EqState = "operational" | "degraded" | "broken";

const COPY = {
  fr: {
    title: "Supervision Équipements (ATS)",
    sub: "Tableau de contrôle matriciel : cliquez sur une pastille pour diagnostiquer, certifier une salle ou escalader une panne.",
    kpiHealth: "Santé Matériel",
    kpiBroken: "Pannes critiques (HS)",
    kpiDegraded: "Équipements dégradés",
    kpiVerified: "Contrôles ATS enregistrés",
    allBuildings: "Tous les bâtiments",
    allEquip: "Tous équip.",
    anomaliesOnly: "Anomalies uniquement",
    searchPh: "Salle, département ou note...",
    roomCol: "Salle",
    certifyRoom: "Tout OK",
    inspectorTitle: "Diagnostic Rapide ATS",
    inspectorHint: "Cliquez sur n'importe quelle pastille du tableau pour modifier son état ou créer un ticket panne.",
    detailLabel: "Note technique / Constat",
    detailPh: "ex : Lampe faible, câble HDMI arraché...",
    saveBtn: "Appliquer l'état",
    escalateBtn: "Créer Ticket Panne (MA-01)",
    recentFeed: "Derniers contrôles ATS",
    ok: "OK",
    deg: "Dégradé",
    hs: "HS",
    presets: ["Vérifié OK", "Calibration requise", "Lampe / Filtre faible", "Hors service (HS)"],
    noMatches: "Aucune salle ne correspond à ces filtres.",
  },
  en: {
    title: "Live Equipment Supervision (ATS)",
    sub: "Compact matrix board: click any cell to diagnose hardware, certify a room, or escalate a breakdown.",
    kpiHealth: "Hardware Health",
    kpiBroken: "Critical Faults (HS)",
    kpiDegraded: "Degraded Items",
    kpiVerified: "ATS Overrides Logged",
    allBuildings: "All Buildings",
    allEquip: "All gear",
    anomaliesOnly: "Anomalies only",
    searchPh: "Room, department or note...",
    roomCol: "Room",
    certifyRoom: "All OK",
    inspectorTitle: "ATS Quick Diagnostic",
    inspectorHint: "Click any equipment cell in the matrix to update its truth state or open a fault ticket.",
    detailLabel: "Diagnostic Note",
    detailPh: "e.g. Dim projector lamp, RJ45 port damaged...",
    saveBtn: "Apply State",
    escalateBtn: "Open Fault Ticket (MA-01)",
    recentFeed: "Recent ATS Checks",
    ok: "OK",
    deg: "Degraded",
    hs: "Broken",
    presets: ["Verified OK", "Needs calibration", "Weak lamp / filter", "Out of order (HS)"],
    noMatches: "No rooms match the active filters.",
  },
  ar: {
    title: "مراقبة التجهيزات المباشرة (ATS)",
    sub: "لوحة تحكم شاملة: انقر على أي رمز لتشخيص الحالة، اعتماد القاعة أو فتح بلاغ عطل فوري.",
    kpiHealth: "جاهزية العتاد",
    kpiBroken: "أعطال حرجة (HS)",
    kpiDegraded: "أداء متدهور",
    kpiVerified: "فحوصات مسجلة",
    allBuildings: "كل المباني",
    allEquip: "كل التجهيزات",
    anomaliesOnly: "الأعطال فقط",
    searchPh: "بحث بالقاعة أو الملاحظة...",
    roomCol: "القاعة",
    certifyRoom: "الكل سليم",
    inspectorTitle: "التشخيص السريع",
    inspectorHint: "انقر على أي خلية في الجدول لتعديل حالتها أو تحويلها إلى بلاغ صيانة.",
    detailLabel: "ملاحظة التشخيص",
    detailPh: "مثال: ضعف الإضاءة أو كابل مقطوع...",
    saveBtn: "حفظ الحالة",
    escalateBtn: "إنشاء بلاغ عطل (MA-01)",
    recentFeed: "آخر التعديلات",
    ok: "سليم",
    deg: "متدهور",
    hs: "معطل",
    presets: ["تم الفحص سليم", "يحتاج معايرة", "مصباح ضعيف", "خارج الخدمة"],
    noMatches: "لا توجد قاعات مطابقة.",
  },
};

export default function AdminOverridePage() {
  const qc = useQueryClient();
  const { lang } = useSession();
  const t = COPY[lang];

  const [q, setQ] = useState("");
  const [bldFilter, setBldFilter] = useState("");
  const [eqFilter, setEqFilter] = useState<string>("");
  const [stateFilter, setStateFilter] = useState<"" | EqState | "overridden">("");
  const [anomaliesOnly, setAnomaliesOnly] = useState(false);

  const [selected, setSelected] = useState<{ roomCode: string; equipment: EqKey } | null>({
    roomCode: "ELN-43",
    equipment: "clim",
  });
  const [draftState, setDraftState] = useState<EqState>("broken");
  const [draftDetail, setDraftDetail] = useState("");

  const { data: roomsRes, isLoading: roomsLoading } = useQuery({
    queryKey: roomKeys.search({ overrideRooms: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const { data: overrideStates = [], isLoading: statesLoading } = useQuery({
    queryKey: ["override-states"],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/override/equipment", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json() as Promise<any[]>;
    },
    refetchInterval: 15_000,
  });

  const stateMap = useMemo(() => {
    const map = new Map<string, any>();
    overrideStates.forEach((s) => map.set(`${s.room_code}::${s.equipment}`, s));
    return map;
  }, [overrideStates]);

  const rooms = roomsRes?.data.rooms ?? [];

  const buildingOptions = useMemo(() => {
    const codes = Array.from(new Set(rooms.map((r) => r.building_code))).sort();
    return [
      { value: "", label: t.allBuildings },
      ...codes.map((c) => ({ value: c, label: `${c} · ${buildingLabel(c, lang)}` })),
    ];
  }, [rooms, lang, t.allBuildings]);

  const stats = useMemo(() => {
    let broken = 0;
    let degraded = 0;
    overrideStates.forEach((s) => {
      if (s.state === "broken") broken += 1;
      else if (s.state === "degraded") degraded += 1;
    });
    const totalChecks = Math.max(1, rooms.length * EQUIP_KEYS.length);
    const healthPct = Math.max(0, Math.round(((totalChecks - broken - degraded * 0.5) / totalChecks) * 1000) / 10);
    return { broken, degraded, healthPct, overrides: overrideStates.length };
  }, [rooms.length, overrideStates]);

  const filteredRooms = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = rooms.filter((r) => {
      if (bldFilter && r.building_code !== bldFilter) return false;
      const roomOverrides = EQUIP_KEYS.map((eq) => stateMap.get(`${r.code}::${eq.key}`)).filter(Boolean);

      if (anomaliesOnly) {
        const hasAnomaly = roomOverrides.some((s) => s.state === "broken" || s.state === "degraded");
        if (!hasAnomaly) return false;
      }
      if (stateFilter === "overridden") {
        if (roomOverrides.length === 0) return false;
      } else if (stateFilter) {
        const hasMatch = EQUIP_KEYS.some((eq) => {
          if (eqFilter && eq.key !== eqFilter) return false;
          const st = stateMap.get(`${r.code}::${eq.key}`)?.state || "operational";
          return st === stateFilter;
        });
        if (!hasMatch) return false;
      }
      if (needle) {
        const detailsText = roomOverrides.map((s) => s.detail || "").join(" ");
        if (!`${r.code} ${r.name} ${r.department} ${detailsText}`.toLowerCase().includes(needle)) return false;
      }
      return true;
    });

    // Prioritize rooms with anomalies at the top so ATS sees broken gear immediately
    return list.sort((a, b) => {
      const score = (rc: string) => {
        let s = 0;
        for (const eq of EQUIP_KEYS) {
          const st = stateMap.get(`${rc}::${eq.key}`)?.state;
          if (st === "broken") s += 10;
          else if (st === "degraded") s += 3;
        }
        return s;
      };
      return score(b.code) - score(a.code);
    });
  }, [rooms, bldFilter, eqFilter, stateFilter, anomaliesOnly, q, stateMap]);

  const overrideMut = useMutation({
    mutationFn: async ({
      roomCode,
      equipment,
      state,
      detail,
    }: {
      roomCode: string;
      equipment: string;
      state: EqState;
      detail: string;
    }) => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/override/equipment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ room_code: roomCode, equipment, state, detail }),
      });
      if (!res.ok) throw new Error("Override failed");
      return res.json();
    },
    onSuccess: (d) => {
      toast.success(`${d.room_code} · ${d.equipment.toUpperCase()} → ${d.state}`);
      void qc.invalidateQueries({ queryKey: ["override-states"] });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: () => toast.error("Action réservée à A3/N*/W1"),
  });

  const certifyRoomMut = useMutation({
    mutationFn: async (roomCode: string) => {
      const token = useSession.getState().token;
      await Promise.all(
        (["vp", "clim", "reseau"] as const).map((eq) =>
          fetch("/api/v1/override/equipment", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              room_code: roomCode,
              equipment: eq,
              state: "operational",
              detail: "Certifié conforme ATS",
            }),
          })
        )
      );
      return roomCode;
    },
    onSuccess: (rc) => {
      toast.success(`${rc} certifiée 100% opérationnelle`);
      void qc.invalidateQueries({ queryKey: ["override-states"] });
    },
    onError: () => toast.error("Action réservée à A3/N*/W1"),
  });

  const escalateTicketMut = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error("No selection");
      return api.createTicket({
        room_code: selected.roomCode,
        equipment: selected.equipment,
        urgency: draftState === "broken" ? "haute" : "moyenne",
        description: draftDetail.trim() || `Anomalie détectée en supervision ATS (${selected.equipment})`,
        photo_data: "",
      });
    },
    onSuccess: (tk) => {
      toast.success(`Ticket ${tk.number} ouvert pour ${tk.room_code}`);
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
    },
    onError: (err: any) => toast.error(err?.detail?.message || "Erreur création ticket"),
  });

  const openCellInspector = (roomCode: string, eq: EqKey) => {
    const rec = stateMap.get(`${roomCode}::${eq}`);
    setSelected({ roomCode, equipment: eq });
    setDraftState((rec?.state as EqState) || "operational");
    setDraftDetail(rec?.detail || "");
  };

  const visibleEquipCols = eqFilter ? EQUIP_KEYS.filter((e) => e.key === eqFilter) : EQUIP_KEYS;
  const selectedRoomObj = selected ? rooms.find((r) => r.code === selected.roomCode) : null;
  const selectedEqMeta = selected ? EQUIP_KEYS.find((e) => e.key === selected.equipment) : null;

  return (
    <div className="space-y-4 pb-12 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
          <p className="text-xs text-white/70 mt-0.5">{t.sub}</p>
        </div>
      </div>

      {/* 4 Interactive Click-to-Filter KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setStateFilter("");
            setAnomaliesOnly(false);
          }}
          className={`rounded-2xl border p-4 text-start backdrop-blur-2xl transition-all ${
            !stateFilter && !anomaliesOnly
              ? "border-teal-300/60 bg-teal-500/20 shadow-[0_0_24px_rgba(45,212,191,0.18)]"
              : "border-white/20 bg-white/[0.10] hover:bg-white/[0.15]"
          }`}
        >
          <span className="text-[11px] text-white/75 flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-emerald-300" /> {t.kpiHealth}
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-white">{stats.healthPct}%</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setAnomaliesOnly(false);
            setStateFilter(stateFilter === "broken" ? "" : "broken");
          }}
          className={`rounded-2xl border p-4 text-start backdrop-blur-2xl transition-all ${
            stateFilter === "broken"
              ? "border-rose-400 bg-rose-500/25 shadow-[0_0_24px_rgba(244,63,94,0.22)]"
              : "border-rose-300/30 bg-rose-500/10 hover:bg-rose-500/20"
          }`}
        >
          <span className="text-[11px] text-rose-100 flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 text-rose-300" /> {t.kpiBroken}
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-200">{stats.broken}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setAnomaliesOnly(false);
            setStateFilter(stateFilter === "degraded" ? "" : "degraded");
          }}
          className={`rounded-2xl border p-4 text-start backdrop-blur-2xl transition-all ${
            stateFilter === "degraded"
              ? "border-amber-300 bg-amber-500/25 shadow-[0_0_24px_rgba(251,191,36,0.2)]"
              : "border-amber-300/30 bg-amber-400/10 hover:bg-amber-400/20"
          }`}
        >
          <span className="text-[11px] text-amber-100 flex items-center gap-1.5">
            <Wrench className="size-3.5 text-amber-300" /> {t.kpiDegraded}
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-200">{stats.degraded}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setAnomaliesOnly(false);
            setStateFilter(stateFilter === "overridden" ? "" : "overridden");
          }}
          className={`rounded-2xl border p-4 text-start backdrop-blur-2xl transition-all ${
            stateFilter === "overridden"
              ? "border-sky-300 bg-sky-500/25"
              : "border-white/20 bg-white/[0.10] hover:bg-white/[0.15]"
          }`}
        >
          <span className="text-[11px] text-white/75 flex items-center gap-1.5">
            <Sliders className="size-3.5 text-sky-300" /> {t.kpiVerified}
          </span>
          <p className="mt-1 font-mono text-2xl font-bold text-sky-200">{stats.overrides}</p>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-white/20 bg-white/[0.12] p-3.5 backdrop-blur-2xl">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-52">
            <GlassSelect searchable value={bldFilter} onChange={setBldFilter} options={buildingOptions} />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setEqFilter("")}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                !eqFilter ? "bg-white text-[#0B141A] font-semibold" : "bg-white/[0.08] text-white/80 hover:bg-white/15"
              }`}
            >
              {t.allEquip}
            </button>
            {EQUIP_KEYS.map((eq) => (
              <button
                key={eq.key}
                type="button"
                onClick={() => setEqFilter(eqFilter === eq.key ? "" : eq.key)}
                className={`rounded-lg px-2.5 py-1.5 font-mono text-[11px] transition-colors ${
                  eqFilter === eq.key
                    ? "bg-teal-300 text-[#041D24] font-bold"
                    : "bg-white/[0.08] text-white/80 hover:bg-white/15"
                }`}
              >
                {eq.short}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAnomaliesOnly((v) => !v)}
            className={`rounded-xl border px-3 py-1.5 font-semibold transition-colors ${
              anomaliesOnly
                ? "border-rose-300 bg-rose-500/30 text-white"
                : "border-white/20 bg-white/[0.06] text-white/80 hover:bg-white/15"
            }`}
          >
            {t.anomaliesOnly}
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 w-full sm:w-56">
          <Search className="size-3.5 text-white/60" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.searchPh}
            className="w-full bg-transparent text-white placeholder:text-white/45 outline-none"
          />
        </div>
      </div>

      {/* 2-Column Command Workspace: Compact Matrix (Left) + Sticky Diagnostic Inspector (Right) */}
      <div className="grid gap-4 lg:grid-cols-12 items-start">
        {/* Compact Interactive Hardware Matrix */}
        <div className="lg:col-span-8 rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl overflow-hidden">
          {roomsLoading || statesLoading ? (
            <p className="py-12 text-center text-white/70">Chargement de la matrice équipements...</p>
          ) : filteredRooms.length === 0 ? (
            <p className="py-12 text-center text-white/70">{t.noMatches}</p>
          ) : (
            <div className="max-h-[60dvh] overflow-auto">
              <table className="w-full text-start text-xs text-white">
                <thead className="sticky top-0 z-10 border-b border-white/15 bg-[#0a1a27]/95 backdrop-blur-xl font-mono text-[11px] text-white/75">
                  <tr>
                    <th className="px-3.5 py-3 text-start">{t.roomCol}</th>
                    {visibleEquipCols.map((eq) => (
                      <th key={eq.key} className="px-2 py-3 text-center">
                        {eq.short}
                      </th>
                    ))}
                    <th className="px-3 py-3 text-end"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredRooms.slice(0, 80).map((rm) => (
                    <tr key={rm.code} className="hover:bg-white/[0.05] transition-colors">
                      <td className="px-3.5 py-2.5">
                        <div className="font-mono font-bold text-teal-200">{rm.code}</div>
                        <div className="text-[10px] text-white/65 truncate max-w-[150px]">
                          {rm.building_code} · {rm.department}
                        </div>
                      </td>

                      {visibleEquipCols.map((eq) => {
                        const rec = stateMap.get(`${rm.code}::${eq.key}`);
                        const st = (rec?.state as EqState) || "operational";
                        const isSel = selected?.roomCode === rm.code && selected?.equipment === eq.key;

                        return (
                          <td key={eq.key} className="px-1.5 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => openCellInspector(rm.code, eq.key)}
                              title={rec?.detail || `${rm.code} · ${eq[lang]}: ${st}`}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] font-bold transition-all ${
                                isSel ? "ring-2 ring-white scale-105 " : ""
                              }${
                                st === "broken"
                                  ? "bg-rose-500/35 text-rose-100 border border-rose-400/50"
                                  : st === "degraded"
                                  ? "bg-amber-400/30 text-amber-100 border border-amber-300/50"
                                  : "bg-emerald-500/15 text-emerald-200 border border-emerald-400/25 hover:bg-emerald-500/30"
                              }`}
                            >
                              <span>{st === "broken" ? t.hs : st === "degraded" ? t.deg : t.ok}</span>
                            </button>
                          </td>
                        );
                      })}

                      <td className="px-3 py-2 text-end">
                        <button
                          type="button"
                          onClick={() => certifyRoomMut.mutate(rm.code)}
                          disabled={certifyRoomMut.isPending}
                          className="rounded-lg border border-white/20 bg-white/[0.06] px-2 py-1 text-[10px] font-medium text-white/85 hover:bg-emerald-500/25 hover:text-emerald-100 transition-colors"
                          title={t.certifyRoom}
                        >
                          ✓ {t.certifyRoom}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Sticky Right Diagnostic Inspector + Live Overrides Feed */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="rounded-2xl border border-white/25 bg-white/[0.14] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.3)] backdrop-blur-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
              <div className="flex items-center gap-2">
                <Sliders className="size-4 text-teal-200" />
                <h2 className="text-sm font-semibold text-white">{t.inspectorTitle}</h2>
              </div>
              {selected && (
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded p-1 text-white/60 hover:text-white"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {!selected ? (
              <p className="text-xs text-white/75 leading-relaxed py-4">{t.inspectorHint}</p>
            ) : (
              <div className="space-y-3.5">
                <div className="rounded-xl border border-white/15 bg-black/25 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-bold text-teal-200">{selected.roomCode}</span>
                    <span className="rounded-md bg-white/15 px-2 py-0.5 font-semibold text-white">
                      {selectedEqMeta ? selectedEqMeta[lang] : selected.equipment}
                    </span>
                  </div>
                  {selectedRoomObj && (
                    <p className="mt-1 text-[11px] text-white/70">
                      {spaceTypeLabel(selectedRoomObj.space_type, lang)} · {selectedRoomObj.department}
                    </p>
                  )}
                </div>

                {/* 3 State Selector Buttons */}
                <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDraftState("operational")}
                    className={`rounded-xl border py-2 font-bold transition-all ${
                      draftState === "operational"
                        ? "border-emerald-300 bg-emerald-400 text-[#041D24]"
                        : "border-white/20 bg-white/[0.06] text-white/80 hover:bg-white/15"
                    }`}
                  >
                    {t.ok}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftState("degraded")}
                    className={`rounded-xl border py-2 font-bold transition-all ${
                      draftState === "degraded"
                        ? "border-amber-300 bg-amber-400 text-[#041D24]"
                        : "border-white/20 bg-white/[0.06] text-white/80 hover:bg-white/15"
                    }`}
                  >
                    {t.deg}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftState("broken")}
                    className={`rounded-xl border py-2 font-bold transition-all ${
                      draftState === "broken"
                        ? "border-rose-300 bg-rose-500 text-white"
                        : "border-white/20 bg-white/[0.06] text-white/80 hover:bg-white/15"
                    }`}
                  >
                    {t.hs}
                  </button>
                </div>

                {/* Quick Presets + Custom Diagnostic Detail */}
                <div className="space-y-1.5">
                  <label className="block text-white/80 font-medium">{t.detailLabel}</label>
                  <input
                    value={draftDetail}
                    onChange={(e) => setDraftDetail(e.target.value)}
                    placeholder={t.detailPh}
                    className="w-full rounded-xl border border-white/20 bg-black/25 px-3 py-2 text-white placeholder:text-white/45 outline-none focus:border-teal-300"
                  />
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {t.presets.map((pr) => (
                      <button
                        key={pr}
                        type="button"
                        onClick={() => setDraftDetail(pr)}
                        className="rounded-lg border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] text-white/80 hover:bg-white/15"
                      >
                        {pr}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={overrideMut.isPending}
                    onClick={() =>
                      overrideMut.mutate({
                        roomCode: selected.roomCode,
                        equipment: selected.equipment,
                        state: draftState,
                        detail: draftDetail || draftState,
                      })
                    }
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-2.5 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-50"
                  >
                    <Check className="size-4" />
                    <span>{t.saveBtn}</span>
                  </button>

                  {draftState !== "operational" && (
                    <button
                      type="button"
                      disabled={escalateTicketMut.isPending}
                      onClick={() => escalateTicketMut.mutate()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-300/40 bg-rose-500/20 py-2 font-semibold text-rose-100 hover:bg-rose-500/35"
                    >
                      <Wrench className="size-3.5" />
                      <span>{t.escalateBtn}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Recent Live ATS Activity Feed */}
          <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-4 backdrop-blur-2xl space-y-2.5">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-teal-200">
              {t.recentFeed} ({overrideStates.length})
            </h3>
            <div className="divide-y divide-white/10 max-h-48 overflow-y-auto">
              {overrideStates.slice(0, 8).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => openCellInspector(s.room_code, s.equipment)}
                  className="flex w-full items-center justify-between gap-2 py-2 text-start hover:bg-white/[0.06] px-1.5 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-white">{s.room_code}</span>
                      <span className="font-mono text-[10px] uppercase text-teal-200">{s.equipment}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                          s.state === "broken"
                            ? "bg-rose-500/30 text-rose-100"
                            : s.state === "degraded"
                            ? "bg-amber-400/25 text-amber-100"
                            : "bg-emerald-500/25 text-emerald-100"
                        }`}
                      >
                        {s.state}
                      </span>
                    </div>
                    {s.detail && <p className="text-[10px] text-white/70 truncate">{s.detail}</p>}
                  </div>
                  <span className="font-mono text-[10px] text-white/55 shrink-0">
                    {s.updated_at ? fmtTime(s.updated_at) : ""}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
