import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Download, FileText, Layers, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDzd, fmtNum } from "@/shared/lib/format";
import { MANAGER_ROLES } from "@/shared/types/api";
import { useSession } from "@/stores/session";

export default function PatrimoinePage() {
  const qc = useQueryClient();
  const { user } = useSession();
  const canManage = user ? MANAGER_ROLES.includes(user.role) : false;

  const { data: units } = useQuery({
    queryKey: ["patrimoine-units"],
    queryFn: () => api.patrimoineUnits(),
  });

  const { data: annualRep } = useQuery({
    queryKey: ["annual-report"],
    queryFn: () => api.annualReport(),
  });

  const { data: occRep } = useQuery({
    queryKey: ["occupancy-report"],
    queryFn: () => api.occupancyReport(),
  });

  const uploadMut = useMutation({
    mutationFn: ({ code, file }: { code: string; file: File }) => api.uploadPlan(code, file),
    onSuccess: (res) => {
      toast.success(`Plan déposé pour ${res.code} (${res.plan_filename})`);
      void qc.invalidateQueries({ queryKey: ["patrimoine-units"] });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Erreur dépôt plan"),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink">Patrimoine &amp; Rapports d Occupation (M7 / M8)</h1>
          <p className="text-xs text-ink-3">
            CA-05 Heures de pointe &amp; sous-utilisation · PA-01..04 Registre hiérarchique &amp; plans
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.open("/api/v1/patrimoine/annual-report.pdf", "_blank")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
          >
            <Download className="size-3.5" /> Rapport Annuel PDF (PA-04)
          </button>
          <button
            type="button"
            onClick={() => window.open("/api/v1/reports/occupancy.pdf", "_blank")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
          >
            <FileText className="size-3.5" /> Occupation PDF (CA-05)
          </button>
          <button
            type="button"
            onClick={() => window.open("/api/v1/reports/occupancy.csv", "_blank")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink hover:bg-subtle"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Annual Asset KPIs */}
      {annualRep && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-line-subtle bg-surface p-4 shadow-xs">
            <p className="text-xs text-ink-3">Surface bâtie</p>
            <p className="mt-1 font-mono text-xl font-bold text-ink">{fmtNum(annualRep.total_surface_m2)} m²</p>
          </div>
          <div className="rounded-xl border border-line-subtle bg-surface p-4 shadow-xs">
            <p className="text-xs text-ink-3">Valeur estimée</p>
            <p className="mt-1 font-mono text-xl font-bold text-ink">{fmtDzd(annualRep.total_estimated_value_dzd)}</p>
          </div>
          <div className="rounded-xl border border-line-subtle bg-surface p-4 shadow-xs">
            <p className="text-xs text-ink-3">Taux moyen d occupation (M7)</p>
            <p className="mt-1 font-mono text-xl font-bold text-brand">{occRep?.average_occupancy_pct ?? "—"} %</p>
          </div>
          <div className="rounded-xl border border-line-subtle bg-surface p-4 shadow-xs">
            <p className="text-xs text-ink-3">Salles sous-utilisées (&lt;15%)</p>
            <p className="mt-1 font-mono text-xl font-bold text-warning">{occRep?.underutilized_count ?? 0}</p>
          </div>
        </div>
      )}

      {/* M7 CA-05 Peak Hours Histogram */}
      {occRep && (
        <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-line-subtle pb-3">
            <BarChart3 className="size-4 text-brand" />
            <h2 className="text-sm font-bold text-ink">Heures de pointe du campus (M7 CA-05)</h2>
          </div>

          <div className="flex items-end gap-2 h-32 pt-4">
            {occRep.peak_hours.map((p: any) => {
              const maxS = Math.max(1, ...occRep.peak_hours.map((x: any) => x.sessions));
              const hPct = Math.round((p.sessions / maxS) * 100);
              return (
                <div key={p.hour} className="flex flex-1 flex-col items-center gap-1">
                  <span className="font-mono text-[10px] text-ink-3">{p.sessions}</span>
                  <div className="w-full rounded-t bg-brand/80" style={{ height: `${Math.max(8, hPct)}%` }} />
                  <span className="font-mono text-[10px] text-ink-2">{p.hour.slice(0, 2)}h</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* M8 Hierarchy Tree */}
      <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2 border-b border-line-subtle pb-3">
          <Layers className="size-4 text-brand" />
          <h2 className="text-sm font-bold text-ink">Arborescence Immobilière (PA-01..03)</h2>
        </div>

        <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle bg-canvas">
          {(units || []).map((u) => (
            <div key={u.code} className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-primary px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                    {u.unit_type}
                  </span>
                  <span className="font-mono font-bold text-ink">{u.code}</span>
                  <span className="font-medium text-ink-2">{u.name}</span>
                </div>
                <p className="mt-0.5 text-ink-3">
                  {u.affectation} · {u.condition_state} · Construit en {u.built_year}
                </p>
              </div>

              <div className="flex items-center gap-4 font-mono">
                <div className="text-right">
                  <p className="font-semibold text-ink">{fmtNum(u.surface_m2)} m²</p>
                  <p className="text-[11px] text-ink-3">{fmtDzd(u.estimated_value_dzd)}</p>
                </div>

                {u.plan_filename && (
                  <span className="rounded border border-success-border bg-success-bg px-2 py-1 text-[11px] text-success">
                    {u.plan_filename}
                  </span>
                )}

                {canManage && u.unit_type === "batiment" && (
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-line bg-surface px-2.5 py-1 text-[11px] text-ink hover:bg-subtle">
                    <Upload className="size-3" />
                    <span>Déposer PDF/DWG</span>
                    <input
                      type="file"
                      accept=".pdf,.dwg"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadMut.mutate({ code: u.code, file: f });
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Priority Works Diagnostic */}
      {annualRep?.priority_works && (
        <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-line-subtle pb-3">
            <ShieldCheck className="size-4 text-warning" />
            <h2 className="text-sm font-bold text-ink">Travaux prioritaires estimés (PA-04)</h2>
          </div>
          <div className="space-y-2 text-xs">
            {annualRep.priority_works.map((pw: any) => (
              <div key={pw.ticket} className="flex flex-wrap justify-between rounded-lg border border-line-subtle bg-canvas p-3">
                <span>
                  <strong className="font-mono text-danger">[{pw.urgency.toUpperCase()}]</strong>{" "}
                  <strong className="font-mono">{pw.ticket}</strong> ({pw.room_code}) — {pw.description}
                </span>
                <span className="font-mono font-bold text-ink">{fmtDzd(pw.estimated_dzd)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}