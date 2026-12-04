import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Mail, Menu, Shield, Smartphone, Sparkles, X } from "lucide-react";
import { useEffect } from "react";
import { CopilotDrawer } from "@/shared/ui/CopilotDrawer";
import { useState } from "react";
import { useLocation } from "react-router-dom";

import { SecurityVaultModal } from "@/features/auth/SecurityVaultModal";
import { api } from "@/shared/lib/api-client";
import { fmtTime } from "@/shared/lib/format";
import { tr } from "@/shared/lib/i18n";
import { notificationKeys } from "@/shared/lib/query-keys";
import { useSession } from "@/stores/session";
import { useSidebar } from "@/stores/sidebar";

const ROUTE_TITLES: Record<string, string> = {
  "/": "navAsk",
  "/studio": "navStudio",
  "/faults": "navFaults",
  "/events": "navEvents",
  "/lost-found": "navLost",
  "/exams": "navExams",
  "/keys-gear": "navKeys",
  "/guard-sweep": "navGuard",
  "/emergency": "navEmergency",
  "/lab-benches": "navBenches",
  "/energy": "navEnergy",
  "/vault": "navVault",
};

export function Topbar() {
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const { user, lang, setLang } = useSession();
  const setMobileOpen = useSidebar((s) => s.setMobileOpen);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setCopilotOpen((v) => !v); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [drawerTab, setDrawerTab] = useState<"notif" | "email" | "sms">("notif");

  const { data: notifications } = useQuery({
    queryKey: [...notificationKeys.all, user?.login],
    queryFn: () => api.notifications("in_app"),
    enabled: !!user,
    refetchInterval: 12_000,
  });

  const { data: outbox } = useQuery({
    queryKey: ["outbox"],
    queryFn: () => api.notificationsOutbox(),
    enabled: drawerOpen && !!user,
  });

  const readAllMut = useMutation({
    mutationFn: () => api.readAllNotifications(),
    onSuccess: () => void qc.invalidateQueries({ queryKey: notificationKeys.all }),
  });

  const unreadCount = (notifications || []).filter((n) => !n.is_read).length;
  const emails = (outbox || []).filter((o) => o.channel === "email");
  const smsList = (outbox || []).filter((o) => o.channel === "sms");
  const titleKey = ROUTE_TITLES[pathname] || "navAsk";

  return (
    <>
      <header className="sticky top-3 lg:top-4 z-30 flex h-14 w-full items-center justify-between rounded-2xl border border-white/25 bg-white/[0.15] px-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.38),0_12px_32px_rgba(0,0,0,0.2)] backdrop-blur-2xl backdrop-saturate-150 lg:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-white/15 bg-white/[0.05] p-2 text-white hover:bg-white/10 lg:hidden"
            aria-label="Menu"
          >
            <Menu className="size-4" />
          </button>

          <h2 className="text-sm sm:text-base font-semibold tracking-tight text-white">
            {tr(lang, titleKey)}
          </h2>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center rounded-full border border-white/15 bg-white/[0.06] p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                lang === "en" ? "bg-white text-[#052933]" : "text-slate-300 hover:text-white"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("ar")}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                lang === "ar" ? "bg-white text-[#052933]" : "text-slate-300 hover:text-white"
              }`}
            >
              العربية
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCopilotOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/35 bg-teal-400/15 px-3 py-1.5 text-xs font-semibold text-teal-100 hover:bg-teal-400/25 transition-colors"
            title="Campus AI Copilot (⌘J)"
          >
            <Sparkles className="size-3.5" />
            <span className="hidden sm:inline">AI Copilot</span>
          </button>
          <button
            type="button"
            onClick={() => setVaultOpen(true)}
            className="rounded-full border border-white/15 bg-white/[0.06] p-2 text-slate-200 hover:bg-white/15 hover:text-white transition-colors"
            title={tr(lang, "vaultTitle")}
            aria-label={tr(lang, "vaultTitle")}
          >
            <Shield className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="relative rounded-full border border-white/15 bg-white/[0.06] p-2 text-slate-200 hover:bg-white/15 hover:text-white transition-colors"
            aria-label={tr(lang, "notifTitle")}
          >
            <Bell className="size-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {vaultOpen && <SecurityVaultModal onClose={() => setVaultOpen(false)} />}
      <CopilotDrawer open={copilotOpen} onClose={() => setCopilotOpen(false)} />

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/35"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-s border-white/25 bg-[#12161D]/72 text-white shadow-[inset_1px_0_1px_rgba(255,255,255,0.25),-20px_0_60px_rgba(0,0,0,0.45)] backdrop-blur-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/15 p-5">
              <div>
                <h3 className="text-sm font-semibold text-white">{tr(lang, "notifTitle")}</h3>
                <p className="text-xs text-teal-100/70">{tr(lang, "notifSub")}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1 text-teal-200/70 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex border-b border-white/15 bg-black/15 px-3 text-xs">
              <button
                type="button"
                onClick={() => setDrawerTab("notif")}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-3 font-medium ${
                  drawerTab === "notif" ? "border-teal-300 text-white" : "border-transparent text-teal-200/60"
                }`}
              >
                <Bell className="size-3.5" /> {tr(lang, "tabInApp")} ({notifications?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab("email")}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-3 font-medium ${
                  drawerTab === "email" ? "border-teal-300 text-white" : "border-transparent text-teal-200/60"
                }`}
              >
                <Mail className="size-3.5" /> {tr(lang, "tabEmail")} ({emails.length})
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab("sms")}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-3 font-medium ${
                  drawerTab === "sms" ? "border-teal-300 text-white" : "border-transparent text-teal-200/60"
                }`}
              >
                <Smartphone className="size-3.5" /> {tr(lang, "tabSms")} ({smsList.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {drawerTab === "notif" && (
                <>
                  <div className="flex items-center justify-between pb-1 text-xs">
                    <span className="font-mono text-teal-200/70">{user?.login}</span>
                    <button
                      type="button"
                      onClick={() => readAllMut.mutate()}
                      className="font-medium text-teal-300 hover:underline"
                    >
                      {tr(lang, "markAllRead")}
                    </button>
                  </div>
                  {(notifications || []).length === 0 ? (
                    <p className="py-10 text-center text-xs text-teal-100/60">{tr(lang, "noNotif")}</p>
                  ) : (
                    notifications?.map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-xl border p-3.5 ${
                          n.is_read
                            ? "border-white/10 bg-white/[0.04]"
                            : "border-teal-300/35 bg-white/[0.09]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-white">{n.subject}</p>
                          <span className="font-mono text-[11px] text-teal-200/60">{fmtTime(n.created_at)}</span>
                        </div>
                        <p className="mt-1 text-xs text-teal-100/80">{n.body}</p>
                      </div>
                    ))
                  )}
                </>
              )}

              {drawerTab === "email" &&
                (emails.length === 0 ? (
                  <p className="py-10 text-center text-xs text-teal-100/60">{tr(lang, "noEmail")}</p>
                ) : (
                  emails.map((m) => (
                    <div key={m.id} className="rounded-xl border border-white/10 bg-white/[0.05] p-3.5 text-xs">
                      <div className="flex justify-between font-mono text-[11px] text-teal-200/70">
                        <span className="text-teal-300 font-semibold">{m.login}</span>
                        <span>{fmtTime(m.created_at)}</span>
                      </div>
                      <p className="mt-1 font-semibold text-white">{m.subject}</p>
                      <p className="mt-1 text-teal-100/80">{m.body}</p>
                    </div>
                  ))
                ))}

              {drawerTab === "sms" &&
                (smsList.length === 0 ? (
                  <p className="py-10 text-center text-xs text-teal-100/60">{tr(lang, "noSms")}</p>
                ) : (
                  smsList.map((s) => (
                    <div key={s.id} className="rounded-xl border border-white/10 bg-white/[0.05] p-3.5 text-xs">
                      <div className="flex justify-between font-mono text-[11px] text-teal-200/70">
                        <span className="font-semibold text-emerald-300">SMS &rarr; {s.login}</span>
                        <span>{fmtTime(s.created_at)}</span>
                      </div>
                      <p className="mt-1 text-white">{s.body}</p>
                    </div>
                  ))
                ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
