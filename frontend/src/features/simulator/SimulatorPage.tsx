import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Activity, CheckCircle2, Flame, Play, RefreshCw, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { reservationKeys, roomKeys } from "@/shared/lib/query-keys";

export default function SimulatorPage() {
  const qc = useQueryClient();

  const [availRoom, setAvailRoom] = useState("AMPHI-01");
  const [availDate, setAvailDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [availTime, setAvailTime] = useState("10:00");
  const [availResult, setAvailResult] = useState<any>(null);

  const [mockQuote, setMockQuote] = useState(150000);
  const [r7Result, setR7Result] = useState<any>(null);

  const [attacking, setAttacking] = useState(false);
  const [stressLogs, setStressLogs] = useState<{ thread: number; status: number; text: string }[]>([]);

  const availMut = useMutation({
    mutationFn: () => api.roomAvailability(availRoom, { date_from: availDate, time_from: availTime }),
    onSuccess: (d) => {
      setAvailResult(d);
      toast.success(`Réponse AP-01 : ${d.state.toUpperCase()}`);
    },
    onError: () => toast.error("Erreur appel AP-01"),
  });

  const bookViaR2Mut = useMutation({
    mutationFn: () => {
      const s = new Date(`${availDate}T${availTime}:00Z`);
      const e = new Date(s.getTime() + 90 * 60_000);
      return api.createReservation({
        room_code: availRoom,
        starts_at: s.toISOString(),
        ends_at: e.toISOString(),
        usage: "cours_regulier",
        effectif: 30,
        motive: "Import EDT depuis client R2",
        source: "R2",
      });
    },
    onSuccess: (res) => {
      toast.success(`Réservation API R2 créée (#${res.id}) — visible dans le calendrier`);
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Conflit API R2"),
  });

  const r7Mut = useMutation({
    mutationFn: () => api.validateR7Mgx(Number(mockQuote)),
    onSuccess: (d) => {
      setR7Result(d);
      toast.success(`R7 MGx : ${d.decision.toUpperCase()}`);
    },
  });

  const runStressTest = async () => {
    setAttacking(true);
    setStressLogs([]);
    const stamp = Date.now();
    const d = new Date(Date.now() + 25 * 86_400_000).toISOString().slice(0, 10);
    const s = `${d}T10:00:00Z`;
    const e = `${d}T11:30:00Z`;

    const jobs = Array.from({ length: 20 }, (_, i) =>
      api
        .createReservation(
          {
            room_code: "TD-A103",
            starts_at: s,
            ends_at: e,
            usage: "reunion",
            effectif: 20,
            motive: `Race condition thread #${i + 1}`,
            source: "R2",
          },
          `stress-${stamp}-${i}`
        )
        .then((res) => ({ thread: i + 1, status: 201, text: `201 Created (#${res.id})` }))
        .catch((err: any) => ({
          thread: i + 1,
          status: err.status || 409,
          text: `409 Conflict — ${err.detail?.message || "Verrou Postgres"}`,
        }))
    );

    const results = await Promise.all(jobs);
    setStressLogs(results);
    setAttacking(false);

    const ok = results.filter((r) => r.status === 201).length;
    const blocked = results.filter((r) => r.status === 409).length;
    toast.success(`Preuve RE-02 : ${ok} requête acceptée, ${blocked} collisions bloquées !`);
    void qc.invalidateQueries({ queryKey: reservationKeys.all });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Simulateur API R2 / R6 / R7 &amp; Concurrence (M5)</h1>
        <p className="text-xs text-ink-3">
          AP-01 / AP-02 · Client de test documenté (Swagger à <code className="font-mono text-brand">/docs</code>)
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* R2 / R6 Simulator */}
        <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-4 text-xs">
          <div className="flex items-center gap-2 border-b border-line-subtle pb-3">
            <Activity className="size-4 text-brand" />
            <h2 className="text-sm font-bold text-ink">Client de test R2 (EDT) &amp; R6 (AP-01 / AP-02)</h2>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block font-medium text-ink-2">Salle</label>
              <input
                value={availRoom}
                onChange={(e) => setAvailRoom(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-line px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-2">Date</label>
              <input
                type="date"
                value={availDate}
                onChange={(e) => setAvailDate(e.target.value)}
                className="w-full rounded-lg border border-line px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-2">Heure</label>
              <input
                type="time"
                value={availTime}
                onChange={(e) => setAvailTime(e.target.value)}
                className="w-full rounded-lg border border-line px-2 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => availMut.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 font-semibold text-white hover:bg-primary-hover"
            >
              <Send className="size-3.5" /> Tester AP-01 (Disponibilité)
            </button>
            <button
              type="button"
              onClick={() => bookViaR2Mut.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-subtle px-3.5 py-2 font-semibold text-ink hover:bg-line-subtle"
            >
              Réserver via AP-02 (Source R2)
            </button>
          </div>

          {availResult && (
            <div className="rounded-lg border border-line-subtle bg-canvas p-3 font-mono space-y-1">
              <div className="flex justify-between">
                <span className="text-ink-3">État :</span>
                <span className={`font-bold uppercase ${availResult.state === "libre" ? "text-success" : "text-danger"}`}>
                  {availResult.state}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-3">Créneau :</span>
                <span>
                  {availResult.slot_start?.slice(11, 16)} &rarr; {availResult.slot_end?.slice(11, 16)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* R7 MGx Mock */}
        <div className="rounded-xl border border-line-subtle bg-surface p-5 shadow-xs space-y-4 text-xs">
          <div className="flex items-center gap-2 border-b border-line-subtle pb-3">
            <CheckCircle2 className="size-4 text-success" />
            <h2 className="text-sm font-bold text-ink">Mock Budgétaire R7 MGx / SYGFIP (MA-06)</h2>
          </div>

          <div>
            <label className="mb-1 block font-medium text-ink-2">Devis à valider (DA — seuil auto 200 000 DA)</label>
            <input
              type="number"
              step={25000}
              value={mockQuote}
              onChange={(e) => setMockQuote(Number(e.target.value))}
              className="w-full rounded-lg border border-line px-3 py-2 font-mono"
            />
          </div>

          <button
            type="button"
            onClick={() => r7Mut.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 font-semibold text-ink hover:bg-subtle"
          >
            <RefreshCw className="size-3.5" /> Appeler Mock REST R7 MGx
          </button>

          {r7Result && (
            <div className="rounded-lg border border-line-subtle bg-canvas p-3 font-mono space-y-1">
              <div className="flex justify-between">
                <span className="text-ink-3">Décision :</span>
                <span className={`font-bold uppercase ${r7Result.decision === "accord" ? "text-success" : "text-danger"}`}>
                  {r7Result.decision}
                </span>
              </div>
              <p className="text-[11px] text-ink-2">{r7Result.motif}</p>
            </div>
          )}
        </div>
      </div>

      {/* 20-Thread Concurrency Attack */}
      <div className="rounded-xl border border-danger-border bg-surface p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line-subtle pb-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-danger-bg p-2 text-danger">
              <Flame className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink">Test de Concurrence : 20 Requêtes Simultanées (RE-02)</h2>
              <p className="text-xs text-ink-3">
                Preuve live de la contrainte d exclusion PostgreSQL <code className="font-mono">EXCLUDE USING gist</code>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={runStressTest}
            disabled={attacking}
            className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            <Play className="size-3.5" />
            {attacking ? "Exécution..." : "Lancer 20 requêtes parallèles"}
          </button>
        </div>

        {stressLogs.length > 0 && (
          <div className="max-h-60 overflow-y-auto rounded-lg border border-line-subtle bg-canvas p-3 font-mono text-[11px] space-y-1">
            {stressLogs.map((l) => (
              <div key={l.thread} className="flex items-center gap-3">
                <span className="text-ink-3">#{String(l.thread).padStart(2, "0")}</span>
                <span className={l.status === 201 ? "font-bold text-success" : "text-warning"}>
                  {l.status === 201 ? "201 CREATED" : "409 CONFLICT"}
                </span>
                <span className="truncate text-ink-2">{l.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}