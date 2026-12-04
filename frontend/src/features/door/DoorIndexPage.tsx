import { useQuery } from "@tanstack/react-query";
import { QrCode } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { api } from "@/shared/lib/api-client";
import { roomKeys } from "@/shared/lib/query-keys";

export default function DoorIndexPage() {
  const navigate = useNavigate();
  const { data: searchRes, isLoading } = useQuery({
    queryKey: roomKeys.search({ doorIndex: true }),
    queryFn: ({ signal }) => api.search({}, signal),
  });

  const rooms = searchRes?.data.rooms ?? [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink">Affichage Porte Kiosk (QR)</h1>
        <p className="text-xs text-ink-3">
          Pages publiques sans connexion destinées aux QR codes collés sur les portes de salles.
        </p>
      </div>

      {isLoading ? (
        <p className="text-xs text-ink-3">Chargement...</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {rooms.map((r) => (
            <button
              key={r.code}
              type="button"
              onClick={() => navigate(`/salles/${r.code}/porte`)}
              className="flex items-center gap-3 rounded-xl border border-line-subtle bg-surface p-3.5 text-left shadow-xs hover:border-line-strong"
            >
              <QrCode className="size-5 shrink-0 text-brand" />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs font-bold text-ink">{r.code}</p>
                <p className="truncate text-[11px] text-ink-3">
                  {r.type_label} · {r.capacity_nom} pl.
                </p>
              </div>
              <span className="text-xs font-medium text-brand">&rarr;</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}