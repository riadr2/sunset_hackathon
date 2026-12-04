import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, CheckCircle2, Clock, ShieldCheck, Wrench } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { TicketDialog } from "@/features/tickets/components/TicketDialog";
import { api } from "@/shared/lib/api-client";
import { fmtNum, fmtTime } from "@/shared/lib/format";
import { tr } from "@/shared/lib/i18n";
import { roomKeys } from "@/shared/lib/query-keys";
import { useSession } from "@/stores/session";
import { useTelemetry } from "@/stores/telemetry";

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, lang } = useSession();
  const lastMs = useTelemetry((s) => s.lastMs);
  const sse = useTelemetry((s) => s.sse);
  const [quickReportOpen, setQuickReportOpen] = useState(false);

  const { data: searchRes } = useQuery({
    queryKey: roomKeys.search({ free_now: true }),
    queryFn: ({ signal }) => api.search({}, signal),
    refetchInterval: 60_000,
  });

  const { data: stats } = useQuery({
    queryKey: roomKeys.stats(),
    queryFn: () => api.stats(),
  });

  const rooms = searchRes?.data.rooms ?? [];
  if (searchRes) {
    useTelemetry.getState().record(searchRes.data.query_ms, searchRes.data.budget_ms);
  }

  const free = rooms.filter((r) => r.status !== "maintenance" && r.free_now);
  const busy = rooms.filter((r) => r.status !== "maintenance" && !r.free_now);
  const maint = rooms.filter((r) => r.status === "maintenance");
  const occPct = rooms.length > 0 ? Math.round((busy.length / Math.max(1, rooms.length - maint.length)) * 100) : 0;

  const freeBoard = free
    .map((r) => ({
      r,
      mins: r.next_busy_at
        ? Math.max(0, Math.round((new Date(r.next_busy_at).getTime() - Date.now()) / 60_000))
        : 540,
    }))
    .sort((a, b) => b.mins - a.mins)
    .slice(0, 8);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink">{tr(lang, "navDashboard")}</h1>
          <p className="text-xs text-ink-3">
            {stats?.faculty ?? "Faculté de Technologie — UBMA Sidi Ammar"} · Connecté :{" "}
            <span className="font-medium text-ink">{user?.name}</span> ({user?.role})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickReportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-danger hover:bg-danger-bg transition-colors"
          >
            <Wrench className="size-3.5" />
            {tr(lang, "reportIssue")}
          </button>
          <button
            type="button"
            onClick={() => navigate("/salles")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover transition-colors"
          >
            <span>Trouver &amp; Réserver</span>
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-line-subtle bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-ink-3">Parc Immobilier</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tnum text-ink">{stats ? fmtNum(stats.rooms) : "—"}</p>
          <p className="mt-0.5 text-xs text-ink-3">{stats?.buildings ?? 3} bâtiments · {stats?.rooms_maintenance ?? 0} en maintenance</p>
        </div>

        <div className="rounded-xl border border-line-subtle bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-ink-3">{tr(lang, "freeNow")}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tnum text-success">{fmtNum(free.length)}</p>
          <p className="mt-0.5 text-xs text-ink-3">sur {fmtNum(rooms.length)} locaux répertoriés</p>
        </div>

        <div className="rounded-xl border border-line-subtle bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-ink-3">Taux d occupation instantané</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tnum text-ink">{occPct}%</p>
          <p className="mt-0.5 text-xs text-ink-3">{fmtNum(busy.length)} salles occupées actuellement</p>
        </div>

        <div className="rounded-xl border border-line-subtle bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-ink-3">Réservations &amp; Tickets</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tnum text-ink">{stats ? fmtNum(stats.reservations) : "—"}</p>
          <p className="mt-0.5 text-xs text-warning font-medium">
            {stats?.pending_arbitrage ?? 0} arbitrage(s) · {stats?.open_tickets ?? 0} ticket(s) ouverts
          </p>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Free Now Board */}
        <div className="lg:col-span-2 rounded-xl border border-line-subtle bg-surface p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between border-b border-line-subtle pb-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-success" />
              <h2 className="text-sm font-bold text-ink">{tr(lang, "freeNow")}</h2>
            </div>
            <Link to="/salles" className="text-xs font-medium text-brand hover:underline">
              Catalogue complet &rarr;
            </Link>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {freeBoard.map(({ r, mins }) => (
              <button
                key={r.code}
                type="button"
                onClick={() => navigate(`/salles/${r.code}`)}
                className="flex items-center justify-between rounded-lg border border-line-subtle bg-canvas px-3.5 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-subtle"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-ink">{r.code}</span>
                    <span className="text-xs text-ink-3 truncate">{r.type_label}</span>
                  </div>
                  <p className="text-[11px] text-ink-3">{r.capacity_nom} pl. · {r.floor_label}</p>
                </div>

                <div className="text-right font-mono">
                  <span className="text-xs font-semibold text-success">
                    {mins >= 60 ? `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, "0")}` : `${mins}m`}
                  </span>
                  <p className="text-[11px] text-ink-3 flex items-center justify-end gap-1">
                    <Clock className="size-2.5" />
                    {r.next_busy_at ? fmtTime(r.next_busy_at) : "18:00"}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Session & Telemetry Card */}
        <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-line-subtle pb-3">
            <ShieldCheck className="size-4 text-brand" />
            <h2 className="text-sm font-bold text-ink">Profil &amp; Intégrité Système</h2>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-ink-3">Identifiant</span>
              <span className="font-mono font-medium text-ink">{user?.login}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-3">Rôle RBAC</span>
              <span className="font-mono font-bold text-brand">{user?.role}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-3">Rattachement</span>
              <span className="font-medium text-ink">{user?.department}</span>
            </div>
            <div className="flex justify-between border-t border-line-subtle pt-2.5">
              <span className="text-ink-3">Latence SQL mesurée</span>
              <span className="font-mono text-success font-semibold">
                {lastMs === null ? "—" : `${lastMs.toFixed(1)} ms`} / 300 ms
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-3">Flux temps réel (SSE)</span>
              <span className="font-mono font-semibold text-ink">{sse === "open" ? "Connecté" : "En attente"}</span>
            </div>
          </div>

          <div className="border-t border-line-subtle pt-3 grid grid-cols-2 gap-2">
            <Link
              to="/plan"
              className="flex items-center justify-center gap-1.5 rounded-lg border border-line bg-subtle px-3 py-2 text-xs font-medium text-ink hover:bg-line-subtle"
            >
              <Building2 className="size-3.5" /> Plan 2D
            </Link>
            <Link
              to="/planning"
              className="flex items-center justify-center gap-1.5 rounded-lg border border-line bg-subtle px-3 py-2 text-xs font-medium text-ink hover:bg-line-subtle"
            >
              Calendrier
            </Link>
          </div>
        </div>
      </div>

      {quickReportOpen && (
        <TicketDialog
          rooms={rooms}
          onClose={() => setQuickReportOpen(false)}
        />
      )}
    </div>
  );
}