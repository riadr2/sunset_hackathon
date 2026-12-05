import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Cpu,
  CreditCard,
  KeyRound,
  Package,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDateTime } from "@/shared/lib/format";
import { roomKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { MANAGER_ROLES } from "@/shared/types/api";
import { useSession } from "@/stores/session";

type LostTab = "found" | "lost" | "returned";

const CATEGORIES = [
  { value: "electronics", en: "Electronics / USB / Calc", ar: "إلكترونيات / فلاش / آلة حاسبة", icon: Cpu },
  { value: "id_card", en: "Student / Staff ID Card", ar: "بطاقة طالب / مهنية", icon: CreditCard },
  { value: "notebook", en: "Notebooks / Books", ar: "كراريس / كتب", icon: BookOpen },
  { value: "keys", en: "Keys / Personal Gear", ar: "مفاتيح / أغراض شخصية", icon: KeyRound },
  { value: "other", en: "Other Item", ar: "غرض آخر", icon: Package },
];

const COPY = {
  fr: {
    title: "Objets Trouvés & Perdus",
    sub: "Déclaration liée à la salle avec rapprochement automatique sur la séance.",
    foundBtn: "J'ai trouvé un objet",
    lostBtn: "J'ai perdu un objet",
    closeForm: "Annuler",
    tabFound: "Trouvés",
    tabLost: "Perdus",
    tabReturned: "Restitués",
    searchPh: "Rechercher objet, salle ou cours...",
    itemLabel: "Objet trouvé / perdu",
    itemPh: "ex : Clé USB bleue, Calculatrice Casio, Carte étudiant",
    category: "Catégorie",
    room: "Salle",
    when: "Date & Heure",
    details: "Détails (optionnel)",
    detailsPh: "ex : Sur la première rangée...",
    addPhoto: "Photo",
    submitFound: "Publier objet trouvé",
    submitLost: "Publier avis de perte",
    submitting: "Enregistrement...",
    likelyClass: "Séance :",
    markReturned: "Marquer restitué",
    ownerPh: "Restitué à (Nom / ID)...",
    confirmReturn: "Confirmer restitution",
    returnedTo: "Restitué à",
    noItems: "Aucun objet dans cette catégorie.",
  },
  en: {
    title: "Room Lost & Found",
    sub: "Items found or lost inside classrooms — automatically matched to the class held in that room.",
    foundBtn: "I Found Something",
    lostBtn: "I Lost Something",
    closeForm: "Cancel",
    tabFound: "Found at Campus",
    tabLost: "Lost Reports",
    tabReturned: "Returned",
    searchPh: "Search item, room, or class...",
    itemLabel: "What was found / lost?",
    itemPh: "e.g. Blue SanDisk USB, Casio Calculator, Student Card",
    category: "Category",
    room: "Room",
    when: "Date & Time",
    details: "Details (optional)",
    detailsPh: "e.g. Left on front row desk near the projector...",
    addPhoto: "Add photo",
    submitFound: "Post Found Item",
    submitLost: "Post Lost Item",
    submitting: "Saving...",
    likelyClass: "Session:",
    markReturned: "Mark Returned",
    ownerPh: "Claimed by (Name / ID)...",
    confirmReturn: "Confirm Return",
    returnedTo: "Returned to",
    noItems: "No items in this section.",
  },
  ar: {
    title: "مفقودات القاعات",
    sub: "تسجيل الأغراض المعثور عليها أو المفقودة داخل القاعات ومطابقتها تلقائياً مع الحصة الدراسية.",
    foundBtn: "وجدت غرضاً",
    lostBtn: "أضعت غرضاً",
    closeForm: "إلغاء",
    tabFound: "أغراض معثور عليها",
    tabLost: "بلاغات الضياع",
    tabReturned: "تم تسليمها",
    searchPh: "بحث عن غرض، قاعة أو حصة...",
    itemLabel: "ما هو الغرض؟",
    itemPh: "مثال: فلاش ديسك أزرق، آلة حاسبة، بطاقة طالب",
    category: "الفئة",
    room: "القاعة",
    when: "التاريخ والوقت",
    details: "تفاصيل إضافية (اختياري)",
    detailsPh: "مثال: على الطاولة الأولى قرب السبورة...",
    addPhoto: "إرفاق صورة",
    submitFound: "نشر الغرض المعثور عليه",
    submitLost: "نشر بلاغ الضياع",
    submitting: "جاري الحفظ...",
    likelyClass: "الحصة:",
    markReturned: "تم تسليمه لصاحبه",
    ownerPh: "اسم المستلم...",
    confirmReturn: "تأكيد التسليم",
    returnedTo: "سُلّم إلى",
    noItems: "لا توجد عناصر في هذا القسم.",
  },
};

export default function LostFoundPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];
  const isManager = user ? MANAGER_ROLES.includes(user.role) : false;

  const [tab, setTab] = useState<LostTab>("found");
  const [q, setQ] = useState("");
  const [formKind, setFormKind] = useState<"found" | "lost" | null>(null);

  const [itemName, setItemName] = useState("");
  const [category, setCategory] = useState("electronics");
  const [roomCode, setRoomCode] = useState("ELN-43");
  const [whenVal, setWhenVal] = useState(() => new Date().toISOString().slice(0, 16));
  const [description, setDescription] = useState("");
  const [photoData, setPhotoData] = useState("");

  const [returningId, setReturningId] = useState<number | null>(null);
  const [claimedBy, setClaimedBy] = useState("");

  const { data: items, isLoading } = useQuery({
    queryKey: ["lost-found"],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/lost-found", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed");
      return res.json() as Promise<any[]>;
    },
    refetchInterval: 15_000,
  });

  const { data: roomsRes } = useQuery({
    queryKey: roomKeys.search({ lostRooms: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const rooms = roomsRes?.data.rooms ?? [];
  const allItems = items ?? [];

  const foundOpen = allItems.filter((x) => x.kind === "found" && x.status === "open");
  const lostOpen = allItems.filter((x) => x.kind === "lost" && x.status === "open");
  const returnedItems = allItems.filter((x) => x.status === "returned");

  const visibleItems = useMemo(() => {
    const base = tab === "found" ? foundOpen : tab === "lost" ? lostOpen : returnedItems;
    const needle = q.trim().toLowerCase();
    if (!needle) return base;
    return base.filter((x) =>
      `${x.item_name} ${x.room_code} ${x.description} ${x.matched_session}`.toLowerCase().includes(needle)
    );
  }, [tab, foundOpen, lostOpen, returnedItems, q]);

  const createMut = useMutation({
    mutationFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/lost-found", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          kind: formKind,
          room_code: roomCode,
          category,
          item_name: itemName,
          description,
          photo_data: photoData,
          occurred_at: new Date(whenVal).toISOString(),
        }),
      });
      if (!res.ok) throw new Error("Failed to submit");
      return res.json();
    },
    onSuccess: (created) => {
      toast.success(
        created.matched_session
          ? lang === "ar"
            ? `تم التسجيل ومطابقة الحصة: ${created.matched_session}`
            : `Posted & matched to class: ${created.matched_session}`
          : lang === "ar"
          ? "تم تسجيل الغرض"
          : "Item posted"
      );
      setItemName("");
      setDescription("");
      setPhotoData("");
      setTab(created.kind);
      setFormKind(null);
      void qc.invalidateQueries({ queryKey: ["lost-found"] });
    },
    onError: () => toast.error("Could not save item"),
  });

  const returnMut = useMutation({
    mutationFn: async (id: number) => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/lost-found/${id}/return`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ claimed_by: claimedBy.trim() }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم تسجيل التسليم" : "Marked as returned");
      setReturningId(null);
      setClaimedBy("");
      void qc.invalidateQueries({ queryKey: ["lost-found"] });
    },
  });

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setPhotoData(reader.result as string);
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5 pb-12">
      {/* ================= HEADER & TWO CLEAR ACTIONS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFormKind(formKind === "found" ? null : "found")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
              formKind === "found"
                ? "bg-teal-300 text-[#041D24]"
                : "bg-white text-[#0B141A] hover:bg-slate-200"
            }`}
          >
            {formKind === "found" ? <X className="size-4" /> : <Plus className="size-4" />}
            <span>{formKind === "found" ? t.closeForm : t.foundBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => setFormKind(formKind === "lost" ? null : "lost")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
              formKind === "lost"
                ? "border-amber-300 bg-amber-400/30 text-white"
                : "border-white/25 bg-white/[0.12] text-white hover:bg-white/20"
            }`}
          >
            {formKind === "lost" ? <X className="size-4" /> : <Search className="size-3.5" />}
            <span>{formKind === "lost" ? t.closeForm : t.lostBtn}</span>
          </button>
        </div>
      </div>

      {/* ================= SMOOTH INLINE ITEM FORM ================= */}
      {formKind && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="animate-auth-enter relative z-20 rounded-2xl border border-white/30 bg-white/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl space-y-4 text-xs"
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-white/80">{t.itemLabel}</label>
              <input
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder={t.itemPh}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 focus:border-white/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.category}</label>
              <GlassSelect
                value={category}
                onChange={setCategory}
                options={CATEGORIES.map((c) => ({ value: c.value, label: lang === "ar" ? c.ar : c.en }))}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.room}</label>
              <GlassSelect
                searchable
                value={roomCode}
                onChange={setRoomCode}
                options={rooms.map((r) => ({ value: r.code, label: `${r.code} · ${r.department}` }))}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4 items-start">
            <div>
              <label className="mb-1.5 block text-white/80">{t.when}</label>
              <input
                type="datetime-local"
                dir="ltr"
                value={whenVal}
                onChange={(e) => setWhenVal(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-2.5 py-2 font-mono text-white outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-white/80">{t.details}</label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.detailsPh}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.addPhoto}</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/30 bg-white/[0.06] py-2 px-3 text-white/85 hover:bg-white/[0.12]">
                <Camera className="size-4 text-teal-200" />
                <span>{t.addPhoto}</span>
                <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} className="hidden" />
              </label>
              {photoData && (
                <img src={photoData} alt="Preview" className="mt-2 h-16 w-full rounded-xl border border-white/20 object-cover" />
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormKind(null)}
              className="rounded-xl border border-white/20 px-4 py-2 text-white/80 hover:bg-white/10"
            >
              {t.closeForm}
            </button>
            <button
              type="submit"
              disabled={createMut.isPending}
              className="rounded-xl bg-white px-5 py-2 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-40"
            >
              {createMut.isPending ? t.submitting : formKind === "found" ? t.submitFound : t.submitLost}
            </button>
          </div>
        </form>
      )}

      {/* ================= TABS + SEARCH ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/20 bg-white/[0.10] p-1 backdrop-blur-2xl text-xs">
          {(
            [
              ["found", `${t.tabFound} (${foundOpen.length})`],
              ["lost", `${t.tabLost} (${lostOpen.length})`],
              ["returned", `${t.tabReturned} (${returnedItems.length})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTab(val)}
              className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
                tab === val ? "bg-white text-[#0B141A] font-semibold shadow-sm" : "text-white/80 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.10] px-3 py-1.5 backdrop-blur-xl text-xs w-full sm:w-64">
          <Search className="size-3.5 text-white/50" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.searchPh}
            className="w-full bg-transparent text-white placeholder:text-white/40 outline-none"
          />
        </div>
      </div>

      {/* ================= ITEMS LIST ================= */}
      {isLoading ? (
        <p className="py-10 text-center text-xs text-white/60">...</p>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/65 backdrop-blur-2xl">
          {t.noItems}
        </div>
      ) : (
        <div className="space-y-3 animate-tab-enter">
          {visibleItems.map((item) => {
            const cat = CATEGORIES.find((c) => c.value === item.category) || CATEGORIES[4];
            const Icon = cat.icon;
            const canReturn =
              item.status === "open" && (item.reporter_login === user?.login || isManager);
            const isReturning = returningId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-white/20 bg-white/[0.11] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {item.photo_data && item.photo_data.startsWith("data:image") ? (
                      <img
                        src={item.photo_data}
                        alt=""
                        className="size-12 shrink-0 rounded-xl border border-white/20 object-cover"
                      />
                    ) : (
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.08] text-teal-200">
                        <Icon className="size-4" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                          {item.room_code}
                        </span>
                        <span className="text-[11px] text-white/65">{fmtDateTime(item.occurred_at)}</span>
                        {item.status === "returned" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-100">
                            <CheckCircle2 className="size-3" />
                            {t.returnedTo}: {item.claimed_by}
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-white">{item.item_name}</p>
                      {item.description && <p className="text-white/75">{item.description}</p>}
                    </div>
                  </div>

                  {canReturn && (
                    <button
                      type="button"
                      onClick={() => setReturningId(isReturning ? null : item.id)}
                      className="rounded-xl border border-emerald-300/35 bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-100 hover:bg-emerald-500/30 shrink-0"
                    >
                      {t.markReturned}
                    </button>
                  )}
                </div>

                {/* Automatic Schedule Class Match Strip */}
                {item.matched_session && (
                  <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-[11px] text-white/85">
                    <Sparkles className="size-3.5 shrink-0 text-teal-200" />
                    <span>
                      <strong className="text-teal-200">{t.likelyClass}</strong> {item.matched_session}
                    </span>
                  </div>
                )}

                {/* Inline Return Handover Form */}
                {isReturning && (
                  <div className="animate-auth-enter flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300/30 bg-black/25 p-3">
                    <input
                     
                      value={claimedBy}
                      onChange={(e) => setClaimedBy(e.target.value)}
                      placeholder={t.ownerPh}
                      className="flex-1 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-white placeholder:text-white/40 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!claimedBy.trim()) {
                          toast.error(t.ownerPh);
                          return;
                        }
                        returnMut.mutate(item.id);
                      }}
                      className="rounded-lg bg-emerald-400 px-3.5 py-1.5 font-semibold text-[#0B141A]"
                    >
                      {t.confirmReturn}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
