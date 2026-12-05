import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, CheckCircle2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { roomKeys, ticketKeys } from "@/shared/lib/query-keys";
import type { MaintenanceTicket, RankedRoom } from "@/shared/types/api";
import { useSession } from "@/stores/session";

export function TicketDialog({
  room,
  rooms,
  onClose,
}: {
  room?: { code: string; name: string };
  rooms?: RankedRoom[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const lang = useSession((s) => s.lang);

  const [roomCode, setRoomCode] = useState(room?.code || rooms?.[0]?.code || "ELN-43");
  const [equipment, setEquipment] = useState("clim");
  const [urgency, setUrgency] = useState<"basse" | "moyenne" | "haute">("haute");
  const [description, setDescription] = useState("");
  const [photoData, setPhotoData] = useState("");
  const [receipt, setReceipt] = useState<MaintenanceTicket | null>(null);

  const ticketMut = useMutation({
    mutationFn: () =>
      api.createTicket({
        room_code: roomCode,
        equipment,
        urgency,
        description: description.trim() || (lang === "ar" ? "عطل في تجهيزات القاعة" : lang === "fr" ? "Panne signalée sur le local" : "Equipment issue reported"),
        photo_data: photoData,
      }),
    onSuccess: (res) => {
      toast.success(lang === "ar" ? `تم تسجيل البلاغ ${res.number}` : `Report ${res.number} submitted`);
      void qc.invalidateQueries({ queryKey: ticketKeys.all });
      void qc.invalidateQueries({ queryKey: roomKeys.all });
      setReceipt(res);
    },
    onError: (err: any) => toast.error(err.detail?.message || "Failed to submit report"),
  });

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setPhotoData(reader.result as string);
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3" onClick={onClose}>
      <div
        className="animate-auth-enter w-full max-w-md rounded-2xl border border-white/25 bg-[#101922]/85 p-5 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <div>
            <h2 className="text-base font-semibold">
              {lang === "ar" ? "الإبلاغ عن عطل" : lang === "fr" ? "Signaler une panne" : "Report a Room Issue"}
            </h2>
            <p className="text-[11px] text-white/60">
              {room ? `${room.code} · ${room.name}` : lang === "ar" ? "اختر القاعة وأرفق صورة" : lang === "fr" ? "Sélectionnez la salle et joignez une photo" : "Select room and attach photo"}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        </div>

        {receipt ? (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 p-4 text-center space-y-1.5">
              <CheckCircle2 className="mx-auto size-8 text-emerald-300" />
              <p className="font-mono text-base font-bold text-white">{receipt.number}</p>
              <p className="text-emerald-200">
                {lang === "ar"
                  ? `تم إرسال البلاغ لفريق الصيانة (${receipt.room_code})`
                  : `Submitted to maintenance team (${receipt.room_code})`}
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-white px-4 py-2 font-semibold text-[#0B141A]"
              >
                {lang === "ar" ? "تم" : lang === "fr" ? "Terminer" : "Done"}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ticketMut.mutate();
            }}
            className="space-y-3.5 text-xs"
          >
            {!room && rooms && (
              <div>
                <label className="mb-1 block font-medium text-white/80">{lang === "ar" ? "القاعة" : "Room"}</label>
                <select
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value)}
                  className="w-full rounded-lg border border-white/20 bg-[#14202A] px-3 py-2 font-mono text-white"
                >
                  {rooms.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.code} — {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-white/80">{lang === "ar" ? "التجهيز" : "Equipment"}</label>
                <select
                  value={equipment}
                  onChange={(e) => setEquipment(e.target.value)}
                  className="w-full rounded-lg border border-white/20 bg-[#14202A] px-3 py-2 text-white"
                >
                  <option value="clim">{lang === "ar" ? "مكيف الهواء" : lang === "fr" ? "Climatisation" : "Air Conditioning"}</option>
                  <option value="vp">{lang === "ar" ? "جهاز العرض (Data Show)" : lang === "fr" ? "Vidéoprojecteur (VP)" : "Projector"}</option>
                  <option value="tbi">{lang === "ar" ? "السبورة التفاعلية" : lang === "fr" ? "Tableau TBI" : "Smartboard"}</option>
                  <option value="reseau">{lang === "ar" ? "الشبكة والإنترنت" : lang === "fr" ? "Réseau / Wi-Fi" : "Network / Wi-Fi"}</option>
                  <option value="electricite">{lang === "ar" ? "الكهرباء والإنارة" : lang === "fr" ? "Électricité / Éclairage" : "Electrical / Lights"}</option>
                  <option value="sieges">{lang === "ar" ? "الكراسي والطاولات" : lang === "fr" ? "Chaises & Tables" : "Chairs & Desks"}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-white/80">{lang === "ar" ? "الأولوية" : "Urgency"}</label>
                <select
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as any)}
                  className="w-full rounded-lg border border-white/20 bg-[#14202A] px-3 py-2 font-semibold text-rose-300"
                >
                  <option value="haute">{lang === "ar" ? "مستعجل" : lang === "fr" ? "Haute" : "Urgent"}</option>
                  <option value="moyenne">{lang === "ar" ? "متوسط" : lang === "fr" ? "Moyenne" : "Medium"}</option>
                  <option value="basse">{lang === "ar" ? "عادي" : lang === "fr" ? "Basse" : "Low"}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium text-white/80">{lang === "ar" ? "وصف المشكلة" : lang === "fr" ? "Description de la panne" : "Issue details"}</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={lang === "ar" ? "مثال: المكيف لا يشتغل وهناك تسرب مياه..." : "e.g. A/C unit is leaking and not cooling..."}
                className="w-full rounded-lg border border-white/20 bg-white/[0.08] px-3 py-2 text-white placeholder:text-white/40 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-white/80">{lang === "ar" ? "صورة من الهاتف" : lang === "fr" ? "Photo (mobile / fichier)" : "Attach photo"}</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/25 bg-white/[0.05] p-3 text-white/80 hover:border-white/50">
                <Camera className="size-4 text-sky-300" />
                <span>{lang === "ar" ? "التقاط صورة أو اختيار ملف" : lang === "fr" ? "Prendre une photo ou choisir un fichier" : "Take photo or choose file"}</span>
                <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} className="hidden" />
              </label>
              {photoData && (
                <img src={photoData} alt="Preview" className="mt-2 h-24 w-full rounded-lg border border-white/20 object-cover" />
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-white/15 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/20 px-4 py-2 font-medium text-white/80 hover:bg-white/10"
              >
                {lang === "ar" ? "إلغاء" : lang === "fr" ? "Annuler" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={ticketMut.isPending}
                className="rounded-lg bg-rose-500 px-4 py-2 font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
              >
                {ticketMut.isPending
                  ? lang === "ar"
                    ? "جاري الإرسال..."
                    : lang === "fr" ? "Envoi..." : "Sending..."
                  : lang === "ar"
                  ? "إرسال البلاغ"
                  : lang === "fr" ? "Envoyer le signalement" : "Submit report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
