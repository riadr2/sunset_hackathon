import {
  BarChart2,
  Copy,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  PieChart,
  Table as TableIcon,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

export interface ChartData {
  dimension: string;
  title: string;
  subtitle?: string;
  type?: "bar" | "donut" | "area" | "table";
  unit?: string;
  categories: string[];
  series: { name: string; data: number[] }[];
  summary_kpis?: { label: string; value: string }[];
}

export function InteractiveChartCard({
  chart,
  lang: _lang = "fr",
}: {
  chart: ChartData;
  lang?: string;
}) {
  const [chartType, setChartType] = useState<"bar" | "donut" | "area" | "table">(
    chart.type || "bar"
  );
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const colors = ["#2dd4bf", "#38bdf8", "#a78bfa", "#f472b6", "#fbbf24", "#34d399", "#fb7185"];

  const mainSeries = chart.series[0]?.data || [];
  const maxVal = Math.max(1, ...mainSeries);
  const totalVal = mainSeries.reduce((a, b) => a + b, 0);

  const svgW = 460;
  const svgH = 140;
  const pts = useMemo(() => {
    return mainSeries.map((v, i) => {
      const x =
        mainSeries.length > 1
          ? 20 + (i / (mainSeries.length - 1)) * (svgW - 40)
          : svgW / 2;
      const y = svgH - 24 - (v / maxVal) * (svgH - 48);
      return { x, y, v, cat: chart.categories[i] || `#${i + 1}` };
    });
  }, [mainSeries, maxVal]);

  const areaPath = useMemo(() => {
    if (pts.length < 2) return "";
    const coords = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    return `M ${pts[0].x},${svgH - 24} L ${coords.join(" L ")} L ${pts[pts.length - 1].x},${svgH - 24} Z`;
  }, [pts]);

  const linePath = useMemo(() => {
    if (pts.length < 2) return "";
    return `M ${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L ")}`;
  }, [pts]);

  const r = 44;
  const circ = 2 * Math.PI * r;
  let cumDash = 0;
  const donutArcs = chart.categories.map((cat, i) => {
    const v = mainSeries[i] || 0;
    const dash = (v / Math.max(1, totalVal)) * circ;
    const offset = -cumDash;
    cumDash += dash;
    return {
      cat,
      val: v,
      dash,
      offset,
      color: colors[i % colors.length],
      pct: Math.round((v / Math.max(1, totalVal)) * 100),
    };
  });

  const exportCsv = () => {
    const nl = String.fromCharCode(10);
    const rows = [["Categorie", ...chart.series.map((s) => s.name)]];
    chart.categories.forEach((cat, idx) => {
      rows.push([cat, ...chart.series.map((s) => String(s.data[idx] ?? 0))]);
    });
    const csvContent = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join(nl);
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${chart.dimension || "statistiques"}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exporté avec succès !");
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(chart, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${chart.dimension || "statistiques"}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("JSON exporté avec succès !");
  };

  const copyData = () => {
    const nl = String.fromCharCode(10);
    const text = chart.categories
      .map((c, i) => `${c}: ${mainSeries[i]} ${chart.unit || ""}`)
      .join(nl);
    navigator.clipboard.writeText(text);
    toast.success("Données copiées dans le presse-papier !");
  };

  const exportPng = () => {
    const W = 1200;
    const H = 740;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#07131e");
    bg.addColorStop(1, "#0d2538");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, W - 40, H - 40);

    // Header
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(chart.title || "Statistiques Campus", 52, 74);

    if (chart.subtitle) {
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.font = "16px system-ui, -apple-system, sans-serif";
      ctx.fillText(chart.subtitle.slice(0, 95), 52, 104);
    }

    ctx.fillStyle = "#5eead4";
    ctx.font = "bold 14px ui-monospace, monospace";
    ctx.textAlign = "right";
    ctx.fillText("UBMA SIDI AMAR · R13", W - 52, 70);
    ctx.textAlign = "left";

    // KPI strip
    let yTop = 132;
    const kpis = chart.summary_kpis || [];
    if (kpis.length > 0) {
      const boxW = (W - 104 - (kpis.length - 1) * 18) / kpis.length;
      kpis.forEach((k, i) => {
        const bx = 52 + i * (boxW + 18);
        ctx.fillStyle = "rgba(255,255,255,0.07)";
        ctx.fillRect(bx, yTop, boxW, 68);
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, yTop, boxW, 68);
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.font = "13px system-ui, sans-serif";
        ctx.fillText(k.label.toUpperCase(), bx + 16, yTop + 26);
        ctx.fillStyle = "#99f6e4";
        ctx.font = "bold 22px ui-monospace, monospace";
        ctx.fillText(k.value, bx + 16, yTop + 54);
      });
      yTop += 94;
    }

    const areaH = H - yTop - 60;
    const unit = chart.unit ? ` ${chart.unit}` : "";

    if (chartType === "donut") {
      const cx = 300;
      const cy = yTop + areaH / 2;
      const rad = Math.min(165, areaH / 2 - 20);
      let startAng = -Math.PI / 2;
      chart.categories.forEach((cat, i) => {
        const v = mainSeries[i] || 0;
        const slice = (v / Math.max(1, totalVal)) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, rad, startAng, startAng + slice);
        ctx.closePath();
        ctx.fillStyle = colors[i % colors.length];
        ctx.fill();
        startAng += slice;

        // Legend row
        const ly = yTop + 40 + i * 42;
        if (ly < H - 55) {
          ctx.fillStyle = colors[i % colors.length];
          ctx.fillRect(540, ly - 14, 16, 16);
          ctx.fillStyle = "#ffffff";
          ctx.font = "17px system-ui, sans-serif";
          ctx.fillText(cat, 570, ly);
          ctx.fillStyle = "#5eead4";
          ctx.font = "bold 17px ui-monospace, monospace";
          ctx.textAlign = "right";
          ctx.fillText(`${v}${unit} (${Math.round((v / Math.max(1, totalVal)) * 100)}%)`, W - 64, ly);
          ctx.textAlign = "left";
        }
      });
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.56, 0, Math.PI * 2);
      ctx.fillStyle = "#0a1c2b";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 26px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${totalVal}${unit}`, cx, cy + 8);
      ctx.textAlign = "left";
    } else if (chartType === "area") {
      const gx = 72;
      const gw = W - 144;
      const gh = areaH - 60;
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.beginPath();
      ctx.moveTo(gx, yTop + gh);
      ctx.lineTo(gx + gw, yTop + gh);
      ctx.stroke();

      const cPts = mainSeries.map((v, i) => ({
        x: mainSeries.length > 1 ? gx + (i / (mainSeries.length - 1)) * gw : gx + gw / 2,
        y: yTop + gh - (v / maxVal) * (gh - 30),
        v,
        cat: chart.categories[i] || "",
      }));

      if (cPts.length >= 2) {
        const grad = ctx.createLinearGradient(0, yTop, 0, yTop + gh);
        grad.addColorStop(0, "rgba(45, 212, 191, 0.45)");
        grad.addColorStop(1, "rgba(56, 189, 248, 0.03)");
        ctx.beginPath();
        ctx.moveTo(cPts[0].x, yTop + gh);
        cPts.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.lineTo(cPts[cPts.length - 1].x, yTop + gh);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.beginPath();
        cPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.strokeStyle = "#5eead4";
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      cPts.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.fillStyle = "#99f6e4";
        ctx.font = "bold 14px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText(String(p.v), p.x, p.y - 14);
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.font = "13px ui-monospace, monospace";
        ctx.fillText(p.cat, p.x, yTop + gh + 26);
      });
      ctx.textAlign = "left";
    } else {
      // Bar & Table fallback both render crisp horizontal bars in PNG
      const rows = chart.categories.slice(0, 10);
      const rowH = Math.min(48, Math.floor(areaH / Math.max(1, rows.length)));
      rows.forEach((cat, idx) => {
        const val = mainSeries[idx] || 0;
        const ry = yTop + idx * rowH;
        ctx.fillStyle = "#ffffff";
        ctx.font = "16px system-ui, sans-serif";
        ctx.fillText(cat.slice(0, 28), 52, ry + 20);

        const barX = 330;
        const barMaxW = W - 520;
        const barW = Math.max(8, (val / maxVal) * barMaxW);
        ctx.fillStyle = "rgba(255,255,255,0.1)";
        ctx.fillRect(barX, ry + 6, barMaxW, 18);

        const barG = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        barG.addColorStop(0, "#2dd4bf");
        barG.addColorStop(1, "#38bdf8");
        ctx.fillStyle = barG;
        ctx.fillRect(barX, ry + 6, barW, 18);

        ctx.fillStyle = "#5eead4";
        ctx.font = "bold 16px ui-monospace, monospace";
        ctx.textAlign = "right";
        ctx.fillText(`${val}${unit}`, W - 52, ry + 21);
        ctx.textAlign = "left";
      });
    }

    const pngUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = `${chart.dimension || "graphique"}_${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    toast.success("Image PNG téléchargée !");
  };

  return (
    <div
      className="animate-auth-enter my-3 overflow-hidden rounded-2xl border border-white/25 bg-black/40 p-4 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_16px_40px_rgba(0,0,0,0.35)] backdrop-blur-2xl space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <span className="size-2 rounded-full bg-teal-300 animate-pulse" />
            {chart.title}
          </h3>
          {chart.subtitle && <p className="text-[11px] text-white/70 mt-0.5">{chart.subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex rounded-xl border border-white/20 bg-white/10 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setChartType("bar")}
              className={`rounded-lg p-1.5 transition-colors ${
                chartType === "bar" ? "bg-white text-[#0B141A]" : "text-white/75 hover:text-white"
              }`}
              title="Bar Chart"
            >
              <BarChart2 className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setChartType("area")}
              className={`rounded-lg p-1.5 transition-colors ${
                chartType === "area" ? "bg-white text-[#0B141A]" : "text-white/75 hover:text-white"
              }`}
              title="Area Curve"
            >
              <TrendingUp className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setChartType("donut")}
              className={`rounded-lg p-1.5 transition-colors ${
                chartType === "donut" ? "bg-white text-[#0B141A]" : "text-white/75 hover:text-white"
              }`}
              title="Donut Chart"
            >
              <PieChart className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setChartType("table")}
              className={`rounded-lg p-1.5 transition-colors ${
                chartType === "table" ? "bg-white text-[#0B141A]" : "text-white/75 hover:text-white"
              }`}
              title="Table View"
            >
              <TableIcon className="size-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 transition-colors"
            title="Export CSV"
          >
            <FileSpreadsheet className="size-3 text-emerald-300" />
            <span className="hidden sm:inline">CSV</span>
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 transition-colors"
            title="Export JSON"
          >
            <FileText className="size-3 text-sky-300" />
            <span className="hidden sm:inline">JSON</span>
          </button>
          <button
            type="button"
            onClick={exportPng}
            className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 transition-colors"
            title="Download PNG Chart"
          >
            <ImageIcon className="size-3 text-amber-300" />
            <span className="hidden sm:inline">PNG</span>
          </button>
          <button
            type="button"
            onClick={copyData}
            className="rounded-xl border border-white/20 bg-white/[0.08] p-1.5 text-white/75 hover:bg-white/20"
            title="Copy Data"
          >
            <Copy className="size-3" />
          </button>
        </div>
      </div>

      {chart.summary_kpis && chart.summary_kpis.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          {chart.summary_kpis.map((kpi) => (
            <div key={kpi.label} className="rounded-xl border border-white/15 bg-white/[0.06] p-2.5">
              <span className="block text-[10px] uppercase text-white/60">{kpi.label}</span>
              <span className="font-mono text-sm font-bold text-teal-200 mt-0.5 block truncate">
                {kpi.value}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="pt-1">
        {chartType === "bar" && (
          <div className="space-y-2 text-xs">
            {chart.categories.map((cat, idx) => {
              const val = mainSeries[idx] || 0;
              const wPct = Math.max(4, (val / maxVal) * 100);
              const isHov = hoveredIdx === idx;

              return (
                <div
                  key={cat}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`rounded-xl p-2 transition-all cursor-pointer ${
                    isHov ? "bg-white/15 scale-[1.01]" : "hover:bg-white/[0.06]"
                  }`}
                >
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="font-semibold text-white truncate">{cat}</span>
                    <span className="font-mono text-teal-200 font-bold ms-2">
                      {val} {chart.unit || ""}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-teal-400 to-sky-400 transition-all duration-300"
                      style={{ width: `${wPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {chartType === "area" && (
          <div className="space-y-2">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-36 overflow-visible"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <defs>
                <linearGradient id="chartAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.05" />
                </linearGradient>
              </defs>
              <line x1="20" y1="20" x2={svgW - 20} y2="20" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 4" />
              <line x1="20" y1={svgH - 24} x2={svgW - 20} y2={svgH - 24} stroke="rgba(255,255,255,0.18)" />

              {areaPath && <path d={areaPath} fill="url(#chartAreaGrad)" />}
              {linePath && <path d={linePath} fill="none" stroke="#5eead4" strokeWidth="2.8" strokeLinecap="round" />}

              {pts.map((pt, i) => {
                const isHov = hoveredIdx === i;
                return (
                  <g key={i}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHov ? 5.5 : 3.5}
                      fill={isHov ? "#ffffff" : "#2dd4bf"}
                      stroke="#052933"
                      strokeWidth="1.5"
                      className="cursor-pointer transition-all"
                    />
                    {isHov && (
                      <text x={pt.x} y={pt.y - 10} fill="#5eead4" fontSize="10" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
                        {pt.v} {chart.unit || ""}
                      </text>
                    )}
                    <rect
                      x={pt.x - 12}
                      y="0"
                      width="24"
                      height={svgH}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoveredIdx(i)}
                    />
                  </g>
                );
              })}
            </svg>

            <div className="flex justify-between font-mono text-[10px] text-white/60 px-2" dir="ltr">
              {chart.categories.filter((_, i) => i === 0 || i === Math.floor(chart.categories.length / 2) || i === chart.categories.length - 1).map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
          </div>
        )}

        {chartType === "donut" && (
          <div className="flex flex-wrap items-center justify-around gap-6 py-2 text-xs">
            <div className="relative flex size-28 shrink-0 items-center justify-center">
              <svg viewBox="0 0 100 100" className="size-28 -rotate-90 overflow-visible">
                {donutArcs.map((arc, i) => (
                  <circle
                    key={arc.cat}
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={hoveredIdx === i ? 13 : 10}
                    strokeDasharray={`${arc.dash} ${circ}`}
                    strokeDashoffset={arc.offset}
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute text-center">
                <span className="block font-mono text-base font-bold text-white">
                  {hoveredIdx !== null ? donutArcs[hoveredIdx]?.val : totalVal}
                </span>
                <span className="block text-[9px] text-white/70">
                  {hoveredIdx !== null ? `${donutArcs[hoveredIdx]?.pct}%` : chart.unit || "total"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 flex-1 max-w-xs">
              {donutArcs.map((arc, i) => (
                <div
                  key={arc.cat}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1 cursor-pointer transition-colors ${
                    hoveredIdx === i ? "bg-white/20" : "hover:bg-white/[0.08]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate text-white">
                    <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: arc.color }} />
                    <span className="truncate">{arc.cat}</span>
                  </span>
                  <span className="font-mono text-white/80 font-bold ms-2">{arc.val}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {chartType === "table" && (
          <div className="overflow-x-auto rounded-xl border border-white/15 bg-black/25">
            <table className="w-full text-start text-xs font-mono text-white">
              <thead className="border-b border-white/15 bg-white/10 text-white/70 text-[11px]">
                <tr>
                  <th className="px-3 py-2">Catégorie</th>
                  {chart.series.map((s) => (
                    <th key={s.name} className="px-3 py-2 text-end">
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {chart.categories.map((cat, idx) => (
                  <tr key={cat} className="hover:bg-white/[0.06] transition-colors">
                    <td className="px-3 py-2 font-medium">{cat}</td>
                    {chart.series.map((s) => (
                      <td key={s.name} className="px-3 py-2 text-end font-bold text-teal-200">
                        {s.data[idx] ?? 0} {chart.unit || ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
