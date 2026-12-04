import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Shield, Sliders } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDateTime } from "@/shared/lib/format";
import type { PriorityRule } from "@/shared/types/api";
import { useSession } from "@/stores/session";

export default function PrioritiesPage() {
  const qc = useQueryClient();
  const { user } = useSession();
  const isRectorat = user?.role === "N3";

  const { data: rules } = useQuery({
    queryKey: ["priority-rules"],
    queryFn: () => api.priorityRules(),
  });

  const { data: auditLogs } = useQuery({
    queryKey: ["audit-logs"],
    queryFn: () => api.auditLogs(60),
    refetchInterval: 10_000,
  });

  const updateMut = useMutation({
    mutationFn: ({ type, rank, auto_confirm }: { type: string; rank: number; auto_confirm: boolean }) =>
      api.updatePriorityRule(type, { rank, auto_confirm }),
    onSuccess: (u) => {
      toast.success(`Règle « ${u.label} » mise à jour (N3)`);
      void qc.invalidateQueries({ queryKey: ["priority-rules"] });
      void qc.invalidateQueries({ queryKey: ["audit-logs"] });
    },
    onError: (err: any) => toast.error(err.detail?.message || err.detail || "Réservé à N3 Rectorat"),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Paramétrage Priorités (N3) &amp; Journal d Audit</h1>
        <p className="text-xs text-ink-3">
          RE-04 / RE-05 Rangs de priorité configurables · Page 9 Sécurité : journal horodaté des actions
        </p>
      </div>

      {/* Priority Config */}
      <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="size-4 text-brand" />
            <h2 className="text-sm font-bold text-ink">Hiérarchie des priorités (1 = plus prioritaire)</h2>
          </div>
          {!isRectorat && (
            <span className="rounded border border-warning-border bg-warning-bg px-2.5 py-0.5 text-[11px] font-medium text-warning">
              Lecture seule (Connectez-vous en N3 Rectorat pour modifier)
            </span>
          )}
        </div>

        <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle bg-canvas">
          {(rules || []).map((rule: PriorityRule) => (
            <div key={rule.usage_type} className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
              <div>
                <p className="font-semibold text-ink">{rule.label}</p>
                <p className="font-mono text-[11px] text-ink-3">{rule.usage_type}</p>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <div className="flex items-center gap-2">
                  <span className="text-ink-3">Rang :</span>
                  <select
                    disabled={!isRectorat}
                    value={rule.rank}
                    onChange={(e) =>
                      updateMut.mutate({
                        type: rule.usage_type,
                        rank: Number(e.target.value),
                        auto_confirm: rule.auto_confirm,
                      })
                    }
                    className="rounded border border-line bg-surface px-2.5 py-1 font-mono font-bold text-ink disabled:opacity-60"
                  >
                    {[1, 2, 3, 4, 5].map((rk) => (
                      <option key={rk} value={rk}>
                        Rang {rk}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-ink-2">
                  <input
                    type="checkbox"
                    disabled={!isRectorat}
                    checked={rule.auto_confirm}
                    onChange={(e) =>
                      updateMut.mutate({
                        type: rule.usage_type,
                        rank: rule.rank,
                        auto_confirm: e.target.checked,
                      })
                    }
                  />
                  <span>Validation auto (RE-05)</span>
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Log */}
      <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2 border-b border-line-subtle pb-3">
          <Shield className="size-4 text-success" />
          <h2 className="text-sm font-bold text-ink">Journal d audit horodaté (Sécurité Page 9)</h2>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-line-subtle rounded-lg border border-line-subtle bg-canvas px-3 font-mono text-[11px]">
          {(auditLogs || []).map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center gap-2.5 py-2">
              <span className="text-ink-3">{fmtDateTime(entry.created_at)}</span>
              <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white">
                {entry.actor_role}
              </span>
              <span className="text-ink-2">{entry.actor}</span>
              <span className="font-bold text-brand">{entry.action}</span>
              <span className="text-ink-3 truncate">{entry.detail}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}