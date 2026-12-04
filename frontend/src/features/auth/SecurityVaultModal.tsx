import { startRegistration } from "@simplewebauthn/browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fingerprint, KeyRound, ShieldCheck, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { tr } from "@/shared/lib/i18n";
import { QRCodeView } from "@/shared/ui/qrcode";
import { useSession } from "@/stores/session";

export function SecurityVaultModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const lang = useSession((s) => s.lang);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const { data: me, isLoading } = useQuery({
    queryKey: ["auth-me"],
    queryFn: () => api.authMe(),
  });

  const enrollPasskey = async () => {
    try {
      const begin = await api.webauthnRegBegin();
      const attResp = await startRegistration({ optionsJSON: begin.options });
      await api.webauthnRegComplete(begin.challenge_id, attResp, "Touch ID / Device Passkey");
      toast.success(lang === "ar" ? "تم تسجيل مفتاح المرور" : "Passkey added successfully");
      void qc.invalidateQueries({ queryKey: ["auth-me"] });
    } catch (err: any) {
      toast.error(err?.detail?.message || err?.message || "Cancelled");
    }
  };

  const delPasskeyMut = useMutation({
    mutationFn: (id: number) => api.deletePasskey(id),
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم الحذف" : "Passkey removed");
      void qc.invalidateQueries({ queryKey: ["auth-me"] });
    },
  });

  const start2faMut = useMutation({
    mutationFn: () => api.setup2fa(),
    onSuccess: (d) => setTotpSetup(d),
  });

  const confirm2faMut = useMutation({
    mutationFn: () => api.confirm2fa(totpSetup!.secret, totpCode),
    onSuccess: (res) => {
      toast.success(lang === "ar" ? "تم تفعيل التحقق بخطوتين" : "Two-step verification enabled");
      setTotpSetup(null);
      setTotpCode("");
      setRecoveryCodes(res.recovery_codes);
      void qc.invalidateQueries({ queryKey: ["auth-me"] });
    },
    onError: () => toast.error(lang === "ar" ? "الرمز غير صحيح" : "Invalid code"),
  });

  const disable2faMut = useMutation({
    mutationFn: () => api.disable2fa(),
    onSuccess: () => {
      toast.success(lang === "ar" ? "تم الإيقاف" : "Two-step verification disabled");
      void qc.invalidateQueries({ queryKey: ["auth-me"] });
    },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4" onClick={onClose}>
      <div
        className="animate-auth-enter w-full max-w-lg rounded-2xl border border-white/25 bg-[#12161D]/72 p-6 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_24px_64px_rgba(0,0,0,0.5)] backdrop-blur-2xl space-y-5 max-h-[90dvh] overflow-y-auto text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="size-5 text-slate-200" />
            <div>
              <h2 className="text-base font-semibold text-white">{tr(lang, "vaultTitle")}</h2>
              <p className="font-mono text-[11px] text-teal-100/70">{me?.login}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-teal-200/70 hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        </div>

        {isLoading ? (
          <p className="py-6 text-center text-teal-100/70">...</p>
        ) : (
          <>
            <div className="rounded-xl border border-white/15 bg-black/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Fingerprint className="size-4 text-slate-200" />
                  <span>{tr(lang, "vaultPasskeys")}</span>
                </div>
                <button
                  type="button"
                  onClick={enrollPasskey}
                  className="rounded-lg bg-white px-3 py-1.5 font-semibold text-[#041D24] hover:bg-teal-50 transition-colors"
                >
                  {tr(lang, "vaultAddPasskey")}
                </button>
              </div>

              {(me?.passkeys || []).length === 0 ? (
                <p className="text-teal-100/70">{tr(lang, "vaultNoPasskey")}</p>
              ) : (
                <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-white/[0.04]">
                  {me.passkeys.map((pk: any) => (
                    <div key={pk.id} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <p className="font-medium text-white">{pk.device_name}</p>
                        <p className="font-mono text-[10px] text-teal-200/60">uses: {pk.sign_count}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => delPasskeyMut.mutate(pk.id)}
                        className="rounded p-1.5 text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/15 bg-black/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <KeyRound className="size-4 text-slate-200" />
                  <span>{tr(lang, "vault2fa")}</span>
                </div>

                {me?.totp_enabled ? (
                  <button
                    type="button"
                    onClick={() => disable2faMut.mutate()}
                    className="rounded-lg border border-rose-300/30 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/25"
                  >
                    {tr(lang, "vaultDisable2fa")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => start2faMut.mutate()}
                    className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 font-semibold text-white hover:bg-white/20"
                  >
                    {tr(lang, "vaultEnable2fa")}
                  </button>
                )}
              </div>

              {totpSetup && (
                <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-white/15 bg-black/25 p-3.5">
                  <div className="rounded-lg bg-white p-1.5">
                    <QRCodeView value={totpSetup.otpauth_uri} size={126} />
                  </div>
                  <div className="flex-1 space-y-2.5">
                    <p className="font-medium text-white">{tr(lang, "vaultScanQr")}</p>
                    <p className="font-mono text-[10px] text-teal-200/75 break-all">{totpSetup.secret}</p>
                    <div className="flex gap-2" dir="ltr">
                      <input
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        placeholder="000000"
                        className="w-28 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-center font-mono text-white focus:border-teal-300 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => confirm2faMut.mutate()}
                        className="rounded-lg bg-white px-3.5 py-1.5 font-semibold text-[#041D24]"
                      >
                        {tr(lang, "vaultConfirm")}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {recoveryCodes && (
                <div className="rounded-lg border border-amber-300/30 bg-amber-400/10 p-3 space-y-2">
                  <p className="font-semibold text-amber-200">{tr(lang, "vaultRecovery")}</p>
                  <div className="grid grid-cols-2 gap-1 font-mono text-[11px] text-white" dir="ltr">
                    {recoveryCodes.map((c) => (
                      <span key={c}>{c}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
