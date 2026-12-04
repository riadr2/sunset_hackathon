import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, Plus, Wrench } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { TicketDialog } from "./components/TicketDialog";
import { api } from "@/shared/lib/api-client";
import { fmtDate, fmtDateTime, fmtDzd } from "@/shared/lib/format";
import { reservationKeys, roomKeys, ticketKeys } from "@/shared/lib/query-keys";
import { MANAGER_ROLES, USAGE_LABELS, type MaintenanceTicket, type Reservation } from "@/shared/types/api";
import { useSession } from "@/stores/session";

export default function MaintenancePage() {
  const qc = useQueryClient();
  const { user } = useSession();
  const isManager = user ? MANAGER_ROLES.includes(user.role) : false;

  const [reportOpen, setReportOpen] = useState(false);
  const [planFor, setPlanFor] = useState<MaintenanceTicket | null>(null);
  const [impactAlert, setImpactAlert] = useState<{ ticket: string; impacted: any[] } | null>(null);
  const [motifs, setMotifs] = useState<Record<number, string>>({});

  const { data: searchRes } = useQuery({
    queryKey: roomKeys.search({ maint: true }),
    queryFn: ({ signal }) => api.search({}, signal),
  });

  const { data: tickets, isLoading } = useQuery({
    queryKey: ticketKeys.list({}),
    queryFn: () => api.tickets(),
    refetchInterval: 15_000,
  });

  const { data: pending } = useQuery({
    queryKey: reservationKeys.list({ status: "demandee" }),
    queryFn: () => api.reservations({ status: "demandee" }),
    enabled: isManager,
  });

  const { data: arbitrageList } = useQuery({
    queryKey: reservationKeys.list({ status: "arbitrage" }),
    queryFn: () => api.reservations({ status: "arbitrage" }),
    enabled: isManager,
  });

  const { data: contracts } = useQuery({
    queryKey: ["contracts"],
    queryFn: () => api.contracts(),
    enabled: isManager,
  });

  const decideMut = useMutation({
    mutationFn: (p: { id: number; decision: string; motif: string }) =>
      api.decideReservation(p.id, p.decision, p.motif),
    onSuccess: () => {
      toast.success("Décision enregistrée (RE-04 / RE-05)");
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || err.detail || "Action refusée"),
  });

  const planMut = useMutation({
    mutationFn: (p: { number: string; body: any }) => api.planTicket(p.number, p.body),
    onSuccess: (res: any) => {
      toast.success(`Intervention ${res.ticket.number} planifiée — salle en maintenance`);
      if (res.impacted_reservations?.length > 0) {
        setImpactAlert({ ticket: res.ticket.number, impacted: res.impacted_reservations });
      }
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      setPlanFor(null);
    },
    onError: (err: any) => toast.error(err.detail?.message || err.detail || "Erreur"),
  });

  const progressMut = useMutation({
    mutationFn: (p: { number: string; progress: number }) => api.progressTicket(p.number, p.progress, "Mise à jour"),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ticketKeys.all }),
  });

  const closeMut = useMutation({
    mutationFn: (p: { number: string; cost: number }) => api.closeTicket(p.number, p.cost, "Travaux réceptionnés"),
    onSuccess: () => {
      toast.success("Ticket clôturé — salle remise en service (W2)");
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink">Maintenance &amp; Arbitrage (M2 / M4)</h1>
          <p className="text-xs text-ink-3">
            W2 Suivi des pannes · File d arbitrage RE-04 · Contrats préventifs M9
          </p>
        </div>

        <button
          type="button"
          onClick={() => setReportOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
        >
          <Plus className="size-4" />
          Déclarer une panne (MA-01)
        </button>
      </div>

      {/* MA-04 Impacted Reservations Alert */}
      {impactAlert && (
        <div className="rounded-xl border border-warning-border bg-warning-bg p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-warning">
              <AlertTriangle className="size-4" />
              <span>
                MA-04 : {impactAlert.impacted.length} réservation(s) impactée(s) par le ticket {impactAlert.ticket}
              </span>
            </div>
            <button type="button" onClick={() => setImpactAlert(null)} className="text-ink-3 hover:text-ink">
              Fermer
            </button>
          </div>
          {impactAlert.impacted.map((imp, idx) => (
            <div key={idx} className="rounded border border-line-subtle bg-surface p-2.5 flex flex-wrap justify-between gap-2">
              <span>
                <strong>#{imp.reservation_id}</strong> ({imp.motive}) — {imp.demandeur}
              </span>
              <span className="font-mono text-brand">
                Alternatives proposées : {(imp.alternatives || []).map((a: any) => a.room_code).join(", ") || "aucune"}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* RE-04 Priority Arbitrage Queue */}
      {isManager && (arbitrageList || []).length > 0 && (
        <div className="rounded-xl border border-warning-border bg-warning-bg/50 p-5 space-y-3">
          <h2 className="text-sm font-bold text-ink">Arbitrage prioritaire en attente (RE-04)</h2>
          <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle bg-surface">
            {arbitrageList?.map((r: Reservation) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
                <div>
                  <span className="font-mono font-bold text-danger">CONFLIT #{r.id}</span> ·{" "}
                  <span className="font-mono font-semibold">{r.room_code}</span> ·{" "}
                  <span className="font-medium">{USAGE_LABELS[r.usage] || r.usage}</span> ({r.arbitrage_level})
                  <p className="text-ink-3">
                    {r.demandeur} · {fmtDateTime(r.starts_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    placeholder="Motif décision"
                    value={motifs[r.id] || ""}
                    onChange={(e) => setMotifs({ ...motifs, [r.id]: e.target.value })}
                    className="rounded border border-line bg-surface px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      decideMut.mutate({
                        id: r.id,
                        decision: "confirmee",
                        motif: motifs[r.id] || "Priorité validée",
                      })
                    }
                    className="rounded bg-primary px-3 py-1 font-semibold text-white"
                  >
                    Valider (Déplacer l autre)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      decideMut.mutate({
                        id: r.id,
                        decision: "refusee",
                        motif: motifs[r.id] || "Refus arbitrage",
                      })
                    }
                    className="rounded border border-danger-border bg-danger-bg px-3 py-1 font-semibold text-danger"
                  >
                    Refuser
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ordinary Approvals Queue */}
      {isManager && (pending || []).length > 0 && (
        <div className="rounded-xl border border-line-subtle bg-surface p-5 space-y-3 shadow-xs">
          <h2 className="text-sm font-bold text-ink">Validations en attente (RE-05)</h2>
          <div className="divide-y divide-line-subtle">
            {pending?.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                <div>
                  <span className="font-mono font-bold">#{r.id}</span> ·{" "}
                  <span className="font-mono font-semibold text-brand">{r.room_code}</span> ·{" "}
                  <span>{r.motive}</span> ({fmtDateTime(r.starts_at)})
                </div>
                <div className="flex items-center gap-2">
                  <input
                    placeholder="Motif (requis si refus)"
                    value={motifs[r.id] || ""}
                    onChange={(e) => setMotifs({ ...motifs, [r.id]: e.target.value })}
                    className="rounded border border-line bg-canvas px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => decideMut.mutate({ id: r.id, decision: "confirmee", motif: motifs[r.id] || "" })}
                    className="rounded bg-success px-3 py-1 font-semibold text-white"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const m = (motifs[r.id] || "").trim();
                      if (!m) {
                        toast.error("Motif obligatoire pour refuser (W1)");
                        return;
                      }
                      decideMut.mutate({ id: r.id, decision: "refusee", motif: m });
                    }}
                    className="rounded border border-danger-border px-3 py-1 font-semibold text-danger"
                  >
                    Refuser
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tickets List (W2) */}
      <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-line-subtle pb-3">
          <Wrench className="size-4 text-brand" />
          <h2 className="text-sm font-bold text-ink">
            {isManager ? "Tous les tickets de maintenance (W2)" : "Mes signalements de panne"}
          </h2>
        </div>

        {isLoading ? (
          <p className="text-xs text-ink-3">Chargement...</p>
        ) : !tickets || tickets.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-3">Aucun ticket enregistré.</p>
        ) : (
          <div className="divide-y divide-line-subtle">
            {tickets.map((t) => (
              <div key={t.number} className="py-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-ink">{t.number}</span>
                    <span className="font-mono font-semibold text-brand">{t.room_code}</span>
                    <span className="rounded bg-subtle px-2 py-0.5 font-semibold uppercase">{t.status}</span>
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        t.urgency === "haute"
                          ? "bg-danger-bg text-danger"
                          : t.urgency === "moyenne"
                          ? "bg-warning-bg text-warning"
                          : "bg-success-bg text-success"
                      }`}
                    >
                      {t.urgency}
                    </span>
                    {t.r7_mgx_status !== "none" && (
                      <span className="rounded border border-line px-2 py-0.5 font-mono text-[10px]">
                        R7 MGx: {t.r7_mgx_status.toUpperCase()}
                      </span>
                    )}
                  </div>

                  <span className="font-mono font-semibold text-ink-2">
                    {t.progress}% {isManager && t.quote_dzd > 0 ? `· Devis ${fmtDzd(t.quote_dzd)}` : ""}
                  </span>
                </div>

                <div className="flex flex-wrap gap-4 items-start">
                  {t.photo_data && t.photo_data.startsWith("data:image") && (
                    <img
                      src={t.photo_data}
                      alt="Preuve panne"
                      className="size-16 rounded-lg border border-line-subtle object-cover shrink-0"
                    />
                  )}
                  <div className="flex-1 space-y-1">
                    <p className="text-ink font-medium">{t.description}</p>
                    <p className="text-ink-3">
                      Déclaré par {t.declarer} · Prestataire : {t.provider || "Non assigné"}
                    </p>
                  </div>
                </div>

                {/* W2 Timestamped Timeline */}
                <div className="flex flex-wrap gap-2">
                  {(t.workflow_timeline || []).map((st, idx) => (
                    <span
                      key={idx}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                        st.done
                          ? "border-success-border bg-success-bg text-success font-medium"
                          : "border-line-subtle bg-canvas text-ink-3"
                      }`}
                      title={st.at ? fmtDateTime(st.at) : "En attente"}
                    >
                      {st.done ? "✓ " : ""}
                      {st.step} {st.at ? `(${fmtTimeOnly(st.at)})` : ""}
                    </span>
                  ))}
                </div>

                {/* Progress Bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                  <div className="h-full bg-brand transition-all" style={{ width: `${t.progress}%` }} />
                </div>

                {isManager && t.status !== "closed" && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {t.status === "declared" && (
                      <button
                        type="button"
                        onClick={() => setPlanFor(t)}
                        className="rounded-md bg-primary px-3 py-1 font-semibold text-white hover:bg-primary-hover"
                      >
                        Planifier (MA-02)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        progressMut.mutate({ number: t.number, progress: Math.min(100, t.progress + 25) })
                      }
                      className="rounded-md border border-line bg-surface px-3 py-1 font-medium text-ink hover:bg-subtle"
                    >
                      Avancer +25%
                    </button>
                    <button
                      type="button"
                      onClick={() => closeMut.mutate({ number: t.number, cost: t.quote_dzd || 25000 })}
                      className="rounded-md border border-success-border bg-success-bg px-3 py-1 font-semibold text-success"
                    >
                      Réceptionner &amp; Clôturer
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* M9 MA-07 Preventive Maintenance Contracts */}
      {isManager && (
        <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-line-subtle pb-3">
            <CalendarClock className="size-4 text-warning" />
            <h2 className="text-sm font-bold text-ink">Contrats de maintenance préventive (M9 MA-07)</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-3 text-xs">
            {(contracts || []).map((c) => (
              <div
                key={c.id}
                className={`rounded-lg border p-3.5 space-y-1.5 ${
                  c.is_due_soon ? "border-warning-border bg-warning-bg/50" : "border-line-subtle bg-canvas"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">{c.provider}</span>
                  {c.is_due_soon && (
                    <span className="rounded bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white">
                      ÉCHÉANCE PROCHE
                    </span>
                  )}
                </div>
                <p className="text-ink-2">{c.subject}</p>
                <p className="font-mono text-[11px] text-ink-3">
                  Salles : {c.covered_rooms.join(", ")} · Prochain : {fmtDate(c.next_due_at)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {reportOpen && <TicketDialog rooms={searchRes?.data.rooms ?? []} onClose={() => setReportOpen(false)} />}
      {planFor && (
        <PlanModal
          ticket={planFor}
          onClose={() => setPlanFor(null)}
          onSubmit={(body) => planMut.mutate({ number: planFor.number, body })}
        />
      )}
    </div>
  );
}

function fmtTimeOnly(iso: string): string {
  return iso.slice(11, 16);
}

function PlanModal({
  ticket,
  onClose,
  onSubmit,
}: {
  ticket: MaintenanceTicket;
  onClose: () => void;
  onSubmit: (body: any) => void;
}) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("09:00");
  const [provider, setProvider] = useState("SARL CLIM-ANNABA");
  const [quote, setQuote] = useState(45000);
  const [duration, setDuration] = useState(4);
  const [r7, setR7] = useState(true);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-xl border border-line-subtle bg-surface p-6 shadow-xl space-y-4 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between border-b border-line-subtle pb-3">
          <h2 className="text-base font-bold text-ink">
            Planifier {ticket.number} ({ticket.room_code})
          </h2>
          <button type="button" onClick={onClose} className="text-ink-3">
            Fermer
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-ink-2">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-line px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-ink-2">Heure</label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-lg border border-line px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-ink-2">Prestataire</label>
            <input
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full rounded-lg border border-line px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-ink-2">Durée (heures)</label>
            <input
              type="number"
              min={1}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full rounded-lg border border-line px-2.5 py-1.5 font-mono"
            />
          </div>
          <div className="col-span-2">
            <label className="mb-1 block font-medium text-ink-2">Devis estimé (DA)</label>
            <input
              type="number"
              step={5000}
              value={quote}
              onChange={(e) => setQuote(Number(e.target.value))}
              className="w-full rounded-lg border border-line px-2.5 py-1.5 font-mono"
            />
          </div>
          <label className="col-span-2 flex items-center gap-2 text-ink-2">
            <input type="checkbox" checked={r7} onChange={(e) => setR7(e.target.checked)} />
            <span>Valider le devis via mock R7 MGx (MA-06)</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-line-subtle pt-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2">
            Annuler
          </button>
          <button
            type="button"
            onClick={() =>
              onSubmit({
                planned_for: new Date(`${date}T${time}:00Z`).toISOString(),
                provider,
                quote_dzd: Number(quote),
                duration_hours: Number(duration),
                validate_r7_mgx: r7,
              })
            }
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white"
          >
            Confirmer &amp; Verrouiller la salle
          </button>
        </div>
      </div>
    </div>
  );
}