import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "@/shared/lib/api-client";
import { roomKeys } from "@/shared/lib/query-keys";
import { hhmm, useClock } from "@/stores/clock";

const BUILDINGS = [
  { code: "A", name: "Bâtiment A — Cours & TD", floors: 3 },
  { code: "B", name: "Bâtiment B — TP & Labos", floors: 3 },
  { code: "C", name: "Complexe C — Amphis & Sport", floors: 2 },
];

export default function PlanPage() {
  const navigate = useNavigate();
  const { minutes, setMinutes, date } = useClock();
  const [buildingCode, setBuildingCode] = useState("A");
  const [selectedFloor, setSelectedFloor] = useState(0);
  const [pmrOnly, setPmrOnly] = useState(false);

  const timeStr = hhmm(minutes);
  const params = {
    building: buildingCode,
    date_from: date,
    time_from: timeStr,
    include_all: "true",
  };

  const { data: searchRes } = useQuery({
    queryKey: roomKeys.search({ floorplan: true, ...params, selectedFloor }),
    queryFn: ({ signal }) => api.search(params, signal),
  });

  const rooms = (searchRes?.data.rooms ?? []).filter((r) => r.floor === selectedFloor);
  const currentBld = BUILDINGS.find((b) => b.code === buildingCode) || BUILDINGS[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink">Plan 2D des Bâtiments</h1>
          <p className="text-xs text-ink-3">
            Occupation temps réel par niveau &amp; repérage des accès PMR (PA-03 / Page 9)
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-medium text-ink-2">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-success" /> Libre
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-warning" /> Occupée
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-danger" /> Maintenance
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line-subtle bg-surface p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {BUILDINGS.map((b) => (
            <button
              key={b.code}
              type="button"
              onClick={() => {
                setBuildingCode(b.code);
                setSelectedFloor(0);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                buildingCode === b.code ? "bg-primary text-white" : "bg-subtle text-ink-2 hover:text-ink"
              }`}
            >
              {b.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-subtle p-1">
          {Array.from({ length: currentBld.floors }).map((_, f) => (
            <button
              key={f}
              type="button"
              onClick={() => setSelectedFloor(f)}
              className={`rounded px-3 py-1 font-mono text-xs ${
                selectedFloor === f ? "bg-surface font-bold text-ink shadow-xs" : "text-ink-3 hover:text-ink"
              }`}
            >
              {f === 0 ? "RDC" : `${f}e étage`}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-ink-3">Heure :</span>
          <input
            type="range"
            min={8 * 60}
            max={18 * 60}
            step={30}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            className="w-32"
          />
          <span className="font-mono font-bold text-brand">{timeStr}</span>

          <label className="ml-2 flex cursor-pointer items-center gap-1.5 text-ink-2">
            <input type="checkbox" checked={pmrOnly} onChange={(e) => setPmrOnly(e.target.checked)} />
            <span>Parcours PMR</span>
          </label>
        </div>
      </div>

      {/* Architectural SVG Floorplan */}
      <div className="overflow-x-auto rounded-xl border border-line-subtle bg-surface p-6 shadow-xs">
        <svg viewBox="0 0 920 420" className="h-auto w-full min-w-[700px] font-sans">
          <rect x="60" y="180" width="800" height="60" rx="6" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="460" y="214" fill="#64748b" fontSize="11" textAnchor="middle" fontWeight="600">
            COULOIR CENTRAL — {currentBld.name.toUpperCase()} ({selectedFloor === 0 ? "RDC" : `ÉTAGE ${selectedFloor}`}) · {timeStr}
          </text>

          {pmrOnly && (
            <g>
              <rect x="14" y="188" width="44" height="44" rx="6" fill="#e0f2fe" stroke="#0369a1" strokeWidth="2" />
              <text x="36" y="214" fill="#0369a1" fontSize="10" textAnchor="middle" fontWeight="bold">
                {selectedFloor === 0 ? "RAMPE" : "ASC."}
              </text>
              <line x1="58" y1="210" x2="820" y2="210" stroke="#0369a1" strokeWidth="2.5" strokeDasharray="6 4" />
            </g>
          )}

          {rooms.map((room, i) => {
            const isTop = i % 2 === 0;
            const col = Math.floor(i / 2);
            const x = 80 + col * 155;
            const y = isTop ? 36 : 258;
            const w = 140;
            const h = 120;

            const isMaint = room.status === "maintenance";
            const isBusy = room.slot_state === "occupe";
            const fill = isMaint ? "#fef2f2" : isBusy ? "#fffbeb" : "#f0fdf4";
            const stroke = isMaint ? "#dc2626" : isBusy ? "#d97706" : "#16a34a";
            const pmrMatch = pmrOnly && room.equipment.pmr;

            return (
              <g
                key={room.code}
                onClick={() => navigate(`/salles/${room.code}`)}
                className="cursor-pointer"
              >
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx="8"
                  fill={fill}
                  stroke={pmrMatch ? "#0369a1" : stroke}
                  strokeWidth={pmrMatch ? "3" : "1.5"}
                />
                <text x={x + 12} y={y + 24} fill="#0f172a" fontSize="13" fontFamily="monospace" fontWeight="bold">
                  {room.code}
                </text>
                <text x={x + 12} y={y + 44} fill="#334155" fontSize="11">
                  {room.type_label}
                </text>
                <text x={x + 12} y={y + 62} fill="#64748b" fontSize="11">
                  {room.capacity_nom} places {room.equipment.pmr ? "· PMR" : ""}
                </text>
                <rect x={x + 10} y={y + 84} width={w - 20} height={24} rx="4" fill="#ffffff" stroke={stroke} strokeWidth="0.75" />
                <text x={x + w / 2} y={y + 100} fill={stroke} fontSize="10" fontWeight="bold" textAnchor="middle">
                  {isMaint ? "MAINTENANCE" : isBusy ? "OCCUPÉE" : "LIBRE"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}