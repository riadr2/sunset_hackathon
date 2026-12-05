import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Lock, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { GlassSelect } from "@/shared/ui/GlassSelect";

export default function QrApprovePage() {
  const { sid } = useParams<{ sid: string }>();
  const [selectedLogin, setSelectedLogin] = useState("benali@univ-annaba.dz");
  const [password, setPassword] = useState("sunset-demo");
  const [done, setDone] = useState(false);

  const { data: demoUsers } = useQuery({
    queryKey: ["demo-users-qr"],
    queryFn: () => api.demoUsers(),
  });

  useEffect(() => {
    if (!sid) return;
    api.qrScan(sid).catch(() => {});
  }, [sid]);

  const approveMut = useMutation({
    mutationFn: () => api.qrApprove(sid!, selectedLogin, password),
    onSuccess: () => {
      setDone(true);
      toast.success("Session déverrouillée sur votre ordinateur !");
    },
    onError: () => toast.error("Identifiants incorrects"),
  });

  return (
    <div className="relative z-10 flex min-h-dvh items-center justify-center p-4 sm:p-6 text-white">
      <div className="w-full max-w-sm rounded-3xl border border-white/25 bg-white/[0.14] p-6 sm:p-8 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_24px_64px_rgba(0,0,0,0.55)] backdrop-blur-2xl backdrop-saturate-150 space-y-5 text-center">
        
        <div className="space-y-2">
          {done ? (
            <div className="mx-auto flex size-14 items-center justify-center rounded-full border-2 border-emerald-300 bg-emerald-500/25 text-emerald-200">
              <CheckCircle2 className="size-8" />
            </div>
          ) : (
            <div className="mx-auto flex size-14 items-center justify-center rounded-full border border-white/25 bg-white/10 text-teal-200">
              <Smartphone className="size-7" />
            </div>
          )}
          <h1 className="text-xl font-bold tracking-tight text-white">
            {done ? "Connexion confirmée !" : "Autoriser la session"}
          </h1>
          <p className="text-xs text-white/75">
            {done
              ? "Votre ordinateur est maintenant connecté. Vous pouvez fermer cet onglet."
              : "Validez la connexion sur votre ordinateur depuis ce mobile."}
          </p>
        </div>

        {!done && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              approveMut.mutate();
            }}
            className="space-y-4 text-xs text-start"
          >
            <div>
              <label className="mb-1 block font-medium text-white/80">Compte à connecter</label>
              <GlassSelect
                value={selectedLogin}
                onChange={setSelectedLogin}
                options={(demoUsers || []).map((u) => ({
                  value: u.login,
                  label: `${u.name} (${u.role})`,
                }))}
              />
            </div>

            <div>
              <label className="mb-1 block font-medium text-white/80">Mot de passe</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/[0.08] px-3.5 py-2.5 text-white outline-none focus:border-teal-300"
              />
            </div>

            <button
              type="submit"
              disabled={approveMut.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-xs font-bold text-[#0B141A] hover:bg-slate-200 disabled:opacity-50 transition-colors"
            >
              <Lock className="size-3.5" />
              <span>{approveMut.isPending ? "Validation en cours..." : "Autoriser la connexion"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
