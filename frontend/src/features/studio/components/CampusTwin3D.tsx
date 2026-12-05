import { Compass, Maximize2, Minimize2, Moon, Orbit, RotateCcw, Sun, Sunset } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { buildingLabel, floorLabel, spaceTypeLabel } from "@/shared/lib/labels";
import type { RankedRoom } from "@/shared/types/api";

interface Props {
  rooms: RankedRoom[];
  matchingCodes: Set<string>;
  hasActiveFilters: boolean;
  selectedCode?: string | null;
  onSelectRoom: (room: RankedRoom) => void;
  onSelectBuilding?: (buildingCode: string) => void;
  lang: "fr" | "en" | "ar";
}

interface RoomVisual {
  room: RankedRoom;
  mesh: THREE.Mesh;
  building: string;
  targetCenter: THREE.Vector3;
}

interface BuildingAnchor {
  code: string;
  label: string;
  pos: THREE.Vector3;
  isLandmark?: boolean;
}

type ThemeMode = "day" | "sunset" | "night";

// Expanded Sidi Amar Campus Geography (188 x 148 wide architectural site)
const CAMPUS_LAYOUT: Record<string, { x: number; z: number; style?: "amphi" | "arch" | "central" | "std" }> = {
  // North-West: Faculty of Technology Courtyard
  "BLOC-D": { x: -38, z: -24, style: "std" },
  "BLOC-C": { x: -38, z: -8, style: "std" },
  "BLOC-G": { x: -23, z: -30, style: "std" },
  "BLOC-GP": { x: -8, z: -31, style: "std" },
  "BLOC-A": { x: -24, z: -16, style: "std" },
  "BLOC-B": { x: -11, z: -16, style: "std" },
  "BLOC-H": { x: -15, z: -5, style: "std" },
  "BLOC-ELN": { x: -2, z: -10, style: "std" },
  LAB: { x: 5, z: -23, style: "std" },

  // East: BLOC-J & Amphitheaters Esplanade
  "BLOC-J": { x: 14, z: -7, style: "std" },
  AMPHI: { x: 29, z: -6, style: "amphi" },

  // South-East: Central Services, MIA & Library Wing
  "BLOC-CENTRAL": { x: 18, z: 16, style: "central" },

  // South-West: Faculty of Sciences Plaza
  "BLOC-I": { x: -23, z: 12, style: "std" },
  "BLOC-MI": { x: -9, z: 13, style: "std" },
  "BLOC-K": { x: -24, z: 24, style: "std" },
  "BLOC-S": { x: -9, z: 27, style: "std" },
  "BLOC-SNV": { x: -23, z: 37, style: "std" },

  // Far West: Architecture & CEFOS
  "BLOC-ARCH": { x: -50, z: 11, style: "arch" },
  "BLOC-CEFOS": { x: -50, z: 25, style: "std" },
};

const LANDMARKS = [
  { code: "RECTORAT", en: "Rectorat", ar: "رئاسة الجامعة", x: 46, y: 12.8, z: -5 },
  { code: "BIBLIOTHÈQUE", en: "Library 19 Mai", ar: "المكتبة المركزية", x: 33, y: 7.8, z: 27 },
  { code: "STADE", en: "Sports Stadium", ar: "المركب الرياضي", x: 44, y: 6.0, z: -26 },
  { code: "RESTO", en: "Restaurant", ar: "المطعم الجامعي", x: -7, y: 5.2, z: 42 },
  { code: "MIA", en: "Maison de l'IA", ar: "دار الذكاء الاصطناعي", x: 18, y: 6.4, z: 28 },
  { code: "CITE", en: "Student Dorms", ar: "الإقامة الجامعية", x: -64, y: 8.4, z: -20 },
  { code: "MOSQUE", en: "Campus Mosque", ar: "مسجد الجامعة", x: 48, y: 8.6, z: 24 },
];

const CAMERA_PRESETS = [
  { id: "overview", en: "Overview", ar: "نظرة شاملة", target: [-4, 2, 2] as const, radius: 96, theta: 0.65, phi: 0.96 },
  { id: "tech", en: "Technology", ar: "التكنولوجيا", target: [-18, 2, -15] as const, radius: 38, theta: 0.55, phi: 0.98 },
  { id: "amphi", en: "Amphis & Rectorat", ar: "المدرجات", target: [29, 2, -6] as const, radius: 36, theta: 0.72, phi: 0.98 },
  { id: "sciences", en: "Sciences", ar: "العلوم", target: [-15, 2, 24] as const, radius: 38, theta: 0.45, phi: 0.98 },
  { id: "sports", en: "Sports Complex", ar: "المركب الرياضي", target: [35, 1.5, -24] as const, radius: 34, theta: -0.68, phi: 0.95 },
  { id: "library", en: "Library & Resto", ar: "المكتبة والمطعم", target: [18, 2, 29] as const, radius: 38, theta: 0.58, phi: 0.96 },
  { id: "dorms", en: "Residences & Arch", ar: "الإقامة والمعمارية", target: [-56, 2, -4] as const, radius: 42, theta: -0.58, phi: 0.94 },
];

export function CampusTwin3D({
  rooms,
  matchingCodes,
  hasActiveFilters,
  selectedCode,
  onSelectRoom,
  onSelectBuilding,
  lang,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const visualsRef = useRef<RoomVisual[]>([]);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const anchorsRef = useRef<BuildingAnchor[]>([]);
  const autoSpinRef = useRef(false);
  const selectedBeamRef = useRef<THREE.Mesh | null>(null);

  const cameraCtrlRef = useRef<{
    setPose: (target: THREE.Vector3, radius: number, theta?: number, phi?: number) => void;
  } | null>(null);

  const themeCtrlRef = useRef<{
    applyTheme: (mode: ThemeMode) => void;
  } | null>(null);

  const onSelectRef = useRef(onSelectRoom);
  onSelectRef.current = onSelectRoom;
  const onSelectBldRef = useRef(onSelectBuilding);
  onSelectBldRef.current = onSelectBuilding;

  const [hovered, setHovered] = useState<{ room: RankedRoom; x: number; y: number } | null>(null);
  const [focusBuilding, setFocusBuilding] = useState("");
  const [autoSpin, setAutoSpin] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>("sunset");

  const buildings = useMemo(() => {
    const map = new Map<string, RankedRoom[]>();
    for (const r of rooms) {
      const list = map.get(r.building_code) || [];
      list.push(r);
      map.set(r.building_code, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rooms]);

  const buildingStats = useMemo(() => {
    const map = new Map<string, { total: number; matching: number }>();
    for (const r of rooms) {
      const cur = map.get(r.building_code) || { total: 0, matching: 0 };
      cur.total += 1;
      if (!hasActiveFilters ? r.status !== "maintenance" : matchingCodes.has(r.code)) {
        cur.matching += 1;
      }
      map.set(r.building_code, cur);
    }
    return map;
  }, [rooms, matchingCodes, hasActiveFilters]);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    themeCtrlRef.current?.applyTheme(themeMode);
  }, [themeMode]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || buildings.length === 0) return;

    const width = host.clientWidth || 1000;
    const height = host.clientHeight || 600;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 520);

    const isMobileGpu = /iphone|ipad|ipod|android/i.test(navigator.userAgent) || window.innerWidth < 768;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isMobileGpu,
      alpha: true,
      powerPreference: isMobileGpu ? "default" : "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(width, height);
    renderer.setPixelRatio(isMobileGpu ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isMobileGpu;
    if (!isMobileGpu) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.addEventListener("webglcontextlost", (ev) => ev.preventDefault(), false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    host.innerHTML = "";
    host.appendChild(renderer.domElement);

    // Lighting
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f2d38, 0.95);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffedd5, 1.95);
    sun.position.set(55, 72, 44);
    sun.castShadow = !isMobileGpu;
    sun.shadow.mapSize.width = isMobileGpu ? 512 : 2048;
    sun.shadow.mapSize.height = isMobileGpu ? 512 : 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 260;
    sun.shadow.camera.left = -100;
    sun.shadow.camera.right = 100;
    sun.shadow.camera.top = 84;
    sun.shadow.camera.bottom = -84;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.78);
    rim.position.set(-55, 34, -48);
    scene.add(rim);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Architectural Materials (Teal-Slate frosted palette harmonizing with the glass UI)
    const siteMat = track(new THREE.MeshStandardMaterial({ color: 0x102536, roughness: 0.88, transparent: true, opacity: 0.88 }));
    const siteRimMat = track(new THREE.MeshStandardMaterial({ color: 0x2dd4bf, roughness: 0.4, metalness: 0.4, transparent: true, opacity: 0.35 }));
    const hillMat = track(new THREE.MeshStandardMaterial({ color: 0x123832, roughness: 0.92 }));
    const roadMat = track(new THREE.MeshStandardMaterial({ color: 0x1a2c3d, roughness: 0.86 }));
    const tramMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 }));
    const railMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 }));
    const curbMat = track(new THREE.MeshStandardMaterial({ color: 0x3b5268, roughness: 0.75 }));
    const plazaMat = track(new THREE.MeshStandardMaterial({ color: 0x2a4054, roughness: 0.75 }));
    const lawnMat = track(new THREE.MeshStandardMaterial({ color: 0x14533f, roughness: 0.88 }));
    const waterMat = track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.14, metalness: 0.45, transparent: true, opacity: 0.85 }));
    const plinthMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.15 }));
    const slabMat = track(new THREE.MeshStandardMaterial({ color: 0x4b5f75, roughness: 0.55, metalness: 0.2 }));
    const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.45, metalness: 0.15 }));
    const darkMetalMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.38 }));
    const solarMat = track(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.22, metalness: 0.65 }));
    const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
    const lampBulbMat = track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.9 }));
    const lobbyGlowMat = track(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.38, transparent: true, opacity: 0.68 }));
    const glassFacadeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.16,
        roughness: 0.2,
        depthWrite: false,
      })
    );

    const addBox = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      shadow = true
    ) => {
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      m.receiveShadow = true;
      scene.add(m);
      return m;
    };

    // ==================== 1. WIDER FLOATING ARCHITECTURAL SITE PLINTH (188 x 148) ====================
    addBox(-4, -0.5, 4, 188, 1.0, 148, siteMat, false);
    addBox(-4, -0.95, 4, 189.2, 0.22, 149.2, siteRimMat, false);

    const grid = new THREE.GridHelper(184, 92, 0x2dd4bf, 0x1e3a4c);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.22;
    grid.position.set(-4, 0.01, 4);
    scene.add(grid);

    // Sidi Amar Surrounding Hills
    for (const [hx, hz, hr, hh] of [
      [-82, -56, 22, 5.4],
      [-64, -64, 18, 3.8],
      [74, -56, 24, 5.6],
      [-80, 56, 20, 4.4],
      [72, 54, 22, 4.6],
      [0, -64, 26, 4.2],
    ]) {
      const hill = new THREE.Mesh(track(new THREE.ConeGeometry(hr, hh, 10)), hillMat);
      hill.position.set(hx, hh / 2 - 0.1, hz);
      hill.receiveShadow = true;
      scene.add(hill);
    }

    // Perimeter Wall & Main South Gate + Sidi Amar Outer Highway & Tramway Track
    addBox(-4, 0.35, -46, 152, 0.7, 0.45, curbMat);
    addBox(-78, 0.35, 3, 0.45, 0.7, 98, curbMat);
    addBox(68, 0.35, 3, 0.45, 0.7, 98, curbMat);
    addBox(-38, 0.35, 51, 78, 0.7, 0.45, curbMat);
    addBox(38, 0.35, 51, 60, 0.7, 0.45, curbMat);

    // Outer Sidi Amar Highway + Tramway Corridor (Z = 56..63)
    addBox(-4, 0.03, 57, 178, 0.08, 6.2, roadMat, false);
    addBox(-4, 0.04, 62.5, 178, 0.08, 3.2, tramMat, false);
    addBox(-4, 0.1, 61.7, 178, 0.06, 0.12, railMat, false);
    addBox(-4, 0.1, 63.3, 178, 0.06, 0.12, railMat, false);
    // Tramway Station Platform outside Main Gate
    addBox(12, 0.25, 62.5, 12, 0.4, 2.2, concreteMat);
    addBox(12, 1.9, 62.5, 11.4, 0.14, 2.4, solarMat);

    // Main Entrance Gate Plaza, Roundabout & Guardhouse
    const entryRbt = new THREE.Mesh(track(new THREE.CylinderGeometry(4.2, 4.4, 0.14, 28)), plazaMat);
    entryRbt.position.set(3, 0.08, 57);
    scene.add(entryRbt);
    addBox(-1.4, 2.1, 51, 0.8, 4.2, 1.0, concreteMat);
    addBox(7.4, 2.1, 51, 0.8, 4.2, 1.0, concreteMat);
    addBox(3.0, 4.3, 51, 11.2, 0.6, 1.6, darkMetalMat);
    addBox(3.0, 4.8, 51, 8.2, 0.38, 0.9, solarMat);
    addBox(-3.8, 1.2, 49.2, 2.6, 2.4, 2.2, concreteMat);
    addBox(-3.8, 2.5, 49.2, 3.0, 0.22, 2.6, darkMetalMat);
    addBox(8.2, 1.2, 46, 0.16, 2.4, 4.0, darkMetalMat);
    addBox(7.2, 2.45, 46, 2.3, 0.12, 4.2, glassFacadeMat);

    // Campus Internal Road Network
    addBox(-4, 0.02, 2, 140, 0.08, 4.2, roadMat, false);
    addBox(3, 0.02, 5, 4.2, 0.08, 102, roadMat, false);
    addBox(-4, 0.02, -37, 134, 0.08, 3.6, roadMat, false);
    addBox(-40, 0.02, 4, 3.4, 0.08, 86, roadMat, false);
    addBox(-56, 0.02, 4, 3.2, 0.08, 86, roadMat, false);
    addBox(54, 0.02, 3, 3.4, 0.08, 84, roadMat, false);

    // Instanced Road Dashes & Crosswalks
    const dashGeo = track(new THREE.BoxGeometry(1.15, 0.02, 0.14));
    const dashMat = track(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
    const dashMatrices: { x: number; z: number; rot: number; sx: number; sz: number }[] = [];
    for (let x = -72; x <= 64; x += 3.2) {
      if (Math.abs(x - 3) > 7.2) dashMatrices.push({ x, z: 2, rot: 0, sx: 1, sz: 1 });
      dashMatrices.push({ x, z: 57, rot: 0, sx: 1.2, sz: 1 });
    }
    for (let z = -35; z <= 52; z += 3.2) {
      if (Math.abs(z - 2) > 7.2) dashMatrices.push({ x: 3, z, rot: Math.PI / 2, sx: 1, sz: 1 });
    }
    for (const [cx, cz, horiz] of [
      [-6, 2, false], [12, 2, false], [3, -7, true], [3, 11, true], [3, 40, true], [-40, 2, false], [54, 2, false],
    ] as const) {
      for (let off = -1.5; off <= 1.5; off += 0.56) {
        dashMatrices.push({
          x: horiz ? cx + off : cx,
          z: horiz ? cz : cz + off,
          rot: horiz ? Math.PI / 2 : 0,
          sx: 1.5,
          sz: 1.9,
        });
      }
    }
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashMatrices.length);
    const dummy = new THREE.Object3D();
    dashMatrices.forEach((d, i) => {
      dummy.position.set(d.x, 0.07, d.z);
      dummy.rotation.set(0, d.rot, 0);
      dummy.scale.set(d.sx, 1, d.sz);
      dummy.updateMatrix();
      dashes.setMatrixAt(i, dummy.matrix);
    });
    scene.add(dashes);

    // Walkway Canopies & Stepped Stone Plazas
    for (const [wx, wz, ww, wd] of [
      [-17, -10, 12, 1.4],
      [21, -5, 11, 1.4],
      [22, 21, 10, 1.4],
    ]) {
      addBox(wx, 1.65, wz, ww, 0.1, wd, solarMat);
      addBox(wx - ww / 2 + 0.6, 0.82, wz, 0.12, 1.65, 0.12, concreteMat);
      addBox(wx + ww / 2 - 0.6, 0.82, wz, 0.12, 1.65, 0.12, concreteMat);
    }

    addBox(-18, 0.03, -15, 24, 0.1, 17, plazaMat, false);
    addBox(-18, 0.06, -15, 12, 0.1, 7.5, lawnMat, false);
    addBox(22, 0.03, -5, 20, 0.1, 17, plazaMat, false);
    addBox(-15, 0.03, 22, 20, 0.1, 20, plazaMat, false);
    addBox(-15, 0.06, 22, 9, 0.1, 7.5, lawnMat, false);
    addBox(26, 0.03, 23, 24, 0.1, 20, plazaMat, false);

    // Outdoor Courtyard Benches
    const benchCoords: [number, number, number][] = [
      [-21, -12, 0], [-16, -12, 0], [-21, -18, 0], [-16, -18, 0],
      [-17, 18, 0], [-12, 18, 0], [-17, 26, 0], [-12, 26, 0],
      [24, 21, Math.PI / 2], [24, 32, Math.PI / 2], [38, 21, Math.PI / 2], [38, 32, Math.PI / 2],
      [-3, 7, 0], [9, 7, 0], [-3, -3, 0], [9, -3, 0], [-64, -14, 0], [-64, -26, 0],
    ];
    const benches = new THREE.InstancedMesh(track(new THREE.BoxGeometry(1.15, 0.24, 0.38)), woodMat, benchCoords.length);
    benches.castShadow = true;
    benchCoords.forEach(([bx, bz, rot], i) => {
      dummy.position.set(bx, 0.22, bz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      benches.setMatrixAt(i, dummy.matrix);
    });
    scene.add(benches);

    // Central Roundabout & UBMA 1975 Monument
    const roundabout = new THREE.Mesh(track(new THREE.CylinderGeometry(6.4, 6.6, 0.14, 36)), plazaMat);
    roundabout.position.set(3, 0.07, 2);
    roundabout.receiveShadow = true;
    scene.add(roundabout);

    const poolRing = new THREE.Mesh(track(new THREE.CylinderGeometry(3.7, 3.9, 0.28, 36)), concreteMat);
    poolRing.position.set(3, 0.18, 2);
    scene.add(poolRing);

    const poolWater = new THREE.Mesh(track(new THREE.CylinderGeometry(3.4, 3.4, 0.3, 36)), waterMat);
    poolWater.position.set(3, 0.2, 2);
    scene.add(poolWater);

    const obelisk = new THREE.Mesh(track(new THREE.ConeGeometry(0.75, 5.6, 4)), concreteMat);
    obelisk.position.set(3, 3.0, 2);
    obelisk.rotation.y = Math.PI / 4;
    obelisk.castShadow = true;
    scene.add(obelisk);

    // ==================== 2. PARKING LOTS, SOLAR CARPORTS & CARS ====================
    const parkingZones: [number, number, number, number][] = [
      [-28, -33, 14, 6.8],
      [45, 10, 12, 6.8],
      [15, 39, 16, 6.8],
      [-50, -33, 12, 6.8],
    ];
    const carColors = [0xf8fafc, 0x94a3b8, 0x0ea5e9, 0x1e293b, 0x14b8a6, 0xe11d48];
    const carBodyGeo = track(new THREE.BoxGeometry(1.15, 0.36, 0.62));
    const carCabinGeo = track(new THREE.BoxGeometry(0.64, 0.26, 0.54));
    const carPositions: { x: number; z: number; c: number }[] = [];

    for (const [px, pz, pw, pd] of parkingZones) {
      addBox(px, 0.03, pz, pw, 0.08, pd, roadMat, false);
      addBox(px, 1.38, pz - 1.3, pw - 0.8, 0.08, 2.4, solarMat);
      addBox(px - pw / 2 + 1.2, 0.7, pz - 1.3, 0.14, 1.38, 0.14, darkMetalMat);
      addBox(px + pw / 2 - 1.2, 0.7, pz - 1.3, 0.14, 1.38, 0.14, darkMetalMat);

      for (let cx = px - pw / 2 + 1.1; cx <= px + pw / 2 - 1.1; cx += 1.55) {
        if (((Math.round(cx * 10) + Math.round(pz)) % 4) !== 0) {
          carPositions.push({ x: cx, z: pz - 1.3, c: carColors[Math.abs(Math.round(cx + pz)) % carColors.length] });
        }
        if (((Math.round(cx * 7) + Math.round(pz)) % 2) === 0) {
          carPositions.push({ x: cx, z: pz + 1.6, c: carColors[Math.abs(Math.round(cx * 3)) % carColors.length] });
        }
      }
    }

    const carBodies = new THREE.InstancedMesh(carBodyGeo, track(new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.4 })), carPositions.length);
    const carCabins = new THREE.InstancedMesh(carCabinGeo, darkMetalMat, carPositions.length);
    carBodies.castShadow = true;
    const tmpColor = new THREE.Color();
    carPositions.forEach((cp, idx) => {
      dummy.position.set(cp.x, 0.25, cp.z);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      carBodies.setMatrixAt(idx, dummy.matrix);
      carBodies.setColorAt(idx, tmpColor.setHex(cp.c));
      dummy.position.set(cp.x, 0.52, cp.z);
      dummy.updateMatrix();
      carCabins.setMatrixAt(idx, dummy.matrix);
    });
    scene.add(carBodies);
    scene.add(carCabins);

    // ==================== 3. EXPANDED LANDMARKS (RECTORAT, DORMS, MOSQUE, GREENHOUSE, SPORTS) ====================
    // A. Rectorat Tower + Radar Spire + Algerian Flags (X=46, Z=-5)
    addBox(46, 0.26, -5, 10.6, 0.52, 8.6, plinthMat);
    addBox(46, 1.1, -0.5, 4.4, 1.8, 1.2, lobbyGlowMat, false);
    for (let rf = 0; rf < 6; rf++) {
      addBox(46, 0.62 + rf * 1.55, -5, 9.0, 0.22, 7.0, concreteMat);
      addBox(46, 1.38 + rf * 1.55, -5, 8.6, 1.3, 6.6, glassFacadeMat, false);
    }
    addBox(46, 9.95, -5, 9.2, 0.35, 7.2, darkMetalMat);
    addBox(46, 10.5, -5, 3.8, 0.9, 3.0, concreteMat);
    const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.14, 3.5, 8)), concreteMat);
    spire.position.set(46, 12.2, -5);
    scene.add(spire);
    const radarDish = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.22, 0.26)), lampBulbMat);
    radarDish.position.set(46, 13.7, -5);
    scene.add(radarDish);

    const flagPoleGeo = track(new THREE.CylinderGeometry(0.04, 0.05, 4.4, 6));
    const dzGreen = track(new THREE.MeshStandardMaterial({ color: 0x16a34a }));
    const dzWhite = track(new THREE.MeshStandardMaterial({ color: 0xffffff }));
    for (const fx of [42.5, 49.5]) {
      const fp = new THREE.Mesh(flagPoleGeo, concreteMat);
      fp.position.set(fx, 2.2, 0.8);
      scene.add(fp);
      addBox(fx + 0.32, 3.95, 0.8, 0.55, 0.68, 0.04, dzGreen);
      addBox(fx + 0.87, 3.95, 0.8, 0.55, 0.68, 0.04, dzWhite);
    }

    // B. Cité Universitaire Student Dormitories (4 Residential Blocks at X=-64, Z=-20)
    addBox(-64, 0.05, -20, 18, 0.1, 26, plazaMat, false);
    addBox(-64, 0.08, -20, 8, 0.1, 10, lawnMat, false);
    for (const [dx, dz] of [[-70, -28], [-58, -28], [-70, -12], [-58, -12]]) {
      addBox(dx, 0.22, dz, 8.6, 0.44, 5.4, plinthMat);
      for (let df = 0; df < 4; df++) {
        addBox(dx, 0.55 + df * 1.45, dz, 8.0, 0.18, 4.8, concreteMat);
        addBox(dx, 1.25 + df * 1.45, dz, 7.6, 1.2, 4.4, lobbyGlowMat, false);
      }
      addBox(dx, 6.4, dz, 8.2, 0.25, 5.0, darkMetalMat);
    }

    // C. Campus Mosque / Prayer Hall with Dome & Minaret (X=48, Z=24)
    addBox(48, 0.25, 24, 11, 0.5, 11, plinthMat);
    addBox(48, 2.2, 24, 9.0, 3.4, 9.0, concreteMat);
    const mosqueDome = new THREE.Mesh(track(new THREE.SphereGeometry(2.8, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2)), concreteMat);
    mosqueDome.position.set(48, 3.9, 24);
    mosqueDome.castShadow = true;
    scene.add(mosqueDome);
    addBox(52.5, 4.8, 19.5, 1.1, 9.6, 1.1, concreteMat); // Minaret shaft
    const minaretTop = new THREE.Mesh(track(new THREE.ConeGeometry(0.75, 1.8, 8)), solarMat);
    minaretTop.position.set(52.5, 10.5, 19.5);
    scene.add(minaretTop);

    // D. Biology / SNV Botanical Glass Greenhouse (X=-35, Z=37)
    addBox(-35, 0.2, 37, 9.6, 0.4, 6.0, plinthMat);
    const ghVault = new THREE.Mesh(track(new THREE.CylinderGeometry(2.7, 2.7, 8.8, 16, 1, false, 0, Math.PI)), glassFacadeMat);
    ghVault.rotation.z = Math.PI / 2;
    ghVault.position.set(-35, 0.4, 37);
    scene.add(ghVault);
    addBox(-35, 0.55, 37, 8.2, 0.4, 4.4, lawnMat, false);

    // E. Central Library (19 Mai) Rotunda + Reflecting Pool (X=33, Z=27)
    addBox(33, 0.25, 27, 14, 0.5, 11, plinthMat);
    const libRotunda = new THREE.Mesh(track(new THREE.CylinderGeometry(4.5, 4.7, 5.4, 32)), concreteMat);
    libRotunda.position.set(33, 2.95, 27);
    libRotunda.castShadow = true;
    libRotunda.receiveShadow = true;
    scene.add(libRotunda);
    const libGlass = new THREE.Mesh(track(new THREE.CylinderGeometry(4.62, 4.62, 2.4, 32)), lobbyGlowMat);
    libGlass.position.set(33, 3.1, 27);
    scene.add(libGlass);
    const libDome = new THREE.Mesh(track(new THREE.CylinderGeometry(3.6, 4.9, 1.2, 32)), darkMetalMat);
    libDome.position.set(33, 6.2, 27);
    libDome.castShadow = true;
    scene.add(libDome);
    addBox(33, 0.38, 34.5, 10, 0.25, 3.8, waterMat, false);

    // F. Maison de l'IA (MIA) Hub (X=18, Z=28)
    addBox(18, 0.25, 28, 9.6, 0.5, 7.6, plinthMat);
    addBox(18, 2.2, 28, 8.6, 3.6, 6.6, glassFacadeMat, false);
    addBox(18, 4.15, 28, 9.2, 0.3, 7.2, solarMat);
    const miaRing = new THREE.Mesh(track(new THREE.TorusGeometry(1.7, 0.14, 12, 28)), lobbyGlowMat);
    miaRing.rotation.x = Math.PI / 2;
    miaRing.position.set(18, 4.6, 28);
    scene.add(miaRing);

    // G. University Restaurant Pavilion (X=-7, Z=42)
    addBox(-7, 0.2, 42, 14, 0.4, 9.2, plinthMat);
    addBox(-7, 1.85, 42, 12.6, 2.9, 7.8, concreteMat);
    addBox(-7, 3.45, 42, 13.2, 0.35, 8.4, darkMetalMat);
    for (const rx of [-10.5, -7, -3.5]) {
      const vault = new THREE.Mesh(track(new THREE.CylinderGeometry(1.7, 1.7, 7.6, 16, 1, false, 0, Math.PI)), solarMat);
      vault.rotation.z = Math.PI / 2;
      vault.rotation.y = Math.PI / 2;
      vault.position.set(rx, 3.6, 42);
      vault.castShadow = true;
      scene.add(vault);
    }

    // H. Expanded Sports Complex: Arena + Full Stadium + Courts (X=24..52, Z=-28..-14)
    addBox(24, 0.2, -26, 12, 0.4, 8.8, plinthMat);
    addBox(24, 1.9, -26, 11.0, 3.0, 7.8, concreteMat);
    const arenaRoof = new THREE.Mesh(track(new THREE.CylinderGeometry(4.0, 4.0, 11.2, 20, 1, false, 0, Math.PI)), darkMetalMat);
    arenaRoof.rotation.z = Math.PI / 2;
    arenaRoof.position.set(24, 3.4, -26);
    arenaRoof.castShadow = true;
    scene.add(arenaRoof);

    const trackOuter = addBox(44, 0.08, -26, 19.0, 0.14, 12.2, track(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 })), false);
    trackOuter.receiveShadow = true;
    addBox(44, 0.1, -26, 14.6, 0.16, 8.8, track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.86 })), false);

    const pitchBorder = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(new THREE.BoxGeometry(13.4, 0.02, 7.8))),
      track(new THREE.LineBasicMaterial({ color: 0xffffff }))
    );
    pitchBorder.position.set(44, 0.2, -26);
    scene.add(pitchBorder);

    const midRing = new THREE.Mesh(
      track(new THREE.RingGeometry(1.15, 1.3, 28)),
      track(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }))
    );
    midRing.rotation.x = -Math.PI / 2;
    midRing.position.set(44, 0.2, -26);
    scene.add(midRing);

    for (const gx of [37.4, 50.6]) {
      addBox(gx, 0.55, -26 - 0.8, 0.08, 0.7, 0.08, concreteMat);
      addBox(gx, 0.55, -26 + 0.8, 0.08, 0.7, 0.08, concreteMat);
      addBox(gx, 0.9, -26, 0.08, 0.08, 1.68, concreteMat);
    }
    addBox(53.8, 1.9, -26, 0.45, 3.4, 0.45, darkMetalMat);
    addBox(53.8, 3.5, -26, 0.35, 1.4, 3.6, lobbyGlowMat, false);

    for (let step = 0; step < 3; step++) {
      addBox(44, 0.35 + step * 0.45, -32.8 - step * 0.6, 16.0, 0.45, 0.65, concreteMat);
      addBox(44, 0.35 + step * 0.45, -19.2 + step * 0.6, 16.0, 0.45, 0.65, concreteMat);
    }

    const mastGeo = track(new THREE.CylinderGeometry(0.11, 0.15, 5.8, 8));
    for (const [mx, mz] of [[35, -31.8], [53, -31.8], [35, -20.2], [53, -20.2]]) {
      const m = new THREE.Mesh(mastGeo, darkMetalMat);
      m.position.set(mx, 2.9, mz);
      m.castShadow = true;
      scene.add(m);
      addBox(mx, 5.85, mz, 0.9, 0.38, 0.38, lampBulbMat, false);
    }

    addBox(20.5, 0.06, -15, 5.4, 0.1, 3.8, track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.75 })), false);
    addBox(27.0, 0.06, -15, 5.4, 0.1, 3.8, track(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 })), false);
    for (const bx of [18.0, 23.0, 24.5, 29.5]) {
      addBox(bx, 0.65, -15, 0.08, 1.2, 0.08, concreteMat);
      addBox(bx, 1.2, -15, 0.06, 0.45, 0.65, concreteMat);
    }
    addBox(34.0, 0.06, -15, 5.8, 0.1, 3.4, track(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.75 })), false);
    addBox(34.0, 0.35, -15, 0.08, 0.45, 3.4, concreteMat);

    // I. Water Tower
    const wtLeg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.95, 6.6, 12)), concreteMat);
    wtLeg.position.set(58, 3.3, -34);
    wtLeg.castShadow = true;
    scene.add(wtLeg);
    const wtTank = new THREE.Mesh(track(new THREE.CylinderGeometry(2.1, 1.6, 2.8, 18)), concreteMat);
    wtTank.position.set(58, 7.6, -34);
    wtTank.castShadow = true;
    scene.add(wtTank);

    // ==================== 4. TREES, PALMS & STREETLIGHTS ====================
    const pineCoords: [number, number][] = [];
    for (let x = -72; x <= 62; x += 7.5) {
      if (Math.abs(x - 3) > 5.5) {
        pineCoords.push([x, -0.6]);
        pineCoords.push([x, 4.6]);
      }
    }
    pineCoords.push(
      [-23, -16], [-14, -16], [-18, -12], [-18, -19],
      [-31, -13], [-32, -2], [-2, -17], [11, -15],
      [-18, 20], [-12, 24], [-15, 18], [-30, 18],
      [-43, 18], [-43, 31], [14, 28], [41, 22], [58, 22],
      [-22, 45], [14, 46], [-64, -16], [-64, -24], [-54, -20], [-74, -20]
    );
    const trunkGeo = track(new THREE.CylinderGeometry(0.11, 0.15, 0.85, 6));
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
    const crownGeo = track(new THREE.ConeGeometry(0.68, 1.9, 7));
    const crownMat = track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 }));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCoords.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, pineCoords.length);
    trunks.castShadow = true;
    crowns.castShadow = true;
    pineCoords.forEach(([tx, tz], i) => {
      dummy.position.set(tx, 0.42, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(tx, 1.65, tz);
      dummy.scale.setScalar(0.85 + (i % 4) * 0.14);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
    });
    scene.add(trunks);
    scene.add(crowns);

    const palmCoords: [number, number][] = [
      [0.4, 12], [5.6, 12], [0.4, 22], [5.6, 22], [0.4, 32], [5.6, 32], [0.4, 42], [5.6, 42],
      [25, 21], [25, 32], [40, 21], [40, 32], [39, -9], [39, 0], [-4, 54], [10, 54], [-20, 54], [24, 54],
    ];
    const pTrunkGeo = track(new THREE.CylinderGeometry(0.1, 0.17, 2.9, 7));
    const pTopGeo = track(new THREE.DodecahedronGeometry(0.86, 0));
    const pTopMat = track(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75 }));
    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, trunkMat, palmCoords.length);
    const pTops = new THREE.InstancedMesh(pTopGeo, pTopMat, palmCoords.length);
    pTrunks.castShadow = true;
    pTops.castShadow = true;
    palmCoords.forEach(([px, pz], i) => {
      dummy.position.set(px, 1.45, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(px, 3.05, pz);
      dummy.scale.set(1.25, 0.55, 1.25);
      dummy.updateMatrix();
      pTops.setMatrixAt(i, dummy.matrix);
    });
    scene.add(pTrunks);
    scene.add(pTops);

    const poleGeo = track(new THREE.CylinderGeometry(0.05, 0.07, 2.5, 6));
    const bulbGeo = track(new THREE.SphereGeometry(0.16, 8, 8));
    const lampCoords: [number, number][] = [];
    for (let x = -66; x <= 60; x += 11) {
      lampCoords.push([x, 4.3]);
      lampCoords.push([x, 53.8]);
    }
    for (let z = -34; z <= 46; z += 10) lampCoords.push([5.3, z]);
    const poles = new THREE.InstancedMesh(poleGeo, darkMetalMat, lampCoords.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lampCoords.length);
    lampCoords.forEach(([lx, lz], i) => {
      dummy.position.set(lx, 1.25, lz);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      dummy.position.set(lx, 2.55, lz);
      dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);
    });
    scene.add(poles);
    scene.add(bulbs);

    // ==================== 5. ANIMATED TRAM, SHUTTLES, CARS & STUDENTS ====================
    const tramMesh = addBox(0, 0.72, 62.5, 9.2, 1.15, 1.45, track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.25, metalness: 0.3 })));
    const shuttleGeo = track(new THREE.BoxGeometry(1.4, 0.95, 3.2));
    const shuttleMat = track(new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.3 }));
    const shuttles = new THREE.InstancedMesh(shuttleGeo, shuttleMat, 3);
    shuttles.castShadow = true;
    scene.add(shuttles);

    const movingCarsGeo = track(new THREE.BoxGeometry(1.1, 0.38, 0.6));
    const movingCars = new THREE.InstancedMesh(movingCarsGeo, concreteMat, 8);
    movingCars.castShadow = true;
    scene.add(movingCars);

    const walkerGeo = track(new THREE.CapsuleGeometry(0.14, 0.36, 4, 6));
    const walkerMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }));
    const walkers = new THREE.InstancedMesh(walkerGeo, walkerMat, 40);
    walkers.castShadow = true;
    scene.add(walkers);

    // ==================== 6. INTERACTIVE BUILDINGS & ROOM BAYS ====================
    const visuals: RoomVisual[] = [];
    const anchors: BuildingAnchor[] = [];

    buildings.forEach(([bCode, bRooms], bIdx) => {
      const preset = CAMPUS_LAYOUT[bCode] || { x: -36 + (bIdx % 4) * 14, z: 38, style: "std" as const };
      const bx = preset.x;
      const bz = preset.z;
      const style = preset.style || "std";

      const byFloor = new Map<number, RankedRoom[]>();
      let maxFloor = 0;
      for (const rm of bRooms) {
        maxFloor = Math.max(maxFloor, rm.floor);
        const fl = byFloor.get(rm.floor) || [];
        fl.push(rm);
        byFloor.set(rm.floor, fl);
      }

      const maxPerFloor = Math.max(4, ...Array.from(byFloor.values()).map((x) => x.length));
      const cols = Math.max(3, Math.ceil(maxPerFloor / 2));
      const bayW = 0.98;
      const bayD = 1.18;
      const corridorGap = 0.65;

      const bWidth = Math.min(11.6, Math.max(5.2, cols * bayW + 1.2));
      const bDepth = 2 * bayD + corridorGap + 1.2;
      const floorH = 1.65;
      const totalH = (maxFloor + 1) * floorH;

      addBox(bx, 0.16, bz, bWidth + 0.7, 0.32, bDepth + 0.7, plinthMat);
      addBox(bx, 1.25, bz + bDepth / 2 + 0.45, 2.4, 0.14, 0.95, concreteMat);
      addBox(bx, 0.8, bz + bDepth / 2 + 0.25, 1.8, 1.0, 0.3, lobbyGlowMat, false);
      addBox(bx, 0.1, bz + bDepth / 2 + 0.58, 2.5, 0.18, 0.65, concreteMat);

      for (let f = 0; f <= maxFloor + 1; f++) {
        const isRoof = f === maxFloor + 1;
        addBox(
          bx,
          0.32 + f * floorH,
          bz,
          bWidth + (isRoof ? 0.34 : 0.14),
          isRoof ? 0.24 : 0.15,
          bDepth + (isRoof ? 0.34 : 0.14),
          isRoof ? darkMetalMat : slabMat
        );
      }

      const glassShell = new THREE.Mesh(
        track(new THREE.BoxGeometry(bWidth - 0.04, totalH - 0.1, bDepth - 0.04)),
        glassFacadeMat
      );
      glassShell.position.set(bx, 0.32 + totalH / 2, bz);
      scene.add(glassShell);

      const finGeo = track(new THREE.BoxGeometry(0.18, totalH + 0.2, 0.18));
      for (let fx = -bWidth / 2; fx <= bWidth / 2 + 0.01; fx += bWidth / 3) {
        for (const fz of [-bDepth / 2, bDepth / 2]) {
          const fin = new THREE.Mesh(finGeo, concreteMat);
          fin.position.set(bx + fx, 0.32 + totalH / 2, bz + fz);
          fin.castShadow = true;
          scene.add(fin);
        }
      }

      const roofY = 0.44 + (maxFloor + 1) * floorH;
      if (style === "amphi") {
        const dome = new THREE.Mesh(track(new THREE.CylinderGeometry(2.2, bWidth * 0.44, 1.1, 8)), darkMetalMat);
        dome.position.set(bx, roofY + 0.55, bz);
        dome.castShadow = true;
        scene.add(dome);
      } else if (style === "arch") {
        const skGeo = track(new THREE.ConeGeometry(0.95, 0.95, 3));
        for (let sx = -bWidth * 0.32; sx <= bWidth * 0.32; sx += 2.2) {
          const sk = new THREE.Mesh(skGeo, concreteMat);
          sk.position.set(bx + sx, roofY + 0.48, bz);
          sk.rotation.y = Math.PI / 2;
          sk.castShadow = true;
          scene.add(sk);
        }
      } else {
        addBox(bx - bWidth * 0.28, roofY + 0.3, bz, 1.6, 0.6, 1.4, concreteMat);
        addBox(bx + bWidth * 0.16, roofY + 0.18, bz - 0.6, bWidth * 0.36, 0.1, 1.2, solarMat);
        addBox(bx + bWidth * 0.16, roofY + 0.18, bz + 0.6, bWidth * 0.36, 0.1, 1.2, solarMat);
      }

      anchors.push({
        code: bCode,
        label: bCode.replace("BLOC-", ""),
        pos: new THREE.Vector3(bx, roofY + 1.55, bz),
      });

      byFloor.forEach((flRooms, fl) => {
        const flCols = Math.max(1, Math.ceil(flRooms.length / 2));
        const stepX = Math.min(bayW, (bWidth - 0.9) / flCols);

        flRooms.forEach((rm, rIdx) => {
          const row = rIdx % 2;
          const col = Math.floor(rIdx / 2);
          const ox = (col - (flCols - 1) / 2) * stepX;
          const oz = row === 0 ? -(corridorGap / 2 + bayD / 2) : corridorGap / 2 + bayD / 2;

          const rW = stepX * 0.85;
          const rH = rm.space_type === "amphi" ? 1.2 : 0.98;
          const rD = bayD * 0.86;

          const geo = track(new THREE.BoxGeometry(rW, rH, rD));
          const mat = track(
            new THREE.MeshStandardMaterial({
              color: 0x10b981,
              emissive: 0x059669,
              emissiveIntensity: 0.42,
              transparent: true,
              opacity: 0.93,
              roughness: 0.25,
              metalness: 0.15,
            })
          );
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(bx + ox, 0.4 + fl * floorH + rH / 2, bz + oz);
          mesh.castShadow = true;
          mesh.userData = { room: rm };
          scene.add(mesh);

          visuals.push({
            room: rm,
            mesh,
            building: bCode,
            targetCenter: mesh.position.clone(),
          });
        });
      });
    });

    for (const lm of LANDMARKS) {
      anchors.push({
        code: lm.code,
        label: lang === "ar" ? lm.ar : lm.en,
        pos: new THREE.Vector3(lm.x, lm.y, lm.z),
        isLandmark: true,
      });
    }

    const selectOutline = new THREE.LineSegments(
      track(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06))),
      track(new THREE.LineBasicMaterial({ color: 0xffffff }))
    );
    selectOutline.visible = false;
    scene.add(selectOutline);

    const selectBeam = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.18, 0.48, 9, 16, 1, true)),
      track(new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.28, side: THREE.DoubleSide }))
    );
    selectBeam.visible = false;
    scene.add(selectBeam);
    selectedBeamRef.current = selectBeam;

    visualsRef.current = visuals;
    anchorsRef.current = anchors;

    themeCtrlRef.current = {
      applyTheme: (mode: ThemeMode) => {
        if (mode === "day") {
          hemi.color.setHex(0xf0f9ff);
          hemi.groundColor.setHex(0x1e3a4c);
          hemi.intensity = 1.2;
          sun.color.setHex(0xffffff);
          sun.intensity = 2.15;
          sun.position.set(45, 80, 38);
          lampBulbMat.emissiveIntensity = 0.25;
          lobbyGlowMat.emissiveIntensity = 0.2;
          siteMat.color.setHex(0x183447);
          siteMat.opacity = 0.85;
        } else if (mode === "sunset") {
          hemi.color.setHex(0xfde68a);
          hemi.groundColor.setHex(0x0f2730);
          hemi.intensity = 0.92;
          sun.color.setHex(0xfdba74);
          sun.intensity = 1.95;
          sun.position.set(58, 48, 42);
          lampBulbMat.emissiveIntensity = 0.95;
          lobbyGlowMat.emissiveIntensity = 0.45;
          siteMat.color.setHex(0x102536);
          siteMat.opacity = 0.86;
        } else {
          hemi.color.setHex(0x38bdf8);
          hemi.groundColor.setHex(0x06101c);
          hemi.intensity = 0.52;
          sun.color.setHex(0x93c5fd);
          sun.intensity = 0.8;
          sun.position.set(-40, 62, -32);
          lampBulbMat.emissiveIntensity = 2.5;
          lobbyGlowMat.emissiveIntensity = 1.3;
          siteMat.color.setHex(0x09131f);
          siteMat.opacity = 0.88;
        }
      },
    };
    themeCtrlRef.current.applyTheme(themeMode);

    const initPreset = CAMERA_PRESETS[0];
    const state = {
      theta: initPreset.theta,
      phi: initPreset.phi,
      radius: initPreset.radius,
      target: new THREE.Vector3(...initPreset.target),
      goalTheta: initPreset.theta,
      goalPhi: initPreset.phi,
      goalRadius: initPreset.radius,
      goalTarget: new THREE.Vector3(...initPreset.target),
      dragging: false,
      moved: false,
      lastX: 0,
      lastY: 0,
    };

    cameraCtrlRef.current = {
      setPose: (target: THREE.Vector3, radius: number, theta?: number, phi?: number) => {
        state.goalTarget.copy(target);
        state.goalRadius = radius;
        if (theta !== undefined) state.goalTheta = theta;
        if (phi !== undefined) state.goalPhi = phi;
      },
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const getHitRoom = (clientX: number, clientY: number): RoomVisual | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(visuals.map((v) => v.mesh), false);
      if (hits.length === 0) return null;
      const hitMesh = hits[0].object as THREE.Mesh;
      return visuals.find((v) => v.mesh === hitMesh) || null;
    };

    const onDown = (e: PointerEvent) => {
      state.dragging = true;
      state.moved = false;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
    };

    const onMove = (e: PointerEvent) => {
      if (state.dragging) {
        const dx = e.clientX - state.lastX;
        const dy = e.clientY - state.lastY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) state.moved = true;
        state.goalTheta -= dx * 0.0065;
        state.goalPhi = Math.max(0.22, Math.min(1.42, state.goalPhi - dy * 0.0055));
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        setHovered(null);
        return;
      }
      const hit = getHitRoom(e.clientX, e.clientY);
      if (hit) {
        const rect = host.getBoundingClientRect();
        renderer.domElement.style.cursor = "pointer";
        selectOutline.visible = true;
        selectOutline.position.copy(hit.mesh.position);
        const bp = (hit.mesh.geometry as THREE.BoxGeometry).parameters;
        selectOutline.scale.set(bp.width * 1.12, bp.height * 1.12, bp.depth * 1.12);
        setHovered({ room: hit.room, x: e.clientX - rect.left, y: e.clientY - rect.top });
      } else {
        renderer.domElement.style.cursor = "grab";
        selectOutline.visible = false;
        setHovered(null);
      }
    };

    const onUp = (e: PointerEvent) => {
      const wasDrag = state.moved;
      state.dragging = false;
      if (!wasDrag) {
        const hit = getHitRoom(e.clientX, e.clientY);
        if (hit) {
          cameraCtrlRef.current?.setPose(hit.targetCenter, 16, state.goalTheta + 0.35, 0.92);
          setFocusBuilding(hit.room.building_code);
          onSelectRef.current(hit.room);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      state.goalRadius = Math.max(10, Math.min(165, state.goalRadius + e.deltaY * 0.045));
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    dom.addEventListener("wheel", onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      if (!host) return;
      const w = host.clientWidth || 1000;
      const h = host.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    const projVec = new THREE.Vector3();
    let raf = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      if (autoSpinRef.current && !state.dragging) {
        state.goalTheta += 0.002;
      }

      const tNow = performance.now() * 0.001;

      poolWater.scale.setScalar(0.98 + Math.sin(tNow * 2) * 0.024);
      radarDish.rotation.y = tNow * 1.6;
      miaRing.rotation.z = tNow * 0.6;
      tramMesh.position.x = -75 + ((tNow * 8.5) % 148);

      // 3 Campus Shuttles
      dummy.position.set(4.1, 0.56, -34 + ((tNow * 4.5) % 86));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      shuttles.setMatrixAt(0, dummy.matrix);

      dummy.position.set(-64 + ((tNow * 5.2) % 124), 0.56, 1.0);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.updateMatrix();
      shuttles.setMatrixAt(1, dummy.matrix);

      dummy.position.set(2.0, 0.56, 48 - ((tNow * 4.8) % 82));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      shuttles.setMatrixAt(2, dummy.matrix);
      shuttles.instanceMatrix.needsUpdate = true;

      // 8 Moving Cars on Highway & Ring Roads
      for (let c = 0; c < 8; c++) {
        const dirSign = c % 2 === 0 ? 1 : -1;
        const offset = ((tNow * (6.2 + (c % 3)) + c * 19) % 130) - 65;
        if (c < 4) {
          dummy.position.set(offset * dirSign, 0.25, c < 2 ? -37 + (c === 0 ? 0.8 : -0.8) : 57 + (c === 2 ? 1.4 : -1.4));
          dummy.rotation.set(0, 0, 0);
        } else {
          dummy.position.set(c < 6 ? -40.8 : 54.8, 0.25, (offset * 0.6) * dirSign);
          dummy.rotation.set(0, Math.PI / 2, 0);
        }
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        movingCars.setMatrixAt(c, dummy.matrix);
      }
      movingCars.instanceMatrix.needsUpdate = true;

      // 40 Walking Students across Plazas & Dorms
      for (let w = 0; w < 40; w++) {
        const zone = w % 4;
        const phase = tNow * (0.55 + (w % 5) * 0.11) + w * 1.1;
        let wx = 0;
        let wz = 0;
        if (zone === 0) {
          wx = -18 + Math.sin(phase) * 8.5;
          wz = -15 + Math.cos(phase * 0.8) * 5.8;
        } else if (zone === 1) {
          wx = -15 + Math.cos(phase * 0.9) * 7.2;
          wz = 22 + Math.sin(phase) * 6.8;
        } else if (zone === 2) {
          wx = 23 + Math.sin(phase * 0.7) * 8.5;
          wz = (w % 2 === 0 ? -5 : 23) + Math.cos(phase) * 5.5;
        } else {
          wx = -64 + Math.sin(phase * 0.75) * 6.0;
          wz = -20 + Math.cos(phase * 0.85) * 8.0;
        }
        dummy.position.set(wx, 0.4 + Math.abs(Math.sin(tNow * 6 + w)) * 0.06, wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        walkers.setMatrixAt(w, dummy.matrix);
      }
      walkers.instanceMatrix.needsUpdate = true;

      state.theta += (state.goalTheta - state.theta) * 0.1;
      state.phi += (state.goalPhi - state.phi) * 0.1;
      state.radius += (state.goalRadius - state.radius) * 0.1;
      state.target.lerp(state.goalTarget, 0.1);

      camera.position.set(
        state.target.x + state.radius * Math.sin(state.phi) * Math.sin(state.theta),
        state.target.y + state.radius * Math.cos(state.phi),
        state.target.z + state.radius * Math.sin(state.phi) * Math.cos(state.theta)
      );
      camera.lookAt(state.target);
      renderer.render(scene, camera);

      const cw = host.clientWidth;
      const ch = host.clientHeight;
      for (const anc of anchorsRef.current) {
        const el = labelElsRef.current[anc.code];
        if (!el) continue;
        projVec.copy(anc.pos).project(camera);
        if (projVec.z > 1 || projVec.z < -1) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          continue;
        }
        const sx = (projVec.x * 0.5 + 0.5) * cw;
        const sy = (-projVec.y * 0.5 + 0.5) * ch;
        if (sx < 28 || sx > cw - 28 || sy < 16 || sy > ch - 16) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          continue;
        }
        el.style.opacity = "1";
        el.style.pointerEvents = "auto";
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dom.removeEventListener("wheel", onWheel);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [buildings, lang]);

  useEffect(() => {
    let selectedPos: THREE.Vector3 | null = null;
    for (const v of visualsRef.current) {
      const mat = v.mesh.material as THREE.MeshStandardMaterial;
      const r = v.room;
      const isMatch = !hasActiveFilters || matchingCodes.has(r.code);
      const isSelected = selectedCode === r.code;
      if (isSelected) selectedPos = v.targetCenter;

      if (!isMatch) {
        mat.color.setHex(0x475569);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        mat.opacity = 0.12;
        v.mesh.scale.setScalar(0.92);
        continue;
      }

      if (r.status === "maintenance") {
        mat.color.setHex(0xf43f5e);
        mat.emissive.setHex(0xe11d48);
      } else if (r.slot_state === "occupe" || (!r.slot_state && !r.free_now)) {
        mat.color.setHex(0xf59e0b);
        mat.emissive.setHex(0xd97706);
      } else {
        mat.color.setHex(0x10b981);
        mat.emissive.setHex(0x059669);
      }

      mat.emissiveIntensity = isSelected ? 1.2 : hasActiveFilters ? 0.72 : 0.45;
      mat.opacity = 0.94;
      v.mesh.scale.setScalar(isSelected ? 1.2 : 1.0);
    }

    if (selectedBeamRef.current) {
      if (selectedPos) {
        selectedBeamRef.current.visible = true;
        selectedBeamRef.current.position.set(selectedPos.x, selectedPos.y + 4.5, selectedPos.z);
      } else {
        selectedBeamRef.current.visible = false;
      }
    }
  }, [rooms, matchingCodes, hasActiveFilters, selectedCode]);

  const PRESET_TO_BUILDING: Record<string, string> = {
    overview: "",
    tech: "BLOC-A",
    amphi: "AMPHI",
    sciences: "BLOC-I",
    sports: "BLOC-CENTRAL",
    library: "BLOC-CENTRAL",
    dorms: "BLOC-ARCH",
  };

  const LANDMARK_TO_BUILDING: Record<string, string> = {
    BIBLIOTHÈQUE: "BLOC-CENTRAL",
    STADE: "BLOC-CENTRAL",
    MIA: "BLOC-CENTRAL",
  };

  const focusPreset = (presetId: string) => {
    const p = CAMERA_PRESETS.find((x) => x.id === presetId) || CAMERA_PRESETS[0];
    const mappedBld = PRESET_TO_BUILDING[presetId] ?? "";
    setFocusBuilding(mappedBld);
    onSelectBldRef.current?.(mappedBld);
    cameraCtrlRef.current?.setPose(new THREE.Vector3(...p.target), p.radius, p.theta, p.phi);
  };

  const focusOnAnchor = (code: string) => {
    setFocusBuilding(code);
    const anc = anchorsRef.current.find((a) => a.code === code);
    if (anc) {
      cameraCtrlRef.current?.setPose(new THREE.Vector3(anc.pos.x, 2.0, anc.pos.z), 24);
    }
    const mapped = anc?.isLandmark ? (LANDMARK_TO_BUILDING[code] ?? "") : code;
    onSelectBldRef.current?.(mapped);
  };

  const allAnchors = useMemo(
    () => [
      ...buildings.map(([bCode]) => ({ code: bCode, label: bCode.replace("BLOC-", ""), isLandmark: false })),
      ...LANDMARKS.map((lm) => ({ code: lm.code, label: lang === "ar" ? lm.ar : lm.en, isLandmark: true })),
    ],
    [buildings, lang]
  );

  // Harmonized Frosted Glass container matching the rest of the page (no dark opaque box!)
  const glassTint = fullscreen
    ? "bg-[#091826]/85"
    : themeMode === "day"
    ? "bg-white/[0.15]"
    : themeMode === "sunset"
    ? "bg-white/[0.11]"
    : "bg-[#040d18]/45";

  return (
    <div
      className={`${
        fullscreen ? "fixed inset-4 z-50 flex flex-col" : "relative"
      } overflow-hidden rounded-2xl border border-white/25 ${glassTint} shadow-[inset_0_1px_1px_rgba(255,255,255,0.32),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl transition-colors duration-500`}
    >
      {/* Top Frosted Controls & Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/15 bg-white/[0.06] px-4 py-2.5 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-3 text-white/85">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            {lang === "ar" ? "متاحة" : "Available"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
            {lang === "ar" ? "مشغولة" : "Busy"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
            {lang === "ar" ? "صيانة" : "Maintenance"}
          </span>

          <div className="flex items-center rounded-lg border border-white/20 bg-white/[0.08] p-0.5 ms-1">
            {(
              [
                ["day", Sun, lang === "ar" ? "نهار" : "Day"],
                ["sunset", Sunset, lang === "ar" ? "غروب" : "Sunset"],
                ["night", Moon, lang === "ar" ? "ليل" : "Night"],
              ] as const
            ).map(([m, Icon, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => setThemeMode(m)}
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition-colors ${
                  themeMode === m ? "bg-white text-[#0B141A] font-semibold" : "text-white/75 hover:text-white"
                }`}
              >
                <Icon className="size-3" />
                <span className="hidden md:inline">{lbl}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Compass className="size-3.5 text-teal-200 hidden sm:inline" />
          {CAMERA_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => focusPreset(p.id)}
              className="rounded-lg border border-white/20 bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-white/85 hover:bg-white/15 hover:text-white transition-colors"
            >
              {lang === "ar" ? p.ar : p.en}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setAutoSpin((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 transition-colors ${
              autoSpin
                ? "border-teal-300/50 bg-teal-400/20 text-teal-100"
                : "border-white/20 bg-white/[0.07] text-white/80 hover:bg-white/15"
            }`}
          >
            <Orbit className="size-3" />
            <span>{lang === "ar" ? "دوران" : "Orbit"}</span>
          </button>

          <button
            type="button"
            onClick={() => focusPreset("overview")}
            className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/[0.07] px-2.5 py-1 text-white/80 hover:bg-white/15 hover:text-white"
            title="Reset Camera"
          >
            <RotateCcw className="size-3" />
          </button>

          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/[0.07] px-2.5 py-1 text-white/85 hover:bg-white/15 hover:text-white"
            title={fullscreen ? "Exit Fullscreen" : "Expand 3D Campus"}
          >
            {fullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
        </div>
      </div>

      {/* Transparent Interactive 3D Canvas over Frosted Glass */}
      <div className={`relative w-full overflow-hidden ${fullscreen ? "flex-1" : "h-[380px] sm:h-[600px]"}`}>
        <div ref={hostRef} className="h-full w-full select-none" />

        {/* Live 3D-Projected Building & Landmark Labels */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {allAnchors.map((anc) => {
            const st = buildingStats.get(anc.code);
            const isFocus = focusBuilding === anc.code;
            return (
              <button
                key={anc.code}
                ref={(el) => {
                  labelElsRef.current[anc.code] = el;
                }}
                type="button"
                onClick={() => focusOnAnchor(anc.code)}
                style={{ opacity: 0 }}
                className={`absolute left-0 top-0 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold shadow-lg backdrop-blur-md transition-colors ${
                  isFocus
                    ? "border-teal-300 bg-teal-400 text-[#041D24]"
                    : anc.isLandmark
                    ? "border-sky-300/45 bg-sky-900/70 text-sky-100 hover:border-sky-200"
                    : "border-white/25 bg-white/15 text-white hover:border-teal-300 hover:bg-white/25"
                }`}
              >
                <span>{anc.label}</span>
                {st && (
                  <span className={isFocus ? "text-[#041D24]/80" : "text-emerald-300"}>
                    {st.matching}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {hovered && (
          <div
            style={{ left: Math.min(hovered.x + 14, 640), top: Math.max(16, hovered.y - 12) }}
            className="pointer-events-none absolute z-30 rounded-xl border border-white/30 bg-[#081523]/85 px-3.5 py-2.5 text-xs text-white shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-teal-200">{hovered.room.code}</span>
              <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">
                {spaceTypeLabel(hovered.room.space_type, lang)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-white/80">
              {buildingLabel(hovered.room.building_code, lang)} · {floorLabel(hovered.room.floor, lang)} ·{" "}
              <strong className="font-mono text-white">{hovered.room.capacity_nom}</strong> seats
            </p>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-white/15 bg-white/[0.04] px-4 py-1.5 text-center font-mono text-[10px] text-white/65">
        {lang === "ar"
          ? "حرم سيدي عمار الحي · اسحب للتدوير · مرر للتقريب · انقر على أي مبنى أو معلم أو قاعة"
          : "UBMA Sidi Amar Living Twin · Drag to orbit · Scroll to zoom · Click any building, landmark, or room bay"}
      </div>
    </div>
  );
}
