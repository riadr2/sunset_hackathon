import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Building2,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderOpen,
  Layers,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { RoomModal } from "@/features/rooms/components/RoomModal";
import { BookingDialog } from "@/features/reservations/components/BookingDialog";
import { TicketDialog } from "@/features/tickets/components/TicketDialog";
import { api } from "@/shared/lib/api-client";
import { fmtDateTime, fmtTime } from "@/shared/lib/format";
import { buildingLabel, floorLabel, spaceTypeLabel } from "@/shared/lib/labels";
import { reservationKeys, roomKeys } from "@/shared/lib/query-keys";
import { QRCodeView } from "@/shared/ui/qrcode";
import { MANAGER_ROLES, type RankedRoom, type Reservation } from "@/shared/types/api";
import { useSession } from "@/stores/session";

type StudioTab = "tree" | "matrix" | "my_schedule" | "arbitrage";

const TIME_SLOTS = [
  { start: "08:00", end: "09:30", label: "08:00 – 09:30" },
  { start: "09:45", end: "11:15", label: "09:45 – 11:15" },
  { start: "11:30", end: "13:00", label: "11:30 – 13:00" },
  { start: "14:00", end: "15:30", label: "14:00 – 15:30" },
  { start: "15:45", end: "17:15", label: "15:45 – 17:15" },
];

const USAGE_THEMES: Record<string, { blockStyle: string }> = {
  cours_regulier: {
    blockStyle: "border-l-2 border-emerald-400 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30",
  },
  examen: {
    blockStyle: "border-l-2 border-rose-400 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30",
  },
  evenement: {
    blockStyle: "border-l-2 border-sky-400 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30",
  },
  reunion: {
    blockStyle: "border-l-2 border-amber-400 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30",
  },
  usage_libre: {
    blockStyle: "border-l-2 border-teal-300 bg-teal-400/20 text-teal-100 hover:bg-teal-400/30",
  },
};

const COPY = {
  en: {
    title: "Campus Hierarchy & Scheduling Studio",
    sub: "Faculty → Department → Bloc → Room tree across Badji Mokhtar – Annaba (Sidi Amar).",
    tabTree: "Campus Tree",
    tabMatrix: "Availability Matrix",
    tabMySchedule: "My Schedule",
    tabArbitrage: "Priority Disputes",
    allFaculties: "All Faculties",
    allDepts: "All Departments",
    allBlocs: "All Blocs",
    search: "Filter room, bloc, dept...",
    addClassroom: "Add Classroom",
    expandAll: "Expand all",
    collapseAll: "Collapse all",
    viewMatrix: "Matrix",
    book: "Book",
    inspect: "Inspect",
    emptySlotBook: "Click to book this slot",
    roomDetails: "Space Sheet & Specifications",
    qrPass: "Room Access Pass (QR)",
    cancelBooking: "Cancel Reservation",
    disputesTitle: "Priority Clashes (Arbitrage)",
    disputesSub: "Review and reassign spaces when courses or exams conflict with lower-priority bookings.",
    incomingPriority: "Incoming Priority Booking",
    currentOccupant: "Current Occupant (To Relocate)",
    approveRelocate: "Approve & Relocate",
    rejectRequest: "Decline Request",
    reasonRequired: "Resolution justification...",
  },
  ar: {
    title: "هيكلة القاعات واستوديو الحجز",
    sub: "شجرة القاعات: الكلية ← القسم ← الجناح ← القاعة عبر القطب الجامعي سيدي عمار.",
    tabTree: "شجرة القاعات",
    tabMatrix: "مصفوفة التوفر",
    tabMySchedule: "جدولي الأكاديمي",
    tabArbitrage: "نزاعات الأولوية",
    allFaculties: "جميع الكليات",
    allDepts: "جميع الأقسام",
    allBlocs: "جميع الأجنحة",
    search: "تصفية القاعات والأقسام...",
    addClassroom: "إضافة قاعة",
    expandAll: "فتح الكل",
    collapseAll: "طي الكل",
    viewMatrix: "المصفوفة",
    book: "حجز",
    inspect: "تفاصيل",
    emptySlotBook: "انقر لحجز هذه الفترة",
    roomDetails: "البطاقة التقنية والمواصفات",
    qrPass: "تصريح الدخول (QR)",
    cancelBooking: "إلغاء الحجز",
    disputesTitle: "نزاعات الأولوية (التحكيم)",
    disputesSub: "مراجعة وتوزيع القاعات عند تعارض الامتحانات أو الدروس مع الأنشطة الأقل أولوية.",
    incomingPriority: "الطلب ذو الأولوية الوارد",
    currentOccupant: "الحجز الحالي (المراد نقله)",
    approveRelocate: "موافقة ونقل مع اقتراح بدائل",
    rejectRequest: "رفض الطلب",
    reasonRequired: "تعليل القرار...",
  },
};

export default function BookingStudioPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];
  const isManager = user ? MANAGER_ROLES.includes(user.role) : false;

  const [activeTab, setActiveTab] = useState<StudioTab>("tree");
  const [selectedFaculty, setSelectedFaculty] = useState("");
  const [selectedDept, setSelectedDept] = useState("");
  const [selectedBld, setSelectedBld] = useState("");
  const [q, setQ] = useState("");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Tree open/close state (Faculties open by default; Departments/Blocs open on click or Expand All)
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({
    "fac:Faculté de Technologie": true,
    "fac:Faculté des Sciences": true,
    "fac:Faculté des Sciences de la Terre": true,
    "fac:Services Centraux": true,
  });

  const [bookingCtx, setBookingCtx] = useState<{ room: RankedRoom; date: string; time: string } | null>(null);
  const [inspectRoom, setInspectRoom] = useState<RankedRoom | null>(null);
  const [ticketRoom, setTicketRoom] = useState<{ code: string; name: string } | null>(null);
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [activeQrRes, setActiveQrRes] = useState<Reservation | null>(null);
  const [arbitrageMotifs, setArbitrageMotifs] = useState<Record<number, string>>({});

  // Fetch all rooms once & build live tree + client-instant filtering
  const { data: searchRes } = useQuery({
    queryKey: roomKeys.search({ studioAll: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const { data: allReservations } = useQuery({
    queryKey: reservationKeys.list({ matrixDate: selectedDate }),
    queryFn: () => api.reservations(),
    refetchInterval: 15_000,
  });

  const allRooms = searchRes?.data.rooms ?? [];
  const reservations = allReservations ?? [];

  // Derive available Faculties, Departments & Blocs directly from live rooms
  const facultyOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of allRooms) {
      const f = r.faculty || "Faculté de Technologie";
      map.set(f, (map.get(f) || 0) + 1);
    }
    return Array.from(map.entries()).map(([faculty, count]) => ({ faculty, count }));
  }, [allRooms]);

  const availableDepts = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRooms) {
      if (selectedFaculty && (r.faculty || "Faculté de Technologie") !== selectedFaculty) continue;
      if (r.department) set.add(r.department);
    }
    return Array.from(set).sort();
  }, [allRooms, selectedFaculty]);

  const availableBlocs = useMemo(() => {
    const map = new Map<string, { code: string; label: string; count: number }>();
    for (const r of allRooms) {
      if (selectedFaculty && (r.faculty || "Faculté de Technologie") !== selectedFaculty) continue;
      if (selectedDept && r.department !== selectedDept) continue;
      const cur = map.get(r.building_code);
      if (cur) cur.count += 1;
      else map.set(r.building_code, { code: r.building_code, label: r.bloc || buildingLabel(r.building_code, lang), count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [allRooms, selectedFaculty, selectedDept, lang]);

  // Apply instantaneous cascading filters
  const filteredRooms = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return allRooms.filter((r) => {
      const fac = r.faculty || "Faculté de Technologie";
      if (selectedFaculty && fac !== selectedFaculty) return false;
      if (selectedDept && r.department !== selectedDept) return false;
      if (selectedBld && r.building_code !== selectedBld) return false;
      if (needle) {
        const hay = `${r.code} ${r.name} ${r.department} ${r.bloc || ""} ${fac}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [allRooms, selectedFaculty, selectedDept, selectedBld, q]);

  // Build strict 4-level Python-style Tree: Faculty -> Department -> Bloc -> Rooms
  const treeData = useMemo(() => {
    type BlocNode = { bldCode: string; label: string; rooms: RankedRoom[] };
    type DeptNode = { name: string; count: number; blocs: Map<string, BlocNode> };
    type FacNode = { name: string; count: number; depts: Map<string, DeptNode> };

    const facs = new Map<string, FacNode>();
    for (const r of filteredRooms) {
      const facName = r.faculty || "Faculté de Technologie";
      const deptName = r.department || "Général";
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
  }, [filteredRooms, lang]);

  // Flat grouped list for compact Availability Matrix headers
  const matrixGroups = useMemo(() => {
    const groups: { key: string; label: string; rooms: RankedRoom[] }[] = [];
    const idx = new Map<string, number>();
    for (const r of filteredRooms) {
      const fac = r.faculty || "Faculté de Technologie";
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
  }, [filteredRooms, lang]);

  const toggleNode = (key: string) =>
    setOpenNodes((prev) => ({ ...prev, [key]: !prev[key] }));

  const expandAllTree = (expand: boolean) => {
    const next: Record<string, boolean> = {};
    for (const f of treeData) {
      next[`fac:${f.name}`] = expand;
      for (const d of f.depts) {
        next[`dept:${f.name}:${d.name}`] = expand;
        for (const b of d.blocs) {
          next[`bloc:${f.name}:${d.name}:${b.label}`] = expand;
        }
      }
    }
    setOpenNodes(next);
  };

  // Auto-open matching nodes if user typed search or selected a specific dept/bloc
  const isFiltering = !!(selectedDept || selectedBld || q.trim());

  const dayReservations = reservations.filter(
    (r) =>
      ["confirmee", "demandee", "arbitrage"].includes(r.status) &&
      r.starts_at.slice(0, 10) === selectedDate
  );

  const myBookings = reservations.filter((r) => r.demandeur === user?.login);
  const priorityDisputes = reservations.filter((r) => r.status === "arbitrage");

  const cancelMut = useMutation({
    mutationFn: (id: number) => api.decideReservation(id, "annulee", "Cancelled by user"),
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم إلغاء الحجز" : "Reservation cancelled");
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
  });

  const decideDisputeMut = useMutation({
    mutationFn: (p: { id: number; decision: string; motif: string }) =>
      api.decideReservation(p.id, p.decision, p.motif),
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم حفظ قرار التحكيم" : "Arbitrage decision executed");
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Execution error"),
  });

  const createRoomMut = useMutation({
    mutationFn: (body: any) => api.createRoom(body),
    onSuccess: (rm) => {
      toast.success(`Room ${rm.code} added`);
      void qc.invalidateQueries({ queryKey: roomKeys.all });
      setCreateRoomOpen(false);
    },
  });

  const shiftDay = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  return (
    <div className="space-y-5 pb-12">
      {/* ================= HEADER & TABS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
          <p className="text-xs text-white/70">{t.sub}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/20 bg-white/[0.10] p-1.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)] backdrop-blur-2xl text-xs">
          {(
            [
              ["tree", t.tabTree],
              ["matrix", t.tabMatrix],
              ["my_schedule", `${t.tabMySchedule} (${myBookings.length})`],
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

          {isManager && (
            <button
              type="button"
              onClick={() => setActiveTab("arbitrage")}
              className={`relative rounded-xl px-3.5 py-1.5 font-medium transition-all ${
                activeTab === "arbitrage"
                  ? "bg-white text-[#0B141A] font-semibold shadow-sm"
                  : "text-white/80 hover:text-white"
              }`}
            >
              <span>{t.tabArbitrage}</span>
              {priorityDisputes.length > 0 && (
                <span className="ms-1.5 rounded-full bg-rose-500 px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                  {priorityDisputes.length}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ================= CASCADING HIERARCHY FILTER BAR ================= */}
      {(activeTab === "tree" || activeTab === "matrix") && (
        <div className="space-y-3 rounded-2xl border border-white/20 bg-white/[0.12] p-4 backdrop-blur-2xl text-xs">
          {/* Level 1: Faculty Selector Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedFaculty("");
                setSelectedDept("");
                setSelectedBld("");
              }}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                selectedFaculty === ""
                  ? "bg-white text-[#0B141A] font-semibold"
                  : "border border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/15"
              }`}
            >
              {t.allFaculties} <span className="font-mono opacity-65 ms-1">({allRooms.length})</span>
            </button>
            {facultyOptions.map((f) => (
              <button
                key={f.faculty}
                type="button"
                onClick={() => {
                  setSelectedFaculty(f.faculty);
                  setSelectedDept("");
                  setSelectedBld("");
                }}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  selectedFaculty === f.faculty
                    ? "bg-white text-[#0B141A] font-semibold"
                    : "border border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/15"
                }`}
              >
                {f.faculty} <span className="font-mono opacity-65 ms-1">({f.count})</span>
              </button>
            ))}
          </div>

          {/* Level 2 & 3: Cascading Department + Bloc + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedDept}
                onChange={(e) => {
                  setSelectedDept(e.target.value);
                  setSelectedBld("");
                }}
                className="rounded-xl border border-white/20 bg-[#12212B] px-3 py-1.5 text-white outline-none max-w-[220px]"
              >
                <option value="">{t.allDepts} ({availableDepts.length})</option>
                {availableDepts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={selectedBld}
                onChange={(e) => setSelectedBld(e.target.value)}
                className="rounded-xl border border-white/20 bg-[#12212B] px-3 py-1.5 text-white outline-none max-w-[240px]"
              >
                <option value="">{t.allBlocs} ({availableBlocs.length})</option>
                {availableBlocs.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.label} ({b.count})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-black/25 px-3 py-1.5">
                <Search className="size-3.5 text-white/50" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t.search}
                  className="bg-transparent text-xs text-white placeholder:text-white/40 outline-none w-36 sm:w-44"
                />
              </div>
            </div>

            {activeTab === "tree" ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => expandAllTree(true)}
                  className="rounded-lg border border-white/20 bg-white/[0.08] px-2.5 py-1.5 text-white/85 hover:bg-white/15"
                >
                  {t.expandAll}
                </button>
                <button
                  type="button"
                  onClick={() => expandAllTree(false)}
                  className="rounded-lg border border-white/20 bg-white/[0.08] px-2.5 py-1.5 text-white/85 hover:bg-white/15"
                >
                  {t.collapseAll}
                </button>
                {isManager && (
                  <button
                    type="button"
                    onClick={() => setCreateRoomOpen(true)}
                    className="rounded-lg bg-white px-3 py-1.5 font-semibold text-[#0B141A] hover:bg-slate-200"
                  >
                    + {t.addClassroom}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftDay(-1)}
                  className="rounded-lg border border-white/20 bg-white/[0.08] p-1.5 text-white hover:bg-white/15"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-lg border border-white/20 bg-white/[0.08] px-2.5 py-1.5 font-mono text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => shiftDay(1)}
                  className="rounded-lg border border-white/20 bg-white/[0.08] p-1.5 text-white hover:bg-white/15"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 1: PYTHON-STYLE 4-LEVEL INDENTED TREE ================= */}
      {activeTab === "tree" && (
        <div className="space-y-3 animate-tab-enter">
          {treeData.map((fac) => {
            const facKey = `fac:${fac.name}`;
            const facOpen = isFiltering || !!openNodes[facKey];

            return (
              <div
                key={fac.name}
                className="rounded-2xl border border-white/20 bg-white/[0.10] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl"
              >
                {/* LEVEL 1: FACULTY */}
                <button
                  type="button"
                  onClick={() => toggleNode(facKey)}
                  className="flex w-full items-center justify-between text-start group"
                >
                  <div className="flex items-center gap-2.5">
                    <ChevronDown
                      className={`size-4 text-teal-300 transition-transform duration-150 ${
                        facOpen ? "" : "-rotate-90 rtl:rotate-90"
                      }`}
                    />
                    <Building2 className="size-4 text-teal-200" />
                    <span className="text-sm sm:text-base font-semibold text-white group-hover:text-teal-200 transition-colors">
                      {fac.name}
                    </span>
                  </div>
                  <span className="rounded-full border border-white/15 bg-black/25 px-2.5 py-0.5 font-mono text-[11px] text-teal-200">
                    {fac.depts.length} depts · {fac.count} spaces
                  </span>
                </button>

                {/* LEVEL 2: DEPARTMENTS (Python-style indented vertical guide line) */}
                {facOpen && (
                  <div className="mt-3 ms-2 border-s border-white/20 ps-4 space-y-2.5">
                    {fac.depts.map((dept) => {
                      const deptKey = `dept:${fac.name}:${dept.name}`;
                      const deptOpen = isFiltering || !!openNodes[deptKey];

                      return (
                        <div key={dept.name}>
                          <button
                            type="button"
                            onClick={() => toggleNode(deptKey)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start hover:bg-white/[0.06] transition-colors"
                          >
                            <div className="flex items-center gap-2 text-xs">
                              <ChevronDown
                                className={`size-3.5 text-white/60 transition-transform duration-150 ${
                                  deptOpen ? "" : "-rotate-90 rtl:rotate-90"
                                }`}
                              />
                              {deptOpen ? (
                                <FolderOpen className="size-4 text-amber-300" />
                              ) : (
                                <Folder className="size-4 text-amber-300/80" />
                              )}
                              <span className="font-semibold text-white">{dept.name}</span>
                            </div>
                            <span className="font-mono text-[11px] text-white/60">
                              {dept.blocs.length} bloc(s) · {dept.count} rooms
                            </span>
                          </button>

                          {/* LEVEL 3: BLOCS / WINGS (Indented again) */}
                          {deptOpen && (
                            <div className="mt-1.5 ms-2.5 border-s border-white/15 ps-4 space-y-2">
                              {dept.blocs.map((bloc) => {
                                const blocKey = `bloc:${fac.name}:${dept.name}:${bloc.label}`;
                                const blocOpen = isFiltering || !!openNodes[blocKey];

                                return (
                                  <div key={bloc.label} className="rounded-xl border border-white/10 bg-black/20 p-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => toggleNode(blocKey)}
                                        className="flex flex-1 items-center gap-2 text-start text-xs hover:text-teal-200 transition-colors"
                                      >
                                        <ChevronDown
                                          className={`size-3.5 text-teal-300/75 transition-transform duration-150 ${
                                            blocOpen ? "" : "-rotate-90 rtl:rotate-90"
                                          }`}
                                        />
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

                                    {/* LEVEL 4: LEAF ROOMS (Indented inside Bloc) */}
                                    {blocOpen && (
                                      <div className="mt-2 ms-2 border-s border-white/15 ps-3.5 divide-y divide-white/[0.06]">
                                        {bloc.rooms.map((room) => (
                                          <div
                                            key={room.code}
                                            className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                                          >
                                            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                                              <span className="font-mono font-bold text-teal-300">{room.code}</span>
                                              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/85">
                                                {spaceTypeLabel(room.space_type, lang)}
                                              </span>
                                              <span className="text-white/65">
                                                {floorLabel(room.floor, lang)} · {room.capacity_nom} seats
                                              </span>
                                              <span
                                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                  room.status === "maintenance"
                                                    ? "bg-rose-500/25 text-rose-200"
                                                    : "bg-emerald-500/20 text-emerald-200"
                                                }`}
                                              >
                                                {room.status === "maintenance" ? "Maintenance" : "Operational"}
                                              </span>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                              <button
                                                type="button"
                                                disabled={room.status === "maintenance"}
                                                onClick={() =>
                                                  setBookingCtx({ room, date: selectedDate, time: "09:45" })
                                                }
                                                className="rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-40"
                                              >
                                                {t.book}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setInspectRoom(room)}
                                                className="rounded-md border border-white/20 bg-white/[0.06] px-2.5 py-1 text-[11px] text-white hover:bg-white/15"
                                              >
                                                {t.inspect}
                                              </button>
                                            </div>
                                          </div>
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

      {/* ================= TAB 2: AVAILABILITY MATRIX ================= */}
      {activeTab === "matrix" && (
        <div className="space-y-4 animate-tab-enter">
          <div className="overflow-x-auto rounded-2xl border border-white/20 bg-white/[0.10] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)] backdrop-blur-2xl">
            <div className="min-w-[920px] space-y-4">
              <div className="grid grid-cols-12 gap-2 border-b border-white/15 pb-3 font-mono text-[11px] text-white/75">
                <div className="col-span-2 font-semibold text-white">Room / Floor</div>
                {TIME_SLOTS.map((slot) => (
                  <div key={slot.start} className="col-span-2 text-center font-semibold">
                    {slot.label}
                  </div>
                ))}
              </div>

              {matrixGroups.map((grp) => (
                <div key={grp.key} className="space-y-1">
                  <div className="rounded-lg bg-black/25 px-3 py-1.5 text-xs font-medium text-teal-200">
                    {grp.label} <span className="font-mono text-white/50 ms-2">({grp.rooms.length})</span>
                  </div>

                  <div className="divide-y divide-white/10 ps-2">
                    {grp.rooms.map((room) => {
                      const isMaint = room.status === "maintenance";
                      return (
                        <div key={room.code} className="grid grid-cols-12 gap-2 py-2 items-center">
                          <div
                            onClick={() => setInspectRoom(room)}
                            className="col-span-2 cursor-pointer select-none space-y-0.5 pe-2 hover:opacity-80"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-white">{room.code}</span>
                              <span className="rounded bg-white/10 px-1 py-0.2 text-[9px] text-white/80">
                                {room.capacity_nom}p
                              </span>
                            </div>
                            <p className="text-[10px] text-white/60 truncate">{floorLabel(room.floor, lang)}</p>
                          </div>

                          {TIME_SLOTS.map((slot) => {
                            if (isMaint) {
                              return (
                                <div
                                  key={slot.start}
                                  className="col-span-2 h-10 rounded-lg border border-rose-400/30 bg-rose-500/15 text-[10px] text-rose-200 flex items-center justify-center font-mono"
                                >
                                  MAINTENANCE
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
                                  onClick={() => setActiveQrRes(booking)}
                                  className={`col-span-2 h-10 rounded-lg p-1.5 text-[10px] cursor-pointer transition-all overflow-hidden flex flex-col justify-between ${theme.blockStyle}`}
                                >
                                  <span className="font-semibold truncate leading-tight">{booking.motive}</span>
                                  <span className="font-mono text-[9px] opacity-80 truncate">
                                    {booking.teacher || booking.demandeur}
                                  </span>
                                </div>
                              );
                            }

                            return (
                              <button
                                key={slot.start}
                                type="button"
                                onClick={() => setBookingCtx({ room, date: selectedDate, time: slot.start })}
                                className="col-span-2 h-10 rounded-lg border border-dashed border-white/10 bg-white/[0.02] hover:border-emerald-400/60 hover:bg-emerald-500/15 text-white/20 hover:text-emerald-200 flex items-center justify-center text-xs font-mono transition-colors"
                                title={t.emptySlotBook}
                              >
                                +
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: MY SCHEDULE ================= */}
      {activeTab === "my_schedule" && (
        <div className="space-y-4 animate-tab-enter">
          <div className="rounded-2xl border border-white/20 bg-white/[0.12] p-5 backdrop-blur-2xl">
            <h2 className="text-base font-semibold text-white mb-3">
              {t.tabMySchedule} ({myBookings.length})
            </h2>

            {myBookings.length === 0 ? (
              <p className="py-8 text-center text-xs text-white/60">No active bookings.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {myBookings.map((res) => (
                  <div key={res.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs text-white">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-white">#{res.id}</span>
                        <span className="font-mono text-teal-300 font-semibold">{res.room_code}</span>
                        <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-semibold uppercase">
                          {res.status}
                        </span>
                      </div>
                      <p className="font-medium text-white/90">{res.motive}</p>
                      <p className="font-mono text-[11px] text-white/60">
                        {fmtDateTime(res.starts_at)} &rarr; {fmtTime(res.ends_at)} · {res.effectif} seats
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveQrRes(res)}
                        className="rounded-lg border border-white/20 bg-white/[0.08] px-3 py-1.5 font-semibold text-white hover:bg-white/15"
                      >
                        {t.qrPass}
                      </button>

                      {res.status !== "annulee" && (
                        <button
                          type="button"
                          onClick={() => cancelMut.mutate(res.id)}
                          className="rounded-lg border border-rose-300/30 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/25"
                        >
                          {t.cancelBooking}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 4: PRIORITY ARBITRAGE ================= */}
      {activeTab === "arbitrage" && isManager && (
        <div className="space-y-5 animate-tab-enter">
          <div className="rounded-2xl border border-amber-300/40 bg-amber-400/[0.12] p-5 backdrop-blur-2xl space-y-4">
            <div className="flex items-center gap-2.5 border-b border-white/15 pb-3">
              <AlertTriangle className="size-5 text-amber-300" />
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-amber-200">{t.disputesTitle}</h2>
                <p className="text-xs text-white/70">{t.disputesSub}</p>
              </div>
            </div>

            {priorityDisputes.length === 0 ? (
              <p className="py-6 text-center text-xs text-white/60">No pending priority clashes.</p>
            ) : (
              <div className="space-y-4">
                {priorityDisputes.map((duel) => {
                  const displaced = reservations.find((r) => r.id === duel.displaced_reservation_id);
                  return (
                    <div key={duel.id} className="rounded-xl border border-white/20 bg-black/35 p-4 space-y-3 text-xs">
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/15 p-3 space-y-1">
                          <span className="font-mono text-[10px] uppercase font-bold text-emerald-300">
                            {t.incomingPriority} ({duel.usage})
                          </span>
                          <p className="font-bold text-white text-sm">#{duel.id} · {duel.motive}</p>
                          <p className="text-white/80">{duel.demandeur} ({duel.effectif} seats)</p>
                          <p className="font-mono text-white/60">{fmtDateTime(duel.starts_at)}</p>
                        </div>

                        <div className="rounded-lg border border-amber-400/30 bg-amber-500/15 p-3 space-y-1">
                          <span className="font-mono text-[10px] uppercase font-bold text-amber-300">
                            {t.currentOccupant} ({displaced?.usage || "meeting"})
                          </span>
                          <p className="font-bold text-white text-sm">
                            #{displaced?.id || duel.displaced_reservation_id} · {displaced?.motive || "Current Booking"}
                          </p>
                          <p className="text-white/80">{displaced?.demandeur || "Occupant"}</p>
                          <p className="font-mono text-white/60">{displaced ? fmtDateTime(displaced.starts_at) : "Same slot"}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-2">
                        <input
                          placeholder={t.reasonRequired}
                          value={arbitrageMotifs[duel.id] || ""}
                          onChange={(e) => setArbitrageMotifs({ ...arbitrageMotifs, [duel.id]: e.target.value })}
                          className="flex-1 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              decideDisputeMut.mutate({
                                id: duel.id,
                                decision: "confirmee",
                                motif: arbitrageMotifs[duel.id] || "Priority approved by administration",
                              })
                            }
                            className="rounded-lg bg-emerald-400 px-4 py-1.5 font-bold text-[#0B141A] hover:bg-emerald-300"
                          >
                            {t.approveRelocate}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              decideDisputeMut.mutate({ id: duel.id, decision: "refusee", motif: arbitrageMotifs[duel.id] || "Declined" })
                            }
                            className="rounded-lg border border-rose-300/30 bg-rose-500/20 px-3 py-1.5 font-semibold text-rose-200"
                          >
                            {t.rejectRequest}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= ROOM INSPECTOR DRAWER ================= */}
      {inspectRoom && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setInspectRoom(null)}>
          <div
            className="w-full max-w-md bg-[#0D1822]/95 border-s border-white/20 p-6 text-white shadow-2xl backdrop-blur-2xl space-y-5 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-white/15 pb-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-teal-300">
                  {inspectRoom.faculty} › {inspectRoom.bloc}
                </p>
                <h2 className="font-mono text-2xl font-bold text-white mt-0.5">{inspectRoom.code}</h2>
                <p className="text-xs text-white/70">{inspectRoom.department} · {floorLabel(inspectRoom.floor, lang)}</p>
              </div>
              <button type="button" onClick={() => setInspectRoom(null)} className="rounded p-1 text-white/60 hover:text-white">
                <X className="size-5" />
              </button>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-teal-200/80">{t.roomDetails}</h3>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                  <span className="block text-[10px] text-white/50 uppercase">Capacity (Demo)</span>
                  <span className="font-bold text-white">{inspectRoom.capacity_nom} / {inspectRoom.capacity_max}</span>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                  <span className="block text-[10px] text-white/50 uppercase">Area &amp; Year</span>
                  <span className="font-bold text-white">{inspectRoom.surface_m2} m² ({inspectRoom.built_year})</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(inspectRoom.equipment).map(([k, ok]) => (
                  <div key={k} className="flex items-center justify-between rounded-lg border border-white/10 bg-black/20 p-2">
                    <span className="text-white/80">{k.toUpperCase()}</span>
                    <span className={ok ? "font-bold text-emerald-300" : "text-white/40"}>{ok ? "✓ Ready" : "—"}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-xl border border-white/15 bg-black/25 p-4">
              <div className="rounded-lg bg-white p-1.5">
                <QRCodeView value={`${window.location.origin}/salles/${inspectRoom.code}/porte`} size={96} />
              </div>
              <div className="space-y-1 text-xs">
                <p className="font-mono font-bold text-white">PUBLIC DOOR KIOSK</p>
                <p className="text-[11px] text-white/60">Scan on door to inspect live schedule</p>
                <button
                  type="button"
                  onClick={() => window.open(`/salles/${inspectRoom.code}/porte`, "_blank")}
                  className="font-semibold text-teal-300 hover:underline"
                >
                  Open Door Page &rarr;
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-white/15 pt-4">
              <button
                type="button"
                onClick={() => {
                  setBookingCtx({ room: inspectRoom, date: selectedDate, time: "09:45" });
                  setInspectRoom(null);
                }}
                className="flex-1 rounded-lg bg-white py-2 text-xs font-bold text-[#0B141A] hover:bg-slate-200"
              >
                Request Space
              </button>
              <button
                type="button"
                onClick={() => {
                  setTicketRoom({ code: inspectRoom.code, name: inspectRoom.name });
                  setInspectRoom(null);
                }}
                className="rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
              >
                Report Fault
              </button>
            </div>
          </div>
        </div>
      )}

      {bookingCtx && (
        <BookingDialog
          room={bookingCtx.room}
          initialDate={bookingCtx.date}
          initialTime={bookingCtx.time}
          onClose={() => setBookingCtx(null)}
        />
      )}

      {ticketRoom && <TicketDialog room={ticketRoom} onClose={() => setTicketRoom(null)} />}

      {createRoomOpen && (
        <RoomModal
          onClose={() => setCreateRoomOpen(false)}
          onSubmit={(data) => createRoomMut.mutate(data)}
          title="Add Classroom (SA-02)"
        />
      )}

      {activeQrRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setActiveQrRes(null)}>
          <div
            className="w-full max-w-sm rounded-2xl border border-white/25 bg-[#0D1822] p-6 text-center text-white shadow-2xl backdrop-blur-2xl space-y-4"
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