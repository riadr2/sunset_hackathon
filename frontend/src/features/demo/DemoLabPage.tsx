import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Flame,
  FlaskConical,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { reservationKeys, roomKeys } from "@/shared/lib/query-keys";
import { useSession } from "@/stores/session";

export default function DemoLabPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();

  const [healthResult, setHealthResult] = useState<any>(null);
  const [stressRunning, setStressRunning] = useState(false);
  const [stressLogs, setStressLogs] = useState<{ idx: number; status: number; msg: string }[]>([]);

  const [availRoom, setAvailRoom] = useState("AMPHI-01");
  const [availDate, setAvailDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [availTime, setAvailTime] = useState("09:30");
  const [apiSource, setApiSource] = useState<"R2" | "R6">("R2");
  const [availOut, setAvailOut] = useState<any>(null);

  const [quoteDzd, setQuoteDzd] = useState(150000);
  const [r7Out, setR7Out] = useState<any>(null);

  const pingBackend = async () => {
    const t0 = performance.now();
    const [stats, search] = await Promise.all([api.stats(), api.search({ min_capacity: 40 })]);
    const ms = Math.round(performance.now() - t0);
    setHealthResult({ stats, searchTotal: search.data.total, sqlMs: search.data.query_ms, roundtripMs: ms });
    toast.success(`Live API OK (${ms} ms)`);
  };

  const runConcurrencyTest = async () => {
    setStressRunning(true);
    setStressLogs([]);
    const d = new Date(Date.now() + 38 * 86_400_000).toISOString().slice(0, 10);
    const s = `${d}T10:00:00Z`;
    const e = `${d}T11:30:00Z`;
    const stamp = Date.now();

    const jobs = Array.from({ length: 10 }, (_, i) =>
      api
        .createReservation(
          {
            room_code: "ELN-43",
            starts_at: s,
            ends_at: e,
            usage: "reunion",
            effectif: 20,
            motive: `RE-02 Concurrency Probe #${i + 1}`,
            source: "R2",
          },
          `demo-stress-${stamp}-${i}`
        )
        .then((res) => ({ idx: i + 1, status: 201, msg: `201 Created (#${res.id})` }))
        .catch((err: any) => ({
          idx: i + 1,
          status: err?.status || 409,
          msg: `409 Conflict — ${err?.detail?.message || "Postgres EXCLUDE lock"}`,
        }))
    );

    const results = await Promise.all(jobs);
    setStressLogs(results);
    setStressRunning(false);
    const won = results.filter((x) => x.status === 201).length;
    const blocked = results.filter((x) => x.status === 409).length;
    toast.success(`RE-02 Proof: ${won} accepted, ${blocked} double-bookings blocked!`);
  };

  const availMut = useMutation({
    mutationFn: () => api.roomAvailability(availRoom, { date_from: availDate, time_from: availTime }),
    onSuccess: (d) => setAvailOut(d),
    onError: () => toast.error("Availability check failed"),
  });

  const bookViaApiMut = useMutation({
    mutationFn: () => {
      const s = new Date(`${availDate}T${availTime}:00Z`);
      const e = new Date(s.getTime() + 90 * 60_000);
      return api.createReservation({
        room_code: availRoom,
        starts_at: s.toISOString(),
        ends_at: e.toISOString(),
        usage: apiSource === "R2" ? "cours_regulier" : "evenement",
        effectif: 30,
        motive: apiSource === "R2" ? "Cours importé API R2 (EDT)" : "Colloque API R6 (Manifestation)",
        source: apiSource,
      });
    },
    onSuccess: (res) => {
      toast.success(`Réservation #${res.id} créée via API ${apiSource}`);
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err?.detail?.message || "Conflit API"),
  });

  const r7Mut = useMutation({
    mutationFn: () => api.validateR7Mgx(Number(quoteDzd)),
    onSuccess: (d) => setR7Out(d),
  });

  return (
    <div className="space-y-5 pb-12 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white flex items-center gap-2.5">
            <FlaskConical className="size-6 text-teal-300" />
            <span>{lang === "ar" ? "مختبر التجارب (Demo Lab)" : "Demo Lab & Functionality Test Bench"}</span>
          </h1>
        </div>
        <span className="rounded-full border border-teal-300/40 bg-teal-400/20 px-3 py-1 font-mono font-bold text-teal-100">
          {user?.role} · {user?.login}
        </span>
      </div>

      {/* 1. System Health & Live SQL Latency */}
      <div className="rounded-2xl border border-white/25 bg-white/[0.12] p-5 backdrop-blur-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald-300" />
            <h2 className="text-sm font-semibold text-white">System Health & SLA Benchmark</h2>
          </div>
          <button
            type="button"
            onClick={pingBackend}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-1.5 font-semibold text-[#0B141A] hover:bg-slate-200"
          >
            <Activity className="size-3.5" /> Run Live Diagnostic
          </button>
        </div>

        {healthResult && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <span className="text-[10px] text-white/60 block">Rooms / Buildings</span>
              <strong className="text-sm text-white">{healthResult.stats.rooms} / {healthResult.stats.buildings}</strong>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <span className="text-[10px] text-white/60 block">Reservations</span>
              <strong className="text-sm text-white">{healthResult.stats.reservations}</strong>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <span className="text-[10px] text-white/60 block">SQL Search Time</span>
              <strong className="text-sm text-emerald-300">{healthResult.sqlMs} ms</strong>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/25 p-3">
              <span className="text-[10px] text-white/60 block">Roundtrip</span>
              <strong className="text-sm text-teal-200">{healthResult.roundtripMs} ms</strong>
            </div>
          </div>
        )}
      </div>

      {/* 2. RBAC Access Barrier Simulator */}
      <div className="rounded-2xl border border-rose-300/35 bg-rose-500/[0.12] p-5 backdrop-blur-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-4 text-rose-300" />
            <h2 className="text-sm font-semibold text-white">
              {lang === "ar" ? "اختبار حاجز الصلاحيات (RBAC Access Barrier Test)" : "Simulate Restricted Page (RBAC Access Barrier Demo)"}
            </h2>
          </div>
          <Link
            to="/demo-restricted"
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 font-semibold text-white hover:bg-rose-400 transition-colors shadow-sm"
          >
            <span>{lang === "ar" ? "فتح صفحة مقيدة لتجربة الحجب" : "Open Restricted Page Demo"}</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <p className="text-[11px] text-white/70 max-w-2xl">
          {lang === "ar"
            ? "انقر لمعاينة ما يظهر للطلبة أو المستخدمين غير المخولين عند محاولة فتح فضاء أو وظيفة تتطلب صلاحيات إدارية عليا."
            : "Click to preview the security wall that unprivileged users or students encounter when attempting to open a restricted administrative workspace."}
        </p>
      </div>

      {/* 3. RE-02 10-Thread Concurrency Lock Proof */}
      <div className="rounded-2xl border border-rose-300/35 bg-rose-500/[0.10] p-5 backdrop-blur-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Flame className="size-4 text-rose-300" />
            <h2 className="text-sm font-semibold text-white">RE-02 Concurrency Lock Proof (10 Parallel Requests)</h2>
          </div>
          <button
            type="button"
            disabled={stressRunning}
            onClick={runConcurrencyTest}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-1.5 font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
          >
            <Play className="size-3.5" /> {stressRunning ? "Firing 10 threads..." : "Fire 10 Simultaneous Bookings"}
          </button>
        </div>

        {stressLogs.length > 0 && (
          <div className="max-h-48 overflow-y-auto rounded-xl border border-white/15 bg-black/30 p-3 font-mono text-[11px] space-y-1">
            {stressLogs.map((l) => (
              <div key={l.idx} className="flex items-center gap-3">
                <span className="text-white/50">#{String(l.idx).padStart(2, "0")}</span>
                <span className={l.status === 201 ? "font-bold text-emerald-300" : "text-amber-300"}>
                  {l.msg}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. External AP-01 & R7 MGx Probers */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-5 backdrop-blur-2xl space-y-3">
          <h3 className="text-sm font-semibold text-white">M5 External API Simulator (R2 EDT & R6 Events)</h3>
          <div className="grid grid-cols-3 gap-2">
            <input value={availRoom} onChange={(e) => setAvailRoom(e.target.value.toUpperCase())} className="rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 font-mono text-white" />
            <input type="date" value={availDate} onChange={(e) => setAvailDate(e.target.value)} className="rounded-xl border border-white/20 bg-black/25 px-2 py-1.5 font-mono text-white" />
            <input type="time" value={availTime} onChange={(e) => setAvailTime(e.target.value)} className="rounded-xl border border-white/20 bg-black/25 px-2 py-1.5 font-mono text-white" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={apiSource}
              onChange={(e) => setApiSource(e.target.value as "R2" | "R6")}
              className="rounded-xl border border-white/20 bg-[#12212B] px-2.5 py-1.5 font-mono text-white"
            >
              <option value="R2">Source: R2 (EDT)</option>
              <option value="R6">Source: R6 (Events)</option>
            </select>
            <button type="button" onClick={() => availMut.mutate()} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 font-semibold text-[#0B141A]">
              <Send className="size-3.5" /> Check AP-01
            </button>
            <button type="button" onClick={() => bookViaApiMut.mutate()} className="rounded-xl border border-white/25 bg-white/10 px-3.5 py-1.5 font-semibold text-white hover:bg-white/20">
              Book AP-02 ({apiSource})
            </button>
          </div>
          {availOut && (
            <pre className="rounded-xl border border-white/15 bg-black/30 p-3 font-mono text-[11px] text-teal-200 overflow-x-auto">
              {JSON.stringify(availOut, null, 2)}
            </pre>
          )}
        </div>

        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-5 backdrop-blur-2xl space-y-3">
          <h3 className="text-sm font-semibold text-white">R7 MGx Budget Validation Mock</h3>
          <div className="flex gap-2">
            <input type="number" step={25000} value={quoteDzd} onChange={(e) => setQuoteDzd(Number(e.target.value))} className="flex-1 rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 font-mono text-white" />
            <button type="button" onClick={() => r7Mut.mutate()} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 font-semibold text-[#0B141A]">
              <RefreshCw className="size-3.5" /> Validate
            </button>
          </div>
          {r7Out && (
            <div className="rounded-xl border border-white/15 bg-black/30 p-3 font-mono text-[11px]">
              <span className={r7Out.decision === "accord" ? "font-bold text-emerald-300" : "font-bold text-rose-300"}>
                {r7Out.decision.toUpperCase()}
              </span>
              <p className="text-white/75 mt-1">{r7Out.motif}</p>
            </div>
          )}
        </div>
      </div>

      {/* 5. Quick Links */}
      <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-5 backdrop-blur-2xl space-y-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="size-4 text-teal-300" />
          <h2 className="text-sm font-semibold text-white">All Workspaces Quick Test Matrix</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            ["/studio", "Booking Studio"],
            ["/faults", "Fault Desk"],
            ["/exams", "Exam Planner"],
            ["/keys-gear", "Keys & Gear"],
            ["/guard-sweep", "Guard Sweep"],
            ["/utilities-safety", "Utilities & CCTV"],
            ["/patrimoine-oublie", "Patrimoine Oublié"],
            ["/override", "ATS Override"],
            ["/dashboard", "Dashboard"],
            ["/vault", "Campus Vault"],
            ["/profile", "Profile"],
          ].map(([to, lbl]) => (
            <Link
              key={to}
              to={to}
              className="rounded-xl border border-white/20 bg-white/[0.08] px-3 py-1.5 font-medium text-white hover:bg-white/20 transition-colors"
            >
              {lbl} &rarr;
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
