import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Droplets, Play, Video, X, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { buildingLabel } from "@/shared/lib/labels";
import { useSession } from "@/stores/session";

const RECORDING_CLIPS = [
  { time: "08:15", title: "Morning Corridor Sweep", desc: "Security guard unlock round" },
  { time: "11:45", title: "Student Influx & Break", desc: "Normal pedestrian traffic" },
  { time: "14:30", title: "Afternoon Class Transitions", desc: "No incidents recorded" },
  { time: "18:00", title: "Evening Lights & AC Shutdown", desc: "Guard sweep checklist verified" },
];

export default function BlockUtilitiesSafetyPage() {
  const qc = useQueryClient();
  const { lang } = useSession();

  const [activeCam, setActiveCam] = useState<any | null>(null);
  const [reportModal, setReportModal] = useState(false);
  const [rBld, setRBld] = useState("BLOC-B");
  const [rType, setRType] = useState<"water" | "electricity" | "heating">("water");
  const [rDesc, setRDesc] = useState("انقطاع شبكة المياه عن دورات مياه الجناح");
  const [selectedClipIdx, setSelectedClipIdx] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { data: utilData, isLoading: utilLoading } = useQuery({
    queryKey: ["safety-utilities"],
    queryFn: async () => {
      const res = await fetch("/api/v1/safety/utilities");
      return res.json() as Promise<any>;
    },
    refetchInterval: 12_000,
  });

  const { data: cameras = [] } = useQuery({
    queryKey: ["safety-cameras"],
    queryFn: async () => {
      const res = await fetch("/api/v1/safety/cameras");
      return res.json() as Promise<any[]>;
    },
    refetchInterval: 15_000,
  });

  useEffect(() => {
    if (!activeCam || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const renderCCTV = () => {
      raf = requestAnimationFrame(renderCCTV);
      const w = canvas.width;
      const h = canvas.height;

      // Realistic CCTV camera scene rendering with animated static & scanlines
      ctx.fillStyle = "#0c1724";
      ctx.fillRect(0, 0, w, h);

      // Floor perspective hallway lines
      ctx.strokeStyle = "rgba(45, 212, 191, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.2, h);
      ctx.lineTo(w * 0.42, h * 0.45);
      ctx.lineTo(w * 0.58, h * 0.45);
      ctx.lineTo(w * 0.8, h);
      ctx.stroke();

      // Corridors & room doorways
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
      ctx.strokeRect(w * 0.25, h * 0.35, w * 0.1, h * 0.4);
      ctx.strokeRect(w * 0.65, h * 0.35, w * 0.1, h * 0.4);

      // Subtle CCTV scanlines
      ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
      for (let y = 0; y < h; y += 4) {
        ctx.fillRect(0, y, w, 2);
      }

      // CCTV HUD overlay
      ctx.fillStyle = "#2dd4bf";
      ctx.font = "11px ui-monospace, monospace";
      ctx.fillText(`${activeCam.camera_code} · ${activeCam.location_desc}`, 16, 24);

      ctx.fillStyle = "#ef4444";
      ctx.fillRect(w - 74, 14, 8, 8);
      ctx.fillStyle = "#ffffff";
      ctx.fillText("REC ●", w - 60, 22);

      const d = new Date();
      ctx.fillText(d.toISOString().replace("T", " ").slice(0, 19) + " UTC+1", 16, h - 16);
      ctx.fillText(`${activeCam.resolution} · 25.00 FPS`, w - 140, h - 16);
    };
    renderCCTV();

    return () => cancelAnimationFrame(raf);
  }, [activeCam, selectedClipIdx]);

  const reportMut = useMutation({
    mutationFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/safety/utilities/report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          building_code: rBld,
          utility_type: rType,
          severity: "critical",
          description: rDesc,
        }),
      });
      if (!res.ok) throw new Error("Report failed");
      return res.json();
    },
    onSuccess: (d) => {
      toast.success(lang === "ar" ? `تم تسجيل انقطاع ${d.utility_type} في ${d.building_code}` : `Utility outage reported for ${d.building_code}`);
      setReportModal(false);
      void qc.invalidateQueries({ queryKey: ["safety-utilities"] });
    },
  });

  const resolveMut = useMutation({
    mutationFn: async (id: number) => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/safety/utilities/${id}/resolve`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json();
    },
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم حل المشكلة وإعادة التشغيل" : "Outage marked resolved");
      void qc.invalidateQueries({ queryKey: ["safety-utilities"] });
    },
  });

  const buildings = utilData?.buildings ?? [];

  return (
    <div className="space-y-5 pb-12 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white flex items-center gap-2.5">
            <Droplets className="size-6 text-sky-300" />
            <span>{lang === "ar" ? "شبكات المباني والأمن (انقطاع الماء والكاميرات)" : "Block Utilities, Water & Security CCTV"}</span>
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setReportModal(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-300/40 bg-rose-500/25 px-4 py-2.5 font-semibold text-rose-100 hover:bg-rose-500/35 transition-colors"
        >
          <AlertTriangle className="size-4" />
          <span>{lang === "ar" ? "الإبلاغ عن انقطاع ماء / شبكة" : "Report Utility Cut / Outage"}</span>
        </button>
      </div>

      {/* Utilities Status Radar Grid */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-teal-200">
          {lang === "ar" ? "رادار شبكات المباني (المياه والكهرباء والتدفئة)" : "Campus Blocks Utility Grid"}
        </h2>

        {utilLoading ? (
          <p className="py-6 text-white/60">Loading utilities status...</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {buildings.map((b: any) => {
              const isOutage = b.has_outage;
              const waterCut = (b.outages || []).find((o: any) => o.utility_type === "water");
              const powerCut = (b.outages || []).find((o: any) => o.utility_type === "electricity");

              return (
                <div
                  key={b.code}
                  className={`rounded-2xl border p-4 shadow-sm backdrop-blur-2xl space-y-2.5 transition-all ${
                    isOutage
                      ? "border-rose-400/50 bg-rose-500/[0.16] shadow-[0_0_20px_rgba(244,63,94,0.18)]"
                      : "border-white/20 bg-white/[0.11]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-white text-sm">{b.code}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isOutage ? "bg-rose-500/35 text-rose-100" : "bg-emerald-500/25 text-emerald-100"
                      }`}
                    >
                      {isOutage ? "OUTAGE DETECTED" : "NORMAL"}
                    </span>
                  </div>

                  <p className="text-white/85 font-medium truncate">{buildingLabel(b.code, lang)}</p>

                  <div className="flex items-center gap-3 pt-1 border-t border-white/10 text-[11px]">
                    <span className={`inline-flex items-center gap-1 ${waterCut ? "text-rose-300 font-bold" : "text-emerald-200"}`}>
                      <Droplets className="size-3" />
                      <span>{waterCut ? "انقطاع الماء" : "Water OK"}</span>
                    </span>

                    <span className={`inline-flex items-center gap-1 ${powerCut ? "text-rose-300 font-bold" : "text-emerald-200"}`}>
                      <Zap className="size-3" />
                      <span>{powerCut ? "انقطاع كهرباء" : "Power OK"}</span>
                    </span>
                  </div>

                  {b.outages?.map((o: any) => (
                    <div key={o.id} className="rounded-xl border border-rose-300/30 bg-black/30 p-2 space-y-1">
                      <p className="text-rose-200 text-[11px] font-semibold">{o.description}</p>
                      <button
                        type="button"
                        onClick={() => resolveMut.mutate(o.id)}
                        className="rounded bg-white px-2 py-0.5 text-[10px] font-bold text-[#0B141A] hover:bg-slate-200"
                      >
                        Resolve & Clear
                      </button>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CCTV Security Cameras Directory & Live Recordings Section */}
      <div className="space-y-3 pt-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-teal-200 flex items-center gap-2">
          <Video className="size-4" />
          <span>{lang === "ar" ? "كاميرات المراقبة في المباني وتسجيلاتها" : "Building CCTV Surveillance & Recordings"}</span>
        </h2>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cameras.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-white/20 bg-white/[0.11] p-4 shadow-sm backdrop-blur-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-teal-200">{c.camera_code}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    c.status === "online" ? "bg-emerald-500/25 text-emerald-100" : "bg-rose-500/25 text-rose-100"
                  }`}
                >
                  {c.status.toUpperCase()}
                </span>
              </div>

              <div>
                <p className="font-semibold text-white">{c.building_code} · {c.location_desc}</p>
                <p className="font-mono text-[11px] text-white/60">IP: {c.ip_address} · {c.resolution}</p>
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                <span className="text-white/65 text-[11px]">Floor {c.floor}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCam(c);
                    setSelectedClipIdx(0);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1 font-semibold text-[#0B141A] hover:bg-slate-200 transition-colors"
                >
                  <Play className="size-3" />
                  <span>{lang === "ar" ? "عرض التسجيل" : "View Footage"}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CCTV Recording Playback Modal */}
      {activeCam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setActiveCam(null)}>
          <div
            className="w-full max-w-2xl rounded-2xl border border-white/30 bg-[#08121e]/95 p-5 text-white shadow-2xl backdrop-blur-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-rose-500 animate-ping" />
                <h3 className="font-mono font-bold text-teal-200">{activeCam.camera_code}</h3>
                <span className="text-white/70">· {activeCam.location_desc}</span>
              </div>
              <button type="button" onClick={() => setActiveCam(null)} className="text-white/60 hover:text-white">
                <X className="size-4" />
              </button>
            </div>

            {/* Video / Canvas Screen */}
            <div className="relative rounded-xl border border-white/20 overflow-hidden bg-black aspect-video flex items-center justify-center">
              <canvas ref={canvasRef} width={640} height={360} className="w-full h-full object-cover" />
            </div>

            {/* Scrubber clips */}
            <div className="space-y-1.5">
              <span className="text-[11px] text-white/65">Historical Recorded Incident & Sweep Events:</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {RECORDING_CLIPS.map((clip, i) => (
                  <button
                    key={clip.time}
                    type="button"
                    onClick={() => setSelectedClipIdx(i)}
                    className={`rounded-xl border p-2 text-start transition-colors ${
                      selectedClipIdx === i
                        ? "border-teal-300 bg-teal-400/20 text-white font-bold"
                        : "border-white/15 bg-white/[0.05] text-white/80 hover:bg-white/10"
                    }`}
                  >
                    <span className="font-mono text-teal-200 block text-[10px]">{clip.time}</span>
                    <span className="text-[11px] truncate block">{clip.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Outage Report Modal */}
      {reportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setReportModal(false)}>
          <div
            className="w-full max-w-md rounded-2xl border border-rose-400/40 bg-[#160c14]/95 p-6 text-white shadow-2xl backdrop-blur-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-5 text-rose-400" />
                <h3 className="text-base font-bold text-white">Report Utility Failure</h3>
              </div>
              <button type="button" onClick={() => setReportModal(false)} className="text-white/60 hover:text-white">
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-white/70">Building / Bloc</label>
                <select
                  value={rBld}
                  onChange={(e) => setRBld(e.target.value)}
                  className="w-full rounded-xl border border-white/20 bg-[#1e131d] px-3 py-2 text-white"
                >
                  <option value="BLOC-B">BLOC-B · Électronique & ST</option>
                  <option value="BLOC-A">BLOC-A · Génie Civil</option>
                  <option value="BLOC-ELN">BLOC-ELN</option>
                  <option value="BLOC-H">BLOC-H</option>
                  <option value="BLOC-I">BLOC-I · Sciences</option>
                  <option value="BLOC-K">BLOC-K · Biologie</option>
                  <option value="BLOC-ARCH">BLOC-ARCH</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-white/70">Failure Type</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRType("water");
                      setRDesc("انقطاع تام للمياه عن دورات مياه ومخابر المبنى");
                    }}
                    className={`rounded-xl border p-2 text-center font-bold ${
                      rType === "water" ? "border-sky-300 bg-sky-500/25 text-white" : "border-white/15 bg-white/5"
                    }`}
                  >
                    No Water (ماء)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRType("electricity");
                      setRDesc("انقطاع التيار الكهربائي عن الطابق بالكامل");
                    }}
                    className={`rounded-xl border p-2 text-center font-bold ${
                      rType === "electricity" ? "border-amber-300 bg-amber-500/25 text-white" : "border-white/15 bg-white/5"
                    }`}
                  >
                    Power (كهرباء)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRType("heating");
                      setRDesc("عطل في شبكة التدفئة المركزية بالمبنى");
                    }}
                    className={`rounded-xl border p-2 text-center font-bold ${
                      rType === "heating" ? "border-rose-300 bg-rose-500/25 text-white" : "border-white/15 bg-white/5"
                    }`}
                  >
                    Heating (تدفئة)
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-white/70">Description & Impact</label>
                <textarea
                  rows={3}
                  value={rDesc}
                  onChange={(e) => setRDesc(e.target.value)}
                  className="w-full rounded-xl border border-white/20 bg-white/10 p-3 text-white outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
              <button type="button" onClick={() => setReportModal(false)} className="rounded-xl border border-white/20 px-4 py-2">
                Cancel
              </button>
              <button
                type="button"
                disabled={reportMut.isPending}
                onClick={() => reportMut.mutate()}
                className="rounded-xl bg-rose-500 px-5 py-2 font-bold text-white hover:bg-rose-400"
              >
                {reportMut.isPending ? "Broadcasting..." : "Broadcast Outage Alert"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
