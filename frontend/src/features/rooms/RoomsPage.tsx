import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, List, Plus, RotateCcw, Search, Users, Zap } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { RoomModal } from "./components/RoomModal";
import { api } from "@/shared/lib/api-client";
import { tr } from "@/shared/lib/i18n";
import { roomKeys } from "@/shared/lib/query-keys";
import { MANAGER_ROLES, type RankedRoom } from "@/shared/types/api";
import { useSession } from "@/stores/session";
import { useTelemetry } from "@/stores/telemetry";

const TYPES = [
  { value: "amphi", label: "Amphithéâtre" },
  { value: "td_tp", label: "TD / TP" },
  { value: "labo", label: "Labo pédagogique" },
  { value: "reunion", label: "Réunion" },
  { value: "visio", label: "Visioconférence" },
  { value: "sport", label: "Espace sportif" },
];

const EQUIP_KEYS = [
  { key: "vp", label: "Vidéoprojecteur (VP)" },
  { key: "tbi", label: "TBI" },
  { key: "clim", label: "Climatisation" },
  { key: "pmr", label: "Accès PMR" },
  { key: "reseau", label: "Réseau" },
];

export default function RoomsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user, lang } = useSession();

  const [q, setQ] = useState("");
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedEquip, setSelectedEquip] = useState<string[]>([]);
  const [building, setBuilding] = useState("");
  const [minCap, setMinCap] = useState<number>(0);
  const [dateFrom, setDateFrom] = useState("");
  const [timeFrom, setTimeFrom] = useState("");
  const [freeNowOnly, setFreeNowOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [createOpen, setCreateOpen] = useState(false);

  const canManage = user ? MANAGER_ROLES.includes(user.role) : false;

  const queryParams = {
    q: q || undefined,
    types: selectedTypes.join(",") || undefined,
    equipment: selectedEquip.join(",") || undefined,
    building: building || undefined,
    min_capacity: minCap || undefined,
    date_from: dateFrom || undefined,
    time_from: timeFrom || undefined,
    free_now_only: freeNowOnly ? "true" : undefined,
  };

  const { data: res, isFetching } = useQuery({
    queryKey: roomKeys.search(queryParams),
    queryFn: ({ signal }) => api.search(queryParams, signal),
  });

  if (res) {
    useTelemetry.getState().record(res.data.query_ms, res.data.budget_ms);
  }

  const rooms = res?.data.rooms ?? [];
  const queryMs = res?.data.query_ms ?? null;

  const createMut = useMutation({
    mutationFn: (body: any) => api.createRoom(body),
    onSuccess: (created: RankedRoom) => {
      toast.success(`Salle ${created.code} ajoutée (SA-02)`);
      void qc.invalidateQueries({ queryKey: roomKeys.all });
      setCreateOpen(false);
      navigate(`/salles/${created.code}`);
    },
    onError: (err: any) => {
      toast.error(err.detail?.message || err.detail || "Erreur création");
    },
  });

  const toggleArr = (arr: string[], setFn: (v: string[]) => void, val: string) => {
    setFn(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const resetAll = () => {
    setQ("");
    setSelectedTypes([]);
    setSelectedEquip([]);
    setBuilding("");
    setMinCap(0);
    setDateFrom("");
    setTimeFrom("");
    setFreeNowOnly(false);
  };

  const statusBadge = (r: RankedRoom) => {
    if (r.status === "maintenance") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-danger-border bg-danger-bg px-2 py-0.5 text-[11px] font-semibold text-danger">
          ● {tr(lang, "maintenance")}
        </span>
      );
    }
    const busy = r.slot_state === "occupe" || (!r.slot_state && !r.free_now);
    if (busy) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-[11px] font-semibold text-warning">
          ● {tr(lang, "occupied")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-success-border bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success">
        ● {tr(lang, "available")}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink">{tr(lang, "navRooms")}</h1>
          <p className="text-xs text-ink-3">
            SA-01..03 · Recherche multicritère indexée (&lt; 300 ms) · Fiches techniques complètes
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-line bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded p-1.5 ${viewMode === "grid" ? "bg-subtle text-ink" : "text-ink-3"}`}
              aria-label="Vue grille"
            >
              <LayoutGrid className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`rounded p-1.5 ${viewMode === "table" ? "bg-subtle text-ink" : "text-ink-3"}`}
              aria-label="Vue tableau"
            >
              <List className="size-4" />
            </button>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
            >
              <Plus className="size-4" />
              {tr(lang, "addRoom")}
            </button>
          )}
        </div>
      </div>

      {/* Filters Card */}
      <div className="rounded-xl border border-line-subtle bg-surface p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-60 flex-1 items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-1.5 focus-within:border-brand">
            <Search className="size-4 text-ink-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Code (AMPHI-01, TD-A104), nom ou département..."
              className="flex-1 bg-transparent text-xs text-ink outline-none"
            />
          </div>

          <select
            value={building}
            onChange={(e) => setBuilding(e.target.value)}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-ink"
          >
            <option value="">Tous les bâtiments</option>
            <option value="A">Bâtiment A — Cours &amp; TD</option>
            <option value="B">Bâtiment B — TP &amp; Labos</option>
            <option value="C">Complexe C — Amphis &amp; Sport</option>
          </select>

          <input
            type="number"
            min={0}
            placeholder="Capacité min."
            value={minCap || ""}
            onChange={(e) => setMinCap(Number(e.target.value) || 0)}
            className="w-28 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-ink"
          />

          <button
            type="button"
            onClick={() => setFreeNowOnly(!freeNowOnly)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              freeNowOnly
                ? "border-success bg-success-bg text-success font-semibold"
                : "border-line bg-surface text-ink-2 hover:bg-subtle"
            }`}
          >
            Libres maintenant
          </button>

          <button
            type="button"
            onClick={resetAll}
            title="Réinitialiser"
            className="rounded-lg border border-line bg-surface p-2 text-ink-3 hover:bg-subtle hover:text-ink"
          >
            <RotateCcw className="size-3.5" />
          </button>
        </div>

        {/* Space Type Pills */}
        <div className="flex flex-wrap gap-1.5">
          {TYPES.map((t) => {
            const active = selectedTypes.includes(t.value);
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => toggleArr(selectedTypes, setSelectedTypes, t.value)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-line bg-canvas text-ink-2 hover:border-line-strong"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Equipment & Time Slot */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line-subtle pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {EQUIP_KEYS.map((eq) => (
              <label key={eq.key} className="flex cursor-pointer items-center gap-1.5 text-ink-2">
                <input
                  type="checkbox"
                  checked={selectedEquip.includes(eq.key)}
                  onChange={() => toggleArr(selectedEquip, setSelectedEquip, eq.key)}
                />
                <span>{eq.label}</span>
              </label>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-ink-3">Créneau libre :</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded border border-line bg-surface px-2 py-1 font-mono text-xs text-ink"
            />
            <input
              type="time"
              value={timeFrom}
              onChange={(e) => setTimeFrom(e.target.value)}
              className="rounded border border-line bg-surface px-2 py-1 font-mono text-xs text-ink"
            />
          </div>
        </div>
      </div>

      {/* SLA Bar */}
      <div className="flex items-center justify-between text-xs text-ink-3 px-1">
        <span>
          <strong className="font-mono text-ink">{rooms.length}</strong> salle(s) affichée(s)
          {isFetching && " · actualisation..."}
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-success font-medium">
          <Zap className="size-3.5" />
          SQL : {queryMs === null ? "—" : `${queryMs.toFixed(1)} ms`} (SLA &lt; 300 ms)
        </span>
      </div>

      {/* Grid or Table */}
      {viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((r) => (
            <div
              key={r.code}
              onClick={() => navigate(`/salles/${r.code}`)}
              className="cursor-pointer rounded-xl border border-line-subtle bg-surface p-4 shadow-xs transition-all hover:border-line-strong hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-sm font-bold text-ink">{r.code}</span>
                  <span className="ml-2 rounded bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-2">
                    {r.type_label}
                  </span>
                </div>
                {statusBadge(r)}
              </div>

              <p className="mt-2 text-xs font-medium text-ink-2 truncate">{r.name}</p>
              <p className="text-[11px] text-ink-3 truncate">
                {r.building_name} · {r.floor_label} · {r.department}
              </p>

              <div className="mt-3 flex items-center justify-between border-t border-line-subtle pt-2.5 text-xs text-ink-2">
                <span className="flex items-center gap-1">
                  <Users className="size-3.5 text-brand" />
                  <strong className="font-mono">{r.capacity_nom}</strong> pl. (max {r.capacity_max})
                </span>
                <span className="font-mono text-[11px] text-ink-3">{r.surface_m2} m²</span>
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                {(["vp", "tbi", "clim", "pmr", "reseau"] as const)
                  .filter((k) => r.equipment[k])
                  .map((k) => (
                    <span
                      key={k}
                      className="rounded border border-line-subtle bg-canvas px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-2"
                    >
                      {k}
                    </span>
                  ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line-subtle bg-surface shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line-subtle bg-subtle text-ink-2">
              <tr>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Bâtiment / Niveau</th>
                <th className="px-4 py-3 font-semibold">Capacité</th>
                <th className="px-4 py-3 font-semibold">Équipements</th>
                <th className="px-4 py-3 font-semibold">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle">
              {rooms.map((r) => (
                <tr
                  key={r.code}
                  onClick={() => navigate(`/salles/${r.code}`)}
                  className="cursor-pointer hover:bg-canvas"
                >
                  <td className="px-4 py-3 font-mono font-bold text-ink">{r.code}</td>
                  <td className="px-4 py-3 text-ink-2">{r.type_label}</td>
                  <td className="px-4 py-3 text-ink-3">
                    {r.building_code} · {r.floor_label}
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {r.capacity_nom} / {r.capacity_max}
                  </td>
                  <td className="px-4 py-3 font-mono uppercase text-[11px] text-ink-3">
                    {(["vp", "tbi", "clim", "pmr", "reseau"] as const)
                      .filter((k) => r.equipment[k])
                      .join(" · ")}
                  </td>
                  <td className="px-4 py-3">{statusBadge(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {createOpen && (
        <RoomModal
          onClose={() => setCreateOpen(false)}
          onSubmit={(data) => createMut.mutate(data)}
          title="Ajouter une nouvelle salle (SA-02)"
          pending={createMut.isPending}
        />
      )}
    </div>
  );
}