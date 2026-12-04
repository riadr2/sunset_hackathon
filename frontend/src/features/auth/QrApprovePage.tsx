import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";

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
      toast.success("Desktop session unlocked");
    },
    onError: () => toast.error("Invalid credentials"),
  });

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas p-5 text-ink">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-2">
          <div className="inline-flex size-10 items-center justify-center rounded-lg bg-[#09090B] text-white">
            {done ? <CheckCircle2 className="size-5" /> : <Smartphone className="size-5" />}
          </div>
          <h1 className="text-xl font-semibold tracking-tight">
            {done ? "Session approved" : "Approve desktop sign-in"}
          </h1>
          <p className="text-xs text-ink-3">
            UBMA Spaces · Sidi Amar Campus
          </p>
        </div>

        {done ? (
          <div className="border-l-2 border-success bg-success-bg px-4 py-3 text-xs text-success">
            You are now signed in on your computer. You may close this page.
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              approveMut.mutate();
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="mb-1.5 block font-medium text-ink-2">Account</label>
              <select
                value={selectedLogin}
                onChange={(e) => setSelectedLogin(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink"
              >
                {(demoUsers || []).map((u) => (
                  <option key={u.login} value={u.login}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block font-medium text-ink-2">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink"
              />
            </div>

            <button
              type="submit"
              disabled={approveMut.isPending}
              className="w-full rounded-lg bg-[#09090B] py-2.5 text-sm font-medium text-white hover:bg-zinc-800"
            >
              {approveMut.isPending ? "Approving..." : "Approve sign-in"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}