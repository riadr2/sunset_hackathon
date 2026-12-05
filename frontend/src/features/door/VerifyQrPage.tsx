import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  DoorOpen,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { api } from "@/shared/lib/api-client";
import { fmtDateTime } from "@/shared/lib/format";
import { USAGE_LABELS } from "@/shared/types/api";

export default function VerifyQrPage() {
  const { token } = useParams<{ token: string }>();

  const { data, error, isLoading } = useQuery({
    queryKey: ["verify-qr", token],
    queryFn: () => api.verifyQr(token!),
    enabled: !!token,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center text-white">
        <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-6 py-4 backdrop-blur-xl">
          <span className="size-3 rounded-full bg-teal-300 animate-ping" />
          <span className="font-mono text-xs tracking-wider uppercase text-teal-100">
            Vérification du Pass QR...
          </span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center p-4 text-white">
        <div className="w-full max-w-md rounded-3xl border border-rose-400/40 bg-rose-500/20 p-8 text-center shadow-2xl backdrop-blur-2xl space-y-4">
          <XCircle className="mx-auto size-14 text-rose-300 animate-pulse" />
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-white">Pass QR Invalide ou Expiré</h1>
            <p className="font-mono text-xs text-rose-200/80 break-all">{token}</p>
          </div>
          <p className="text-xs text-white/75">
            Ce pass ne correspond à aucune réservation active ou a été annulé par arbitrage prioritaire.
          </p>
          <Link
            to="/studio"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0B141A] hover:bg-slate-200"
          >
            <span>Retour aux réservations</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  const isValid = data.valid;

  return (
    <div className="relative z-10 flex min-h-dvh items-center justify-center p-4 sm:p-6 text-white pt-[calc(env(safe-area-inset-top,0px)+1rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">
      <div className="w-full max-w-md rounded-3xl border border-white/25 bg-white/[0.14] p-6 sm:p-8 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-2xl backdrop-saturate-150 space-y-5 text-center">
        
        {/* Verification Badge */}
        <div className="space-y-2">
          {isValid ? (
            <div className="mx-auto flex size-16 items-center justify-center rounded-full border-2 border-emerald-300 bg-emerald-500/25 text-emerald-200 shadow-[0_0_25px_rgba(52,211,153,0.35)]">
              <CheckCircle2 className="size-9" />
            </div>
          ) : (
            <div className="mx-auto flex size-16 items-center justify-center rounded-full border-2 border-rose-400 bg-rose-500/25 text-rose-200 shadow-[0_0_25px_rgba(244,63,94,0.35)]">
              <XCircle className="size-9" />
            </div>
          )}

          <h1 className="text-xl font-bold tracking-tight text-white">
            {isValid ? "PASS ACCÈS SALLE VALIDE" : `RÉSERVATION ${data.status.toUpperCase()}`}
          </h1>
          <p className="font-mono text-xs text-teal-200 font-semibold">{data.qr_token}</p>
        </div>

        {/* Structured Glass Details Table */}
        <div className="rounded-2xl border border-white/20 bg-black/25 divide-y divide-white/10 text-xs text-start overflow-hidden">
          <div className="flex items-center justify-between p-3.5">
            <span className="text-white/60">Salle attribuée :</span>
            <span className="font-mono font-bold text-base text-teal-200">{data.room_code}</span>
          </div>

          <div className="flex items-center justify-between p-3.5">
            <span className="text-white/60">Motif de la séance :</span>
            <span className="font-semibold text-white max-w-[200px] truncate text-end">{data.motive}</span>
          </div>

          <div className="flex items-center justify-between p-3.5">
            <span className="text-white/60">Type d'usage :</span>
            <span className="font-medium text-white">{USAGE_LABELS[data.usage] || data.usage}</span>
          </div>

          <div className="flex items-center justify-between p-3.5">
            <span className="text-white/60">Demandeur :</span>
            <span className="font-medium text-white/90">{data.demandeur}</span>
          </div>

          <div className="p-3.5 space-y-1">
            <span className="block text-white/60">Créneau horaire valide :</span>
            <p className="font-mono font-semibold text-white">
              {fmtDateTime(data.starts_at)} &rarr; {data.ends_at.slice(11, 16)}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <a
            href={`/salles/${data.room_code}/porte`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300 hover:underline"
          >
            <DoorOpen className="size-3.5" />
            <span>Voir écran de porte &rarr;</span>
          </a>

          <Link
            to="/studio"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0B141A] hover:bg-slate-200"
          >
            <span>Plateforme R13</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
