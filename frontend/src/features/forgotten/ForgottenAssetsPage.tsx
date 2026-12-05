import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, CheckCircle2, Plus, Recycle, Search, Warehouse, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDzd } from "@/shared/lib/format";
import { roomKeys } from "@/shared/lib/query-keys";
import { GlassSelect } from "@/shared/ui/GlassSelect";
import { useSession } from "@/stores/session";

export default function ForgottenAssetsPage() {
  const qc = useQueryClient();
  const { lang } = useSession();

  const [tab, setTab] = useState<"in_storage" | "reallocated">("in_storage");
  const [q, setQ] = useState("");
  const [reallocateModal, setReallocateModal] = useState<any | null>(null);
  const [targetRoom, setTargetRoom] = useState("H12");
  const [transferNote, setTransferNote] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [fCode, setFCode] = useState("");
  const [fName, setFName] = useState("");
  const [fCategory, setFCategory] = useState("Projector");
  const [fQty] = useState(1);
  const [fLocation, setFLocation] = useState("Hangar Central Sidi Amar");
  const [fCondition, setFCondition] = useState("operational");
  const [fDonor, setFDonor] = useState("");
  const [fValue, setFValue] = useState(150000);
  const [fNotes] = useState("");

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ["forgotten-assets"],
    queryFn: async () => {
      const res = await fetch("/api/v1/forgotten-assets");
      return res.json() as Promise<any[]>;
    },
    refetchInterval: 15_000,
  });

  const { data: roomsRes } = useQuery({
    queryKey: roomKeys.search({ forgottenTarget: true }),
    queryFn: ({ signal }) => api.search({ include_all: "true" }, signal),
  });

  const rooms = roomsRes?.data.rooms ?? [];

  const inStorage = assets.filter((a) => a.status === "in_storage");
  const reallocated = assets.filter((a) => a.status === "reallocated");

  const visibleList = useMemo(() => {
    const base = tab === "in_storage" ? inStorage : reallocated;
    const needle = q.trim().toLowerCase();
    if (!needle) return base;
    return base.filter((a) =>
      `${a.asset_code} ${a.name} ${a.warehouse_location} ${a.category} ${a.donor_room}`.toLowerCase().includes(needle)
    );
  }, [tab, inStorage, reallocated, q]);

  const reallocateMut = useMutation({
    mutationFn: async ({ assetId, targetRoom, notes }: { assetId: number; targetRoom: string; notes: string }) => {
      const token = useSession.getState().token;
      const res = await fetch(`/api/v1/forgotten-assets/${assetId}/reallocate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ target_room_code: targetRoom, notes }),
      });
      if (!res.ok) throw new Error("Reallocation failed");
      return res.json();
    },
    onSuccess: (d) => {
      toast.success(lang === "ar" ? `تمت إعادة تخصيص العتاد إلى القاعة ${d.reallocated_to_room}` : `Reallocated to ${d.reallocated_to_room}!`);
      setReallocateModal(null);
      setTransferNote("");
      void qc.invalidateQueries({ queryKey: ["forgotten-assets"] });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
    },
    onError: () => toast.error("Action denied (A3/N* required)"),
  });

  const createMut = useMutation({
    mutationFn: async () => {
      const token = useSession.getState().token;
      const res = await fetch("/api/v1/forgotten-assets", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          asset_code: fCode,
          name: fName,
          category: fCategory,
          quantity: Number(fQty),
          warehouse_location: fLocation,
          condition: fCondition,
          donor_room: fDonor,
          notes: fNotes,
          estimated_value_dzd: Number(fValue),
        }),
      });
      if (!res.ok) throw new Error("Registration failed");
      return res.json();
    },
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم تسجيل العتاد المخزن بنجاح" : "Surplus asset added to registry");
      setAddOpen(false);
      setFCode("");
      setFName("");
      void qc.invalidateQueries({ queryKey: ["forgotten-assets"] });
    },
  });

  return (
    <div className="space-y-5 pb-12 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white flex items-center gap-2.5">
            <Archive className="size-6 text-teal-300" />
            <span>{lang === "ar" ? "الممتلكات المنسية — Patrimoine oublié" : "Forgotten Assets & Warehouse Surplus"}</span>
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 font-semibold text-[#0B141A] hover:bg-slate-200"
        >
          {addOpen ? <X className="size-4" /> : <Plus className="size-4" />}
          <span>{addOpen ? "Cancel" : lang === "ar" ? "تسجيل عتاد من المستودع" : "Register Stored Asset"}</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-4 backdrop-blur-xl">
          <span className="text-[11px] text-white/60">Total Stored Assets</span>
          <p className="font-mono text-xl font-bold text-white mt-1">{inStorage.length} items</p>
        </div>
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 p-4 backdrop-blur-xl">
          <span className="text-[11px] text-emerald-200">Reallocated to Rooms</span>
          <p className="font-mono text-xl font-bold text-emerald-200 mt-1">{reallocated.length} saved</p>
        </div>
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-4 backdrop-blur-xl">
          <span className="text-[11px] text-white/60">Operational Ready</span>
          <p className="font-mono text-xl font-bold text-teal-200 mt-1">
            {inStorage.filter((a) => a.condition === "operational").length}
          </p>
        </div>
        <div className="rounded-2xl border border-white/20 bg-white/[0.10] p-4 backdrop-blur-xl">
          <span className="text-[11px] text-white/60">Saved Budget Value</span>
          <p className="font-mono text-base font-bold text-amber-200 mt-1">
            {fmtDzd(reallocated.reduce((acc, a) => acc + (a.estimated_value_dzd || 0), 0))}
          </p>
        </div>
      </div>

      {/* Inline Registration Form */}
      {addOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="animate-auth-enter rounded-2xl border border-white/25 bg-white/[0.14] p-5 backdrop-blur-2xl space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-white/70">Asset Code</label>
              <input
                required
                value={fCode}
                onChange={(e) => setFCode(e.target.value.toUpperCase())}
                placeholder="STK-VP-09"
                className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 font-mono text-white outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-white/70">Equipment Name & Model</label>
              <input
                required
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                placeholder="Epson 4500-Lumen Ceiling Projector"
                className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-white/70">Category</label>
              <select
                value={fCategory}
                onChange={(e) => setFCategory(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-[#12212B] px-3 py-2 text-white outline-none"
              >
                <option value="Projector">Projector (Data Show)</option>
                <option value="Workstation">PC Workstation</option>
                <option value="Audio">Audio / Wireless Mic</option>
                <option value="Furniture">Student Desks / Chairs</option>
                <option value="Lab Instrument">Lab Instrument</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4 items-end">
            <div>
              <label className="mb-1 block text-white/70">Warehouse Location</label>
              <input
                value={fLocation}
                onChange={(e) => setFLocation(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-white/70">Physical Condition</label>
              <select
                value={fCondition}
                onChange={(e) => setFCondition(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-[#12212B] px-3 py-2 text-white outline-none"
              >
                <option value="operational">Operational & Tested (جاهز)</option>
                <option value="repairable">Needs Minor Repair (يحتاج صيانة)</option>
                <option value="scrap">For Spare Parts (قطع غيار)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-white/70">Origin / Donor Room</label>
              <input
                value={fDonor}
                onChange={(e) => setFDonor(e.target.value)}
                placeholder="e.g. AMPHI-04"
                className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-white/70">Est. Value (DA)</label>
              <input
                type="number"
                value={fValue}
                onChange={(e) => setFValue(Number(e.target.value))}
                className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3 py-2 font-mono text-white outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-xl border border-white/20 px-4 py-2 text-white/75"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMut.isPending}
              className="rounded-xl bg-white px-5 py-2 font-semibold text-[#0B141A]"
            >
              Save to Warehouse
            </button>
          </div>
        </form>
      )}

      {/* Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-2xl border border-white/20 bg-white/[0.08] p-1">
          <button
            type="button"
            onClick={() => setTab("in_storage")}
            className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "in_storage" ? "bg-white text-[#0B141A] font-semibold" : "text-white/75 hover:text-white"
            }`}
          >
            {lang === "ar" ? "في المستودع جاهز للاستعمال" : "In Storage"} ({inStorage.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("reallocated")}
            className={`rounded-xl px-3.5 py-1.5 font-medium transition-all ${
              tab === "reallocated" ? "bg-white text-[#0B141A] font-semibold" : "text-white/75 hover:text-white"
            }`}
          >
            {lang === "ar" ? "تمت إعادة توزيعه للقاعات" : "Reallocated"} ({reallocated.length})
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/20 bg-black/25 px-3 py-1.5 w-full sm:w-64">
          <Search className="size-3.5 text-white/50" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search warehouse..."
            className="w-full bg-transparent text-white placeholder:text-white/40 outline-none"
          />
        </div>
      </div>

      {/* Assets Grid */}
      {isLoading ? (
        <p className="py-12 text-center text-white/60">Loading stored assets...</p>
      ) : visibleList.length === 0 ? (
        <div className="rounded-2xl border border-white/20 bg-white/[0.08] p-12 text-center text-white/60">
          No surplus warehouse assets found in this view.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleList.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-white/20 bg-white/[0.11] p-4 shadow-sm backdrop-blur-2xl space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-teal-200">{a.asset_code}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      a.condition === "operational"
                        ? "bg-emerald-500/25 text-emerald-100"
                        : a.condition === "repairable"
                        ? "bg-amber-500/25 text-amber-100"
                        : "bg-rose-500/25 text-rose-100"
                    }`}
                  >
                    {a.condition}
                  </span>
                </div>

                <p className="text-sm font-semibold text-white">{a.name}</p>
                <p className="text-[11px] text-white/70 flex items-center gap-1">
                  <Warehouse className="size-3 text-teal-300" /> {a.warehouse_location}
                </p>
                {a.notes && <p className="text-[11px] text-white/60 pt-0.5">{a.notes}</p>}
              </div>

              <div className="border-t border-white/12 pt-3 flex items-center justify-between gap-2">
                <span className="font-mono text-white/80 font-semibold">{fmtDzd(a.estimated_value_dzd)}</span>

                {a.status === "in_storage" ? (
                  <button
                    type="button"
                    onClick={() => setReallocateModal(a)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-300 px-3 py-1.5 font-bold text-[#041D24] hover:bg-teal-200 transition-colors"
                  >
                    <Recycle className="size-3.5" />
                    <span>{lang === "ar" ? "تخصيص لقاعة" : "Reallocate"}</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-emerald-300 font-bold">
                    <CheckCircle2 className="size-3.5" /> {a.reallocated_to_room}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reallocate Dialog */}
      {reallocateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setReallocateModal(null)}>
          <div
            className="w-full max-w-md rounded-2xl border border-white/25 bg-[#0c1a26]/90 p-6 text-white shadow-2xl backdrop-blur-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <div>
                <h3 className="text-base font-semibold text-white">Reallocate Stored Asset</h3>
                <p className="text-xs text-white/60">{reallocateModal.name} ({reallocateModal.asset_code})</p>
              </div>
              <button type="button" onClick={() => setReallocateModal(null)} className="text-white/60 hover:text-white">
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-white/70">Target Classroom / Lab to equip</label>
                <GlassSelect
                  searchable
                  value={targetRoom}
                  onChange={setTargetRoom}
                  options={rooms.map((r) => ({ value: r.code, label: `${r.code} · ${r.department} (${r.capacity_nom} seats)` }))}
                />
              </div>

              <div>
                <label className="mb-1 block text-white/70">Transfer Note</label>
                <input
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="e.g. Equipped projector for Master AI courses..."
                  className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-white outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-white/12">
              <button
                type="button"
                onClick={() => setReallocateModal(null)}
                className="rounded-xl border border-white/20 px-4 py-2 text-white/75"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reallocateMut.isPending}
                onClick={() => reallocateMut.mutate({ assetId: reallocateModal.id, targetRoom, notes: transferNote })}
                className="rounded-xl bg-teal-300 px-5 py-2 font-bold text-[#041D24] hover:bg-teal-200"
              >
                {reallocateMut.isPending ? "Transferring..." : "Confirm Reallocation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
