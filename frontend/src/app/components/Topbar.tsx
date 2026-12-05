import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Mail, Menu, Shield, Smartphone, Sparkles, X } from "lucide-react";
import { InstallAppModal } from "@/shared/ui/InstallAppModal";
import { CampusSiriModal } from "@/shared/ui/CampusSiriModal";
import { useEffect, useRef, useState } from "react";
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
  "/override": "navOverride",
  "/patrimoine-oublie": "navForgotten",
  "/utilities-safety": "navUtilitiesSafety",
  "/demo-lab": "navDemoLab",
  "/profile": "navProfile",
};

export function Topbar() {
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const { user, lang, setLang } = useSession();
  const setMobileOpen = useSidebar((s) => s.setMobileOpen);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [siriOpen, setSiriOpen] = useState(false);
  const siriTriggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setSiriOpen((v) => !v); }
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
      <header className="sticky top-[calc(env(safe-area-inset-top,0px)+0.5rem)] lg:top-4 z-30 flex h-14 w-full items-center justify-between rounded-2xl border border-white/25 bg-white/[0.15] px-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.38),0_12px_32px_rgba(0,0,0,0.2)] backdrop-blur-2xl backdrop-saturate-150 lg:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-white/15 bg-white/[0.05] p-2 text-white hover:bg-white/10 lg:hidden"
            aria-label="Menu"
          >
            <Menu className="size-4" />
          </button>

          <h2 className="min-w-0 truncate text-sm sm:text-base font-semibold tracking-tight text-white">
            {tr(lang, titleKey)}
          </h2>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center rounded-full border border-white/15 bg-white/[0.06] p-0.5 text-[11px] font-semibold shrink-0">
            <button
              type="button"
              onClick={() => setLang("fr")}
              className={`rounded-full px-2 py-1 transition-colors ${
                lang === "fr" ? "bg-white text-[#052933]" : "text-slate-200 hover:text-white"
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-full px-2 py-1 transition-colors ${
                lang === "en" ? "bg-white text-[#052933]" : "text-slate-200 hover:text-white"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("ar")}
              className={`rounded-full px-2 py-1 transition-colors ${
                lang === "ar" ? "bg-white text-[#052933]" : "text-slate-200 hover:text-white"
              }`}
            >
              العربية
            </button>
          </div>

          <div className="relative">
          <button
            ref={siriTriggerRef}
            type="button"
            onClick={() => setSiriOpen((v) => !v)}
            className="siri-ring relative inline-flex items-center gap-2 rounded-full bg-white/[0.12] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.22] transition-all shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)]"
            title="UBMA AI"
          >
            <Sparkles className="size-3.5 text-teal-200" />
            <span className="hidden sm:inline">UBMA AI</span>
          </button>
          <CampusSiriModal open={siriOpen} onClose={() => setSiriOpen(false)} triggerRef={siriTriggerRef} />
        </div>
          <button
            type="button"
            onClick={() => setInstallOpen(true)}
            className="rounded-full border border-white/15 bg-white/[0.06] p-2 text-teal-200 hover:bg-white/15 hover:text-white transition-colors"
            title="Installer l'application mobile (iOS & Android)"
            aria-label="Install App"
          >
            <Smartphone className="size-4" />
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
      <InstallAppModal open={installOpen} onClose={() => setInstallOpen(false)} deferredPrompt={deferredPrompt} />
      

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/35"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex h-[100dvh] w-full sm:max-w-md flex-col border-s border-white/25 bg-[#081A24]/95 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] text-white shadow-[inset_1px_0_1px_rgba(255,255,255,0.25),-20px_0_60px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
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
                className="flex size-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex border-b border-white/15 bg-black/25 px-2 text-[11px]">
              <button
                type="button"
                onClick={() => setDrawerTab("notif")}
                className={`flex items-center gap-1.5 border-b-2 flex-1 justify-center px-2 py-3 font-medium ${
                  drawerTab === "notif" ? "border-teal-300 text-white" : "border-transparent text-teal-200/60"
                }`}
              >
                <Bell className="size-3.5" /> {tr(lang, "tabInApp")} ({notifications?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab("email")}
                className={`flex items-center gap-1.5 border-b-2 flex-1 justify-center px-2 py-3 font-medium ${
                  drawerTab === "email" ? "border-teal-300 text-white" : "border-transparent text-teal-200/60"
                }`}
              >
                <Mail className="size-3.5" /> {tr(lang, "tabEmail")} ({emails.length})
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab("sms")}
                className={`flex items-center gap-1.5 border-b-2 flex-1 justify-center px-2 py-3 font-medium ${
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
