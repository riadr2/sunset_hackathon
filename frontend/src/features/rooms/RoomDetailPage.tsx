import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarPlus, Edit3, QrCode, Wrench } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { RoomModal } from "./components/RoomModal";
import { BookingDialog } from "@/features/reservations/components/BookingDialog";
import { TicketDialog } from "@/features/tickets/components/TicketDialog";
import { api } from "@/shared/lib/api-client";
import { fmtDzd, fmtTime } from "@/shared/lib/format";
import { roomKeys, ticketKeys } from "@/shared/lib/query-keys";
import { QRCodeView } from "@/shared/ui/qrcode";
import { MANAGER_ROLES, type RankedRoom } from "@/shared/types/api";
import { useSession } from "@/stores/session";

export default function RoomDetailPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useSession();

  const [editOpen, setEditOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);

  const canManage = user ? MANAGER_ROLES.includes(user.role) : false;

  const { data: room, isLoading } = useQuery({
    queryKey: roomKeys.detail(code || ""),
    queryFn: () => api.room(code!),
    enabled: !!code,
  });

  const { data: door } = useQuery({
    queryKey: roomKeys.door(code || ""),
    queryFn: () => api.door(code!),
    enabled: !!code,
  });

  const { data: roomTickets } = useQuery({
    queryKey: ticketKeys.list({ room_code: code }),
    queryFn: () => api.tickets({ room_code: code }),
    enabled: !!code && canManage,
  });

  const patchMut = useMutation({
    mutationFn: (body: any) => api.patchRoom(code!, body),
    onSuccess: (updated: RankedRoom) => {
      toast.success(`Fiche ${updated.code} mise à jour`);
      void qc.invalidateQueries({ queryKey: roomKeys.all });
      setEditOpen(false);
    },
    onError: (err: any) => toast.error(err.detail?.message || "Erreur mise à jour"),
  });

  if (isLoading || !room) {
    return <div className="p-10 text-center text-xs text-ink-3">Chargement de la fiche salle...</div>;
  }

  const doorUrl = `${window.location.origin}/salles/${room.code}/porte`;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate("/salles")}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-3 hover:text-ink"
      >
        <ArrowLeft className="size-4" />
        Retour au référentiel
      </button>

      {/* Main Fiche Card */}
      <div className="rounded-xl border border-line-subtle bg-surface p-6 shadow-xs space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-2xl font-bold text-ink">{room.code}</h1>
              <span className="rounded-md bg-subtle px-2.5 py-1 text-xs font-semibold text-ink-2">
                {room.type_label}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  room.status === "maintenance"
                    ? "border border-danger-border bg-danger-bg text-danger"
                    : "border border-success-border bg-success-bg text-success"
                }`}
              >
                ● {room.status === "maintenance" ? "En maintenance" : "Opérationnelle"}
              </span>
            </div>
            <p className="mt-1 text-sm font-medium text-ink-2">{room.name}</p>
            <p className="text-xs text-ink-3">
              {room.building_name} · {room.floor_label} · Gestionnaire : {room.manager}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBookingOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
            >
              <CalendarPlus className="size-4" />
              Réserver cette salle
            </button>

            <button
              type="button"
              onClick={() => setTicketOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-danger hover:bg-danger-bg"
            >
              <Wrench className="size-4" />
              Signaler une panne
            </button>

            {canManage && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-subtle px-3.5 py-2 text-xs font-semibold text-ink hover:bg-line-subtle"
              >
                <Edit3 className="size-4" />
                Modifier la fiche
              </button>
            )}
          </div>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-line-subtle py-4 text-xs">
          <div>
            <span className="text-ink-3">Capacité nominale</span>
            <p className="font-mono text-base font-bold text-ink">{room.capacity_nom} places</p>
          </div>
          <div>
            <span className="text-ink-3">Capacité maximale</span>
            <p className="font-mono text-base font-bold text-ink">{room.capacity_max} places</p>
          </div>
          <div>
            <span className="text-ink-3">Surface &amp; Année</span>
            <p className="font-mono text-base font-bold text-ink">
              {room.surface_m2} m² · {room.built_year}
            </p>
          </div>
          <div>
            <span className="text-ink-3">Rattachement</span>
            <p className="text-sm font-semibold text-ink">{room.department}</p>
          </div>
        </div>

        {/* Equipment + QR Door */}
        <div className="grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-4">
            <h2 className="text-sm font-bold text-ink">Équipements techniques (SA-02)</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {[
                ["Vidéoprojecteur (VP)", room.equipment.vp],
                ["Tableau TBI", room.equipment.tbi],
                ["Climatisation", room.equipment.clim],
                ["Accès PMR", room.equipment.pmr],
                ["Réseau Ethernet", room.equipment.reseau],
              ].map(([label, ok]) => (
                <div key={String(label)} className="flex items-center justify-between rounded-lg border border-line-subtle bg-canvas px-3 py-2">
                  <span className="text-ink-2">{label}</span>
                  <span className={ok ? "font-semibold text-success" : "text-ink-3"}>{ok ? "Oui" : "Non"}</span>
                </div>
              ))}
            </div>

            <div className="pt-2 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-3">Prochaines séances</h3>
              {door?.next_sessions && door.next_sessions.length > 0 ? (
                <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle bg-canvas">
                  {door.next_sessions.slice(0, 4).map((s, idx) => (
                    <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span className="font-mono font-semibold text-brand">
                        {fmtTime(s.starts_at)} &rarr; {fmtTime(s.ends_at)}
                      </span>
                      <span className="font-medium text-ink">{s.title}</span>
                      <span className="text-ink-3">{s.teacher}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-ink-3">Aucune séance prévue prochainement.</p>
              )}
            </div>
          </div>

          {/* QR Code */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-line-subtle bg-canvas p-5 text-center space-y-3">
            <QRCodeView value={doorUrl} size={148} />
            <div>
              <p className="font-mono text-xs font-bold text-ink">QR CODE PORTE</p>
              <p className="text-[11px] text-ink-3">Affiche publique sans authentification</p>
            </div>
            <button
              type="button"
              onClick={() => window.open(doorUrl, "_blank")}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
            >
              <QrCode className="size-3.5" />
              Ouvrir page porte
            </button>
          </div>
        </div>
      </div>

      {/* M9 MA-05 Maintenance History & Cumulative Cost (Managers only per RBAC Page 3) */}
      {canManage && (
        <div className="rounded-xl border border-line-subtle bg-surface p-6 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-line-subtle pb-3">
            <h2 className="text-sm font-bold text-ink">Historique des interventions &amp; coûts (MA-05)</h2>
            <span className="font-mono text-xs font-bold text-ink">
              Coût cumulé : {fmtDzd(room.total_maintenance_cost_dzd || 0)}
            </span>
          </div>

          {!roomTickets || roomTickets.length === 0 ? (
            <p className="text-xs text-ink-3">Aucun historique d intervention pour cette salle.</p>
          ) : (
            <div className="divide-y divide-line-subtle">
              {roomTickets.map((t) => (
                <div key={t.number} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-ink">{t.number}</span>
                    <span className="rounded bg-subtle px-2 py-0.5 font-mono text-[11px]">{t.status}</span>
                    <span className="text-ink-2">{t.description}</span>
                  </div>
                  <span className="font-mono text-ink-2">
                    {t.final_cost_dzd > 0 ? fmtDzd(t.final_cost_dzd) : t.quote_dzd > 0 ? `Devis ${fmtDzd(t.quote_dzd)}` : "—"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {editOpen && (
        <RoomModal
          initialData={room}
          onClose={() => setEditOpen(false)}
          onSubmit={(data) => patchMut.mutate(data)}
          title={`Modifier ${room.code} (SA-02)`}
          pending={patchMut.isPending}
        />
      )}

      {bookingOpen && <BookingDialog room={room} onClose={() => setBookingOpen(false)} />}
      {ticketOpen && <TicketDialog room={room} onClose={() => setTicketOpen(false)} />}
    </div>
  );
}