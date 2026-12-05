import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BadgeCheck,
  Cable,
  CheckCircle2,
  Clock,
  KeyRound,
  Mic,
  Plus,
  Projector,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtTime } from "@/shared/lib/format";
import { roomKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { useSession } from "@/stores/session";

type GearTab = "out" | "overdue" | "history";

const ITEM_TYPES = [
  { value: "room_key", en: "Room Key", ar: "مفتاح قاعة", icon: KeyRound },
  { value: "projector", en: "Portable Projector", ar: "جهاز عرض محمول", icon: Projector },
  { value: "mic_kit", en: "Wireless Mic Kit", ar: "ميكروفون لاسلكي", icon: Mic },
  { value: "hdmi_kit", en: "HDMI / Adapter Kit", ar: "كابل HDMI / محول", icon: Cable },
  { value: "lab_badge", en: "Lab Access Badge", ar: "بطاقة دخول مخبر", icon: BadgeCheck },
];

const COPY = {
  fr: {
    title: "Clés & Matériel",
    sub: "Suivi des clés de salles, vidéoprojecteurs portables et kits audio.",
    checkoutBtn: "Sortir clé / matériel",
    closeForm: "Annuler",
    tabOut: "Sortis",
    tabOverdue: "En retard",
    tabHistory: "Historique",
    searchPh: "Rechercher salle, matériel ou détenteur...",
    itemType: "Type",
    room: "Salle",
    holder: "Remis à",
    dueTime: "Retour prévu",
    notes: "État / Notes (optionnel)",
    notesPh: "ex : Avec câble HDMI et télécommande...",
    submitCheckout: "Confirmer la sortie",
    submitting: "Enregistrement...",
    keyWarning: "Clé déjà détenue par",
    dueLabel: "Retour",
    overdueBadge: "En retard",
    returnedBadge: "Retourné",
    markReturned: "Enregistrer retour",
    returnNotePh: "État au retour (optionnel)...",
    confirmReturn: "Confirmer retour",
    noItems: "Aucun élément dans cette vue.",
    outAt: "Sortie",
    backAt: "Retour",
  },
  en: {
    title: "Keys & Gear Desk",
    sub: "Track physical room keys, portable projectors, and audio kits checked out across Sidi Amar.",
    checkoutBtn: "Check Out Key / Gear",
    closeForm: "Cancel",
    tabOut: "Checked Out",
    tabOverdue: "Overdue",
    tabHistory: "Returned History",
    searchPh: "Search room, item, or holder...",
    itemType: "Item type",
    room: "Room",
    holder: "Checked out to",
    dueTime: "Due back at",
    notes: "Condition / Notes (optional)",
    notesPh: "e.g. Includes HDMI cable & remote...",
    submitCheckout: "Confirm Checkout",
    submitting: "Saving...",
    keyWarning: "Room key already held by",
    dueLabel: "Due",
    overdueBadge: "Overdue",
    returnedBadge: "Returned",
    markReturned: "Mark Returned",
    returnNotePh: "Return condition note (optional)...",
    confirmReturn: "Confirm Return",
    noItems: "No items in this view.",
    outAt: "Out",
    backAt: "Returned",
  },
  ar: {
    title: "سجل المفاتيح والعتاد",
    sub: "متابعة عهدة مفاتيح القاعات، أجهزة العرض المحمولة والميكروفونات عبر سيدي عمار.",
    checkoutBtn: "تسليم مفتاح / عتاد",
    closeForm: "إلغاء",
    tabOut: "في العهدة حالياً",
    tabOverdue: "متأخر عن الإرجاع",
    tabHistory: "سجل الإرجاع",
    searchPh: "بحث بالقاعة، العتاد أو المستلم...",
    itemType: "نوع العتاد",
    room: "القاعة",
    holder: "المستلم",
    dueTime: "موعد الإرجاع",
    notes: "الحالة / ملاحظات (اختياري)",
    notesPh: "مثال: مع كابل HDMI وجهاز التحكم...",
    submitCheckout: "تأكيد التسليم",
    submitting: "جاري التسجيل...",
    keyWarning: "مفتاح القاعة بحوزة",
    dueLabel: "الإرجاع",
    overdueBadge: "متأخر",
    returnedBadge: "تم الإرجاع",
    markReturned: "تسجيل الإرجاع",
    returnNotePh: "ملاحظة عند الإرجاع (اختياري)...",
    confirmReturn: "تأكيد الإرجاع",
    noItems: "لا توجد سجلات في هذا القسم.",
    outAt: "استلام",
    backAt: "إرجاع",
  },
};

export default function KeysGearPage() {
  const qc = useQueryClient();
  const { user, lang } = useSession();
  const t = COPY[lang];

  const [tab, setTab] = useState<GearTab>("out");
  const [q, setQ] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  const [itemType, setItemType] = useState("room_key");
  const [roomCode, setRoomCode] = useState("AG-B-13");
  const [holderName, setHolderName] = useState(user?.name || "");
  const [dueTime, setDueTime] = useState(() => {
    const d = new Date(Date.now() + 2 * 3600_000);
    return d.toISOString().slice(11, 16);
  });
  const [notes, setNotes] = useState("");

  const [returningId, setReturningId] = useState<number | null>(null);
  const [returnNote, setReturnNote] = useState("");

  const { data: custodyList = [], isLoading } = useQuery({
    queryKey: ["keys-gear"],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/keys-gear", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed");
      return res.json() as Promise<any[]>;
    },
    refetchInterval: 15_000,
  });

  const { data: roomsRes } = useQuery({
    queryKey: roomKeys.search({ gearRooms: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const { data: roomHint } = useQuery({
    queryKey: ["gear-hint", roomCode],
    queryFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/keys-gear/room-hint/${roomCode}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return res.json() as Promise<any>;
    },
    enabled: formOpen && !!roomCode,
  });

  useEffect(() => {
    if (roomHint?.suggested_holder) setHolderName(roomHint.suggested_holder);
    if (roomHint?.suggested_due_at) setDueTime(roomHint.suggested_due_at.slice(11, 16));
  }, [roomHint]);

  const rooms = roomsRes?.data.rooms ?? [];

  const checkedOutNow = custodyList.filter((g) => g.status === "checked_out");
  const overdueNow = custodyList.filter((g) => g.status === "checked_out" && g.is_overdue);
  const historyList = custodyList.filter((g) => g.status === "returned");

  const visibleList = useMemo(() => {
    const base = tab === "out" ? checkedOutNow : tab === "overdue" ? overdueNow : historyList;
    const needle = q.trim().toLowerCase();
    if (!needle) return base;
    return base.filter((g) =>
      `${g.room_code} ${g.item_label} ${g.holder_name} ${g.notes}`.toLowerCase().includes(needle)
    );
  }, [tab, checkedOutNow, overdueNow, historyList, q]);

  const checkoutMut = useMutation({
    mutationFn: async () => {
      const token = useSession.getState().token;
      const today = new Date().toISOString().slice(0, 10);
      const dueIso = new Date(`${today}T${dueTime}:00Z`).toISOString();
      const res = await fetch("/api/v1/keys-gear/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          room_code: roomCode,
          item_type: itemType,
          holder_name: holderName,
          due_back_at: dueIso,
          notes,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Checkout failed");
      }
      return res.json();
    },
    onSuccess: (created) => {
      toast.success(`${created.item_label} → ${created.holder_name}`);
      setNotes("");
      setFormOpen(false);
      setTab("out");
      void qc.invalidateQueries({ queryKey: ["keys-gear"] });
    },
    onError: (err: any) => toast.error(err.message),
  });

  const returnMut = useMutation({
    mutationFn: async (id: number) => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/keys-gear/${id}/return`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ notes: returnNote }),
      });
      if (!res.ok) throw new Error("Return failed");
      return res.json();
    },
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم تسجيل الإرجاع" : "Marked as returned");
      setReturningId(null);
      setReturnNote("");
      void qc.invalidateQueries({ queryKey: ["keys-gear"] });
    },
  });

  return (
    <div className="space-y-5 pb-12">
      {/* ================= HEADER ================= */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">{t.title}</h1>
        </div>

        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0B141A] shadow-sm transition-colors hover:bg-slate-200"
        >
          {formOpen ? <X className="size-4" /> : <Plus className="size-4" />}
          <span>{formOpen ? t.closeForm : t.checkoutBtn}</span>
        </button>
      </div>

      {/* ================= SMOOTH INLINE CHECKOUT FORM ================= */}
      {formOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            checkoutMut.mutate();
          }}
          className="animate-auth-enter relative z-20 rounded-2xl border border-white/30 bg-white/[0.16] p-5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_20px_50px_rgba(0,0,0,0.28)] backdrop-blur-2xl space-y-4 text-xs"
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-white/80">{t.itemType}</label>
              <GlassSelect
                value={itemType}
                onChange={setItemType}
                options={ITEM_TYPES.map((it) => ({ value: it.value, label: lang === "ar" ? it.ar : it.en }))}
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

            <div>
              <label className="mb-1.5 block text-white/80">{t.holder}</label>
              <input
                required
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-white/80">{t.dueTime}</label>
              <input
                type="time"
                dir="ltr"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 font-mono text-white outline-none"
              />
            </div>
          </div>

          {itemType === "room_key" && roomHint?.key_already_out && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3.5 py-2 text-amber-100">
              <AlertCircle className="size-4 shrink-0" />
              <span>
                {t.keyWarning}: <strong>{roomHint.key_already_out}</strong>
              </span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3 items-end">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-white/80">{t.notes}</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.notesPh}
                className="w-full rounded-xl border border-white/20 bg-white/[0.10] px-3 py-2 text-white placeholder:text-white/40 outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-white/20 px-4 py-2 text-white/80 hover:bg-white/10"
              >
                {t.closeForm}
              </button>
              <button
                type="submit"
                disabled={checkoutMut.isPending}
                className="rounded-xl bg-white px-5 py-2 font-semibold text-[#0B141A] hover:bg-slate-200 disabled:opacity-40"
              >
                {checkoutMut.isPending ? t.submitting : t.submitCheckout}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ================= TABS + SEARCH ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-white/20 bg-white/[0.10] p-1 backdrop-blur-2xl text-xs">
          {(
            [
              ["out", `${t.tabOut} (${checkedOutNow.length})`],
              ["overdue", `${t.tabOverdue} (${overdueNow.length})`],
              ["history", `${t.tabHistory} (${historyList.length})`],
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

      {/* ================= CUSTODY LIST ================= */}
      {isLoading ? (
        <p className="py-10 text-center text-xs text-white/60">...</p>
      ) : visibleList.length === 0 ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-10 text-center text-xs text-white/65 backdrop-blur-2xl">
          {t.noItems}
        </div>
      ) : (
        <div className="space-y-3 animate-tab-enter">
          {visibleList.map((g) => {
            const meta = ITEM_TYPES.find((x) => x.value === g.item_type) || ITEM_TYPES[0];
            const Icon = meta.icon;
            const isReturning = returningId === g.id;

            return (
              <div
                key={g.id}
                className="rounded-2xl border border-white/20 bg-white/[0.11] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)] backdrop-blur-2xl space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/20 ${
                        g.is_overdue
                          ? "bg-rose-500/20 text-rose-200"
                          : g.status === "returned"
                          ? "bg-emerald-500/20 text-emerald-200"
                          : "bg-white/[0.08] text-teal-200"
                      }`}
                    >
                      <Icon className="size-4" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                          {g.room_code}
                        </span>
                        {g.is_overdue && (
                          <span className="rounded-full bg-rose-500/30 px-2.5 py-0.5 text-[10px] font-semibold text-rose-100">
                            {t.overdueBadge}
                          </span>
                        )}
                        {g.status === "returned" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-100">
                            <CheckCircle2 className="size-3" /> {t.returnedBadge}
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-white">{g.item_label}</p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/70">
                        <span className="inline-flex items-center gap-1 text-white/90 font-medium">
                          <UserCheck className="size-3 text-teal-200" /> {g.holder_name}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="size-3" />
                          {t.outAt}: {fmtTime(g.checked_out_at)} ·{" "}
                          {g.status === "returned" && g.returned_at
                            ? `${t.backAt}: ${fmtTime(g.returned_at)}`
                            : `${t.dueLabel}: ${fmtTime(g.due_back_at)}`}
                        </span>
                      </div>
                      {g.notes && <p className="text-[11px] text-white/70 pt-0.5">{g.notes}</p>}
                    </div>
                  </div>

                  {g.status === "checked_out" && (
                    <button
                      type="button"
                      onClick={() => setReturningId(isReturning ? null : g.id)}
                      className="rounded-xl border border-emerald-300/35 bg-emerald-500/20 px-3.5 py-1.5 font-semibold text-emerald-100 hover:bg-emerald-500/30 shrink-0"
                    >
                      {t.markReturned}
                    </button>
                  )}
                </div>

                {isReturning && (
                  <div className="animate-auth-enter flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300/30 bg-black/25 p-3">
                    <input
                     
                      value={returnNote}
                      onChange={(e) => setReturnNote(e.target.value)}
                      placeholder={t.returnNotePh}
                      className="flex-1 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-white placeholder:text-white/40 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => returnMut.mutate(g.id)}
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
