import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Building2,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Folder,
  FolderOpen,
  Layers,
  RotateCcw,
  Search,
  UserCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { InlineRoomCard, type CardExpandedMode } from "./components/InlineRoomCard";
import { api } from "@/shared/lib/api-client";
import { fmtDateTime } from "@/shared/lib/format";
import { ROLE_NAMES } from "@/shared/lib/i18n";
import { buildingLabel } from "@/shared/lib/labels";
import { reservationKeys, roomKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { QRCodeView } from "@/shared/ui/qrcode";
import { MANAGER_ROLES, type RankedRoom, type Reservation } from "@/shared/types/api";
import { useSession } from "@/stores/session";

type StudioTab = "finder" | "matrix" | "tree" | "my_schedule";

const MORNING_SLOTS = [
  { start: "08:00", end: "09:30", label: "08:00 – 09:30" },
  { start: "09:30", end: "11:00", label: "09:30 – 11:00" },
  { start: "11:00", end: "12:30", label: "11:00 – 12:30" },
];

const AFTERNOON_SLOTS = [
  { start: "13:00", end: "14:30", label: "13:00 – 14:30" },
  { start: "14:30", end: "16:00", label: "14:30 – 16:00" },
  { start: "16:00", end: "17:30", label: "16:00 – 17:30" },
];

const ALL_SLOTS = [...MORNING_SLOTS, ...AFTERNOON_SLOTS];

const USAGE_THEMES: Record<string, { blockStyle: string }> = {
  cours_regulier: {
    blockStyle: "border border-emerald-400/35 border-l-2 border-l-emerald-300 bg-emerald-500/30 text-white hover:bg-emerald-500/40",
  },
  examen: {
    blockStyle: "border border-rose-400/35 border-l-2 border-l-rose-300 bg-rose-500/30 text-white hover:bg-rose-500/40",
  },
  evenement: {
    blockStyle: "border border-sky-400/35 border-l-2 border-l-sky-300 bg-sky-500/30 text-white hover:bg-sky-500/40",
  },
  reunion: {
    blockStyle: "border border-amber-400/35 border-l-2 border-l-amber-300 bg-amber-500/30 text-white hover:bg-amber-500/40",
  },
  usage_libre: {
    blockStyle: "border border-teal-300/35 border-l-2 border-l-teal-200 bg-teal-500/30 text-white hover:bg-teal-500/40",
  },
};

const COPY = {
  en: {
    title: "Booking Studio",
    sub: "Reserve a class by date, 1h30 academic period, seats, and equipment — or inspect schedules.",
    tabFinder: "Reserve a Class",
    tabMatrix: "Availability Matrix",
    tabTree: "Campus Tree",
    tabMySchedule: "My Schedule",
    needTitle: "Find & Reserve a Space",
    reserveClass: "Reserve a class",
    freeNow: "Free right now",
    seatsLabel: "Minimum seats",
    types: [
      { value: "", label: "Any room type" },
      { value: "td", label: "TD Classroom" },
      { value: "tp", label: "TP Practical / Computing Lab" },
      { value: "amphi", label: "Lecture Hall (Amphi)" },
      { value: "labo", label: "Research Lab" },
      { value: "reunion", label: "Meeting Room" },
      { value: "visio", label: "Video Conference" },
      { value: "sport", label: "Sports Space" },
    ],
    equipments: [
      { key: "vp", label: "Projector" },
      { key: "tbi", label: "Smartboard" },
      { key: "clim", label: "A/C" },
      { key: "pmr", label: "Step-free" },
      { key: "reseau", label: "Wi-Fi" },
    ],
    allFaculties: "All Faculties",
    allDepts: "All Departments",
    allBlocs: "All Blocs",
    search: "Optional code or keyword...",
    matchingRooms: "available matching space(s)",
    expandAll: "Expand all",
    collapseAll: "Collapse all",
    viewMatrix: "Matrix",
    lunchRow: "12:30 – 13:00 · Break",
    disputeBanner: "Pending Priority Clash",
    approveRelocate: "Approve & Relocate",
    rejectRequest: "Decline",
  },
  ar: {
    title: "استوديو الحجز والفضاءات",
    sub: "احجز قاعة حسب التاريخ، الفترة (ساعة ونصف)، المقاعد والتجهيزات — أو تصفح الجداول.",
    tabFinder: "حجز قاعة",
    tabMatrix: "مصفوفة التوفر",
    tabTree: "شجرة الحرم",
    tabMySchedule: "جدولي",
    needTitle: "البحث وحجز قاعة",
    reserveClass: "حجز لحصة",
    freeNow: "شاغرة الآن",
    seatsLabel: "الحد الأدنى للمقاعد",
    types: [
      { value: "", label: "كل أنواع القاعات" },
      { value: "td", label: "قاعة أعمال موجهة (TD)" },
      { value: "tp", label: "قاعة أعمال تطبيقية (TP)" },
      { value: "amphi", label: "مدرج محاضرات" },
      { value: "labo", label: "مخبر بحث" },
      { value: "reunion", label: "قاعة اجتماعات" },
      { value: "visio", label: "محاضرات مرئية" },
      { value: "sport", label: "فضاء رياضي" },
    ],
    equipments: [
      { key: "vp", label: "عارض ضوئي" },
      { key: "tbi", label: "سبورة ذكية" },
      { key: "clim", label: "مكيف هواء" },
      { key: "pmr", label: "ولوج سهل" },
      { key: "reseau", label: "شبكة" },
    ],
    allFaculties: "كل الكليات",
    allDepts: "كل الأقسام",
    allBlocs: "كل الأجنحة",
    search: "رمز قاعة أو كلمة مفتاحية...",
    matchingRooms: "قاعة مطابقة ومتاحة",
    expandAll: "فتح الكل",
    collapseAll: "طي الكل",
    viewMatrix: "المصفوفة",
    lunchRow: "12:30 – 13:00 · استراحة",
    disputeBanner: "تعارض أولوية بانتظار القرار",
    approveRelocate: "موافقة ونقل",
    rejectRequest: "رفض",
  },
};

export default function BookingStudioPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];
  const isManager = user ? MANAGER_ROLES.includes(user.role) : false;

  const [activeTab, setActiveTab] = useState<StudioTab>("finder");

  const [freeNowOnly, setFreeNowOnly] = useState(false);
  const [minSeats, setMinSeats] = useState<number>(30);
  const [forUsage, setForUsage] = useState(user?.role === "A1" ? "usage_libre" : "cours_regulier");
  const [roomType, setRoomType] = useState("");
  const [reqEquip, setReqEquip] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    if (d.getDay() === 5) d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [selectedSlot, setSelectedSlot] = useState("09:30");

  const [selectedFaculty, setSelectedFaculty] = useState("");
  const [selectedDept, setSelectedDept] = useState("");
  const [selectedBld, setSelectedBld] = useState("");
  const [q, setQ] = useState("");

  const [expandedCard, setExpandedCard] = useState<{ code: string; mode: CardExpandedMode } | null>(null);
  const [selectedProgram, setSelectedProgram] = useState("");
  const [hoveredBooking, setHoveredBooking] = useState<Reservation | null>(null);
  const [activeQrRes, setActiveQrRes] = useState<Reservation | null>(null);
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({
    "fac:Faculté de Technologie": true,
  });

  const { data: finderRes, isFetching: finderLoading } = useQuery({
    queryKey: roomKeys.search({
      finder: true,
      minSeats,
      roomType,
      equip: reqEquip.join(","),
      freeNowOnly,
      date: freeNowOnly ? undefined : selectedDate,
      time: freeNowOnly ? undefined : selectedSlot,
      forUsage,
      faculty: selectedFaculty,
      dept: selectedDept,
      bld: selectedBld,
      q,
    }),
    queryFn: ({ signal }) =>
      api.search(
        {
          min_capacity: minSeats || undefined,
          types: roomType || undefined,
          equipment: reqEquip.join(",") || undefined,
          free_now_only: freeNowOnly ? "true" : undefined,
          date_from: freeNowOnly ? undefined : selectedDate,
          time_from: freeNowOnly ? undefined : selectedSlot,
          for_usage: freeNowOnly ? undefined : forUsage,
          faculty: selectedFaculty || undefined,
          department: selectedDept || undefined,
          building: selectedBld || undefined,
          q: q || undefined,
        },
        signal
      ),
  });

  const { data: allRes } = useQuery({
    queryKey: roomKeys.search({ studioAll: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const { data: programsData } = useQuery({
    queryKey: ["timetables-programs"],
    queryFn: () => api.timetablesPrograms(),
  });

  const { data: allReservations } = useQuery({
    queryKey: reservationKeys.list({ matrixDate: selectedDate }),
    queryFn: () => api.reservations(),
    refetchInterval: 15_000,
  });

  const allRooms = allRes?.data.rooms ?? [];
  const reservations = allReservations ?? [];

  const finderRooms = useMemo(() => {
    const list = [...(finderRes?.data.rooms ?? [])].filter((r) => r.status === "disponible");
    list.sort((a, b) => {
      const ra = a.reclaimable ? 1 : 0;
      const rb = b.reclaimable ? 1 : 0;
      if (ra !== rb) return ra - rb;
      return minSeats > 0 ? a.capacity_nom - b.capacity_nom : 0;
    });
    return list;
  }, [finderRes, minSeats]);

  const facultyOptions = useMemo(() => {
    const set = new Set<string>();
    allRooms.forEach((r) => r.faculty && set.add(r.faculty));
    return [{ value: "", label: t.allFaculties }, ...Array.from(set).map((f) => ({ value: f, label: f }))];
  }, [allRooms, t.allFaculties]);

  const deptOptions = useMemo(() => {
    const set = new Set<string>();
    allRooms.forEach((r) => {
      if (selectedFaculty && r.faculty !== selectedFaculty) return;
      if (r.department) set.add(r.department);
    });
    return [{ value: "", label: t.allDepts }, ...Array.from(set).sort().map((d) => ({ value: d, label: d }))];
  }, [allRooms, selectedFaculty, t.allDepts]);

  const blocOptions = useMemo(() => {
    const map = new Map<string, string>();
    allRooms.forEach((r) => {
      if (selectedFaculty && r.faculty !== selectedFaculty) return;
      if (selectedDept && r.department !== selectedDept) return;
      if (!map.has(r.building_code)) map.set(r.building_code, r.bloc || buildingLabel(r.building_code, lang));
    });
    return [
      { value: "", label: t.allBlocs },
      ...Array.from(map.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([code, label]) => ({ value: code, label })),
    ];
  }, [allRooms, selectedFaculty, selectedDept, lang, t.allBlocs]);

  const scopedRooms = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return allRooms.filter((r) => {
      if (selectedFaculty && r.faculty !== selectedFaculty) return false;
      if (selectedDept && r.department !== selectedDept) return false;
      if (selectedBld && r.building_code !== selectedBld) return false;
      if (needle) {
        const hay = `${r.code} ${r.name} ${r.department} ${r.bloc || ""} ${r.faculty || ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [allRooms, selectedFaculty, selectedDept, selectedBld, q]);

  const matrixGroups = useMemo(() => {
    const groups: { key: string; label: string; rooms: RankedRoom[] }[] = [];
    const idx = new Map<string, number>();
    for (const r of scopedRooms) {
      const fac = r.faculty || "UBMA";
      const bloc = r.bloc || buildingLabel(r.building_code, lang);
      const key = `${fac}::${r.building_code}::${bloc}`;
      let pos = idx.get(key);
      if (pos === undefined) {
        pos = groups.length;
        idx.set(key, pos);
        groups.push({ key, label: `${fac} › ${r.department} › ${bloc}`, rooms: [] });
      }
      groups[pos].rooms.push(r);
    }
    return groups;
  }, [scopedRooms, lang]);

  const treeData = useMemo(() => {
    type BlocNode = { bldCode: string; label: string; rooms: RankedRoom[] };
    type DeptNode = { name: string; count: number; blocs: Map<string, BlocNode> };
    type FacNode = { name: string; count: number; depts: Map<string, DeptNode> };
    const facs = new Map<string, FacNode>();
    for (const r of scopedRooms) {
      const facName = r.faculty || "UBMA";
      const deptName = r.department || "General";
      const blocKey = `${r.building_code}::${r.bloc || r.building_name}`;

      let fNode = facs.get(facName);
      if (!fNode) {
        fNode = { name: facName, count: 0, depts: new Map() };
        facs.set(facName, fNode);
      }
      fNode.count += 1;

      let dNode = fNode.depts.get(deptName);
      if (!dNode) {
        dNode = { name: deptName, count: 0, blocs: new Map() };
        fNode.depts.set(deptName, dNode);
      }
      dNode.count += 1;

      let bNode = dNode.blocs.get(blocKey);
      if (!bNode) {
        bNode = { bldCode: r.building_code, label: r.bloc || buildingLabel(r.building_code, lang), rooms: [] };
        dNode.blocs.set(blocKey, bNode);
      }
      bNode.rooms.push(r);
    }
    return Array.from(facs.values()).map((f) => ({
      name: f.name,
      count: f.count,
      depts: Array.from(f.depts.values())
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((d) => ({
          name: d.name,
          count: d.count,
          blocs: Array.from(d.blocs.values()).sort((a, b) => a.label.localeCompare(b.label)),
        })),
    }));
  }, [scopedRooms, lang]);

  const roleSchedule = useMemo(() => {
    const active = reservations.filter((r) => ["confirmee", "demandee", "arbitrage"].includes(r.status));
    if (selectedProgram) {
      return active.filter((r) => r.group_name === selectedProgram.slice(0, 110));
    }
    if (!user) return [];
    if (user.role === "A1") {
      return active.filter((r) => r.demandeur === user.login || r.usage === "cours_regulier").slice(0, 18);
    }
    if (user.role === "A2") {
      return active.filter(
        (r) => r.demandeur === user.login || r.teacher.toLowerCase().includes("mansouri") || r.department === user.department
      ).slice(0, 18);
    }
    if (user.role === "N4") {
      return active.filter((r) => r.demandeur === user.login || r.room_code.startsWith("LAB") || r.room_code === "VIS-MIA").slice(0, 18);
    }
    if (user.role === "N1") {
      return active.filter((r) => r.demandeur === user.login || r.department === "Informatique").slice(0, 22);
    }
    return active.filter((r) => r.demandeur === user.login || r.status === "arbitrage" || r.usage === "cours_regulier").slice(0, 24);
  }, [reservations, user, selectedProgram]);

  const algerianWeekDays = useMemo(() => {
    const anchor = new Date(selectedDate);
    const day = anchor.getDay();
    const sunday = new Date(anchor);
    sunday.setDate(anchor.getDate() - day);
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);
      return {
        iso: d.toISOString().slice(0, 10),
        labelEn: d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" }),
        labelAr: d.toLocaleDateString("ar-DZ", { weekday: "short", day: "numeric", month: "short" }),
      };
    });
  }, [selectedDate]);

  const toggleNode = (key: string) => setOpenNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  const expandAllTree = (expand: boolean) => {
    const next: Record<string, boolean> = {};
    for (const f of treeData) {
      next[`fac:${f.name}`] = expand;
      for (const d of f.depts) {
        next[`dept:${f.name}:${d.name}`] = expand;
        for (const b of d.blocs) next[`bloc:${f.name}:${d.name}:${b.label}`] = expand;
      }
    }
    setOpenNodes(next);
  };

  const dayReservations = reservations.filter(
    (r) => ["confirmee", "demandee", "arbitrage"].includes(r.status) && r.starts_at.slice(0, 10) === selectedDate
  );
  const priorityDisputes = reservations.filter((r) => r.status === "arbitrage");

  const decideDisputeMut = useMutation({
    mutationFn: (p: { id: number; decision: string; motif: string }) =>
      api.decideReservation(p.id, p.decision, p.motif),
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم حفظ قرار التحكيم" : "Priority clash resolved");
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Execution error"),
  });

  const shiftDay = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const toggleEquip = (k: string) =>
    setReqEquip((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  const resetFinder = () => {
    setMinSeats(0);
    setRoomType("");
    setReqEquip([]);
    setFreeNowOnly(false);
    setSelectedFaculty("");
    setSelectedDept("");
    setSelectedBld("");
    setQ("");
  };

  return (
    <div className="space-y-5 pb-12">
      {/* ================= HEADER & 4 CLEAN TABS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
          <p className="text-xs text-white/70">{t.sub}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/25 bg-white/[0.12] p-1 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)] backdrop-blur-2xl text-xs">
          {(
            [
              ["finder", t.tabFinder],
              ["matrix", t.tabMatrix],
              ["tree", t.tabTree],
              ["my_schedule", t.tabMySchedule],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setActiveTab(val)}
              className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
                activeTab === val
                  ? "bg-white text-[#0B141A] font-semibold shadow-sm"
                  : "text-white/80 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Contextual Priority Clash Banner — ONLY visible to Managers if an active clash exists */}
      {isManager && priorityDisputes.length > 0 && (
        <div className="rounded-2xl border border-amber-300/40 bg-amber-400/[0.14] p-4 backdrop-blur-2xl space-y-2.5 text-xs">
          {priorityDisputes.map((duel) => (
            <div key={duel.id} className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="size-4 text-amber-300 shrink-0" />
                <span>
                  <strong className="text-amber-200">{t.disputeBanner}:</strong>{" "}
                  <span className="font-mono font-bold text-white">{duel.room_code}</span> · {duel.motive} ({duel.usage}) —{" "}
                  <span className="font-mono text-white/75">{fmtDateTime(duel.starts_at)}</span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    decideDisputeMut.mutate({ id: duel.id, decision: "confirmee", motif: "Priority approved" })
                  }
                  className="rounded-lg bg-emerald-400 px-3 py-1.5 font-bold text-[#0B141A] hover:bg-emerald-300"
                >
                  {t.approveRelocate}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    decideDisputeMut.mutate({ id: duel.id, decision: "refusee", motif: "Declined by manager" })
                  }
                  className="rounded-lg border border-rose-300/30 bg-rose-500/20 px-3 py-1.5 font-semibold text-rose-200"
                >
                  {t.rejectRequest}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ================= TAB 1 (DEFAULT): RESERVE A CLASS FINDER ================= */}
      {activeTab === "finder" && (
        <div className="space-y-4 animate-tab-enter">
          <div className="relative z-20 rounded-2xl border border-white/25 bg-white/[0.14] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.22)] backdrop-blur-2xl space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-sm text-white">{t.needTitle}</span>
                {!freeNowOnly && (
                  <GlassSelect
                    className="w-44"
                    value={forUsage}
                    onChange={setForUsage}
                    options={[
                      ...(user?.role !== "A1" && user?.role !== "N4"
                        ? [
                            { value: "cours_regulier", label: lang === "ar" ? "درس نظامي (أولوية 1)" : "Regular Class (P1)" },
                            { value: "examen", label: lang === "ar" ? "امتحان / مناقشة (أولوية 2)" : "Exam / Defense (P2)" },
                          ]
                        : []),
                      { value: "evenement", label: lang === "ar" ? "ندوة / فعالية (أولوية 3)" : "Event / Seminar (P3)" },
                      { value: "reunion", label: lang === "ar" ? "اجتماع (أولوية 4)" : "Meeting (P4)" },
                      { value: "usage_libre", label: lang === "ar" ? "استعمال حر (أولوية 5)" : "Open Study (P5)" },
                    ]}
                  />
                )}
              </div>
              <button
                type="button"
                onClick={resetFinder}
                className="inline-flex items-center gap-1 text-white/65 hover:text-white transition-colors"
              >
                <RotateCcw className="size-3.5" />
                <span>{lang === "ar" ? "إعادة ضبط" : "Reset"}</span>
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <label className="block text-white/75">{lang === "ar" ? "نوع البحث" : "When"}</label>
                <div className="flex rounded-xl border border-white/20 bg-black/20 p-0.5">
                  <button
                    type="button"
                    onClick={() => setFreeNowOnly(false)}
                    className={`flex-1 rounded-lg py-1.5 font-medium transition-colors ${
                      !freeNowOnly ? "bg-white text-[#0B141A] font-semibold" : "text-white/75 hover:text-white"
                    }`}
                  >
                    {t.reserveClass}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFreeNowOnly(true)}
                    className={`flex-1 rounded-lg py-1.5 font-medium transition-colors ${
                      freeNowOnly ? "bg-white text-[#0B141A] font-semibold" : "text-white/75 hover:text-white"
                    }`}
                  >
                    {t.freeNow}
                  </button>
                </div>
              </div>

              {!freeNowOnly ? (
                <div className="space-y-1.5">
                  <label className="block text-white/75">
                    {lang === "ar" ? "التاريخ والفترة (1س30د)" : "Date & Period (1h30)"}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="w-1/2 rounded-xl border border-white/20 bg-white/[0.10] px-2 py-1.5 font-mono text-white outline-none"
                    />
                    <GlassSelect
                      className="w-1/2"
                      value={selectedSlot}
                      onChange={setSelectedSlot}
                      options={ALL_SLOTS.map((s) => ({ value: s.start, label: s.label }))}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-white/75">{t.seatsLabel}</label>
                  <div className="flex items-center gap-1.5">
                    {[20, 40, 120].map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        onClick={() => setMinSeats(minSeats === cap ? 0 : cap)}
                        className={`rounded-xl border px-2.5 py-1.5 font-mono transition-colors ${
                          minSeats === cap
                            ? "border-white bg-white text-[#0B141A] font-bold"
                            : "border-white/20 bg-white/[0.08] text-white/85 hover:bg-white/15"
                        }`}
                      >
                        {cap}+
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      value={minSeats || ""}
                      onChange={(e) => setMinSeats(Number(e.target.value) || 0)}
                      placeholder="Seats"
                      className="w-16 rounded-xl border border-white/20 bg-white/[0.10] px-2 py-1.5 font-mono text-white outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-white/75">{lang === "ar" ? "نوع الفضاء" : "Space type"}</label>
                <GlassSelect value={roomType} onChange={setRoomType} options={t.types} />
              </div>

              {!freeNowOnly ? (
                <div className="space-y-1.5">
                  <label className="block text-white/75">{t.seatsLabel}</label>
                  <div className="flex items-center gap-1.5">
                    {[25, 40, 120].map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        onClick={() => setMinSeats(minSeats === cap ? 0 : cap)}
                        className={`rounded-xl border px-2.5 py-1.5 font-mono transition-colors ${
                          minSeats === cap
                            ? "border-white bg-white text-[#0B141A] font-bold"
                            : "border-white/20 bg-white/[0.08] text-white/85 hover:bg-white/15"
                        }`}
                      >
                        {cap}+
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      value={minSeats || ""}
                      onChange={(e) => setMinSeats(Number(e.target.value) || 0)}
                      placeholder="Seats"
                      className="w-16 rounded-xl border border-white/20 bg-white/[0.10] px-2 py-1.5 font-mono text-white outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-white/75">{lang === "ar" ? "بحث اختياري" : "Keyword"}</label>
                  <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5">
                    <Search className="size-3.5 text-white/50" />
                    <input
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder={t.search}
                      className="w-full bg-transparent text-white placeholder:text-white/40 outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {t.equipments.map((eq) => {
                  const active = reqEquip.includes(eq.key);
                  return (
                    <button
                      key={eq.key}
                      type="button"
                      onClick={() => toggleEquip(eq.key)}
                      className={`rounded-full border px-3 py-1 font-medium transition-colors ${
                        active
                          ? "border-white bg-white text-[#0B141A] font-semibold"
                          : "border-white/20 bg-white/[0.06] text-white/80 hover:bg-white/15"
                      }`}
                    >
                      {active ? "✓ " : ""}{eq.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <GlassSelect
                  className="w-44"
                  value={selectedFaculty}
                  onChange={(v) => {
                    setSelectedFaculty(v);
                    setSelectedDept("");
                    setSelectedBld("");
                  }}
                  options={facultyOptions}
                />
                <GlassSelect
                  className="w-44"
                  value={selectedDept}
                  onChange={(v) => {
                    setSelectedDept(v);
                    setSelectedBld("");
                  }}
                  options={deptOptions}
                />
                <GlassSelect className="w-44" value={selectedBld} onChange={setSelectedBld} options={blocOptions} />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between px-1 text-xs text-white/75">
            <span>
              <strong className="font-mono text-white">{finderRooms.length}</strong> {t.matchingRooms}
              {finderLoading && " · ..."}
            </span>
            {!freeNowOnly && (
              <span className="font-mono text-[11px] text-teal-200">
                {selectedDate} · {ALL_SLOTS.find((s) => s.start === selectedSlot)?.label}
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {finderRooms.slice(0, 30).map((room) => (
              <InlineRoomCard
                key={room.code}
                room={room}
                expandedMode={expandedCard?.code === room.code ? expandedCard.mode : null}
                onToggleMode={(mode) => setExpandedCard(mode ? { code: room.code, mode } : null)}
                initialDate={selectedDate}
                initialTime={freeNowOnly ? "09:30" : selectedSlot}
                initialUsage={forUsage}
              />
            ))}
          </div>
        </div>
      )}

      {/* ================= TAB 2: AVAILABILITY MATRIX ================= */}
      {activeTab === "matrix" && (
        <div className="space-y-4 animate-tab-enter">
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/[0.12] p-4 backdrop-blur-2xl text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <GlassSelect
                className="w-48"
                value={selectedFaculty}
                onChange={(v) => {
                  setSelectedFaculty(v);
                  setSelectedDept("");
                  setSelectedBld("");
                }}
                options={facultyOptions}
              />
              <GlassSelect
                className="w-48"
                value={selectedDept}
                onChange={(v) => {
                  setSelectedDept(v);
                  setSelectedBld("");
                }}
                options={deptOptions}
              />
              <GlassSelect className="w-48" value={selectedBld} onChange={setSelectedBld} options={blocOptions} />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftDay(-1)}
                className="rounded-xl border border-white/20 bg-white/[0.08] p-1.5 text-white hover:bg-white/15"
              >
                <ChevronLeft className="size-4" />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl border border-white/20 bg-white/[0.10] px-2.5 py-1.5 font-mono text-white outline-none"
              />
              <button
                type="button"
                onClick={() => shiftDay(1)}
                className="rounded-xl border border-white/20 bg-white/[0.08] p-1.5 text-white hover:bg-white/15"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>

          {/* Sticky Compact Time Header + Clean Hover Details Strip */}
          <div className="overflow-x-auto rounded-2xl border border-white/25 bg-white/[0.14] px-4 py-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_12px_32px_rgba(0,0,0,0.18)] backdrop-blur-2xl space-y-2.5">
            <div className="flex h-8 items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-3 text-xs text-white overflow-hidden">
              {hoveredBooking ? (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-bold text-teal-200 shrink-0">{hoveredBooking.room_code}</span>
                    <span className="font-semibold truncate">{hoveredBooking.motive}</span>
                    {hoveredBooking.group_name && (
                      <span className="text-white/70 truncate hidden sm:inline">· {hoveredBooking.group_name}</span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-white/80 shrink-0">
                    {hoveredBooking.starts_at.slice(11, 16)} – {hoveredBooking.ends_at.slice(11, 16)}
                  </span>
                </>
              ) : (
                <span className="text-[11px] text-white/55 truncate">
                  {lang === "ar"
                    ? "مرّر المؤشر فوق أي حصة لعرض تفاصيلها، أو انقر على + لحجز فترة شاغرة"
                    : "Hover any scheduled class to preview details, or click + on an open slot to book"}
                </span>
              )}
            </div>
            <div className="min-w-[960px] grid grid-cols-[140px_repeat(3,minmax(0,1fr))_26px_repeat(3,minmax(0,1fr))] gap-1.5 font-mono text-[11px] text-white/85 items-center">
              <div className="font-semibold text-white">Room</div>
              {MORNING_SLOTS.map((slot) => (
                <div key={slot.start} className="text-center font-semibold">
                  {slot.label}
                </div>
              ))}
              <div className="text-center text-[9px] text-amber-300 font-bold" title={t.lunchRow}>
                30m
              </div>
              {AFTERNOON_SLOTS.map((slot) => (
                <div key={slot.start} className="text-center font-semibold">
                  {slot.label}
                </div>
              ))}
            </div>
          </div>

          {/* Per-Bloc Frosted Cards (prevents Safari >8192px backdrop-blur GPU drop!) */}
          <div className="space-y-3">
            {matrixGroups.map((grp, gIdx) => {
              const mKey = `mat:${grp.key}`;
              const isScoped = !!(selectedFaculty || selectedDept || selectedBld);
              const isOpen = openNodes[mKey] !== undefined ? !!openNodes[mKey] : isScoped || gIdx < 3;

              return (
                <div
                  key={grp.key}
                  className="overflow-x-auto rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)] backdrop-blur-2xl"
                >
                  <button
                    type="button"
                    onClick={() => setOpenNodes((prev) => ({ ...prev, [mKey]: !isOpen }))}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-start text-xs hover:bg-white/[0.05] transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <ChevronDown className={`size-4 text-teal-300 transition-transform ${isOpen ? "" : "-rotate-90 rtl:rotate-90"}`} />
                      <span className="font-semibold text-teal-200">{grp.label}</span>
                    </div>
                    <span className="font-mono text-[11px] text-white/65">{grp.rooms.length} spaces</span>
                  </button>

                  {isOpen && (
                    <div className="min-w-[960px] border-t border-white/12 px-4 py-2 divide-y divide-white/10">
                      {grp.rooms.map((room) => {
                        const isMaint = room.status === "maintenance";
                        const isRowOpen = expandedCard?.code === room.code;

                        const renderSlotCell = (slot: { start: string; end: string }) => {
                          if (isMaint) {
                            return (
                              <div
                                key={slot.start}
                                className="h-10 rounded-lg border border-rose-400/35 bg-rose-500/25 text-[10px] text-rose-100 flex items-center justify-center font-medium"
                              >
                                {lang === "ar" ? "صيانة" : "Maintenance"}
                              </div>
                            );
                          }
                          const booking = dayReservations.find((res) => {
                            if (res.room_code !== room.code) return false;
                            const resStart = res.starts_at.slice(11, 16);
                            const resEnd = res.ends_at.slice(11, 16);
                            return resStart < slot.end && resEnd > slot.start;
                          });
                          if (booking) {
                            const theme = USAGE_THEMES[booking.usage] || USAGE_THEMES.cours_regulier;
                            return (
                              <div
                                key={slot.start}
                                onMouseEnter={() => setHoveredBooking(booking)}
                                onMouseLeave={() => setHoveredBooking((cur) => (cur?.id === booking.id ? null : cur))}
                                className={`h-10 rounded-lg px-2 py-1.5 text-[11px] cursor-default transition-all overflow-hidden flex items-center ${theme.blockStyle}`}
                              >
                                <span className="font-medium truncate leading-tight w-full">{booking.motive}</span>
                              </div>
                            );
                          }
                          return (
                            <button
                              key={slot.start}
                              type="button"
                              onClick={() => {
                                setSelectedSlot(slot.start);
                                setExpandedCard({ code: room.code, mode: "book" });
                              }}
                              className="h-10 rounded-lg border border-dashed border-white/15 bg-white/[0.04] hover:border-emerald-400/65 hover:bg-emerald-500/20 text-white/30 hover:text-emerald-200 flex items-center justify-center text-xs font-mono transition-colors"
                            >
                              +
                            </button>
                          );
                        };

                        return (
                          <div key={room.code}>
                            <div className="grid grid-cols-[140px_repeat(3,minmax(0,1fr))_26px_repeat(3,minmax(0,1fr))] gap-1.5 py-2 items-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedCard(isRowOpen ? null : { code: room.code, mode: "inspect" })
                                }
                                className="text-start space-y-0.5 pe-2 hover:opacity-80"
                              >
                                <span className="block font-mono text-xs font-bold text-white">{room.code}</span>
                                <span className="block text-[10px] text-white/65">{room.capacity_nom} seats</span>
                              </button>

                              {MORNING_SLOTS.map(renderSlotCell)}
                              <div className="h-10 rounded border border-dashed border-amber-300/20 bg-amber-400/[0.06]" title={t.lunchRow} />
                              {AFTERNOON_SLOTS.map(renderSlotCell)}
                            </div>

                            {isRowOpen && (
                              <div className="my-2">
                                <InlineRoomCard
                                  room={room}
                                  expandedMode={expandedCard?.mode || null}
                                  onToggleMode={(m) => setExpandedCard(m ? { code: room.code, mode: m } : null)}
                                  initialDate={selectedDate}
                                  initialTime={selectedSlot}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 3: CAMPUS TREE ================= */}
      {activeTab === "tree" && (
        <div className="space-y-3 animate-tab-enter">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 backdrop-blur-xl">
              <Search className="size-3.5 text-white/50" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t.search}
                className="bg-transparent text-white placeholder:text-white/40 outline-none w-48"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => expandAllTree(true)}
                className="rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 text-white hover:bg-white/15"
              >
                {t.expandAll}
              </button>
              <button
                type="button"
                onClick={() => expandAllTree(false)}
                className="rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 text-white hover:bg-white/15"
              >
                {t.collapseAll}
              </button>
            </div>
          </div>

          {treeData.map((fac) => {
            const facKey = `fac:${fac.name}`;
            const facOpen = !!q.trim() || !!openNodes[facKey];

            return (
              <div
                key={fac.name}
                className="rounded-2xl border border-white/20 bg-white/[0.10] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl"
              >
                <button
                  type="button"
                  onClick={() => toggleNode(facKey)}
                  className="flex w-full items-center justify-between text-start"
                >
                  <div className="flex items-center gap-2.5">
                    <ChevronDown className={`size-4 text-teal-300 transition-transform ${facOpen ? "" : "-rotate-90 rtl:rotate-90"}`} />
                    <Building2 className="size-4 text-teal-200" />
                    <span className="text-sm sm:text-base font-semibold text-white">{fac.name}</span>
                  </div>
                  <span className="font-mono text-[11px] text-teal-200">{fac.count} spaces</span>
                </button>

                {facOpen && (
                  <div className="mt-3 ms-2 border-s border-white/20 ps-4 space-y-2.5">
                    {fac.depts.map((dept) => {
                      const deptKey = `dept:${fac.name}:${dept.name}`;
                      const deptOpen = !!q.trim() || !!openNodes[deptKey];

                      return (
                        <div key={dept.name}>
                          <button
                            type="button"
                            onClick={() => toggleNode(deptKey)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start hover:bg-white/[0.06]"
                          >
                            <div className="flex items-center gap-2 text-xs">
                              <ChevronDown className={`size-3.5 text-white/60 transition-transform ${deptOpen ? "" : "-rotate-90 rtl:rotate-90"}`} />
                              {deptOpen ? <FolderOpen className="size-4 text-amber-300" /> : <Folder className="size-4 text-amber-300/80" />}
                              <span className="font-semibold text-white">{dept.name}</span>
                            </div>
                            <span className="font-mono text-[11px] text-white/60">{dept.count}</span>
                          </button>

                          {deptOpen && (
                            <div className="mt-1.5 ms-2.5 border-s border-white/15 ps-4 space-y-2">
                              {dept.blocs.map((bloc) => {
                                const blocKey = `bloc:${fac.name}:${dept.name}:${bloc.label}`;
                                const blocOpen = !!q.trim() || !!openNodes[blocKey];

                                return (
                                  <div key={bloc.label} className="rounded-xl border border-white/12 bg-black/20 p-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => toggleNode(blocKey)}
                                        className="flex flex-1 items-center gap-2 text-start text-xs hover:text-teal-200"
                                      >
                                        <ChevronDown className={`size-3.5 text-teal-300/75 transition-transform ${blocOpen ? "" : "-rotate-90 rtl:rotate-90"}`} />
                                        <Layers className="size-3.5 text-sky-300" />
                                        <span className="font-medium text-white">{bloc.label}</span>
                                        <span className="font-mono text-[10px] text-white/50">({bloc.rooms.length})</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedFaculty(fac.name);
                                          setSelectedDept(dept.name);
                                          setSelectedBld(bloc.bldCode);
                                          setActiveTab("matrix");
                                        }}
                                        className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2 py-1 font-mono text-[10px] text-teal-200 hover:bg-white/15"
                                      >
                                        <CalendarRange className="size-3" />
                                        {t.viewMatrix}
                                      </button>
                                    </div>

                                    {blocOpen && (
                                      <div className="mt-2 ms-2 border-s border-white/15 ps-3.5 space-y-2">
                                        {bloc.rooms.map((room) => (
                                          <InlineRoomCard
                                            key={room.code}
                                            room={room}
                                            expandedMode={expandedCard?.code === room.code ? expandedCard.mode : null}
                                            onToggleMode={(m) => setExpandedCard(m ? { code: room.code, mode: m } : null)}
                                            initialDate={selectedDate}
                                            initialTime="09:30"
                                          />
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ================= TAB 4: ROLE PROFILE & WEEKLY GRID (ONLY WEEKLY GRID) ================= */}
      {activeTab === "my_schedule" && user && (
        <div className="space-y-4 animate-tab-enter">
          <div className="flex items-center gap-4 rounded-2xl border border-white/25 bg-white/[0.14] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.32)] backdrop-blur-2xl">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 font-mono text-base font-bold text-teal-200">
              {user.role}
            </div>
            <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base sm:text-lg font-semibold text-white">{user.name}</h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-teal-300/30 bg-teal-400/15 px-2.5 py-0.5 text-[10px] font-semibold text-teal-200">
                  <UserCheck className="size-3" />
                  {ROLE_NAMES[lang][user.role] || user.role}
                </span>
              </div>

              {(programsData?.programs?.length ?? 0) > 0 && (
                <GlassSelect
                  className="w-full sm:w-80"
                  value={selectedProgram}
                  onChange={setSelectedProgram}
                  options={[
                    { value: "", label: lang === "ar" ? "جدولي الشخصي" : "My Schedule" },
                    ...(programsData?.programs || []).map((p: any) => ({
                      value: p.program,
                      label: p.program,
                    })),
                  ]}
                />
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/20 bg-white/[0.11] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl">
            <div className="min-w-[820px] space-y-2">
              <div className="grid grid-cols-[115px_repeat(5,minmax(0,1fr))] gap-2 border-b border-white/15 pb-3 font-mono text-xs text-white">
                <div className="flex items-center gap-1.5 text-white/60">
                  <Clock className="size-3.5" />
                  <span>{lang === "ar" ? "الحصة" : "Period"}</span>
                </div>
                {algerianWeekDays.map((d) => (
                  <div key={d.iso} className="text-center font-semibold">
                    {lang === "ar" ? d.labelAr : d.labelEn}
                  </div>
                ))}
              </div>

              {MORNING_SLOTS.map((slot) => (
                <div key={slot.start} className="grid grid-cols-[115px_repeat(5,minmax(0,1fr))] gap-2 items-stretch">
                  <div className="flex items-center font-mono text-[11px] font-semibold text-white/75">
                    {slot.label}
                  </div>
                  {algerianWeekDays.map((day) => {
                    const matches = roleSchedule.filter((r) => {
                      if (r.starts_at.slice(0, 10) !== day.iso) return false;
                      const s = r.starts_at.slice(11, 16);
                      const e = r.ends_at.slice(11, 16);
                      return s < slot.end && e > slot.start;
                    });
                    const item = matches[0];
                    if (!item) {
                      return <div key={day.iso} className="min-h-14 rounded-xl border border-white/[0.06] bg-white/[0.02]" />;
                    }
                    const theme = USAGE_THEMES[item.usage] || USAGE_THEMES.cours_regulier;
                    return (
                      <button
                        key={day.iso}
                        type="button"
                        onClick={() => setActiveQrRes(item)}
                        className={`min-h-14 rounded-xl p-2 text-start transition-all flex flex-col justify-between ${theme.blockStyle}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[11px] font-bold">{item.room_code}</span>
                          {matches.length > 1 && (
                            <span className="rounded bg-black/30 px-1 text-[9px] font-mono">+{matches.length - 1}</span>
                          )}
                        </div>
                        <span className="text-[11px] font-medium truncate">{item.motive}</span>
                      </button>
                    );
                  })}
                </div>
              ))}

              <div className="grid grid-cols-[115px_1fr] gap-2 py-1">
                <div className="font-mono text-[10px] text-amber-300/80 font-semibold">12:30 – 13:00</div>
                <div className="rounded-lg border border-dashed border-amber-300/25 bg-amber-400/[0.06] py-1 text-center font-mono text-[10px] text-amber-200/85">
                  {t.lunchRow}
                </div>
              </div>

              {AFTERNOON_SLOTS.map((slot) => (
                <div key={slot.start} className="grid grid-cols-[115px_repeat(5,minmax(0,1fr))] gap-2 items-stretch">
                  <div className="flex items-center font-mono text-[11px] font-semibold text-white/75">
                    {slot.label}
                  </div>
                  {algerianWeekDays.map((day) => {
                    const matches = roleSchedule.filter((r) => {
                      if (r.starts_at.slice(0, 10) !== day.iso) return false;
                      const s = r.starts_at.slice(11, 16);
                      const e = r.ends_at.slice(11, 16);
                      return s < slot.end && e > slot.start;
                    });
                    const item = matches[0];
                    if (!item) {
                      return <div key={day.iso} className="min-h-14 rounded-xl border border-white/[0.06] bg-white/[0.02]" />;
                    }
                    const theme = USAGE_THEMES[item.usage] || USAGE_THEMES.cours_regulier;
                    return (
                      <button
                        key={day.iso}
                        type="button"
                        onClick={() => setActiveQrRes(item)}
                        className={`min-h-14 rounded-xl p-2 text-start transition-all flex flex-col justify-between ${theme.blockStyle}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[11px] font-bold">{item.room_code}</span>
                          {matches.length > 1 && (
                            <span className="rounded bg-black/30 px-1 text-[9px] font-mono">+{matches.length - 1}</span>
                          )}
                        </div>
                        <span className="text-[11px] font-medium truncate">{item.motive}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeQrRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setActiveQrRes(null)}>
          <div
            className="w-full max-w-sm rounded-2xl border border-white/25 bg-black/70 p-6 text-center text-white shadow-2xl backdrop-blur-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rounded-xl bg-white p-3 mx-auto inline-block">
              <QRCodeView value={`${window.location.origin}/verify/${activeQrRes.qr_token}`} size={164} />
            </div>
            <div>
              <p className="font-mono text-sm font-bold">{activeQrRes.qr_token}</p>
              <p className="text-xs text-white/70">
                {activeQrRes.room_code} · {fmtDateTime(activeQrRes.starts_at)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveQrRes(null)}
              className="w-full rounded-lg bg-white py-2 text-xs font-bold text-[#0B141A]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}