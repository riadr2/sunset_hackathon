import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api } from "@/shared/lib/api-client";
import { fmtDayShort, fmtTime } from "@/shared/lib/format";
import { roomKeys } from "@/shared/lib/query-keys";

export default function DoorPage() {
  const { code } = useParams<{ code: string }>();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  const { data, error, isLoading } = useQuery({
    queryKey: roomKeys.door(code || ""),
    queryFn: () => api.door(code!),
    refetchInterval: 15_000,
    enabled: !!code,
  });

  if (error) {
    return (
      <div className="grid min-h-dvh place-items-center bg-canvas p-6 text-center">
        <div className="rounded-xl border border-line bg-surface p-8 shadow-sm">
          <h1 className="text-lg font-bold text-ink">Salle introuvable</h1>
          <p className="mt-1 text-xs text-ink-3">Code inconnu : {code}</p>
        </div>
      </div>
    );
  }

  if (isLoading || !data) {
    return <div className="grid min-h-dvh place-items-center bg-canvas text-xs text-ink-3">Chargement...</div>;
  }

  const stateCard =
    data.now_state === "maintenance" ? (
      <div className="rounded-xl border border-danger-border bg-danger-bg p-6 text-center">
        <p className="text-xl font-bold text-danger">MAINTENANCE EN COURS</p>
        <p className="mt-1 text-xs text-ink-2">Local fermé temporairement.</p>
      </div>
    ) : data.now_state === "occupe" && data.current ? (
      <div className="rounded-xl border border-warning-border bg-warning-bg p-6 text-center">
        <p className="text-xl font-bold text-warning">OCCUPÉE · jusqu à {fmtTime(data.current.ends_at)}</p>
        <p className="mt-2 text-sm font-semibold text-ink">{data.current.title}</p>
        <p className="text-xs text-ink-2">
          {data.current.group_name} · {data.current.teacher}
        </p>
      </div>
    ) : (
      <div className="rounded-xl border border-success-border bg-success-bg p-6 text-center">
        <p className="text-xl font-bold text-success">LIBRE EN CE MOMENT</p>
        {data.next_free_until && (
          <p className="mt-1 text-xs text-ink-2">
            Disponible jusqu à {fmtTime(data.next_free_until)}
          </p>
        )}
      </div>
    );

  return (
    <div className="min-h-dvh bg-canvas px-4 py-8">
      <div className="mx-auto max-w-xl space-y-6 rounded-2xl border border-line-subtle bg-surface p-6 shadow-sm">
        <header className="flex items-baseline justify-between border-b border-line-subtle pb-4">
          <div>
            <h1 className="font-mono text-2xl font-bold text-ink">{data.code}</h1>
            <p className="text-xs text-ink-3">
              {data.name} · {data.building_name} · {data.floor_label}
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-ink-2">{fmtTime(now)}</span>
        </header>

        {stateCard}

        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-3">Prochaines séances</h2>
          <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle bg-canvas">
            {data.next_sessions.length === 0 ? (
              <p className="p-3 text-xs text-ink-3">Aucune réservation prévue.</p>
            ) : (
              data.next_sessions.map((s, idx) => (
                <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span className="font-mono font-semibold text-brand">
                    {fmtDayShort(s.starts_at)} {fmtTime(s.starts_at)}–{fmtTime(s.ends_at)}
                  </span>
                  <span className="font-medium text-ink">{s.title}</span>
                  <span className="text-ink-3">{s.teacher}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-4 text-xs">
          <Link to={`/salles/${data.code}`} className="font-semibold text-brand hover:underline">
            Ouvrir fiche salle &rarr;
          </Link>
          <span className="text-ink-3">Gestionnaire : {data.manager}</span>
        </footer>
      </div>
    </div>
  );
}