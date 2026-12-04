import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, XCircle } from "lucide-react";
import { useParams } from "react-router-dom";

import { api } from "@/shared/lib/api-client";
import { fmtDateTime } from "@/shared/lib/format";

export default function VerifyQrPage() {
  const { token } = useParams<{ token: string }>();

  const { data, error, isLoading } = useQuery({
    queryKey: ["verify-qr", token],
    queryFn: () => api.verifyQr(token!),
    enabled: !!token,
    retry: false,
  });

  if (isLoading) {
    return <div className="grid min-h-dvh place-items-center bg-canvas text-xs text-ink-3">Vérification du pass...</div>;
  }

  if (error || !data) {
    return (
      <div className="grid min-h-dvh place-items-center bg-canvas p-4">
        <div className="w-full max-w-md rounded-xl border border-danger-border bg-surface p-6 text-center shadow-sm">
          <XCircle className="mx-auto size-10 text-danger" />
          <h1 className="mt-3 text-lg font-bold text-ink">Pass QR Invalide</h1>
          <p className="mt-1 text-xs text-ink-3">Le jeton {token} ne correspond à aucune réservation active.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas p-4">
      <div className="w-full max-w-md rounded-xl border border-line-subtle bg-surface p-6 shadow-sm space-y-4">
        <div className="text-center">
          <CheckCircle2 className={`mx-auto size-10 ${data.valid ? "text-success" : "text-danger"}`} />
          <h1 className="mt-2 text-lg font-bold text-ink">
            {data.valid ? "Réservation Valide (RE-08)" : `Réservation ${data.status}`}
          </h1>
          <p className="font-mono text-xs text-ink-3">{data.qr_token}</p>
        </div>

        <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle bg-canvas text-xs">
          <div className="flex justify-between p-3">
            <span className="text-ink-3">Salle</span>
            <span className="font-mono font-bold text-ink">{data.room_code}</span>
          </div>
          <div className="flex justify-between p-3">
            <span className="text-ink-3">Motif</span>
            <span className="font-medium text-ink">{data.motive}</span>
          </div>
          <div className="flex justify-between p-3">
            <span className="text-ink-3">Demandeur</span>
            <span className="text-ink">{data.demandeur}</span>
          </div>
          <div className="flex justify-between p-3">
            <span className="text-ink-3">Créneau</span>
            <span className="font-mono text-ink">
              {fmtDateTime(data.starts_at)} &rarr; {fmtDateTime(data.ends_at)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}