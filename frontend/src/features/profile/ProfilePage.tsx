import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Building2,
  Camera,
  Clock,
  Hash,
  Mail,
  MapPin,
  Phone,
  Shield,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { fmtDate, fmtTime } from "@/shared/lib/format";
import { ROLE_NAMES } from "@/shared/lib/i18n";
import { reservationKeys } from "@/shared/lib/query-keys";
import { useSession } from "@/stores/session";

export default function ProfilePage() {
  const { user, lang } = useSession();

  const [avatar, setAvatar] = useState<string>(() => {
    if (!user) return "";
    return localStorage.getItem(`ubma_avatar_${user.login}`) || "";
  });

  const { data: me } = useQuery({
    queryKey: ["auth-me"],
    queryFn: () => api.authMe(),
    enabled: !!user,
  });

  const { data: myReservations = [] } = useQuery({
    queryKey: reservationKeys.list({ mine: user?.login }),
    queryFn: () => api.reservations({ demandeur: user?.login }),
    enabled: !!user,
  });

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setAvatar(dataUrl);
      localStorage.setItem(`ubma_avatar_${user.login}`, dataUrl);
      toast.success(lang === "ar" ? "تم تحديث الصورة الشخصية" : "Profile picture updated");
    };
    reader.readAsDataURL(file);
  };

  const removePhoto = () => {
    if (!user) return;
    setAvatar("");
    localStorage.removeItem(`ubma_avatar_${user.login}`);
    toast.success(lang === "ar" ? "تمت إزالة الصورة الشخصية" : "Profile picture removed");
  };

  if (!user) return null;

  const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
    user.name
  )}&background=0D9488&color=fff&bold=true&size=256`;

  const activeRes = myReservations.filter((r) =>
    ["confirmee", "demandee", "arbitrage"].includes(r.status)
  );
  const modules: string[] = me?.specialty_modules || [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12 text-xs">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          {lang === "ar" ? "الملف الشخصي والحساب" : "User Profile & Account"}
        </h1>
      </div>

      {/* Main Rich Identity Card */}
      <div className="rounded-3xl border border-white/25 bg-white/[0.14] p-6 sm:p-8 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_20px_50px_rgba(0,0,0,0.25)] backdrop-blur-2xl">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="flex flex-col items-center gap-2">
            <label className="group relative flex size-28 cursor-pointer items-center justify-center overflow-hidden rounded-3xl border-2 border-white/30 bg-white/10 shadow-lg transition-all hover:border-teal-300 hover:ring-4 hover:ring-teal-300/30">
              <img
                src={avatar || defaultAvatar}
                alt={user.name}
                className="h-full w-full object-cover"
              />
              <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity text-white text-[10px] font-medium gap-1">
                <Camera className="size-5 text-teal-200" />
                <span>{lang === "ar" ? "تغيير الصورة" : "Change photo"}</span>
              </span>
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
            </label>

            {avatar && (
              <button
                type="button"
                onClick={removePhoto}
                className="inline-flex items-center gap-1 text-[10px] text-rose-300 hover:text-rose-100 transition-colors"
              >
                <Trash2 className="size-3" />
                <span>{lang === "ar" ? "إزالة الصورة" : "Remove photo"}</span>
              </button>
            )}
          </div>

          <div className="flex-1 text-center sm:text-start space-y-2.5">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <h2 className="text-xl sm:text-2xl font-bold text-white">{user.name}</h2>
              <span className="rounded-full border border-teal-300/40 bg-teal-400/20 px-3 py-0.5 font-mono text-xs font-bold text-teal-200">
                {user.role}
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                {ROLE_NAMES[lang][user.role] || user.role}
              </span>
            </div>

            {me?.title && <p className="text-sm font-medium text-teal-100">{me.title}</p>}
            {me?.bio && <p className="text-white/75 leading-relaxed max-w-2xl">{me.bio}</p>}

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-1.5 pt-1 text-white/80 font-mono text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5 text-teal-300" /> {user.login}
              </span>
              {me?.matricule && (
                <span className="inline-flex items-center gap-1.5">
                  <Hash className="size-3.5 text-sky-300" /> {me.matricule}
                </span>
              )}
              {me?.phone && (
                <span className="inline-flex items-center gap-1.5" dir="ltr">
                  <Phone className="size-3.5 text-emerald-300" /> {me.phone}
                </span>
              )}
              {me?.office && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5 text-amber-300" /> {me.office}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modules / Responsibilities + Account Grid */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-5 shadow-sm backdrop-blur-2xl space-y-3">
          <div className="flex items-center gap-2 border-b border-white/12 pb-2.5">
            <Shield className="size-4 text-teal-200" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-200">
              {lang === "ar" ? "الانتماء والصلاحيات" : "Academic Affiliation & RBAC"}
            </h3>
          </div>

          <div className="space-y-2 text-white/85">
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-white/60">Department:</span>
              <span className="font-semibold text-white">{user.department}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-white/60">Campus:</span>
              <span className="font-semibold text-white">Pôle Universitaire Sidi Amar</span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-white/60">Active Bookings:</span>
              <span className="font-mono font-bold text-teal-300">{activeRes.length}</span>
            </div>
            {me?.powers && (
              <p className="pt-1 text-[11px] text-white/75 leading-relaxed">{me.powers}</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-5 shadow-sm backdrop-blur-2xl space-y-3">
          <div className="flex items-center gap-2 border-b border-white/12 pb-2.5">
            <ShieldCheck className="size-4 text-emerald-300" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-200">
              {lang === "ar" ? "الأمان والتحقق المزدوج" : "Security & Authentication"}
            </h3>
          </div>

          <div className="space-y-2 text-white/85">
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-white/60">Password Hash:</span>
              <span className="font-mono text-[11px] text-white">Argon2id (Secured)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-white/60">2FA / TOTP:</span>
              <span className={`font-mono font-semibold ${me?.totp_enabled ? "text-emerald-300" : "text-amber-300"}`}>
                {me?.totp_enabled ? "Enabled" : "Optional"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/10">
              <span className="text-white/60">Passkeys Enrolled:</span>
              <span className="font-mono font-semibold text-white">{me?.passkeys?.length ?? 0}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-white/60">Recovery Codes Left:</span>
              <span className="font-mono font-semibold text-white">{me?.recovery_codes_remaining ?? 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Enrolled Modules / Responsibilities */}
      {modules.length > 0 && (
        <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-5 shadow-sm backdrop-blur-2xl space-y-3">
          <div className="flex items-center gap-2 border-b border-white/12 pb-2.5">
            <BookOpen className="size-4 text-sky-300" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200">
              {lang === "ar" ? "المقاييس والمسؤوليات" : "Modules & Responsibilities"}
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {modules.map((m) => (
              <span
                key={m}
                className="rounded-xl border border-white/20 bg-white/[0.08] px-3 py-1.5 font-medium text-white"
              >
                {m}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Personal Upcoming Reservations */}
      {activeRes.length > 0 && (
        <div className="rounded-2xl border border-white/20 bg-white/[0.11] p-5 shadow-sm backdrop-blur-2xl space-y-3">
          <div className="flex items-center gap-2 border-b border-white/12 pb-2.5">
            <Building2 className="size-4 text-teal-300" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-200">
              {lang === "ar" ? "حجوزاتي ونشاطاتي القادمة" : "My Upcoming Room Sessions"}
            </h3>
          </div>
          <div className="divide-y divide-white/10">
            {activeRes.slice(0, 8).map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="rounded bg-white/15 px-2 py-0.5 font-mono font-bold text-teal-200">
                    {r.room_code}
                  </span>
                  <span className="font-medium text-white">{r.motive}</span>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-white/75">
                  <Clock className="size-3" />
                  {fmtDate(r.starts_at)} · {fmtTime(r.starts_at)}–{fmtTime(r.ends_at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
