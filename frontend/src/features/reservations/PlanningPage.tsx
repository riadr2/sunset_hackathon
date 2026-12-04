import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDateTime, fmtTime } from "@/shared/lib/format";
import { reservationKeys, roomKeys } from "@/shared/lib/query-keys";
import { QRCodeView } from "@/shared/ui/qrcode";
import { USAGE_LABELS, type Reservation } from "@/shared/types/api";
import { useSession } from "@/stores/session";

const USAGE_BADGE: Record<string, string> = {
  cours_regulier: "border-l-success bg-success-bg text-ink",
  examen: "border-l-danger bg-danger-bg text-ink",
  evenement: "border-l-brand bg-brand-soft/60 text-ink",
  reunion: "border-l-warning bg-warning-bg text-ink",
  usage_libre: "border-l-line-strong bg-subtle text-ink",
};

export default function PlanningPage() {
  const qc = useQueryClient();
  const { user } = useSession();

  const [view, setView] = useState<"day" | "week" | "month">("week");
  const [anchor, setAnchor] = useState(() => new Date());
  const [roomFilter, setRoomFilter] = useState("");
  const [buildingFilter, setBuildingFilter] = useState("");
  const [selectedRes, setSelectedRes] = useState<Reservation | null>(null);

  const { data: reservations, isLoading } = useQuery({
    queryKey: reservationKeys.list({ room_code: roomFilter || undefined }),
    queryFn: () => api.reservations(roomFilter ? { room_code: roomFilter } : {}),
    refetchInterval: 20_000,
  });

  const { data: roomsList } = useQuery({
    queryKey: roomKeys.search({ calendar: true }),
    queryFn: ({ signal }) => api.search({}, signal),
  });

  const cancelMut = useMutation({
    mutationFn: (id: number) => api.decideReservation(id, "annulee", "Annulée depuis le planning"),
    onSuccess: () => {
      toast.success("Réservation annulée");
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      setSelectedRes(null);
    },
    onError: (err: any) => toast.error(err.detail?.message || err.detail || "Action non autorisée"),
  });

  const bldRooms = new Set(
    (roomsList?.data.rooms ?? [])
      .filter((r) => !buildingFilter || r.building_code === buildingFilter)
      .map((r) => r.code)
  );

  const activeBookings = (reservations ?? []).filter(
    (r) =>
      ["demandee", "confirmee", "arbitrage"].includes(r.status) &&
      (!buildingFilter || bldRooms.has(r.room_code))
  );

  const days: Date[] = [];
  if (view === "day") {
    days.push(anchor);
  } else if (view === "week") {
    const monday = new Date(anchor);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    for (let i = 0; i < 6; i++) {
      const d = new Date(monday);
      d.setDate(d.getDate() + i);
      days.push(d);
    }
  } else {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    for (let i = 0; i < 35; i++) {
      days.push(new Date(first.getFullYear(), first.getMonth(), first.getDate() + i));
    }
  }

  const dayRows = (d: Date) =>
    activeBookings.filter((r) => r.starts_at.slice(0, 10) === d.toISOString().slice(0, 10));

  const shiftDate = (delta: number) => {
    const d = new Date(anchor);
    d.setDate(d.getDate() + delta);
    setAnchor(d);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink">Calendrier d Occupation Temps Réel (M3)</h1>
          <p className="text-xs text-ink-3">
            CA-01..04 · {activeBookings.length} créneaux actifs · Synchronisation SSE multi-navigateurs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={buildingFilter}
            onChange={(e) => setBuildingFilter(e.target.value)}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="">Tous bâtiments</option>
            <option value="A">Bâtiment A</option>
            <option value="B">Bâtiment B</option>
            <option value="C">Complexe C</option>
          </select>

          <input
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value.toUpperCase())}
            placeholder="Code salle..."
            className="w-32 rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-xs text-ink"
          />

          <div className="flex rounded-lg border border-line bg-subtle p-0.5 text-xs">
            {(
              [
                ["day", "Jour"],
                ["week", "Semaine"],
                ["month", "Mois"],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setView(val)}
                className={`rounded-md px-3 py-1 font-medium ${
                  view === val ? "bg-surface font-bold text-ink shadow-xs" : "text-ink-3 hover:text-ink"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Period Navigation */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => shiftDate(view === "month" ? -30 : view === "week" ? -7 : -1)}
          className="rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium hover:bg-subtle"
        >
          &larr;
        </button>
        <span className="text-sm font-semibold text-ink capitalize">
          {anchor.toLocaleDateString("fr-FR", {
            month: "long",
            year: "numeric",
            ...(view !== "month" ? { day: "numeric" } : {}),
          })}
        </span>
        <button
          type="button"
          onClick={() => shiftDate(view === "month" ? 30 : view === "week" ? 7 : 1)}
          className="rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium hover:bg-subtle"
        >
          &rarr;
        </button>
        <button
          type="button"
          onClick={() => setAnchor(new Date())}
          className="rounded-md border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2 hover:bg-subtle"
        >
          Aujourd hui
        </button>
      </div>

      {isLoading ? (
        <p className="py-12 text-center text-xs text-ink-3">Chargement du calendrier...</p>
      ) : (
        <div
          className={
            view === "day"
              ? "grid grid-cols-1 gap-3"
              : view === "week"
              ? "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
              : "grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7"
          }
        >
          {days.map((d, i) => {
            const rows = dayRows(d);
            const isToday = d.toDateString() === new Date().toDateString();
            const inMonth = view === "month" ? d.getMonth() === anchor.getMonth() : true;
            return (
              <div
                key={i}
                className={`min-h-28 rounded-xl border p-2.5 ${
                  isToday ? "border-brand bg-brand-soft/20" : "border-line-subtle bg-surface"
                } ${inMonth ? "" : "opacity-45"}`}
              >
                <div className="mb-2 flex items-center justify-between border-b border-line-subtle pb-1 text-xs">
                  <span className="font-semibold uppercase text-ink-3">
                    {d.toLocaleDateString("fr-FR", { weekday: "short" })}
                  </span>
                  <span className="font-mono font-bold text-ink">{d.getDate()}</span>
                </div>

                <div className="space-y-1.5">
                  {rows.slice(0, view === "month" ? 3 : 10).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRes(r)}
                      className={`w-full rounded border-l-4 px-2 py-1 text-left text-[11px] transition-opacity hover:opacity-85 ${
                        USAGE_BADGE[r.usage] || "border-l-brand bg-subtle"
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono font-bold">
                        <span>{fmtTime(r.starts_at)}</span>
                        <span>{r.room_code}</span>
                      </div>
                      <p className="truncate font-medium">
                        {r.status === "arbitrage" ? "[ARBITRAGE] " : r.status === "demandee" ? "[EN ATTENTE] " : ""}
                        {r.motive}
                      </p>
                    </button>
                  ))}
                  {view === "month" && rows.length > 3 && (
                    <p className="text-[10px] font-mono text-ink-3">+{rows.length - 3} autres</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Legend (CA-04) */}
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-line-subtle bg-surface px-4 py-2.5 text-xs text-ink-2">
        <span className="font-semibold text-ink">Légende (CA-04) :</span>
        {Object.entries(USAGE_LABELS).map(([k, lbl]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`inline-block h-3 w-3 rounded-xs border-l-4 ${USAGE_BADGE[k]}`} />
            {lbl}
          </span>
        ))}
      </div>

      {/* Reservation Detail Modal with W1 Timeline & QR Pass */}
      {selectedRes && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
          onClick={() => setSelectedRes(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-line-subtle bg-surface p-6 shadow-xl space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line-subtle pb-3">
              <div>
                <h2 className="text-base font-bold text-ink">
                  Réservation #{selectedRes.id} · {selectedRes.room_code}
                </h2>
                <p className="text-ink-3">
                  {USAGE_LABELS[selectedRes.usage] || selectedRes.usage} · Source : {selectedRes.source}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedRes(null)} className="text-ink-3 hover:text-ink">
                Fermer
              </button>
            </div>

            <div className="space-y-1.5 rounded-lg border border-line-subtle bg-canvas p-3">
              <p>
                <span className="text-ink-3">Motif :</span> <strong className="text-ink">{selectedRes.motive}</strong>
              </p>
              <p>
                <span className="text-ink-3">Créneau :</span>{" "}
                <span className="font-mono font-semibold text-ink">
                  {fmtDateTime(selectedRes.starts_at)} &rarr; {fmtTime(selectedRes.ends_at)}
                </span>
              </p>
              <p>
                <span className="text-ink-3">Demandeur :</span> {selectedRes.demandeur} ({selectedRes.effectif} pl.)
              </p>
              <p>
                <span className="text-ink-3">Statut :</span>{" "}
                <strong className="uppercase text-brand">{selectedRes.status}</strong>
              </p>
            </div>

            {/* W1 Timeline */}
            <div>
              <p className="mb-2 font-semibold text-ink">Workflow W1 horodaté</p>
              <div className="space-y-1.5 border-l-2 border-line pl-3">
                {(selectedRes.workflow_timeline || []).map((st, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span className={st.done ? "font-medium text-ink" : "text-ink-3"}>
                      {st.done ? "✓ " : "○ "}
                      {st.step}
                    </span>
                    <span className="font-mono text-[11px] text-ink-3">
                      {st.at ? fmtDateTime(st.at) : "—"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* QR Code */}
            <div className="flex items-center gap-3 rounded-lg border border-line-subtle bg-canvas p-3">
              <QRCodeView value={`${window.location.origin}/verify/${selectedRes.qr_token}`} size={80} />
              <div>
                <p className="font-mono font-bold text-ink">{selectedRes.qr_token}</p>
                <a
                  href={`/verify/${selectedRes.qr_token}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand font-medium hover:underline"
                >
                  Vérifier le pass QR &rarr;
                </a>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-line-subtle pt-3">
              {user?.login === selectedRes.demandeur && selectedRes.status !== "annulee" && (
                <button
                  type="button"
                  onClick={() => cancelMut.mutate(selectedRes.id)}
                  className="rounded-lg border border-danger-border bg-danger-bg px-3 py-1.5 font-semibold text-danger"
                >
                  Annuler ma réservation
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedRes(null)}
                className="rounded-lg bg-primary px-4 py-1.5 font-semibold text-white"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}