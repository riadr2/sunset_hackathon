import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  DoorOpen,
  Users,
  Wrench,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api } from "@/shared/lib/api-client";
import { fmtDayShort, fmtTime } from "@/shared/lib/format";
import { roomKeys } from "@/shared/lib/query-keys";

export default function DoorPage() {
  const { code } = useParams<{ code: string }>();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const { data, error, isLoading } = useQuery({
    queryKey: roomKeys.door(code || ""),
    queryFn: () => api.door(code!),
    refetchInterval: 10_000,
    enabled: !!code,
  });

  if (error) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center p-4 text-white">
        <div className="w-full max-w-md rounded-3xl border border-rose-400/40 bg-rose-500/15 p-8 text-center shadow-2xl backdrop-blur-2xl space-y-3">
          <AlertTriangle className="mx-auto size-12 text-rose-300 animate-pulse" />
          <h1 className="text-xl font-bold">Salle introuvable</h1>
          <p className="font-mono text-xs text-rose-200/80">Code inconnu : {code}</p>
          <Link
            to="/studio"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0B141A] hover:bg-slate-200 mt-2"
          >
            <span>Retour à l'accueil</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center text-white">
        <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-6 py-4 backdrop-blur-xl">
          <span className="size-3 rounded-full bg-teal-300 animate-ping" />
          <span className="font-mono text-xs tracking-wider uppercase text-teal-100">
            Chargement de la borne de porte...
          </span>
        </div>
      </div>
    );
  }

  const isMaint = data.now_state === "maintenance";
  const isBusy = data.now_state === "occupe" && !!data.current;

  return (
    <div className="relative z-10 flex min-h-dvh items-center justify-center p-4 sm:p-6 text-white pt-[calc(env(safe-area-inset-top,0px)+1rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">
      <div className="w-full max-w-xl rounded-3xl border border-white/25 bg-white/[0.14] p-6 sm:p-8 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-2xl backdrop-saturate-150 space-y-6">
        
        {/* Top Kiosk Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/15 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-teal-300/40 bg-teal-400/20 px-2.5 py-0.5 font-mono text-[11px] font-bold text-teal-200">
                BORNE DE PORTE
              </span>
              <span className="text-xs text-white/75">{data.building_name} · {data.floor_label}</span>
            </div>
            <h1 className="font-mono text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
              {data.code}
            </h1>
            <p className="text-xs text-white/80 font-medium">
              {data.name} · <span className="text-teal-200">{data.type_label}</span>
            </p>
          </div>

          <div className="text-end font-mono">
            <div className="flex items-center justify-end gap-1.5 text-base sm:text-lg font-bold text-white">
              <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
            </div>
            <p className="text-[11px] text-white/60">
              {now.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}
            </p>
          </div>
        </div>

        {/* Big Live Occupancy State Banner */}
        {isMaint ? (
          <div className="rounded-2xl border border-rose-400/50 bg-rose-500/25 p-6 text-center space-y-2 shadow-[0_0_30px_rgba(244,63,94,0.25)]">
            <Wrench className="mx-auto size-10 text-rose-300 animate-bounce" />
            <h2 className="text-lg font-bold tracking-tight text-white uppercase">
              MAINTENANCE EN COURS
            </h2>
            <p className="text-xs text-rose-100/90 font-medium max-w-sm mx-auto">
              Local fermé temporairement pour intervention technique.
            </p>
          </div>
        ) : isBusy && data.current ? (
          <div className="rounded-2xl border border-amber-300/50 bg-amber-400/20 p-6 space-y-3 shadow-[0_0_30px_rgba(251,191,36,0.2)]">
            <div className="flex items-center justify-between text-amber-200 text-xs font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-amber-400 animate-ping" />
                OCCUPÉE EN CE MOMENT
              </span>
              <span className="font-mono">JUSQU'À {fmtTime(data.current.ends_at)}</span>
            </div>

            <div className="space-y-1">
              <p className="text-base sm:text-lg font-bold text-white leading-snug">
                {data.current.title}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
                {data.current.group_name && <span>{data.current.group_name}</span>}
                {data.current.teacher && <span>· Enseignant : {data.current.teacher}</span>}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-emerald-400/50 bg-emerald-500/20 p-6 text-center space-y-2 shadow-[0_0_30px_rgba(52,211,153,0.22)]">
            <CheckCircle2 className="mx-auto size-10 text-emerald-300" />
            <h2 className="text-lg font-bold tracking-tight text-white uppercase">
              LIBRE EN CE MOMENT
            </h2>
            <p className="text-xs text-emerald-100 font-mono font-medium">
              {data.next_free_until
                ? `Disponible sans conflit jusqu'à ${fmtTime(data.next_free_until)}`
                : "Disponible pour le reste de la journée"}
            </p>
          </div>
        )}

        {/* Capacity & Equipment Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-black/25 px-4 py-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-white">
            <Users className="size-3.5 text-teal-200" /> {data.capacity_nom} places
          </span>

          <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
            {Object.entries(data.equipment || {})
              .filter(([_, ok]) => ok)
              .map(([k]) => (
                <span
                  key={k}
                  className="rounded-lg border border-teal-300/30 bg-teal-400/15 px-2 py-0.5 text-teal-200 uppercase font-semibold"
                >
                  {k}
                </span>
              ))}
          </div>
        </div>

        {/* Next Sessions Timeline */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-white/80">
            <span className="font-semibold uppercase tracking-wider text-[11px] text-teal-200 flex items-center gap-1.5">
              <Clock className="size-3.5" /> PROCHAINES SÉANCES PROGRAMMÉES
            </span>
            <span className="font-mono text-[10px] text-white/60">Aujourd'hui & demain</span>
          </div>

          <div className="divide-y divide-white/10 rounded-2xl border border-white/20 bg-white/[0.08] overflow-hidden">
            {data.next_sessions.length === 0 ? (
              <p className="p-4 text-center text-xs text-white/60">
                Aucune réservation ultérieure enregistrée.
              </p>
            ) : (
              data.next_sessions.map((s, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs hover:bg-white/[0.05] transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-semibold text-white truncate">{s.title}</p>
                    <p className="text-[11px] text-white/70">
                      {s.group_name || s.teacher || "Réservation confirmée"}
                    </p>
                  </div>

                  <span className="font-mono font-bold text-teal-200 shrink-0">
                    {fmtDayShort(s.starts_at)} {fmtTime(s.starts_at)} – {fmtTime(s.ends_at)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Footer & Link to Platform */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4 text-xs">
          <Link
            to="/studio"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 font-bold text-[#0B141A] hover:bg-slate-200 transition-colors"
          >
            <DoorOpen className="size-3.5" />
            <span>Ouvrir dans l'application</span>
            <ArrowRight className="size-3.5" />
          </Link>

          <span className="font-mono text-[11px] text-white/60">
            Gestionnaire : {data.manager}
          </span>
        </div>
      </div>
    </div>
  );
}
