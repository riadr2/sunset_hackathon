import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  Edit3,
  GraduationCap,
  Laptop,
  MessageSquare,
  Moon,
  Printer,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDate, fmtTime } from "@/shared/lib/format";
import { reservationKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { QRCodeView } from "@/shared/ui/qrcode";
import { useSession } from "@/stores/session";

type ExamTab = "scheduled" | "builder";

const LEVELS = ["L1", "L2", "L3", "M1", "M2"];
const WEEK_DAYS = [
  { dow: 0, en: "Sunday", ar: "الأحد" },
  { dow: 1, en: "Monday", ar: "الإثنين" },
  { dow: 2, en: "Tuesday", ar: "الثلاثاء" },
  { dow: 3, en: "Wednesday", ar: "الأربعاء" },
  { dow: 4, en: "Thursday", ar: "الخميس" },
];
const TIME_SLOTS = [
  { value: "08:30", end: "10:00", label: "08:30 – 10:00" },
  { value: "10:15", end: "11:45", label: "10:15 – 11:45" },
  { value: "13:00", end: "14:30", label: "13:00 – 14:30" },
  { value: "14:45", end: "16:15", label: "14:45 – 16:15" },
];

const COPY = {
  fr: {
    title: "Planificateur d'Examens",
    sub: "Consultez l'emploi du temps des examens par filière ou générez le planning global.",
    tabScheduled: "Examens planifiés",
    tabBuilder: "Générer le planning",
    field: "Filière / Département",
    year: "Niveau",
    section: "Section",
    printTimetable: "Imprimer",
    week0Title: "Semaine pré-examens",
    week1Title: "Semaine d'examens 1",
    week2Title: "Semaine d'examens 2",
    restDay: "Repos",
    noExamSlot: "—",
    onlineTag: "En ligne",
    onlineCampusTag: "En ligne · Sur site",
    printSheet: "Fiche porte",
    noScheduleYet: "Aucun planning d'examen publié pour cette filière.",
    delegateBoxTitle: "Notes des Délégués",
    delegateBoxSub: "Préférences d'ordre des épreuves ou modules en ligne.",
    delegatePh: "ex : Informatique L3 : mettre Systèmes Temps Réels avant Sécurité.",
    teacherBoxTitle: "Contraintes Enseignants & Départements",
    teacherBoxSub: "Indisponibilités des enseignants ou consignes spéciales.",
    teacherPh: "ex : Khadir Mohamed Tarek indisponible lundi matin.",
    week1Start: "Début Semaine 1 (Dimanche)",
    solveAll: "Résoudre toute l'université",
    solvingSteps: [
      "Analyse des notes délégués & enseignants...",
      "Répartition sur les amphithéâtres...",
      "Vérification jours de repos & zones calmes...",
    ],
    publishAll: "Publier & Verrouiller les Amphis",
    publishing: "Publication...",
    editNotes: "Modifier les notes",
    inspectField: "Inspecter une filière",
    clickToEdit: "Cliquez sur une épreuve pour ajuster date, heure ou amphithéâtre",
    editSlotTitle: "Modifier le créneau d'examen",
    closeEdit: "Terminer",
    students: "étudiants",
    posterTitle: "AFFICHAGE PORTE EXAMEN — UBMA SIDI AMAR",
    posterRules: "Espacement anti-triche 50% · Carte d'étudiant obligatoire",
  },
  en: {
    title: "Exam Planner",
    sub: "View your rendered field & section exam timetable, or solve the university-wide exam schedule.",
    tabScheduled: "Scheduled Exams",
    tabBuilder: "Create Exam Timetable",
    field: "Field / Department",
    year: "Year",
    section: "Section",
    printTimetable: "Print Timetable",
    week0Title: "Pre-Exam Week",
    week1Title: "Exam Week 1",
    week2Title: "Exam Week 2",
    restDay: "Rest Day",
    noExamSlot: "—",
    onlineTag: "Online",
    onlineCampusTag: "Online Course · On-Campus",
    printSheet: "Print Door Roster",
    noScheduleYet: "No exam timetable published for this Field + Year + Section yet.",
    delegateBoxTitle: "Student Delegates' Notes (Délégués)",
    delegateBoxSub: "Group preferences on exam ordering, online modules, or merged sections.",
    delegatePh:
      "e.g.\nInformatique L3: put Systèmes Temps Réels before Sécurité Informatique.\nÉthique & Déontologie online.\nMerge Informatique L3 sections.",
    teacherBoxTitle: "Teachers' & Department Notes",
    teacherBoxSub: "Professor unavailability, special on-campus online exams, or room constraints.",
    teacherPh:
      "e.g.\nKhadir Mohamed Tarek unavailable Monday morning.\nZermi Narima unavailable Wednesday afternoon.\nPython Avancé on-campus week 0.",
    week1Start: "Exam Week 1 Start (Sunday)",
    solveAll: "Solve Whole University",
    solvingSteps: [
      "Reading delegate & teacher notes...",
      "Balancing all cohorts across 26 amphitheaters...",
      "Verifying rest days & quiet zones...",
    ],
    publishAll: "Publish & Lock All Amphis",
    publishing: "Publishing...",
    editNotes: "Edit Notes",
    inspectField: "Inspect & Edit Field Timetable",
    clickToEdit: "Click any exam cell to adjust date, time, or amphitheater before publishing",
    editSlotTitle: "Modify Exam Slot",
    closeEdit: "Done",
    students: "students",
    posterTitle: "EXAMINATION DOOR ROSTER — UBMA SIDI AMAR",
    posterRules: "50% Anti-Cheat Spacing Enforced · Student ID Required · Phones Off",
  },
  ar: {
    title: "مخطط الامتحانات",
    sub: "اعرض جدول امتحانات تخصصك وسنتك وفوجك، أو ولّد رزنامة الامتحانات لكامل الجامعة دفعة واحدة.",
    tabScheduled: "جدول الامتحانات",
    tabBuilder: "إنشاء جدول الامتحانات",
    field: "التخصص / القسم",
    year: "المستوى",
    section: "الفوج / القسم",
    printTimetable: "طباعة الجدول",
    week0Title: "الأسبوع التمهيدي",
    week1Title: "أسبوع الامتحانات 1",
    week2Title: "أسبوع الامتحانات 2",
    restDay: "يوم راحة",
    noExamSlot: "—",
    onlineTag: "عن بعد",
    onlineCampusTag: "مقياس عن بعد · حضوري",
    printSheet: "طباعة ورقة الباب",
    noScheduleYet: "لم يُنشر جدول امتحانات لهذا التخصص والمستوى بعد.",
    delegateBoxTitle: "ملاحظات مندوبي الطلبة",
    delegateBoxSub: "تفضيلات الأفواج حول ترتيب المواد أو الامتحانات عن بعد.",
    delegatePh:
      "مثال:\nInformatique L3: put Systèmes Temps Réels before Sécurité Informatique.\nÉthique & Déontologie online.",
    teacherBoxTitle: "ملاحظات الأساتذة والأقسام",
    teacherBoxSub: "أوقات عدم توفر الأساتذة أو الحالات الخاصة للمقاييس الرقمية.",
    teacherPh:
      "مثال:\nKhadir Mohamed Tarek unavailable Monday morning.\nPython Avancé on-campus week 0.",
    week1Start: "بداية أسبوع الامتحانات 1 (الأحد)",
    solveAll: "توليد جدول الجامعة كاملاً",
    solvingSteps: [
      "قراءة ملاحظات المندوبين والأساتذة...",
      "توزيع كافة التخصصات على 26 مدرجاً...",
      "التحقق من أيام الراحة والمناطق الهادئة...",
    ],
    publishAll: "اعتماد وحجز جميع المدرجات",
    publishing: "جاري النشر...",
    editNotes: "العودة للملاحظات",
    inspectField: "معاينة وتعديل جدول التخصص",
    clickToEdit: "انقر على أي امتحان لتعديل التاريخ أو التوقيت أو المدرج قبل الاعتماد النهائي",
    editSlotTitle: "تعديل فترة الامتحان",
    closeEdit: "تم",
    students: "طالب",
    posterTitle: "إعلان قاعة الامتحان — جامعة باجي مختار سيدي عمار",
    posterRules: "تباعد 50% مطبق · إظهار بطاقة الطالب إجباري · منع الهواتف",
  },
};

function addDaysIso(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export default function ExamPlannerPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];
  const canPublish = user ? ["A2", "A3", "N1", "N2", "N3", "SUP"].includes(user.role) : false;

  const [tab, setTab] = useState<ExamTab>("scheduled");
  const [selDept, setSelDept] = useState("Informatique");
  const [selLevel, setSelLevel] = useState("L3");
  const [selSection, setSelSection] = useState("Section A");
  const [doorSlot, setDoorSlot] = useState<any>(null);

  const [delegateNotes, setDelegateNotes] = useState("");
  const [teacherNotes, setTeacherNotes] = useState("");
  const [globalWeek1, setGlobalWeek1] = useState("");
  const [globalSolved, setGlobalSolved] = useState<any | null>(null);
  const [draftCohortId, setDraftCohortId] = useState<number | null>(null);
  const [editingSlot, setEditingSlot] = useState<{ cohortId: number; index: number } | null>(null);
  const [aiThinkingText, setAiThinkingText] = useState("");
  const [aiExplanation, setAiExplanation] = useState("");
  const [aiHistory, setAiHistory] = useState<{ role: string; content: string }[]>([]);
  const [thinkingOpen, setThinkingOpen] = useState(true);
  const [followupPrompt, setFollowupPrompt] = useState("");
  const [isSolvingAI, setIsSolvingAI] = useState(false);
  const examThinkScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (examThinkScrollRef.current) {
      examThinkScrollRef.current.scrollTop = examThinkScrollRef.current.scrollHeight;
    }
  }, [aiThinkingText, isSolvingAI]);

  const { data: proposals = [] } = useQuery({
    queryKey: ["exam-proposals"],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/exams/proposals", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json() as Promise<any[]>;
    },
  });

  useEffect(() => {
    if (!globalWeek1 && proposals[0]?.week1_start) {
      setGlobalWeek1(proposals[0].week1_start);
    }
  }, [proposals, globalWeek1]);

  const scheduledDepts = useMemo(() => {
    const set = new Set<string>(proposals.map((p) => p.department));
    return Array.from(set).sort();
  }, [proposals]);

  const scheduledLevels = useMemo(() => {
    const set = new Set<string>(proposals.filter((p) => p.department === selDept).map((p) => p.level));
    return LEVELS.filter((l) => set.has(l));
  }, [proposals, selDept]);

  const scheduledSections = useMemo(() => {
    const set = new Set<string>(
      proposals.filter((p) => p.department === selDept && p.level === selLevel).map((p) => p.section_label)
    );
    return Array.from(set);
  }, [proposals, selDept, selLevel]);

  const activeCohort = useMemo(
    () =>
      proposals.find(
        (p) => p.department === selDept && p.level === selLevel && p.section_label === selSection
      ) ||
      proposals.find((p) => p.department === selDept && p.level === selLevel) ||
      null,
    [proposals, selDept, selLevel, selSection]
  );

  const runAiSolver = async (customPrompt = "") => {
    setIsSolvingAI(true);
    setAiThinkingText("");
    setAiExplanation("");
    setThinkingOpen(true);

    let fullSummary = "";
    try {
      await api.aiSolveExamsStream(
        {
          week1_start: globalWeek1,
          delegate_notes: delegateNotes,
          teacher_notes: teacherNotes,
          prompt: customPrompt,
          history: aiHistory,
          custom_cohorts: globalSolved?.cohorts ?? undefined,
        },
        (ev) => {
          if (ev.type === "thinking_delta") {
            setAiThinkingText((prev) => prev + ev.delta);
          } else if (ev.type === "reply_delta") {
            fullSummary += ev.delta;
            setAiExplanation((prev) => prev + ev.delta);
          } else if (ev.type === "done" && ev.result) {
            setGlobalSolved(ev.result);
            setDraftCohortId(ev.result.cohorts[0]?.proposal_id ?? null);
            setEditingSlot(null);
            if (customPrompt) {
              setAiHistory((h) => [
                ...h.slice(-4),
                { role: "user", content: customPrompt },
                { role: "assistant", content: fullSummary.trim() },
              ]);
            }
            setFollowupPrompt("");
            toast.success(
              lang === "ar"
                ? `تم توليد جدول الامتحانات لـ ${ev.result.cohorts_solved} تخصص!`
                : `AI generated schedule for all ${ev.result.cohorts_solved} university cohorts!`
            );
          }
        }
      );
    } catch (err: any) {
      toast.error(err.message || "AI Exam Solver failed");
    } finally {
      setIsSolvingAI(false);
    }
  };

  const publishAllMut = useMutation({
    mutationFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/exams/publish-all", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          week1_start: globalWeek1,
          delegate_notes: delegateNotes,
          teacher_notes: teacherNotes,
          custom_cohorts: globalSolved?.cohorts ?? null,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail?.message || err.detail || "Publish failed");
      }
      return res.json();
    },
    onSuccess: (d) => {
      toast.success(
        lang === "ar"
          ? `تم نشر جدول الجامعة وحجز ${d.created_reservations} مدرجاً!`
          : `Published university exam timetable (${d.created_reservations} amphi slots locked)!`
      );
      setGlobalSolved(null);
      setEditingSlot(null);
      setTab("scheduled");
      void qc.invalidateQueries({ queryKey: ["exam-proposals"] });
      void qc.invalidateQueries({ queryKey: reservationKeys.all });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const activeDraftCohort = useMemo(
    () =>
      globalSolved?.cohorts?.find((c: any) => c.proposal_id === draftCohortId) ||
      globalSolved?.cohorts?.[0] ||
      null,
    [globalSolved, draftCohortId]
  );

  const updateDraftSlot = (cohortId: number, slotIndex: number, patch: Record<string, any>) => {
    setGlobalSolved((prev: any) => {
      if (!prev) return prev;
      return {
        ...prev,
        cohorts: prev.cohorts.map((c: any) => {
          if (c.proposal_id !== cohortId) return c;
          const nextSched = c.schedule.map((s: any, idx: number) => (idx === slotIndex ? { ...s, ...patch } : s));
          return { ...c, schedule: nextSched };
        }),
      };
    });
  };

  const renderWeekGrid = (
    weekStartIso: string,
    weekTitle: string,
    schedule: any[],
    isExamWeeks: boolean,
    opts?: {
      onClickSlot?: (slot: any, fullIndex: number) => void;
      fullSchedule?: any[];
      selectedFullIndex?: number | null;
    }
  ) => (
    <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3">
      <div className="flex items-center justify-between border-b border-white/12 pb-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-teal-200">{weekTitle}</h3>
        <span className="font-mono text-[11px] text-white/60">
          {fmtDate(weekStartIso)} – {fmtDate(addDaysIso(weekStartIso, 4))}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
        {WEEK_DAYS.map((wd) => {
          const dayIso = addDaysIso(weekStartIso, wd.dow);
          const dayExams = schedule.filter((s) => s.date === dayIso);

          return (
            <div
              key={dayIso}
              className="flex min-h-32 flex-col justify-between rounded-xl border border-white/15 bg-black/20 p-3 text-xs"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="font-semibold text-white">{lang === "ar" ? wd.ar : wd.en}</span>
                <span className="font-mono text-[10px] text-white/55">{dayIso.slice(5)}</span>
              </div>

              {dayExams.length > 0 ? (
                <div className="my-2 space-y-2 flex-1">
                  {dayExams.map((slot, idx) => {
                    const fullIndex = opts?.fullSchedule ? opts.fullSchedule.indexOf(slot) : idx;
                    const isSelected = opts?.selectedFullIndex === fullIndex;

                    return (
                      <div
                        key={idx}
                        onClick={() => opts?.onClickSlot?.(slot, fullIndex)}
                        className={`rounded-lg border p-2 space-y-1 transition-colors ${
                          isSelected
                            ? "border-white bg-white/20"
                            : slot.mode === "online_remote"
                            ? "border-sky-300/35 bg-sky-500/15"
                            : slot.mode === "online_on_campus"
                            ? "border-amber-300/40 bg-amber-500/15"
                            : "border-emerald-300/35 bg-emerald-500/15"
                        } ${opts?.onClickSlot ? "cursor-pointer hover:brightness-110" : ""}`}
                      >
                        <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                          <span className="font-bold text-teal-200">{slot.rooms.join(" + ")}</span>
                          <span className="text-white/75">{fmtTime(slot.starts_at)}</span>
                        </div>
                        <p className="font-semibold text-white leading-snug">{slot.module}</p>
                        {slot.teacher && <p className="text-[10px] text-white/70 truncate">{slot.teacher}</p>}

                        {(slot.mode === "online_remote" || slot.mode === "online_on_campus") && (
                          <div className="pt-0.5 text-[9px] font-semibold">
                            {slot.mode === "online_remote" ? (
                              <span className="inline-flex items-center gap-0.5 rounded bg-sky-400/25 px-1.5 py-0.5 text-sky-100">
                                <Laptop className="size-2.5" /> {t.onlineTag}
                              </span>
                            ) : (
                              <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-amber-100">
                                {t.onlineCampusTag}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : isExamWeeks ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-1 py-4 text-center text-white/35">
                  <Moon className="size-4" />
                  <span className="text-[10px] font-medium">{t.restDay}</span>
                </div>
              ) : (
                <div className="flex flex-1 items-center justify-center text-white/25 font-mono">
                  {t.noExamSlot}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const editedSlotObj =
    editingSlot && activeDraftCohort && editingSlot.cohortId === activeDraftCohort.proposal_id
      ? activeDraftCohort.schedule[editingSlot.index]
      : null;

  const isSolving = isSolvingAI;

  return (
    <div className="space-y-5 pb-12">
      {/* ================= HEADER & TWO CLEAN TABS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/20 bg-white/[0.10] p-1 backdrop-blur-2xl text-xs">
          <button
            type="button"
            onClick={() => setTab("scheduled")}
            className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "scheduled" ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
            }`}
          >
            {t.tabScheduled}
          </button>
          <button
            type="button"
            onClick={() => setTab("builder")}
            className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "builder" ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
            }`}
          >
            {t.tabBuilder}
          </button>
        </div>
      </div>

      {/* ================= TAB 1: SCHEDULED EXAMS ================= */}
      {tab === "scheduled" && (
        <div className="space-y-4 animate-tab-enter">
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/[0.12] p-4 backdrop-blur-2xl text-xs print:hidden">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-56">
                <label className="mb-1 block text-[10px] text-white/65">{t.field}</label>
                <GlassSelect
                  searchable
                  value={selDept}
                  onChange={(d) => {
                    setSelDept(d);
                    const match = proposals.find((p) => p.department === d);
                    if (match) {
                      setSelLevel(match.level);
                      setSelSection(match.section_label);
                    }
                  }}
                  options={scheduledDepts.map((d) => ({ value: d, label: d }))}
                />
              </div>

              <div className="w-28">
                <label className="mb-1 block text-[10px] text-white/65">{t.year}</label>
                <GlassSelect
                  value={selLevel}
                  onChange={(l) => {
                    setSelLevel(l);
                    const match = proposals.find((p) => p.department === selDept && p.level === l);
                    if (match) setSelSection(match.section_label);
                  }}
                  options={(scheduledLevels.length > 0 ? scheduledLevels : LEVELS).map((l) => ({ value: l, label: l }))}
                />
              </div>

              <div className="w-36">
                <label className="mb-1 block text-[10px] text-white/65">{t.section}</label>
                <GlassSelect
                  value={selSection}
                  onChange={setSelSection}
                  options={(scheduledSections.length > 0 ? scheduledSections : ["Section A"]).map((s) => ({
                    value: s,
                    label: s,
                  }))}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 font-semibold text-[#0B141A] hover:bg-slate-200"
            >
              <Printer className="size-3.5" />
              <span>{t.printTimetable}</span>
            </button>
          </div>

          {!activeCohort || !(activeCohort.generated_schedule || []).length ? (
            <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/70 backdrop-blur-2xl">
              {t.noScheduleYet}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/20 bg-white/[0.14] px-5 py-3.5 backdrop-blur-2xl text-xs">
                <div className="flex items-center gap-3">
                  <GraduationCap className="size-5 text-teal-200" />
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      {activeCohort.department} · {activeCohort.level} ({activeCohort.section_label})
                    </h2>
                    <p className="text-white/70">
                      {activeCohort.faculty} · {activeCohort.student_count} {t.students}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-white/75">
                  {fmtDate(activeCohort.week1_start)} – {fmtDate(addDaysIso(activeCohort.week1_start, 11))}
                </span>
              </div>

              {activeCohort.generated_schedule.some((s: any) => s.week === 0) &&
                renderWeekGrid(
                  addDaysIso(activeCohort.week1_start, -7),
                  t.week0Title,
                  activeCohort.generated_schedule.filter((s: any) => s.week === 0),
                  false,
                  {
                    onClickSlot: (slot) => {
                      if (slot.mode !== "online_remote") setDoorSlot(doorSlot === slot ? null : slot);
                    },
                  }
                )}

              {renderWeekGrid(
                activeCohort.week1_start,
                t.week1Title,
                activeCohort.generated_schedule.filter((s: any) => s.week === 1),
                true,
                {
                  onClickSlot: (slot) => setDoorSlot(doorSlot === slot ? null : slot),
                }
              )}

              {renderWeekGrid(
                addDaysIso(activeCohort.week1_start, 7),
                t.week2Title,
                activeCohort.generated_schedule.filter((s: any) => s.week === 2),
                true,
                {
                  onClickSlot: (slot) => setDoorSlot(doorSlot === slot ? null : slot),
                }
              )}

              {doorSlot && (
                <div className="animate-auth-enter rounded-2xl border border-white/25 bg-white text-[#0B141A] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-3">
                    <div>
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-teal-800">
                        {t.posterTitle}
                      </p>
                      <h3 className="text-lg font-bold mt-0.5">{doorSlot.module}</h3>
                      <p className="text-xs text-slate-600">
                        {activeCohort.department} · {activeCohort.level} ({activeCohort.section_label})
                      </p>
                    </div>
                    <span className="inline-block rounded-lg bg-[#052933] px-3 py-1.5 font-mono text-base font-bold text-white">
                      {doorSlot.rooms.join(" + ")}
                    </span>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-lg bg-slate-100 p-3">
                      <span className="block text-[10px] uppercase text-slate-500">Schedule</span>
                      <span className="font-mono font-bold">
                        {fmtDate(doorSlot.starts_at)} · {fmtTime(doorSlot.starts_at)}–{fmtTime(doorSlot.ends_at)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-100 p-3">
                      <span className="block text-[10px] uppercase text-slate-500">Seating (50% Spacing)</span>
                      <span className="font-mono font-bold">
                        1 – {doorSlot.student_count} ({t.students})
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-100 p-3">
                      <span className="block text-[10px] uppercase text-slate-500">Invigilators</span>
                      <span className="font-semibold">{doorSlot.teacher || "Assigned Staff"}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-3">
                    <p className="text-[11px] font-medium text-slate-600">{t.posterRules}</p>
                    <div className="flex items-center gap-3">
                      <QRCodeView value={`${window.location.origin}/salles/${doorSlot.rooms[0]}/porte`} size={58} />
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#052933] px-3.5 py-2 text-xs font-semibold text-white print:hidden"
                      >
                        <Printer className="size-3.5" />
                        <span>{t.printSheet}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: CREATE EXAM TIMETABLE ================= */}
      {tab === "builder" && (
        <div className="space-y-5 animate-tab-enter text-xs">
          {/* Before solved (or while solving): Two Giant Note Boxes + Siri Spotlight Bar */}
          {(!globalSolved || isSolving) && (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-white/25 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.32)] backdrop-blur-2xl space-y-2.5">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="size-4 text-teal-200" />
                    <div>
                      <h2 className="text-sm font-semibold text-white">{t.delegateBoxTitle}</h2>
                      <p className="text-[11px] text-white/65">{t.delegateBoxSub}</p>
                    </div>
                  </div>
                  <textarea
                    rows={7}
                    value={delegateNotes}
                    onChange={(e) => setDelegateNotes(e.target.value)}
                    placeholder={t.delegatePh}
                    className="w-full rounded-xl border border-white/20 bg-black/25 p-3.5 text-xs leading-relaxed text-white placeholder:text-white/35 focus:border-teal-300 focus:outline-none"
                  />
                </div>

                <div className="rounded-2xl border border-white/25 bg-white/[0.12] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.32)] backdrop-blur-2xl space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Users className="size-4 text-amber-200" />
                    <div>
                      <h2 className="text-sm font-semibold text-white">{t.teacherBoxTitle}</h2>
                      <p className="text-[11px] text-white/65">{t.teacherBoxSub}</p>
                    </div>
                  </div>
                  <textarea
                    rows={7}
                    value={teacherNotes}
                    onChange={(e) => setTeacherNotes(e.target.value)}
                    placeholder={t.teacherPh}
                    className="w-full rounded-xl border border-white/20 bg-black/25 p-3.5 text-xs leading-relaxed text-white placeholder:text-white/35 focus:border-amber-300 focus:outline-none"
                  />
                </div>
              </div>

              <div
                className={`siri-ring relative flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4 backdrop-blur-2xl transition-all duration-300 ${
                  isSolving
                    ? "bg-white/[0.20] shadow-[inset_0_1px_1px_rgba(255,255,255,0.55),0_0_40px_rgba(94,234,212,0.22)]"
                    : "bg-white/[0.15] shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_24px_60px_rgba(0,0,0,0.3)]"
                }`}
              >
                {isSolving ? (
                  <div className="flex w-full items-center justify-between gap-3 py-1">
                    <div className="flex items-center gap-3 text-xs font-medium text-white">
                      <Sparkles className="size-4 shrink-0 text-teal-200 animate-pulse" />
                      <span className="size-2 shrink-0 rounded-full bg-teal-300 animate-ping" />
                      <span>{lang === "ar" ? "الذكاء الاصطناعي يحلل الملاحظات ويبني الجدول..." : "AI is analyzing notes & solving university timetable..."}</span>
                    </div>
                    <span className="font-mono text-[11px] text-teal-200/80">UBMA AI</span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3">
                      <span className="text-white/80 font-medium">{t.week1Start}:</span>
                      <input
                        type="date"
                        dir="ltr"
                        value={globalWeek1}
                        onChange={(e) => setGlobalWeek1(e.target.value)}
                        className="rounded-xl border border-white/20 bg-black/25 px-3 py-2 font-mono text-white outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => runAiSolver()}
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#0B141A] transition-colors hover:bg-slate-200"
                    >
                      <Sparkles className="size-4 text-teal-700" />
                      <span>{`${t.solveAll} (${proposals.length})`}</span>
                    </button>
                  </>
                )}
              </div>
            </>
          )}

          {(aiThinkingText || aiExplanation || isSolvingAI) && (
            <div className="animate-auth-enter rounded-2xl border border-white/25 bg-white/[0.13] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.34),0_20px_50px_rgba(0,0,0,0.22)] backdrop-blur-2xl space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setThinkingOpen((v) => !v)}
                  className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-teal-200 hover:text-white transition-colors"
                >
                  <Sparkles className={`size-3.5 ${isSolvingAI ? "animate-spin" : ""}`} />
                  <span>{isSolvingAI ? "AI Reasoning Live..." : "AI Reasoning Chain-of-Thought"}</span>
                  <ChevronDown className={`size-3.5 transition-transform ${thinkingOpen ? "rotate-180" : ""}`} />
                </button>
                {isSolvingAI && (
                  <span className="flex items-center gap-1.5 font-mono text-[10px] text-teal-200">
                    <span className="size-2 rounded-full bg-teal-300 animate-ping" /> Streaming live
                  </span>
                )}
              </div>

              {thinkingOpen && (
                <div
                  ref={examThinkScrollRef}
                  className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/15 bg-white/[0.06] p-3.5 font-mono text-[11px] leading-relaxed text-white/90 scroll-smooth"
                >
                  {aiThinkingText || "Connecting to UBMA Exam AI..."}
                </div>
              )}

              {aiExplanation && (
                <div className="rounded-xl border border-white/20 bg-white/[0.08] p-3.5 text-xs text-white leading-relaxed">
                  <strong className="text-teal-200 block mb-1">AI Decision Summary:</strong>
                  {aiExplanation}
                </div>
              )}
            </div>
          )}

          {/* After solved: Clean review & edit canvas + Publish & Lock All Amphis */}
          {globalSolved && !isSolving && activeDraftCohort && (
            <div className="animate-auth-enter space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setGlobalSolved(null);
                    setEditingSlot(null);
                  }}
                  className="rounded-xl border border-white/20 bg-white/[0.08] px-4 py-2 text-xs font-medium text-white/85 hover:bg-white/15"
                >
                  &larr; {t.editNotes}
                </button>

                {canPublish && (
                  <button
                    type="button"
                    onClick={() => publishAllMut.mutate()}
                    disabled={publishAllMut.isPending}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-6 py-3 text-sm font-bold text-[#041D24] shadow-md transition-colors hover:bg-emerald-300 disabled:opacity-50"
                  >
                    <CheckCircle2 className="size-4" />
                    <span>{publishAllMut.isPending ? t.publishing : t.publishAll}</span>
                  </button>
                )}
              </div>

              {!isSolvingAI && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!followupPrompt.trim()) return;
                    runAiSolver(followupPrompt.trim());
                  }}
                  className="siri-ring relative flex items-center gap-2 rounded-2xl border border-white/25 bg-white/[0.14] p-2 shadow-[inset_0_1px_1px_rgba(255,255,255,0.34)] backdrop-blur-2xl"
                >
                  <Bot className="size-4 text-teal-200 shrink-0 ms-2" />
                  <input
                    value={followupPrompt}
                    onChange={(e) => setFollowupPrompt(e.target.value)}
                    placeholder={
                      lang === "ar"
                        ? "اطلب تعديلاً من الذكاء الاصطناعي (مثال: 'انقل امتحان التشفير إلى الخميس بعد الظهر')..."
                        : "Ask AI to revise (e.g. 'Move Cryptographie to Thursday afternoon')..."
                    }
                    className="flex-1 bg-transparent px-2 text-xs text-white placeholder:text-white/45 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!followupPrompt.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-40"
                  >
                    <span>{lang === "ar" ? "تعديل بالذكاء الاصطناعي" : "Instruct AI"}</span>
                    <Send className="size-3.5" />
                  </button>
                </form>
              )}

              <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/[0.12] p-4 backdrop-blur-2xl">
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-white">{t.inspectField}:</span>
                  <div className="w-72">
                    <GlassSelect
                      searchable
                      value={String(activeDraftCohort.proposal_id)}
                      onChange={(val) => {
                        setDraftCohortId(Number(val));
                        setEditingSlot(null);
                      }}
                      options={globalSolved.cohorts.map((c: any) => ({
                        value: String(c.proposal_id),
                        label: `${c.department} · ${c.level} (${c.section_label}) — ${c.student_count} st.`,
                      }))}
                    />
                  </div>
                </div>
                <span className="text-[11px] text-teal-200/85 flex items-center gap-1.5">
                  <Edit3 className="size-3.5" /> {t.clickToEdit}
                </span>
              </div>

              {editedSlotObj && editingSlot && (
                <div className="animate-auth-enter relative z-20 rounded-2xl border border-amber-300/45 bg-amber-400/[0.14] p-4 backdrop-blur-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-white">
                      {t.editSlotTitle}: <span className="text-amber-200">{editedSlotObj.module}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingSlot(null)}
                      className="rounded-lg bg-white px-3 py-1 font-semibold text-[#0B141A]"
                    >
                      {t.closeEdit}
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-white/75">Date</label>
                      <input
                        type="date"
                        dir="ltr"
                        value={editedSlotObj.date}
                        onChange={(e) => {
                          const nd = e.target.value;
                          const hhmm = fmtTime(editedSlotObj.starts_at);
                          const matchSlot = TIME_SLOTS.find((ts) => ts.value === hhmm) || TIME_SLOTS[0];
                          const wDiff = Math.floor(
                            (new Date(nd).getTime() - new Date(globalWeek1).getTime()) / (7 * 86400_000)
                          );
                          updateDraftSlot(editingSlot.cohortId, editingSlot.index, {
                            date: nd,
                            week: wDiff < 0 ? 0 : wDiff === 0 ? 1 : 2,
                            starts_at: `${nd}T${matchSlot.value}:00+00:00`,
                            ends_at: `${nd}T${matchSlot.end}:00+00:00`,
                          });
                        }}
                        className="w-full rounded-xl border border-white/20 bg-black/30 px-2.5 py-2 font-mono text-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-white/75">Time Slot</label>
                      <GlassSelect
                        value={fmtTime(editedSlotObj.starts_at)}
                        onChange={(val) => {
                          const ts = TIME_SLOTS.find((x) => x.value === val) || TIME_SLOTS[0];
                          updateDraftSlot(editingSlot.cohortId, editingSlot.index, {
                            starts_at: `${editedSlotObj.date}T${ts.value}:00+00:00`,
                            ends_at: `${editedSlotObj.date}T${ts.end}:00+00:00`,
                          });
                        }}
                        options={TIME_SLOTS.map((ts) => ({ value: ts.value, label: ts.label }))}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-white/75">Amphitheater / Mode</label>
                      <GlassSelect
                        searchable
                        value={editedSlotObj.rooms[0]}
                        onChange={(val) => {
                          updateDraftSlot(editingSlot.cohortId, editingSlot.index, {
                            rooms: [val],
                            mode:
                              val === "ONLINE"
                                ? "online_remote"
                                : editedSlotObj.mode === "online_remote"
                                ? "in_person"
                                : editedSlotObj.mode,
                          });
                        }}
                        options={[
                          { value: "ONLINE", label: "ONLINE (Remote)" },
                          ...(globalSolved.amphis || []).map((a: string) => ({ value: a, label: a })),
                        ]}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-white/75">Supervisor</label>
                      <input
                        value={editedSlotObj.teacher || ""}
                        onChange={(e) =>
                          updateDraftSlot(editingSlot.cohortId, editingSlot.index, { teacher: e.target.value })
                        }
                        className="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-white outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeDraftCohort.schedule.some((s: any) => s.week === 0) &&
                renderWeekGrid(
                  addDaysIso(globalWeek1, -7),
                  t.week0Title,
                  activeDraftCohort.schedule.filter((s: any) => s.week === 0),
                  false,
                  {
                    fullSchedule: activeDraftCohort.schedule,
                    selectedFullIndex: editingSlot?.cohortId === activeDraftCohort.proposal_id ? editingSlot?.index : null,
                    onClickSlot: (_, idx) => setEditingSlot({ cohortId: activeDraftCohort.proposal_id, index: idx }),
                  }
                )}

              {renderWeekGrid(
                globalWeek1,
                t.week1Title,
                activeDraftCohort.schedule.filter((s: any) => s.week === 1),
                true,
                {
                  fullSchedule: activeDraftCohort.schedule,
                  selectedFullIndex: editingSlot?.cohortId === activeDraftCohort.proposal_id ? editingSlot?.index : null,
                  onClickSlot: (_, idx) => setEditingSlot({ cohortId: activeDraftCohort.proposal_id, index: idx }),
                }
              )}

              {renderWeekGrid(
                addDaysIso(globalWeek1, 7),
                t.week2Title,
                activeDraftCohort.schedule.filter((s: any) => s.week === 2),
                true,
                {
                  fullSchedule: activeDraftCohort.schedule,
                  selectedFullIndex: editingSlot?.cohortId === activeDraftCohort.proposal_id ? editingSlot?.index : null,
                  onClickSlot: (_, idx) => setEditingSlot({ cohortId: activeDraftCohort.proposal_id, index: idx }),
                }
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
