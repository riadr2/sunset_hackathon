import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Building2,
  Database,
  Download,
  Edit2,
  FileText,
  Plus,
  Search,
  Shield,
  Sliders,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDateTime, fmtDzd, fmtNum } from "@/shared/lib/format";
import { floorLabel, spaceTypeLabel } from "@/shared/lib/labels";
import { roomKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import type { PriorityRule, RankedRoom } from "@/shared/types/api";
import { useSession } from "@/stores/session";

type VaultTab = "spaces" | "buildings" | "users" | "exams" | "reports" | "rules" | "backup";

const SPACE_OPTIONS = [
  { value: "amphi", label: "Lecture Hall (Amphi)" },
  { value: "td", label: "TD Classroom" },
  { value: "tp", label: "TP Practical Lab" },
  { value: "labo", label: "Research Lab" },
  { value: "reunion", label: "Meeting Room" },
  { value: "visio", label: "Video Conference" },
  { value: "sport", label: "Sports Hall" },
];

const ROLES = [
  { value: "A1", label: "A1 · Student (Étudiant)" },
  { value: "A2", label: "A2 · Teacher (Enseignant)" },
  { value: "A3", label: "A3 · Staff (Personnel ATS)" },
  { value: "N1", label: "N1 · Dept. Head (Chef Dépt)" },
  { value: "N2", label: "N2 · Dean (Doyen)" },
  { value: "N3", label: "N3 · Rectorate (Rectorat)" },
  { value: "N4", label: "N4 · Lab Director (Dir. Labo)" },
];

const COPY = {
  fr: {
    title: "Patrimoine & Rapports",
    sub: "Gouvernance du référentiel : salles, bâtiments, comptes, rapports PDF/CSV, règles N3 et simulateur API.",
    tabSpaces: "Salles & Labos",
    tabBuildings: "Bâtiments & Plans",
    tabUsers: "Comptes & Annuaire",
    tabReports: "Rapports (M7/M8)",
    tabRules: "Priorités & Audit",
    tabBackup: "Sauvegarde JSON",
    addSpace: "Ajouter salle",
    editSpace: "Modifier salle",
    addUnit: "Ajouter unité",
    editUnit: "Modifier unité",
    addUser: "Créer compte",
    editUser: "Modifier compte",
    closeForm: "Annuler",
    searchPh: "Rechercher...",
    code: "Code",
    name: "Nom",
    type: "Type",
    building: "Bâtiment",
    floor: "Niveau",
    capacity: "Capacité",
    department: "Département",
    actions: "Actions",
    edit: "Modifier",
    delete: "Supprimer",
    confirmDelete: "Confirmer la suppression de",
    uploadPlan: "Déposer plan (PDF/DWG)",
    annualPdf: "Rapport Annuel PDF (PA-04)",
    occPdf: "Occupation PDF (CA-05)",
    occCsv: "Export CSV",
    peakTitle: "Heures de pointe du campus (M7)",
    priorityTitle: "Hiérarchie des priorités (RE-04)",
    readOnlyN3: "Lecture seule (Rectorat N3 requis)",
    auditTitle: "Journal d'audit horodaté",
    backupTitle: "Sauvegarde & Restauration JSON",
    backupSub: "Exportez la configuration complète ou restaurez un jeu de données.",
    downloadBackup: "Télécharger Config (JSON)",
    uploadRestore: "Restaurer depuis JSON",
    restoring: "Restauration...",
    apiClient: "Client de test API R2 (EDT) & R6",
    checkAvail: "Vérifier disponibilité (AP-01)",
    bookR2: "Réserver via API (AP-02)",
    budgetMock: "Mock budgétaire R7 MGx (MA-06)",
    runBudget: "Valider devis",
  },
  en: {
    title: "Campus Vault",
    sub: "Full institutional governance: manage rooms, buildings, user accounts, occupancy reports, and database backups.",
    tabSpaces: "Classrooms & Labs",
    tabBuildings: "Buildings & Blocs",
    tabUsers: "Accounts & Directory",
    tabReports: "Reports & Analytics",
    tabRules: "Rules & Audit",
    tabBackup: "Backup & Restore",
    addSpace: "Add Classroom",
    editSpace: "Edit Classroom",
    addUnit: "Add Building / Bloc",
    editUnit: "Edit Building / Bloc",
    addUser: "Create Account",
    editUser: "Edit Account",
    closeForm: "Cancel",
    searchPh: "Search...",
    code: "Code",
    name: "Name",
    type: "Type",
    building: "Building",
    floor: "Floor",
    capacity: "Capacity",
    department: "Department",
    actions: "Actions",
    edit: "Edit",
    delete: "Delete",
    confirmDelete: "Are you sure you want to delete",
    uploadPlan: "Upload Plan (PDF/DWG)",
    annualPdf: "Annual Asset PDF",
    occPdf: "Occupancy PDF",
    occCsv: "Export CSV",
    peakTitle: "Campus Peak Lecture Hours",
    priorityTitle: "Booking Priority Hierarchy",
    readOnlyN3: "Read-only (Rectorate N3 required to edit)",
    auditTitle: "Timestamped Audit Trail",
    backupTitle: "Campus Database Backup & Restore",
    backupSub: "Export the full campus configuration to JSON, or restore from a file to set up the system from scratch.",
    downloadBackup: "Download Campus Config (JSON)",
    uploadRestore: "Restore from JSON File",
    restoring: "Restoring database...",
    apiClient: "External Timetable & Event API Test",
    checkAvail: "Check Availability",
    bookR2: "Book via Timetable API",
    budgetMock: "Maintenance Budget Pre-Check",
    runBudget: "Validate Quote",
  },
  ar: {
    title: "خزينة الحرم والربط",
    sub: "الإدارة المؤسسية الشاملة: تسيير القاعات، المباني، حسابات المستخدمين، تقارير الإشغال والنسخ الاحتياطي.",
    tabSpaces: "القاعات والمخابر",
    tabBuildings: "المباني والأجنحة",
    tabUsers: "الحسابات والدليل",
    tabReports: "التقارير والإحصائيات",
    tabRules: "الأولويات والسجل",
    tabBackup: "النسخ الاحتياطي",
    addSpace: "إضافة قاعة",
    editSpace: "تعديل قاعة",
    addUnit: "إضافة جناح / مبنى",
    editUnit: "تعديل جناح / مبنى",
    addUser: "إنشاء حساب",
    editUser: "تعديل حساب",
    closeForm: "إلغاء",
    searchPh: "بحث...",
    code: "الرمز",
    name: "الاسم",
    type: "النوع",
    building: "المبنى",
    floor: "الطابق",
    capacity: "السعة",
    department: "القسم",
    actions: "العمليات",
    edit: "تعديل",
    delete: "حذف",
    confirmDelete: "هل أنت متأكد من حذف",
    uploadPlan: "رفع مخطط (PDF/DWG)",
    annualPdf: "التقرير السنوي PDF",
    occPdf: "تقرير الإشغال PDF",
    occCsv: "تصدير CSV",
    peakTitle: "ساعات الذروة بالقطب الجامعي",
    priorityTitle: "سلم أولويات الحجز",
    readOnlyN3: "للقراءة فقط (التعديل مخصص لرئاسة الجامعة N3)",
    auditTitle: "سجل العمليات المؤرخ",
    backupTitle: "النسخ الاحتياطي واستعادة البيانات",
    backupSub: "تصدير كامل إعدادات الحرم إلى ملف JSON، أو الاستيراد لتهيئة النظام من الصفر.",
    downloadBackup: "تحميل النسخة الاحتياطية (JSON)",
    uploadRestore: "استعادة من ملف JSON",
    restoring: "جاري الاستعادة...",
    apiClient: "اختبار واجهة ربط الجداول والتظاهرات",
    checkAvail: "فحص التوفر",
    bookR2: "حجز عبر واجهة الجداول",
    budgetMock: "محاكي اعتماد ميزانية الصيانة",
    runBudget: "فحص المبلغ",
  },
};

export default function CampusVaultPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];
  const isRectorat = user?.role === "N3" || user?.role === "SUP";

  const [tab, setTab] = useState<VaultTab>("spaces");
  const [q, setQ] = useState("");

  // Smooth INLINE Room Editor state
  const [spacePage, setSpacePage] = useState(0);
  const [spaceTypeFilter, setSpaceTypeFilter] = useState("");
  const [spaceBldFilter, setSpaceBldFilter] = useState("");
  const [spaceStatusFilter, setSpaceStatusFilter] = useState<"" | "disponible" | "maintenance">("");
  const [editingRoomCode, setEditingRoomCode] = useState<string | null>(null);
  const [rCode, setRCode] = useState("");
  const [rName, setRName] = useState("");
  const [rType, setRType] = useState("td");
  const [rBld, setRBld] = useState("BLOC-A");
  const [rFloor, setRFloor] = useState(0);
  const [rNom, setRNom] = useState(40);
  const [rMax, setRMax] = useState(46);
  const [rDept, setRDept] = useState("Informatique");
  const [rArea, setRArea] = useState(55);
  const [rStatus, setRStatus] = useState<"disponible" | "maintenance">("disponible");
  const [rVp, setRVp] = useState(true);
  const [rTbi, setRTbi] = useState(false);
  const [rClim, setRClim] = useState(false);
  const [rPmr, setRPmr] = useState(false);
  const [rReseau, setRReseau] = useState(true);

  // Smooth INLINE Building Unit Editor state
  const [unitEditorOpen, setUnitEditorOpen] = useState(false);
  const [editingUnitCode, setEditingUnitCode] = useState<string | null>(null);
  const [uCode, setUCode] = useState("");
  const [uName, setUName] = useState("");
  const [uType, setUType] = useState("batiment");
  const [uFloors, setUFloors] = useState(3);
  const [uSurface, setUSurface] = useState(4500);
  const [uYear, setUYear] = useState(2008);
  const [uVal, setUVal] = useState(120000000);
  const [uAffect, setUAffect] = useState("");
  const [uCond, setUCond] = useState("Bon état");

  // Smooth INLINE User Editor state
  const [userEditorOpen, setUserEditorOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [uRole, setURole] = useState("A2");
  const [uFullName, setUFullName] = useState("");
  const [uLogin, setULogin] = useState("");
  const [uUserDept, setUUserDept] = useState("Informatique");
  const [uPassword, setUPassword] = useState("sunset-demo");
  const [uTotp, setUTotp] = useState(false);

  const [hoveredPeak, setHoveredPeak] = useState<any | null>(null);

  // Queries
  const { data: allRoomsRes } = useQuery({
    queryKey: roomKeys.search({ vaultRooms: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const { data: units = [] } = useQuery({
    queryKey: ["patrimoine-units"],
    queryFn: () => api.patrimoineUnits(),
  });

  const { data: buildings = [] } = useQuery({
    queryKey: ["buildings"],
    queryFn: () => api.buildings(),
  });

  const { data: vaultUsers = [] } = useQuery({
    queryKey: ["vault-users"],
    queryFn: () => api.vaultUsers(),
    enabled: tab === "users",
  });

  const { data: annualRep } = useQuery({
    queryKey: ["annual-report"],
    queryFn: () => api.annualReport(),
  });

  const { data: occRep } = useQuery({
    queryKey: ["occupancy-report"],
    queryFn: () => api.occupancyReport(),
  });

  const { data: proposalsData = [] } = useQuery({
    queryKey: ["exam-proposals"],
    queryFn: async () => {
      const res = await fetch("/api/v1/exams/proposals");
      return res.json() as Promise<any[]>;
    },
    enabled: tab === "exams",
  });

  const { data: rules = [] } = useQuery({
    queryKey: ["priority-rules"],
    queryFn: () => api.priorityRules(),
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ["audit-logs"],
    queryFn: () => api.auditLogs(80),
    enabled: tab === "rules",
    refetchInterval: 10_000,
  });

  const rooms = allRoomsRes?.data.rooms ?? [];

  const filteredRooms = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rooms.filter((r) => {
      if (spaceTypeFilter && r.space_type !== spaceTypeFilter) return false;
      if (spaceBldFilter && r.building_code !== spaceBldFilter) return false;
      if (spaceStatusFilter && r.status !== spaceStatusFilter) return false;
      if (needle) {
        return `${r.code} ${r.name} ${r.department} ${r.building_code} ${r.space_type}`.toLowerCase().includes(needle);
      }
      return true;
    });
  }, [rooms, q, spaceTypeFilter, spaceBldFilter, spaceStatusFilter]);

  const PAGE_SIZE = 12;
  const totalSpacePages = Math.max(1, Math.ceil(filteredRooms.length / PAGE_SIZE));
  const safeSpacePage = Math.min(spacePage, totalSpacePages - 1);
  const pagedRooms = filteredRooms.slice(safeSpacePage * PAGE_SIZE, (safeSpacePage + 1) * PAGE_SIZE);

  const spaceBldOptions = useMemo(() => {
    const codes = Array.from(new Set(rooms.map((r) => r.building_code))).sort();
    return [{ value: "", label: lang === "fr" ? "Tous bâtiments" : lang === "ar" ? "كل المباني" : "All buildings" }, ...codes.map((c) => ({ value: c, label: c }))];
  }, [rooms, lang]);

  const filteredUsers = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return vaultUsers;
    return vaultUsers.filter((u: any) =>
      `${u.name} ${u.login} ${u.role} ${u.department}`.toLowerCase().includes(needle)
    );
  }, [vaultUsers, q]);

  // Mutations
  const saveRoomMut = useMutation({
    mutationFn: async () => {
      const payload = {
        name: rName.trim(),
        space_type: rType,
        building_code: rBld,
        floor: Number(rFloor),
        capacity_nom: Number(rNom),
        capacity_max: Number(rMax),
        department: rDept.trim(),
        surface_m2: Number(rArea),
        status: rStatus,
        equipment: { vp: rVp, tbi: rTbi, clim: rClim, pmr: rPmr, reseau: rReseau },
      };
      if (editingRoomCode) {
        return api.patchRoom(editingRoomCode, payload);
      }
      return api.createRoom({
        ...payload,
        code: rCode.trim().toUpperCase(),
        manager: user?.name || "Mme L. Benali",
        status: rStatus,
        built_year: 2015,
      });
    },
    onSuccess: () => {
      toast.success(editingRoomCode ? "Room updated successfully" : "Room created successfully");
      setEditingRoomCode(null);
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || err.detail || "Room action failed"),
  });

  const deleteRoomMut = useMutation({
    mutationFn: (code: string) => api.deleteRoom(code),
    onSuccess: (res) => {
      toast.success(`Deleted room ${res.code}`);
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Could not delete room"),
  });

  const toggleRoomStatusMut = useMutation({
    mutationFn: ({ code, status }: { code: string; status: "disponible" | "maintenance" }) =>
      api.patchRoom(code, { status }),
    onSuccess: (updated) => {
      toast.success(`${updated.code} → ${updated.status}`);
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Action refusée"),
  });

  const saveUnitMut = useMutation({
    mutationFn: async () => {
      if (editingUnitCode) {
        return api.updateUnit(editingUnitCode, {
          name: uName.trim(),
          floors: Number(uFloors),
          surface_m2: Number(uSurface),
          built_year: Number(uYear),
          estimated_value_dzd: Number(uVal),
          affectation: uAffect.trim(),
          condition_state: uCond.trim(),
        });
      }
      return api.createUnit({
        code: uCode.trim().toUpperCase(),
        name: uName.trim(),
        unit_type: uType as any,
        floors: Number(uFloors),
        surface_m2: Number(uSurface),
        built_year: Number(uYear),
        estimated_value_dzd: Number(uVal),
        affectation: uAffect.trim(),
      });
    },
    onSuccess: () => {
      toast.success(editingUnitCode ? "Building unit updated" : "Building unit created");
      setUnitEditorOpen(false);
      setEditingUnitCode(null);
      void qc.invalidateQueries({ queryKey: ["patrimoine-units"] });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Could not save unit"),
  });

  const deleteUnitMut = useMutation({
    mutationFn: (code: string) => api.deleteUnit(code),
    onSuccess: (res) => {
      toast.success(`Deleted unit ${res.code}`);
      void qc.invalidateQueries({ queryKey: ["patrimoine-units"] });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Could not delete unit"),
  });

  const uploadPlanMut = useMutation({
    mutationFn: ({ code, file }: { code: string; file: File }) => api.uploadPlan(code, file),
    onSuccess: (res) => {
      toast.success(`Plan uploaded for ${res.code}`);
      void qc.invalidateQueries({ queryKey: ["patrimoine-units"] });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Upload failed"),
  });

  const saveUserMut = useMutation({
    mutationFn: async () => {
      const payload = {
        role: uRole,
        name: uFullName.trim(),
        department: uUserDept.trim(),
        password: uPassword || undefined,
        totp_enabled: uTotp,
      };
      if (editingUserId) {
        return api.updateVaultUser(editingUserId, payload);
      }
      return api.createVaultUser({
        ...payload,
        login: uLogin.trim().toLowerCase(),
      });
    },
    onSuccess: () => {
      toast.success(editingUserId ? "Account updated" : "Account created");
      setUserEditorOpen(false);
      setEditingUserId(null);
      void qc.invalidateQueries({ queryKey: ["vault-users"] });
      void qc.invalidateQueries({ queryKey: ["demo-users"] });
    },
    onError: (err: any) => toast.error(err.detail?.message || "User action failed"),
  });

  const deleteUserMut = useMutation({
    mutationFn: (id: number) => api.deleteVaultUser(id),
    onSuccess: (res) => {
      toast.success(`Deleted account ${res.login}`);
      void qc.invalidateQueries({ queryKey: ["vault-users"] });
      void qc.invalidateQueries({ queryKey: ["demo-users"] });
    },
    onError: (err: any) => toast.error(err.detail?.message || "Could not delete account"),
  });

  const updateRuleMut = useMutation({
    mutationFn: ({ type, rank, auto_confirm }: { type: string; rank: number; auto_confirm: boolean }) =>
      api.updatePriorityRule(type, { rank, auto_confirm }),
    onSuccess: (u) => {
      toast.success(`Updated rule: ${u.label}`);
      void qc.invalidateQueries({ queryKey: ["priority-rules"] });
      void qc.invalidateQueries({ queryKey: ["audit-logs"] });
    },
    onError: (err: any) => toast.error(err.detail?.message || err.detail || "Rectorate (N3) required"),
  });

  const downloadBackup = async () => {
    try {
      const data = await api.vaultBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ubma_campus_config_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Campus JSON configuration downloaded");
    } catch {
      toast.error("Could not export configuration");
    }
  };

  const restoreBackupMut = useMutation({
    mutationFn: (jsonPayload: any) => api.vaultRestore(jsonPayload),
    onSuccess: (res) => {
      toast.success(`Restored ${res.rooms_processed} rooms, ${res.units_processed} units, and ${res.users_processed} accounts!`);
      void qc.invalidateQueries();
    },
    onError: (err: any) => toast.error(err.detail?.message || "Restore failed"),
  });

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(evt.target?.result as string);
        restoreBackupMut.mutate(parsed);
      } catch {
        toast.error("Invalid JSON configuration file");
      }
    };
    reader.readAsText(file);
  };


  const openNewRoomForm = () => {
    setEditingRoomCode(null);
    setRCode("");
    setRName("");
    setRType("td");
    setRBld(buildings[0]?.code || "BLOC-A");
    setRFloor(0);
    setRNom(40);
    setRMax(46);
    setRDept("Informatique");
    setRArea(55);
    setRStatus("disponible");
    setRVp(true);
    setRTbi(false);
    setRClim(false);
    setRPmr(false);
    setRReseau(true);
  };

  const openEditRoomForm = (r: RankedRoom) => {
    setEditingRoomCode(r.code);
    setRCode(r.code);
    setRName(r.name);
    setRType(r.space_type);
    setRBld(r.building_code);
    setRFloor(r.floor);
    setRNom(r.capacity_nom);
    setRMax(r.capacity_max);
    setRDept(r.department);
    setRArea(r.surface_m2);
    setRStatus(r.status);
    setRVp(!!r.equipment?.vp);
    setRTbi(!!r.equipment?.tbi);
    setRClim(!!r.equipment?.clim);
    setRPmr(!!r.equipment?.pmr);
    setRReseau(!!r.equipment?.reseau);
  };

  const openNewUserForm = () => {
    setEditingUserId(null);
    setURole("A2");
    setUFullName("");
    setULogin("");
    setUUserDept("Informatique");
    setUPassword("sunset-demo");
    setUTotp(false);
    setUserEditorOpen(true);
  };

  const openEditUserForm = (u: any) => {
    setEditingUserId(u.id);
    setURole(u.role);
    setUFullName(u.name);
    setULogin(u.login);
    setUUserDept(u.department);
    setUPassword("");
    setUTotp(!!u.totp_enabled);
    setUserEditorOpen(true);
  };

  return (
    <div className="space-y-5 pb-12">
      {/* ================= HEADER & TABS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/20 bg-white/[0.10] p-1 backdrop-blur-2xl text-xs">
          {(
            [
              ["spaces", t.tabSpaces],
              ["buildings", t.tabBuildings],
              ["users", t.tabUsers],
              ["exams", lang === "ar" ? "المناهج والامتحانات" : "Exams & Curricula"],
              ["reports", t.tabReports],
              ["rules", t.tabRules],
              ["backup", t.tabBackup],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setTab(val);
                setQ("");
                          setUnitEditorOpen(false);
                setUserEditorOpen(false);
              }}
              className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
                tab === val ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ================= TAB 1: CLASSROOMS & LABS (CLEAN 2-COLUMN WORKSPACE) ================= */}
      {tab === "spaces" && (
        <div className="space-y-4 animate-tab-enter text-xs">
          {/* 4 Simple Click-to-Filter Summary Pills */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => { setSpaceStatusFilter(""); setSpacePage(0); }}
              className={`rounded-2xl border p-3.5 text-start backdrop-blur-2xl transition-colors ${
                !spaceStatusFilter ? "border-teal-300/60 bg-teal-500/20" : "border-white/20 bg-white/[0.10] hover:bg-white/[0.15]"
              }`}
            >
              <span className="text-[11px] text-white/75">{lang === "fr" ? "Total locaux" : lang === "ar" ? "إجمالي القاعات" : "Total spaces"}</span>
              <p className="mt-1 font-mono text-xl font-bold text-white">{rooms.length}</p>
            </button>
            <button
              type="button"
              onClick={() => { setSpaceStatusFilter(spaceStatusFilter === "disponible" ? "" : "disponible"); setSpacePage(0); }}
              className={`rounded-2xl border p-3.5 text-start backdrop-blur-2xl transition-colors ${
                spaceStatusFilter === "disponible" ? "border-emerald-300 bg-emerald-500/25" : "border-white/20 bg-white/[0.10] hover:bg-white/[0.15]"
              }`}
            >
              <span className="text-[11px] text-emerald-100">{lang === "fr" ? "Disponibles" : lang === "ar" ? "متاحة" : "Available"}</span>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-200">{rooms.filter((r) => r.status === "disponible").length}</p>
            </button>
            <button
              type="button"
              onClick={() => { setSpaceStatusFilter(spaceStatusFilter === "maintenance" ? "" : "maintenance"); setSpacePage(0); }}
              className={`rounded-2xl border p-3.5 text-start backdrop-blur-2xl transition-colors ${
                spaceStatusFilter === "maintenance" ? "border-rose-300 bg-rose-500/25" : "border-white/20 bg-white/[0.10] hover:bg-white/[0.15]"
              }`}
            >
              <span className="text-[11px] text-rose-100">{lang === "fr" ? "En maintenance" : lang === "ar" ? "في الصيانة" : "Maintenance"}</span>
              <p className="mt-1 font-mono text-xl font-bold text-rose-200">{rooms.filter((r) => r.status === "maintenance").length}</p>
            </button>
            <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-3.5 backdrop-blur-2xl">
              <span className="text-[11px] text-white/75">{lang === "fr" ? "Capacité totale" : lang === "ar" ? "إجمالي المقاعد" : "Total capacity"}</span>
              <p className="mt-1 font-mono text-xl font-bold text-teal-200">{fmtNum(rooms.reduce((acc, r) => acc + r.capacity_nom, 0))}</p>
            </div>
          </div>

          {/* Clean Filter Toolbar */}
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-white/20 bg-white/[0.12] p-3 backdrop-blur-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 w-52">
                <Search className="size-3.5 text-white/60" />
                <input
                  value={q}
                  onChange={(e) => { setQ(e.target.value); setSpacePage(0); }}
                  placeholder={t.searchPh}
                  className="w-full bg-transparent text-xs text-white placeholder:text-white/45 outline-none"
                />
              </div>
              <div className="w-44">
                <GlassSelect
                  value={spaceTypeFilter}
                  onChange={(v) => { setSpaceTypeFilter(v); setSpacePage(0); }}
                  options={[{ value: "", label: lang === "fr" ? "Tous les types" : lang === "ar" ? "كل الأنواع" : "All types" }, ...SPACE_OPTIONS]}
                />
              </div>
              <div className="w-40">
                <GlassSelect
                  searchable
                  value={spaceBldFilter}
                  onChange={(v) => { setSpaceBldFilter(v); setSpacePage(0); }}
                  options={spaceBldOptions}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={openNewRoomForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
            >
              <Plus className="size-4" />
              <span>{t.addSpace}</span>
            </button>
          </div>

          {/* 2-Column Layout: Paginated Compact Table (Left) + Sticky Room Editor (Right) */}
          <div className="grid gap-4 lg:grid-cols-12 items-start">
            <div className="lg:col-span-8 rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs text-white">
                  <thead className="border-b border-white/15 bg-black/25 text-white/75 font-mono text-[11px]">
                    <tr>
                      <th className="px-3.5 py-3 font-semibold">{t.code}</th>
                      <th className="px-3 py-3 font-semibold">{t.type}</th>
                      <th className="px-3 py-3 font-semibold">{t.building}</th>
                      <th className="px-3 py-3 font-semibold">{t.capacity}</th>
                      <th className="px-3 py-3 font-semibold">{lang === "fr" ? "Statut" : "Status"}</th>
                      <th className="px-3.5 py-3 text-end font-semibold">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {pagedRooms.map((r) => {
                      const isSel = editingRoomCode === r.code;
                      return (
                        <tr
                          key={r.code}
                          onClick={() => openEditRoomForm(r)}
                          className={`cursor-pointer transition-colors ${isSel ? "bg-teal-400/20" : "hover:bg-white/[0.06]"}`}
                        >
                          <td className="px-3.5 py-2.5">
                            <div className="font-mono font-bold text-teal-200">{r.code}</div>
                            <div className="text-[10px] text-white/65 truncate max-w-[140px]">{r.department}</div>
                          </td>
                          <td className="px-3 py-2.5 text-white/90">{spaceTypeLabel(r.space_type, lang)}</td>
                          <td className="px-3 py-2.5 text-white/80">
                            {r.building_code} · {floorLabel(r.floor, lang)}
                          </td>
                          <td className="px-3 py-2.5 font-mono">
                            {r.capacity_nom}<span className="text-white/55">/{r.capacity_max}</span>
                          </td>
                          <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() =>
                                toggleRoomStatusMut.mutate({
                                  code: r.code,
                                  status: r.status === "disponible" ? "maintenance" : "disponible",
                                })
                              }
                              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                                r.status === "maintenance"
                                  ? "bg-rose-500/30 text-rose-100 hover:bg-rose-500/45"
                                  : "bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/40"
                              }`}
                            >
                              {r.status === "maintenance" ? "maintenance" : "disponible"}
                            </button>
                          </td>
                          <td className="px-3.5 py-2.5 text-end" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditRoomForm(r)}
                                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
                                title={t.edit}
                              >
                                <Edit2 className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`${t.confirmDelete} ${r.code}?`)) {
                                    deleteRoomMut.mutate(r.code);
                                  }
                                }}
                                className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/20"
                                title={t.delete}
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {pagedRooms.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-white/65">
                          {lang === "fr" ? "Aucune salle trouvée." : "No rooms found."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Clean Pagination Footer */}
              <div className="flex items-center justify-between border-t border-white/15 bg-black/20 px-4 py-2.5 font-mono text-[11px] text-white/75">
                <span>
                  {filteredRooms.length} {lang === "fr" ? "salle(s)" : "room(s)"} · Page {safeSpacePage + 1}/{totalSpacePages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeSpacePage === 0}
                    onClick={() => setSpacePage((p) => Math.max(0, p - 1))}
                    className="rounded-lg border border-white/20 bg-white/[0.08] px-2.5 py-1 text-white disabled:opacity-35 hover:bg-white/15"
                  >
                    &larr;
                  </button>
                  <button
                    type="button"
                    disabled={safeSpacePage >= totalSpacePages - 1}
                    onClick={() => setSpacePage((p) => Math.min(totalSpacePages - 1, p + 1))}
                    className="rounded-lg border border-white/20 bg-white/[0.08] px-2.5 py-1 text-white disabled:opacity-35 hover:bg-white/15"
                  >
                    &rarr;
                  </button>
                </div>
              </div>
            </div>

            {/* Sticky Right-Side Room Sheet Editor (SA-02) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveRoomMut.mutate();
              }}
              className="lg:col-span-4 lg:sticky lg:top-20 rounded-2xl border border-white/25 bg-white/[0.14] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.3)] backdrop-blur-2xl space-y-3.5"
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                <h3 className="text-sm font-semibold text-white">
                  {editingRoomCode ? `${t.editSpace} · ${editingRoomCode}` : t.addSpace}
                </h3>
                {editingRoomCode && (
                  <button
                    type="button"
                    onClick={openNewRoomForm}
                    className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-teal-200 hover:bg-white/20"
                  >
                    + {lang === "fr" ? "Nouvelle" : "New"}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-white/75">{t.code}</label>
                  <input
                    required
                    disabled={!!editingRoomCode}
                    value={rCode}
                    onChange={(e) => setRCode(e.target.value)}
                    placeholder="ELN-44"
                    className="w-full rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 font-mono uppercase text-white outline-none disabled:opacity-55"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">{t.type}</label>
                  <GlassSelect value={rType} onChange={setRType} options={SPACE_OPTIONS} />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-white/75">{t.name}</label>
                <input
                  required
                  value={rName}
                  onChange={(e) => setRName(e.target.value)}
                  placeholder="Salle TD ELN-44"
                  className="w-full rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-white/75">{t.building}</label>
                  <GlassSelect
                    searchable
                    value={rBld}
                    onChange={setRBld}
                    options={buildings.map((b: any) => ({ value: b.code, label: b.code }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">{t.department}</label>
                  <input
                    value={rDept}
                    onChange={(e) => setRDept(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 text-white outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="mb-1 block text-white/75">{t.floor}</label>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={rFloor}
                    onChange={(e) => setRFloor(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-black/25 px-2 py-1.5 font-mono text-white outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">Nom.</label>
                  <input
                    type="number"
                    min={1}
                    value={rNom}
                    onChange={(e) => setRNom(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-black/25 px-2 py-1.5 font-mono text-white outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">Max</label>
                  <input
                    type="number"
                    min={1}
                    value={rMax}
                    onChange={(e) => setRMax(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-black/25 px-2 py-1.5 font-mono text-white outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">m²</label>
                  <input
                    type="number"
                    min={10}
                    value={rArea}
                    onChange={(e) => setRArea(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-black/25 px-2 py-1.5 font-mono text-white outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-white/15 bg-black/20 p-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["VP", rVp, setRVp],
                      ["TBI", rTbi, setRTbi],
                      ["Clim", rClim, setRClim],
                      ["Accès PMR", rPmr, setRPmr],
                      ["Réseau", rReseau, setRReseau],
                    ] as const
                  ).map(([lbl, active, setter]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setter(!active)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                        active ? "border-white bg-white text-[#0B141A] font-semibold" : "border-white/20 bg-white/[0.06] text-white/75"
                      }`}
                    >
                      {active ? "✓ " : ""}{lbl}
                    </button>
                  ))}
                </div>

                <select
                  value={rStatus}
                  onChange={(e) => setRStatus(e.target.value as "disponible" | "maintenance")}
                  className="w-full rounded-xl border border-white/20 bg-[#12212B] px-3 py-1.5 text-white"
                >
                  <option value="disponible">Statut : Disponible</option>
                  <option value="maintenance">Statut : Maintenance</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={saveRoomMut.isPending}
                className="w-full rounded-xl bg-white py-2.5 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-50"
              >
                {saveRoomMut.isPending
                  ? "..."
                  : editingRoomCode
                  ? lang === "fr" ? "Mettre à jour la fiche" : "Update Room"
                  : t.addSpace}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================= TAB 2: BUILDINGS, BLOCS & ARCHITECTURAL PLANS ================= */}
      {tab === "buildings" && (
        <div className="space-y-4 animate-tab-enter text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              <div className="rounded-xl border border-white/20 bg-white/[0.10] px-4 py-2 backdrop-blur-xl">
                <span className="text-white/60 me-2">Surface:</span>
                <strong className="font-mono text-white">{fmtNum(annualRep?.total_surface_m2 || 0)} m²</strong>
              </div>
              <div className="rounded-xl border border-white/20 bg-white/[0.10] px-4 py-2 backdrop-blur-xl">
                <span className="text-white/60 me-2">Est. Asset Value:</span>
                <strong className="font-mono text-white">{fmtDzd(annualRep?.total_estimated_value_dzd || 0)}</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (unitEditorOpen) {
                  setUnitEditorOpen(false);
                  setEditingUnitCode(null);
                } else {
                  setEditingUnitCode(null);
                  setUCode("");
                  setUName("");
                  setUType("batiment");
                  setUFloors(3);
                  setUSurface(4500);
                  setUYear(2008);
                  setUVal(120000000);
                  setUAffect("");
                  setUnitEditorOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 font-semibold text-[#0B141A] hover:bg-slate-200"
            >
              {unitEditorOpen ? <X className="size-4" /> : <Plus className="size-4" />}
              <span>{unitEditorOpen ? t.closeForm : t.addUnit}</span>
            </button>
          </div>

          {/* Smooth INLINE Building Unit Editor Card */}
          {unitEditorOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveUnitMut.mutate();
              }}
              className="animate-auth-enter rounded-2xl border border-white/30 bg-white/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl space-y-3.5"
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                <h3 className="text-sm font-semibold text-white">
                  {editingUnitCode ? `${t.editUnit}: ${editingUnitCode}` : t.addUnit}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setUnitEditorOpen(false);
                    setEditingUnitCode(null);
                  }}
                  className="rounded-lg p-1 text-white/70 hover:bg-white/10 hover:text-white"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-white/75">{t.code}</label>
                  <input
                    required
                    disabled={!!editingUnitCode}
                    value={uCode}
                    onChange={(e) => setUCode(e.target.value)}
                    placeholder="BLOC-Z"
                    className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 font-mono uppercase text-white outline-none disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">{t.type}</label>
                  <GlassSelect
                    value={uType}
                    onChange={setUType}
                    options={[
                      { value: "batiment", label: "Building / Bloc" },
                      { value: "faculte", label: "Faculty" },
                      { value: "bloc", label: "Wing / Annex" },
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-white/75">{t.name}</label>
                <input
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  placeholder="Bloc Z — Génie Biomédical"
                  className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-white/75">{t.floor}</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={uFloors}
                    onChange={(e) => setUFloors(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 font-mono text-white outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">Area (m²)</label>
                  <input
                    type="number"
                    min={100}
                    value={uSurface}
                    onChange={(e) => setUSurface(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 font-mono text-white outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">Built Year</label>
                  <input
                    type="number"
                    min={1970}
                    max={2030}
                    value={uYear}
                    onChange={(e) => setUYear(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 font-mono text-white outline-none"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-white/75">Valuation (DA)</label>
                  <input
                    type="number"
                    step={10000000}
                    value={uVal}
                    onChange={(e) => setUVal(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 font-mono text-white outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">Affectation</label>
                  <input
                    value={uAffect}
                    onChange={(e) => setUAffect(e.target.value)}
                    placeholder="Département / Faculté"
                    className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">État général</label>
                  <input
                    value={uCond}
                    onChange={(e) => setUCond(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 text-white outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setUnitEditorOpen(false);
                    setEditingUnitCode(null);
                  }}
                  className="rounded-xl border border-white/20 px-4 py-2 text-white/80"
                >
                  {t.closeForm}
                </button>
                <button
                  type="submit"
                  disabled={saveUnitMut.isPending}
                  className="rounded-xl bg-white px-5 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
                >
                  {saveUnitMut.isPending ? "Saving..." : editingUnitCode ? "Update Unit" : t.addUnit}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl divide-y divide-white/10 overflow-hidden">
            {units.map((u) => (
              <div key={u.code} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-white/[0.04]">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-white/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-teal-200">
                      {u.unit_type}
                    </span>
                    <span className="font-mono font-bold text-white">{u.code}</span>
                    <span className="font-medium text-white/90">{u.name}</span>
                  </div>
                  <p className="text-white/65">
                    {u.affectation} · {u.condition_state} · {u.built_year}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 font-mono">
                  <div className="text-end">
                    <p className="font-semibold text-white">{fmtNum(u.surface_m2)} m²</p>
                    <p className="text-[11px] text-white/60">{fmtDzd(u.estimated_value_dzd)}</p>
                  </div>

                  {u.plan_filename && (
                    <a
                      href={u.plan_url || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-emerald-300/35 bg-emerald-500/20 px-2.5 py-1 text-[11px] text-emerald-100 font-sans hover:underline"
                    >
                      {u.plan_filename}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUnitCode(u.code);
                      setUCode(u.code);
                      setUName(u.name);
                      setUType(u.unit_type);
                      setUFloors(u.floors);
                      setUSurface(u.surface_m2);
                      setUYear(u.built_year);
                      setUVal(u.estimated_value_dzd);
                      setUAffect(u.affectation || "");
                      setUCond(u.condition_state || "Bon état");
                      setUnitEditorOpen(true);
                    }}
                    className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
                    title={t.edit}
                  >
                    <Edit2 className="size-3.5" />
                  </button>

                  {u.unit_type === "batiment" && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.08] px-3 py-1.5 text-[11px] font-sans font-medium text-white hover:bg-white/15">
                      <Upload className="size-3.5" />
                      <span>{t.uploadPlan}</span>
                      <input
                        type="file"
                        accept=".pdf,.dwg"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadPlanMut.mutate({ code: u.code, file: f });
                        }}
                        className="hidden"
                      />
                    </label>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`${t.confirmDelete} unit ${u.code}?`)) {
                        deleteUnitMut.mutate(u.code);
                      }
                    }}
                    className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/20"
                    title={t.delete}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= TAB 3: ACCOUNTS & USER DIRECTORY ================= */}
      {tab === "users" && (
        <div className="space-y-4 animate-tab-enter text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 w-full sm:w-72">
              <Search className="size-3.5 text-white/50" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name, email, or role..."
                className="w-full bg-transparent text-xs text-white placeholder:text-white/40 outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (userEditorOpen) {
                  setUserEditorOpen(false);
                  setEditingUserId(null);
                } else {
                  openNewUserForm();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 font-semibold text-[#0B141A] hover:bg-slate-200"
            >
              {userEditorOpen ? <X className="size-4" /> : <UserPlus className="size-4" />}
              <span>{userEditorOpen ? t.closeForm : t.addUser}</span>
            </button>
          </div>

          {/* Smooth INLINE User Account Editor Card */}
          {userEditorOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveUserMut.mutate();
              }}
              className="animate-auth-enter rounded-2xl border border-white/30 bg-white/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl space-y-3.5"
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                <h3 className="text-sm font-semibold text-white">
                  {editingUserId ? `${t.editUser}: ${uLogin}` : t.addUser}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setUserEditorOpen(false);
                    setEditingUserId(null);
                  }}
                  className="rounded-lg p-1 text-white/70 hover:bg-white/10 hover:text-white"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-white/75">Institutional Email</label>
                <input
                  required
                  type="email"
                  disabled={!!editingUserId}
                  value={uLogin}
                  onChange={(e) => setULogin(e.target.value)}
                  placeholder="name@univ-annaba.dz"
                  className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 font-mono text-white outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="mb-1 block text-white/75">Full Name</label>
                <input
                  required
                  value={uFullName}
                  onChange={(e) => setUFullName(e.target.value)}
                  placeholder="Dr. K. Amrani"
                  className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-white/75">Role</label>
                  <GlassSelect value={uRole} onChange={setURole} options={ROLES} />
                </div>
                <div>
                  <label className="mb-1 block text-white/75">Department</label>
                  <input
                    value={uUserDept}
                    onChange={(e) => setUUserDept(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-white/75">
                  {editingUserId ? "Reset Password (leave empty to keep current)" : "Initial Password"}
                </label>
                <input
                  type="password"
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 text-white outline-none"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1 text-white/85">
                <input
                  type="checkbox"
                  checked={uTotp}
                  onChange={(e) => setUTotp(e.target.checked)}
                />
                <span>Enforce Two-Factor Authentication (2FA)</span>
              </label>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setUserEditorOpen(false);
                    setEditingUserId(null);
                  }}
                  className="rounded-xl border border-white/20 px-4 py-2 text-white/80"
                >
                  {t.closeForm}
                </button>
                <button
                  type="submit"
                  disabled={saveUserMut.isPending}
                  className="rounded-xl bg-white px-5 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
                >
                  {saveUserMut.isPending ? "Saving..." : editingUserId ? "Update Account" : t.addUser}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl divide-y divide-white/10 overflow-hidden">
            {filteredUsers.map((u: any) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-white/[0.04]">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-white/15 px-2 py-0.5 font-mono text-[11px] font-bold text-teal-200">
                      {u.role}
                    </span>
                    <span className="font-semibold text-white">{u.name}</span>
                    {u.totp_enabled && (
                      <span className="rounded bg-amber-400/20 border border-amber-300/30 px-2 py-0.2 font-mono text-[10px] text-amber-200">
                        2FA Active
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-white/70">{u.login}</p>
                  <p className="text-white/55">{u.department}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditUserForm(u)}
                    className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
                    title={t.edit}
                  >
                    <Edit2 className="size-3.5" />
                  </button>
                  {u.login !== user?.login && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`${t.confirmDelete} account ${u.login}?`)) {
                          deleteUserMut.mutate(u.id);
                        }
                      }}
                      className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/20"
                      title={t.delete}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= TAB: EXAMS & CURRICULA DATABASE EDITOR ================= */}
      {tab === "exams" && (
        <div className="space-y-4 animate-tab-enter text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 w-full sm:w-72">
              <Search className="size-3.5 text-white/50" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search major, level, or section..."
                className="w-full bg-transparent text-xs text-white placeholder:text-white/40 outline-none"
              />
            </div>
            <span className="font-mono text-white/70">
              Total Cohorts in DB: <strong>{(proposalsData || []).length}</strong>
            </span>
          </div>

          <div className="rounded-2xl border border-white/20 bg-white/[0.11] shadow-xl backdrop-blur-2xl divide-y divide-white/10 overflow-hidden">
            {(proposalsData || [])
              .filter((c: any) =>
                !q.trim() ||
                `${c.faculty} ${c.department} ${c.level} ${c.section_label}`.toLowerCase().includes(q.trim().toLowerCase())
              )
              .map((c: any) => (
                <div key={c.id} className="p-4 space-y-3 hover:bg-white/[0.04] transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                        {c.department}
                      </span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 font-bold text-white">
                        {c.level} · {c.section_label}
                      </span>
                      <span className="text-white/60">({c.faculty})</span>
                    </div>

                    <div className="flex items-center gap-3 font-mono">
                      <span>
                        Students: <strong>{c.student_count}</strong> (Needs {c.student_count * 2} seats)
                      </span>
                      <span className="rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[10px] text-emerald-200">
                        {c.status}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-white/65">Modules ({c.modules?.length ?? 0}) — click mode badge to toggle in_person / online:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {(c.modules || []).map((m: any, mIdx: number) => (
                        <button
                          key={mIdx}
                          type="button"
                          onClick={() => {
                            const nextMode =
                              m.mode === "in_person"
                                ? "online_remote"
                                : m.mode === "online_remote"
                                ? "online_on_campus"
                                : "in_person";
                            const nextMods = (c.modules || []).map((item: any, idx: number) =>
                              idx === mIdx ? { ...item, mode: nextMode } : item
                            );
                            api.patchExamProposal(c.id, { modules: nextMods }).then(() => {
                              toast.success(`${m.name} -> ${nextMode}`);
                              void qc.invalidateQueries({ queryKey: ["exam-proposals"] });
                            });
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors hover:brightness-125 ${
                            m.mode === "online_remote"
                              ? "border-sky-300/35 bg-sky-500/15 text-sky-200"
                              : m.mode === "online_on_campus"
                              ? "border-amber-300/35 bg-amber-500/15 text-amber-200"
                              : "border-white/15 bg-white/[0.06] text-white"
                          }`}
                        >
                          <strong>{m.name}</strong> · {m.teacher || "Faculty"}
                          <span className="ms-1.5 opacity-70">[{m.mode}]</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[11px]">
                    <span className="text-white/50 italic">
                      {c.delegate_note ? `Note: ${c.delegate_note}` : "No special notes recorded"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const newCount = window.prompt("Update student count:", String(c.student_count));
                        if (newCount && !isNaN(Number(newCount))) {
                          api.patchExamProposal(c.id, { student_count: Number(newCount) }).then(() => {
                            toast.success("Updated student count");
                            void qc.invalidateQueries({ queryKey: ["exam-proposals"] });
                          });
                        }
                      }}
                      className="rounded-lg border border-white/20 bg-white/[0.08] px-3 py-1 font-medium text-white hover:bg-white/15"
                    >
                      Edit Cohort Size
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ================= TAB 4: REPORTS & ANALYTICS ================= */}
      {tab === "reports" && (
        <div className="space-y-5 animate-tab-enter text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              <div className="rounded-xl border border-white/20 bg-white/[0.10] px-4 py-2 backdrop-blur-xl">
                <span className="text-white/65 me-2">Avg Occupancy:</span>
                <strong className="font-mono text-teal-200">{occRep?.average_occupancy_pct ?? "—"}%</strong>
              </div>
              <div className="rounded-xl border border-white/20 bg-white/[0.10] px-4 py-2 backdrop-blur-xl">
                <span className="text-white/65 me-2">Underutilized (&lt;15%):</span>
                <strong className="font-mono text-amber-200">{occRep?.underutilized_count ?? 0}</strong>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.open("/api/v1/patrimoine/annual-report.pdf", "_blank")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
              >
                <Download className="size-3.5" /> {t.annualPdf}
              </button>
              <button
                type="button"
                onClick={() => window.open("/api/v1/reports/occupancy.pdf", "_blank")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.10] px-3.5 py-2 font-medium text-white hover:bg-white/15"
              >
                <FileText className="size-3.5" /> {t.occPdf}
              </button>
              <button
                type="button"
                onClick={() => window.open("/api/v1/reports/occupancy.csv", "_blank")}
                className="rounded-xl border border-white/20 bg-white/[0.10] px-3.5 py-2 font-mono text-white hover:bg-white/15"
              >
                {t.occCsv}
              </button>
            </div>
          </div>

          {occRep && (
            <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="size-4 text-teal-200" />
                  <h2 className="text-sm font-semibold text-white">{t.peakTitle}</h2>
                </div>
                {hoveredPeak && (
                  <span className="rounded-full border border-white/25 bg-black/40 px-3 py-0.5 font-mono text-[11px] text-teal-200">
                    {hoveredPeak.hour} · <strong>{hoveredPeak.sessions}</strong> sessions
                  </span>
                )}
              </div>

              <div className="flex items-end gap-2.5 h-40 pt-4">
                {occRep.peak_hours.map((p: any) => {
                  const maxS = Math.max(1, ...occRep.peak_hours.map((x: any) => x.sessions));
                  const hPct = Math.round((p.sessions / maxS) * 100);
                  const isHov = hoveredPeak?.hour === p.hour;
                  return (
                    <div
                      key={p.hour}
                      onMouseEnter={() => setHoveredPeak(p)}
                      onMouseLeave={() => setHoveredPeak(null)}
                      className="flex flex-1 h-full flex-col items-center justify-end gap-1.5 cursor-pointer group"
                    >
                      <span className={`font-mono text-[10px] transition-colors ${isHov ? "text-white font-bold" : "text-white/75"}`}>
                        {p.sessions}
                      </span>
                      <div
                        className={`w-full rounded-t-lg bg-gradient-to-t from-teal-400/80 to-sky-300/90 transition-all duration-200 ${
                          isHov ? "brightness-125 scale-x-105 shadow-[0_0_16px_rgba(45,212,191,0.5)]" : "opacity-85 group-hover:opacity-100"
                        }`}
                        style={{ height: `${Math.max(8, hPct)}%` }}
                      />
                      <span className={`font-mono text-[10px] ${isHov ? "text-teal-200 font-bold" : "text-white/70"}`}>
                        {p.hour.slice(0, 2)}h
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {annualRep?.priority_works?.length > 0 && (
            <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-5 backdrop-blur-2xl space-y-3">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Building2 className="size-4 text-amber-200" /> Priority Maintenance Budget Estimate
              </h2>
              <div className="divide-y divide-white/10">
                {annualRep.priority_works.map((pw: any) => (
                  <div key={pw.ticket} className="flex flex-wrap justify-between py-2.5">
                    <span className="text-white/90">
                      <strong className="font-mono text-teal-200 me-2">{pw.room_code}</strong>
                      {pw.description}
                    </span>
                    <span className="font-mono font-bold text-white">{fmtDzd(pw.estimated_dzd)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 5: RULES & AUDIT TRAIL ================= */}
      {tab === "rules" && (
        <div className="space-y-5 animate-tab-enter text-xs">
          <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="size-4 text-teal-200" />
                <h2 className="text-sm font-semibold text-white">{t.priorityTitle}</h2>
              </div>
              {!isRectorat && (
                <span className="rounded-full border border-amber-300/35 bg-amber-500/20 px-3 py-0.5 text-[11px] text-amber-100">
                  {t.readOnlyN3}
                </span>
              )}
            </div>

            <div className="divide-y divide-white/10">
              {rules.map((rule: PriorityRule) => (
                <div key={rule.usage_type} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold text-white">{rule.label}</p>
                    <p className="font-mono text-[11px] text-white/55">{rule.usage_type}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-5">
                    <select
                      disabled={!isRectorat}
                      value={rule.rank}
                      onChange={(e) =>
                        updateRuleMut.mutate({
                          type: rule.usage_type,
                          rank: Number(e.target.value),
                          auto_confirm: rule.auto_confirm,
                        })
                      }
                      className="rounded-xl border border-white/20 bg-[#12212B] px-3 py-1.5 font-mono font-bold text-white disabled:opacity-50"
                    >
                      {[1, 2, 3, 4, 5].map((rk) => (
                        <option key={rk} value={rk}>
                          Rank {rk}
                        </option>
                      ))}
                    </select>

                    <label className="flex cursor-pointer items-center gap-2 text-white/85">
                      <input
                        type="checkbox"
                        disabled={!isRectorat}
                        checked={rule.auto_confirm}
                        onChange={(e) =>
                          updateRuleMut.mutate({
                            type: rule.usage_type,
                            rank: rule.rank,
                            auto_confirm: e.target.checked,
                          })
                        }
                      />
                      <span>Auto-confirm</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3">
            <div className="flex items-center gap-2 border-b border-white/12 pb-3">
              <Shield className="size-4 text-emerald-300" />
              <h2 className="text-sm font-semibold text-white">{t.auditTitle}</h2>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-white/10 font-mono text-[11px]">
              {auditLogs.map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-center gap-2.5 py-2">
                  <span className="text-white/55">{fmtDateTime(entry.created_at)}</span>
                  <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-teal-200">
                    {entry.actor_role}
                  </span>
                  <span className="text-white/85">{entry.actor}</span>
                  <span className="font-bold text-sky-300">{entry.action}</span>
                  <span className="text-white/60 truncate">{entry.detail}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 6: BACKUP & API TEST LAB ================= */}
      {tab === "backup" && (
        <div className="space-y-5 animate-tab-enter text-xs">
          <div className="rounded-2xl border border-white/25 bg-white/[0.14] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.38)] backdrop-blur-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/[0.08] text-teal-200">
                <Database className="size-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">{t.backupTitle}</h2>
                <p className="text-white/70 max-w-2xl">{t.backupSub}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={downloadBackup}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
              >
                <Download className="size-4" />
                <span>{t.downloadBackup}</span>
              </button>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.08] px-4 py-2 font-semibold text-white hover:bg-white/15">
                <Upload className="size-4" />
                <span>{restoreBackupMut.isPending ? t.restoring : t.uploadRestore}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.08] p-4 backdrop-blur-xl">
            <span className="text-white/80">
              {lang === "fr"
                ? "Documentation OpenAPI / Swagger v1 disponible pour les modules R2 (EDT), R6 et R7 MGx :"
                : lang === "ar"
                ? "وثائق واجهة البرمجة OpenAPI / Swagger متاحة للربط:"
                : "OpenAPI / Swagger v1 documentation available for R2 (EDT), R6, and R7 MGx:"}
            </span>
            <a
              href="http://localhost:8000/docs"
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-teal-300/40 bg-teal-400/20 px-4 py-1.5 font-mono font-semibold text-teal-100 hover:bg-teal-400/30"
            >
              Swagger /docs &rarr;
            </a>
          </div>
        </div>
      )}
    </div>
  );
}