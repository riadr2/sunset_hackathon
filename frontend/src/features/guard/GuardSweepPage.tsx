import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  KeyRound,
  Moon,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtTime } from "@/shared/lib/format";
import { buildingLabel, floorLabel } from "@/shared/lib/labels";
import { roomKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { useSession } from "@/stores/session";

type GuardTab = "morning" | "evening" | "passes";
type StatusFilter = "all" | "todo" | "done";

const COPY = {
  fr: {
    title: "Ronde & Fermeture",
    sub: "Ouverture matinale, extinction climatisation/éclairage le soir et autorisations tardives.",
    tabMorning: "Ronde Matin",
    tabEvening: "Ronde Soir",
    tabPasses: "Autorisations Tardives",
    allBlocs: "Salles principales",
    searchPh: "Rechercher salle ou département...",
    filterAll: "Tout",
    filterTodo: "À faire",
    filterDone: "Fait",
    confirmBatch: "Valider Top 20",
    confirmDone: "Valider",
    doneBadge: "Vérifiée",
    undo: "Annuler",
    firstClass: "Ouverture",
    lastClass: "Fin dernier cours",
    keyOut: "Clé détenue par",
    stayPass: "Autorisé jusqu'à",
    issuePass: "Délivrer autorisation",
    closeForm: "Annuler",
    room: "Salle",
    holder: "Personne / Équipe autorisée",
    reason: "Motif",
    until: "Valable jusqu'à",
    submitPass: "Émettre",
    clearPass: "Confirmer sortie",
    activeBadge: "Actif",
    clearedBadge: "Sortie confirmée",
    empty: "Aucune salle correspondante.",
  },
  en: {
    title: "Guard Sweep",
    sub: "Morning room rounds, evening power shutdown, and after-hours stay passes.",
    tabMorning: "Morning Round",
    tabEvening: "Evening Round",
    tabPasses: "After-Hours Passes",
    allBlocs: "Key Campus Rooms",
    searchPh: "Search room or department...",
    filterAll: "All",
    filterTodo: "Pending",
    filterDone: "Completed",
    confirmBatch: "Confirm Top 20",
    confirmDone: "Confirm Done",
    doneBadge: "Done",
    undo: "Undo",
    firstClass: "Opens",
    lastClass: "Last class ends",
    keyOut: "Key held by",
    stayPass: "After-hours pass until",
    issuePass: "Issue Clearance Pass",
    closeForm: "Cancel",
    room: "Room",
    holder: "Authorized person / team",
    reason: "Reason",
    until: "Valid until",
    submitPass: "Issue Pass",
    clearPass: "Confirm Exit",
    activeBadge: "Active Pass",
    clearedBadge: "Done · Exited",
    empty: "No rooms match this filter.",
  },
  ar: {
    title: "جولة المراقبة والغلق",
    sub: "جولات الفتح الصباحي للقاعات، إطفاء المكيفات والإنارة مساءً، وتصاريح البقاء بعد الدوام.",
    tabMorning: "الجولة الصباحية",
    tabEvening: "الجولة المسائية",
    tabPasses: "تصاريح بعد الدوام",
    allBlocs: "القاعات الرئيسية",
    searchPh: "بحث بالقاعة أو القسم...",
    filterAll: "الكل",
    filterTodo: "المتبقي",
    filterDone: "المنجز",
    confirmBatch: "تأكيد 20 قاعة",
    confirmDone: "تأكيد الإنجاز",
    doneBadge: "منجز",
    undo: "تراجع",
    firstClass: "يفتح",
    lastClass: "تنتهي آخر حصة",
    keyOut: "المفتاح بحوزة",
    stayPass: "تصريح بقاء حتى",
    issuePass: "منح تصريح بقاء",
    closeForm: "إلغاء",
    room: "القاعة",
    holder: "الشخص / الفريق المصرح له",
    reason: "السبب",
    until: "صالح حتى",
    submitPass: "إصدار التصريح",
    clearPass: "تأكيد الخروج",
    activeBadge: "تصريح نشط",
    clearedBadge: "مكتمل · تم الخروج",
    empty: "لا توجد قاعات مطابقة.",
  },
};

export default function GuardSweepPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const canSweep = user ? ["A3", "W1", "SUP"].includes(user.role) : false;
  const t = COPY[lang];

  const [tab, setTab] = useState<GuardTab>("evening");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [building, setBuilding] = useState("");
  const [q, setQ] = useState("");

  const [passFormOpen, setPassFormOpen] = useState(false);
  const [pRoom, setPRoom] = useState("LABO-LRI");
  const [pHolder, setPHolder] = useState("");
  const [pReason, setPReason] = useState("");
  const [pUntil, setPUntil] = useState("20:30");

  const sweepMode = tab === "morning" ? "morning" : "evening";

  const { data: board, isLoading } = useQuery({
    queryKey: ["guard-board", sweepMode, building],
    queryFn: async () => {
      const token = useSession.getState().token;
      const usp = new URLSearchParams({ mode: sweepMode });
      if (building) usp.set("building", building);
      const res = await fetch(`/api/v1/guard-sweep/board?${usp}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed");
      return res.json() as Promise<any>;
    },
    enabled: tab !== "passes",
    refetchInterval: 15_000,
  });

  const { data: passes = [] } = useQuery({
    queryKey: ["guard-passes"],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/guard-sweep/passes", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json() as Promise<any[]>;
    },
    refetchInterval: 15_000,
  });

  const { data: buildings = [] } = useQuery({
    queryKey: ["buildings"],
    queryFn: () => api.buildings(),
  });

  const { data: roomsRes } = useQuery({
    queryKey: roomKeys.search({ guardRooms: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const rooms = roomsRes?.data.rooms ?? [];
  const allBoardItems = board?.items ?? [];
  const doneCount = allBoardItems.filter((x: any) => x.swept).length;
  const todoCount = allBoardItems.length - doneCount;

  const visibleItems = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return allBoardItems.filter((it: any) => {
      if (statusFilter === "todo" && it.swept) return false;
      if (statusFilter === "done" && !it.swept) return false;
      if (needle) {
        return `${it.room_code} ${it.department} ${it.building_code}`.toLowerCase().includes(needle);
      }
      return true;
    });
  }, [allBoardItems, statusFilter, q]);

  const uncheckedCodes = visibleItems.filter((x: any) => !x.swept).map((x: any) => x.room_code);

  const sweepMut = useMutation({
    mutationFn: async (codes: string[]) => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/guard-sweep/check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ mode: sweepMode, room_codes: codes }),
      });
      if (!res.ok) throw new Error("Sweep failed");
      return res.json();
    },
    onSuccess: (d) => {
      toast.success(lang === "ar" ? `تم تأكيد ${d.swept} قاعة` : `${d.swept} room(s) confirmed done`);
      void qc.invalidateQueries({ queryKey: ["guard-board"] });
    },
  });

  const undoMut = useMutation({
    mutationFn: async (code: string) => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/guard-sweep/uncheck", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ mode: sweepMode, room_codes: [code] }),
      });
      if (!res.ok) throw new Error("Undo failed");
      return res.json();
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["guard-board"] });
    },
  });

  const createPassMut = useMutation({
    mutationFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/guard-sweep/passes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          room_code: pRoom,
          holder_name: pHolder,
          reason: pReason,
          valid_until: pUntil,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم إصدار التصريح" : "After-hours pass issued");
      setPHolder("");
      setPReason("");
      setPassFormOpen(false);
      void qc.invalidateQueries({ queryKey: ["guard-passes"] });
      void qc.invalidateQueries({ queryKey: ["guard-board"] });
    },
  });

  const clearPassMut = useMutation({
    mutationFn: async (id: number) => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/guard-sweep/passes/${id}/clear`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json();
    },
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم الخروج" : "Confirmed exit");
      void qc.invalidateQueries({ queryKey: ["guard-passes"] });
      void qc.invalidateQueries({ queryKey: ["guard-board"] });
    },
  });

  const activePassesCount = passes.filter((p) => p.status === "active").length;

  return (
    <div className="space-y-5 pb-12">
      {/* ================= HEADER ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
        </div>

        <button
          type="button"
          onClick={() => {
            setTab("passes");
            setPassFormOpen((v) => !v);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0B141A] shadow-sm transition-colors hover:bg-slate-200"
        >
          {passFormOpen ? <X className="size-4" /> : <Plus className="size-4" />}
          <span>{passFormOpen ? t.closeForm : t.issuePass}</span>
        </button>
      </div>

      {/* ================= INLINE AFTER-HOURS PASS FORM ================= */}
      {passFormOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createPassMut.mutate();
          }}
          className="animate-auth-enter relative z-20 rounded-2xl border border-white/30 bg-white/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl space-y-4 text-xs"
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-white/80">{t.room}</label>
              <GlassSelect
                searchable
                value={pRoom}
                onChange={setPRoom}
                options={rooms.map((r) => ({ value: r.code, label: `${r.code} · ${r.department}` }))}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.holder}</label>
              <input
                required
                value={pHolder}
                onChange={(e) => setPHolder(e.target.value)}
                placeholder="e.g. LRI Research Team"
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.reason}</label>
              <input
                required
                value={pReason}
                onChange={(e) => setPReason(e.target.value)}
                placeholder="e.g. Lab cluster maintenance"
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.until}</label>
              <input
                type="time"
                dir="ltr"
                value={pUntil}
                onChange={(e) => setPUntil(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 font-mono text-white outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPassFormOpen(false)}
              className="rounded-xl border border-white/20 px-4 py-2 text-white/80 hover:bg-white/10"
            >
              {t.closeForm}
            </button>
            <button
              type="submit"
              disabled={createPassMut.isPending}
              className="rounded-xl bg-white px-5 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
            >
              {t.submitPass}
            </button>
          </div>
        </form>
      )}

      {/* ================= TABS + FILTERS ================= */}
      <div className="relative z-10 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1 self-start rounded-2xl border border-white/20 bg-white/[0.10] p-1 backdrop-blur-2xl text-xs">
          <button
            type="button"
            onClick={() => setTab("morning")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "morning" ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
            }`}
          >
            <Sun className="size-3.5" />
            <span>{t.tabMorning}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("evening")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "evening" ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
            }`}
          >
            <Moon className="size-3.5" />
            <span>{t.tabEvening}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("passes")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "passes" ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
            }`}
          >
            <ShieldCheck className="size-3.5" />
            <span>{t.tabPasses} ({activePassesCount})</span>
          </button>
        </div>

        {tab !== "passes" && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center rounded-xl border border-white/20 bg-white/[0.10] p-0.5 backdrop-blur-xl">
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className={`rounded-lg px-2.5 py-1 font-medium ${statusFilter === "all" ? "bg-white text-[#0B141A] font-semibold" : "text-white/75"}`}
              >
                {t.filterAll} ({allBoardItems.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("todo")}
                className={`rounded-lg px-2.5 py-1 font-medium ${statusFilter === "todo" ? "bg-white text-[#0B141A] font-semibold" : "text-white/75"}`}
              >
                {t.filterTodo} ({todoCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("done")}
                className={`rounded-lg px-2.5 py-1 font-medium ${statusFilter === "done" ? "bg-emerald-400 text-[#0B141A] font-semibold" : "text-emerald-200"}`}
              >
                {t.filterDone} ({doneCount})
              </button>
            </div>

            <div className="w-48">
              <GlassSelect
                value={building}
                onChange={setBuilding}
                options={[
                  { value: "", label: t.allBlocs },
                  ...buildings.map((b) => ({ value: b.code, label: buildingLabel(b.code, lang) })),
                ]}
              />
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 backdrop-blur-xl w-44">
              <Search className="size-3.5 text-white/50" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t.searchPh}
                className="w-full bg-transparent text-white placeholder:text-white/40 outline-none"
              />
            </div>

            {canSweep && uncheckedCodes.length > 0 && (
              <button
                type="button"
                onClick={() => sweepMut.mutate(uncheckedCodes.slice(0, 20))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/35 bg-emerald-500/20 px-3 py-2 font-semibold text-emerald-100 hover:bg-emerald-500/30"
              >
                <ClipboardCheck className="size-3.5" />
                <span>{t.confirmBatch}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* ================= TAB CONTENT ================= */}
      {tab === "passes" ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl divide-y divide-white/10 animate-tab-enter">
          {passes.map((p) => {
            const isCleared = p.status !== "active";
            return (
              <div
                key={p.id}
                className={`flex flex-wrap items-center justify-between gap-3 p-4 text-xs transition-colors ${
                  isCleared ? "bg-emerald-500/[0.10]" : ""
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                      {p.room_code}
                    </span>
                    <span className="font-mono text-white/80">
                      {p.pass_date} · {t.until} {p.valid_until}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        isCleared
                          ? "bg-emerald-400/25 text-emerald-100"
                          : "bg-amber-500/25 text-amber-100"
                      }`}
                    >
                      {isCleared && <CheckCircle2 className="size-3" />}
                      <span>{isCleared ? t.clearedBadge : t.activeBadge}</span>
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white">{p.holder_name}</p>
                  <p className="text-white/70">{p.reason}</p>
                </div>

                {!isCleared && (
                  <button
                    type="button"
                    onClick={() => clearPassMut.mutate(p.id)}
                    className="rounded-xl bg-white px-3.5 py-1.5 font-semibold text-[#0B141A] hover:bg-slate-200"
                  >
                    {t.clearPass}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : isLoading ? (
        <p className="py-10 text-center text-xs text-white/60">...</p>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/65 backdrop-blur-2xl">
          {t.empty}
        </div>
      ) : (
        /* SINGLE OUTER GLASS CONTAINER (Prevents Safari/Chrome GPU blur drop!) */
        <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl divide-y divide-white/10 overflow-hidden animate-tab-enter">
          {visibleItems.map((it: any) => (
            <div
              key={it.room_code}
              className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs transition-colors ${
                it.swept ? "bg-emerald-500/[0.14]" : "hover:bg-white/[0.04]"
              }`}
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                    {it.room_code}
                  </span>
                  <span className="text-white/90 font-medium">{it.department}</span>
                  <span className="text-white/55">
                    · {buildingLabel(it.building_code, lang)} · {floorLabel(it.floor, lang)}
                  </span>
                </div>

                {(it.sessions_today > 0 || it.key_held_by || it.after_hours_until) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/75">
                    {it.sessions_today > 0 && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="size-3" />
                        {tab === "morning"
                          ? `${t.firstClass}: ${it.first_start}`
                          : `${t.lastClass}: ${it.last_end}`}
                      </span>
                    )}

                    {it.key_held_by && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 px-2 py-0.5 text-[10px] font-medium text-amber-100">
                        <KeyRound className="size-3" /> {t.keyOut}: {it.key_held_by}
                      </span>
                    )}

                    {it.after_hours_until && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/25 px-2 py-0.5 text-[10px] font-medium text-sky-100">
                        <ShieldCheck className="size-3" /> {t.stayPass} {it.after_hours_until} ({it.after_hours_holder})
                      </span>
                    )}
                  </div>
                )}
              </div>

              {it.swept ? (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/40 bg-emerald-400/25 px-3 py-1.5 font-semibold text-emerald-100">
                    <CheckCircle2 className="size-3.5" />
                    <span>
                      {t.doneBadge} · {it.swept_at ? fmtTime(it.swept_at) : ""}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => undoMut.mutate(it.room_code)}
                    className="rounded-xl border border-white/15 bg-white/[0.08] p-1.5 text-white/70 hover:bg-white/15 hover:text-white"
                    title={t.undo}
                  >
                    <RotateCcw className="size-3.5" />
                  </button>
                </div>
              ) : canSweep ? (
                <button
                  type="button"
                  onClick={() => sweepMut.mutate([it.room_code])}
                  disabled={sweepMut.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 font-semibold text-[#0B141A] hover:bg-slate-200 shrink-0"
                >
                  <Check className="size-3.5" />
                  <span>{t.confirmDone}</span>
                </button>
              ) : (
                <span className="rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-white/55 font-mono text-[10px]">View only</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
