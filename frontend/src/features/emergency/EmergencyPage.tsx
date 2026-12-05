import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Accessibility,
  AlertTriangle,
  Building2,
  MapPin,
  PhoneCall,
  Satellite,
  ShieldAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { buildingLabel } from "@/shared/lib/labels";
import { MANAGER_ROLES } from "@/shared/types/api";
import { useSession } from "@/stores/session";

// Verified Sidi Amar Campus coordinates (Annaba, Algeria)
const SIDI_AMAR_CENTER: [number, number] = [36.8138, 7.7182];

const BLOC_COORDS: Record<string, { pos: [number, number]; assembly: [number, number] }> = {
  AMPHI: { pos: [36.81417, 7.72031], assembly: [36.8137, 7.7197] },      // Rectorat / Central Amphis
  "BLOC-ELN": { pos: [36.81465, 7.7189], assembly: [36.8137, 7.7197] },  // Electronics
  "BLOC-A": { pos: [36.8152, 7.7174], assembly: [36.8146, 7.7178] },     // Technology
  "BLOC-B": { pos: [36.8155, 7.7181], assembly: [36.8146, 7.7178] },
  "BLOC-C": { pos: [36.8146, 7.7166], assembly: [36.8146, 7.7178] },
  "BLOC-D": { pos: [36.8149, 7.7169], assembly: [36.8146, 7.7178] },
  "BLOC-H": { pos: [36.8150, 7.7193], assembly: [36.8146, 7.7178] },
  "BLOC-J": { pos: [36.8143, 7.7198], assembly: [36.8137, 7.7197] },
  "BLOC-G": { pos: [36.8159, 7.7176], assembly: [36.8163, 7.7172] },     // Near Omnisports
  "BLOC-SCI": { pos: [36.81324, 7.71724], assembly: [36.81185, 7.7186] },// Faculté des Sciences -> Library Plaza
  "BLOC-I": { pos: [36.8135, 7.7167], assembly: [36.8131, 7.7178] },
  "BLOC-K": { pos: [36.8126, 7.7175], assembly: [36.81185, 7.7186] },
  "BLOC-MI": { pos: [36.8131, 7.7182], assembly: [36.8131, 7.7178] },
  "BLOC-S": { pos: [36.8123, 7.7181], assembly: [36.81185, 7.7186] },
  "BLOC-SNV": { pos: [36.8120, 7.7173], assembly: [36.81185, 7.7186] },
  LAB: { pos: [36.8156, 7.7188], assembly: [36.8146, 7.7178] },
};

function getBlocGeo(code: string, index: number): { pos: [number, number]; assembly: [number, number] } {
  if (BLOC_COORDS[code]) return BLOC_COORDS[code];
  const angle = (index * 1.1) % (Math.PI * 2);
  return {
    pos: [36.8138 + Math.sin(angle) * 0.0011, 7.7182 + Math.cos(angle) * 0.0014],
    assembly: [36.8131, 7.7180],
  };
}

const COPY = {
  fr: {
    title: "Urgence & Évacuation",
    sub: "Carte GPS du campus Sidi Amar, points de rassemblement et accès PMR.",
    triggerDrill: "Lancer exercice d'évacuation",
    clearDrill: "Lever l'alerte",
    contacts: [
      { label: "Protection Civile", num: "14 / 1021" },
      { label: "Police", num: "17 / 1548" },
      { label: "Gendarmerie", num: "1055" },
      { label: "Infirmerie Campus", num: "Clinique Sidi Amar" },
    ],
    mapTitle: "Carte Campus Sidi Amar",
    satView: "Satellite",
    streetView: "Plan",
    assembly: "Point de rassemblement",
    pmrRooms: "Accès PMR",
    directoryTitle: "Bâtiments & Points de Rassemblement",
    directorySub: "Sélectionnez un bâtiment pour localiser son point de rassemblement.",
    floors: "niveaux",
  },
  en: {
    title: "Emergency & Evacuation",
    sub: "Live GPS campus map of UBMA Sidi Amar, assembly points, and step-free evacuation routes.",
    triggerDrill: "Start Evacuation Drill",
    clearDrill: "Clear Alert",
    contacts: [
      { label: "Civil Protection", num: "14 / 1021" },
      { label: "Police", num: "17 / 1548" },
      { label: "Gendarmerie", num: "1055" },
      { label: "Campus Infirmary", num: "Sidi Amar Clinic" },
    ],
    mapTitle: "Sidi Amar Campus Map",
    satView: "Satellite",
    streetView: "Street Map",
    assembly: "Assembly Point",
    pmrRooms: "Step-Free PMR",
    directoryTitle: "Campus Buildings & Assembly Points",
    directorySub: "Select any building to show its exact location and evacuation point.",
    floors: "floors",
  },
  ar: {
    title: "الطوارئ والإخلاء",
    sub: "الخريطة الحية للقطب الجامعي سيدي عمار، نقاط التجمع ومسارات الإخلاء لذوي الهمم.",
    triggerDrill: "تفعيل تمرين إخلاء",
    clearDrill: "إنهاء التنبيه",
    contacts: [
      { label: "الحماية المدنية", num: "14 / 1021" },
      { label: "الشرطة", num: "17 / 1548" },
      { label: "الدرك الوطني", num: "1055" },
      { label: "عيادة القطب", num: "سيدي عمار" },
    ],
    mapTitle: "خريطة القطب الجامعي سيدي عمار",
    satView: "صور الأقمار",
    streetView: "خريطة الشوارع",
    assembly: "نقطة التجمع",
    pmrRooms: "ولوج سهل PMR",
    directoryTitle: "المباني ونقاط التجمع",
    directorySub: "اختر أي مبنى لإظهار موقعه ونقطة التجمع على الخريطة.",
    floors: "طوابق",
  },
};

function makePillIcon(label: string, variant: "selected" | "normal" | "assembly") {
  const styles =
    variant === "selected"
      ? "background:#ffffff;color:#052933;border:2px solid #2dd4bf;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,0.45);"
      : variant === "assembly"
      ? "background:#10b981;color:#ffffff;border:2px solid #ffffff;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,0.45);"
      : "background:rgba(15,23,42,0.82);color:#e2e8f0;border:1px solid rgba(255,255,255,0.35);font-weight:600;";
  return L.divIcon({
    className: "",
    html: `<div style="display:inline-block;white-space:nowrap;padding:3px 8px;border-radius:999px;font-family:ui-monospace,monospace;font-size:11px;transform:translate(-50%,-50%);${styles}">${label}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export default function EmergencyPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];
  const isManager = user ? MANAGER_ROLES.includes(user.role) : false;

  const [selectedBloc, setSelectedBloc] = useState("AMPHI");
  const [mapLayer, setMapLayer] = useState<"satellite" | "street">("satellite");

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  const { data } = useQuery({
    queryKey: ["emergency-status"],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/emergency/status", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json() as Promise<any>;
    },
    refetchInterval: 15_000,
  });

  const buildings = data?.buildings ?? [];
  const activeBld = buildings.find((b: any) => b.code === selectedBloc) || buildings[0];

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: SIDI_AMAR_CENTER,
      zoom: 17,
      zoomControl: true,
    });

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }

    const url =
      mapLayer === "satellite"
        ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

    const attr = mapLayer === "satellite" ? "Imagery © Esri" : "© OpenStreetMap contributors";
    tileRef.current = L.tileLayer(url, { attribution: attr, maxZoom: 19 }).addTo(map);
  }, [mapLayer]);

  useEffect(() => {
    const map = mapRef.current;
    const grp = markersRef.current;
    if (!map || !grp) return;

    grp.clearLayers();

    for (let idx = 0; idx < buildings.length; idx++) {
      const b = buildings[idx];
      const geo = getBlocGeo(b.code, idx);
      const isSelected = b.code === selectedBloc;
      const shortCode = b.code.replace("BLOC-", "");

      L.marker(geo.pos, {
        icon: makePillIcon(isSelected ? b.code : shortCode, isSelected ? "selected" : "normal"),
        zIndexOffset: isSelected ? 500 : 10,
      })
        .on("click", () => setSelectedBloc(b.code))
        .addTo(grp);

      if (isSelected) {
        L.polyline([geo.pos, geo.assembly], {
          color: "#34d399",
          weight: 4,
          dashArray: "8 6",
        }).addTo(grp);

        L.marker(geo.assembly, {
          icon: makePillIcon(`★ ${b.assembly_point}`, "assembly"),
          zIndexOffset: 600,
        }).addTo(grp);
      }
    }
  }, [buildings, selectedBloc]);

  const focusBuilding = (code: string) => {
    setSelectedBloc(code);
    const idx = buildings.findIndex((b: any) => b.code === code);
    const geo = getBlocGeo(code, idx >= 0 ? idx : 0);
    if (mapRef.current) {
      mapRef.current.flyTo(
        [(geo.pos[0] + geo.assembly[0]) / 2, (geo.pos[1] + geo.assembly[1]) / 2],
        18,
        { duration: 0.6 }
      );
    }
  };

  const drillMut = useMutation({
    mutationFn: async (active: boolean) => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/emergency/alert", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          active,
          kind: "drill",
          message:
            lang === "ar"
              ? "تمرين إخلاء جاري — يرجى التوجه بهدوء إلى نقطة التجمع المخصصة لمبناكم."
              : "Evacuation drill active — proceed calmly via marked exits to your building's assembly point.",
        }),
      });
      return res.json();
    },
    onSuccess: (st) => {
      toast.success(st.active ? "Evacuation alert activated" : "Alert cleared");
      void qc.invalidateQueries({ queryKey: ["emergency-status"] });
    },
  });

  return (
    <div className="space-y-5 pb-12">
      {/* ================= ACTIVE DRILL BANNER ================= */}
      {data?.drill?.active && (
        <div className="animate-auth-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/60 bg-rose-500/25 px-5 py-4 text-white backdrop-blur-2xl">
          <div className="flex items-center gap-3">
            <AlertTriangle className="size-6 shrink-0 text-rose-200 animate-pulse" />
            <div>
              <p className="text-sm font-bold">{data.drill.message}</p>
              {activeBld && (
                <p className="text-xs text-rose-100 mt-0.5">
                  {t.assembly} ({activeBld.code}): <strong>{activeBld.assembly_point}</strong>
                </p>
              )}
            </div>
          </div>
          {isManager && (
            <button
              type="button"
              onClick={() => drillMut.mutate(false)}
              className="rounded-xl bg-white px-4 py-1.5 text-xs font-semibold text-[#0B141A]"
            >
              {t.clearDrill}
            </button>
          )}
        </div>
      )}

      {/* ================= HEADER ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
        </div>

        {isManager && !data?.drill?.active && (
          <button
            type="button"
            onClick={() => drillMut.mutate(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-300/40 bg-rose-500/25 px-4 py-2.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/35"
          >
            <ShieldAlert className="size-4" />
            <span>{t.triggerDrill}</span>
          </button>
        )}
      </div>

      {/* ================= ALGERIAN EMERGENCY CONTACTS ================= */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {t.contacts.map((c) => (
          <div
            key={c.label}
            className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/[0.11] p-3.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl"
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-200">
              <PhoneCall className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-white/65 truncate">{c.label}</p>
              <p className="font-mono text-sm font-bold text-white" dir="ltr">
                {c.num}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* ================= REAL SIDI AMAR GPS MAP + ASSEMBLY DIRECTORY ================= */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-white/20 bg-white/[0.11] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">{t.mapTitle}</h2>

            <div className="flex items-center rounded-xl border border-white/20 bg-white/[0.08] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setMapLayer("satellite")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                  mapLayer === "satellite" ? "bg-white text-[#0B141A] font-semibold" : "text-white/75"
                }`}
              >
                <Satellite className="size-3" /> {t.satView}
              </button>
              <button
                type="button"
                onClick={() => setMapLayer("street")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                  mapLayer === "street" ? "bg-white text-[#0B141A] font-semibold" : "text-white/75"
                }`}
              >
                <MapPin className="size-3" /> {t.streetView}
              </button>
            </div>
          </div>

          <div
            ref={mapContainerRef}
            className="relative z-0 h-[360px] w-full overflow-hidden rounded-xl border border-white/20"
          />

          {activeBld && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-black/25 px-4 py-2.5 text-xs">
              <div className="space-y-0.5">
                <p className="font-semibold text-white">
                  {buildingLabel(activeBld.code, lang)} ·{" "}
                  <span className="font-mono text-white/70">
                    {activeBld.floors} {t.floors}
                  </span>
                </p>
                <p className="text-emerald-200">
                  {t.assembly}: <strong>{activeBld.assembly_point}</strong>
                </p>
              </div>

              {activeBld.pmr_rooms?.length > 0 && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-sky-200">
                  <Accessibility className="size-3.5" />
                  {t.pmrRooms}: {activeBld.pmr_rooms.slice(0, 4).join(", ")}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-white/20 bg-white/[0.11] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-white">{t.directoryTitle}</h2>
            <p className="text-[11px] text-white/65">{t.directorySub}</p>
          </div>

          <div className="divide-y divide-white/10 max-h-[395px] overflow-y-auto pe-1 text-xs">
            {buildings.map((b: any) => (
              <button
                key={b.code}
                type="button"
                onClick={() => focusBuilding(b.code)}
                className={`flex w-full items-center justify-between gap-3 py-2.5 px-3 rounded-xl text-start transition-colors ${
                  selectedBloc === b.code ? "bg-white/[0.15]" : "hover:bg-white/[0.06]"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Building2 className="size-4 shrink-0 text-teal-200 mt-0.5" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-teal-200">{b.code}</span>
                      <span className="text-[11px] text-white/60">
                        {b.floors} {t.floors}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-200/85 truncate">{b.assembly_point}</p>
                  </div>
                </div>

                {b.pmr_rooms?.length > 0 && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] text-sky-200 shrink-0"
                    title={b.pmr_rooms.join(", ")}
                  >
                    <Accessibility className="size-3" /> PMR
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
