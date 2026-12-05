import {
  Archive,
  Building2,
  Droplets,
  Sliders,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Cpu,
  Flame,
  FlaskConical,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  PackageSearch,
  ShieldAlert,
  Library,
  Sparkles,
  Trophy,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react";
import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";

import { ROLE_NAMES, tr } from "@/shared/lib/i18n";
import { MANAGER_ROLES, type RoleCode } from "@/shared/types/api";
import { useSession } from "@/stores/session";
import { useSidebar } from "@/stores/sidebar";

const ALL_ROLES: RoleCode[] = ["A1", "A2", "A3", "N1", "N2", "N3", "N4", "W1", "FLIB", "FSPO", "FRES", "SUP"];
const EXAM_ROLES: RoleCode[] = ["A1", "A2", "A3", "N1", "N2", "N3", "SUP"];
const KEYS_ROLES: RoleCode[] = ["A2", "A3", "N1", "N2", "N3", "N4", "SUP"];
const GUARD_ROLES: RoleCode[] = ["A3", "N1", "N2", "N3", "N4", "W1", "SUP"];

export function Sidebar() {
  const navigate = useNavigate();
  const { user, lang, logout } = useSession();
  const { collapsed, mobileOpen, setCollapsed, setMobileOpen } = useSidebar();
  const [logoErr, setLogoErr] = useState(false);

  const role = user?.role ?? "A1";

  const sections = [
    {
      label: tr(lang, "secCore"),
      items: [
        { to: "/", label: tr(lang, "navAsk"), icon: Sparkles, end: true, roles: ALL_ROLES },
        { to: "/studio", label: tr(lang, "navStudio"), icon: CalendarRange, roles: ALL_ROLES },
        { to: "/faults", label: tr(lang, "navFaults"), icon: Wrench, roles: ALL_ROLES },
      ],
    },
    {
      label: tr(lang, "secServices"),
      items: [
        { to: "/events", label: tr(lang, "navEvents"), icon: CalendarDays, roles: ALL_ROLES },
        { to: "/lost-found", label: tr(lang, "navLost"), icon: PackageSearch, roles: ALL_ROLES },
        { to: "/exams", label: tr(lang, "navExams"), icon: GraduationCap, roles: EXAM_ROLES },
        { to: "/keys-gear", label: tr(lang, "navKeys"), icon: KeyRound, roles: KEYS_ROLES },
        { to: "/guard-sweep", label: tr(lang, "navGuard"), icon: ClipboardCheck, roles: GUARD_ROLES },
      ],
    },
    {
      label: tr(lang, "secSafetyLabs"),
      items: [
        { to: "/emergency", label: tr(lang, "navEmergency"), icon: ShieldAlert, roles: ALL_ROLES },
        { to: "/lab-benches", label: tr(lang, "navBenches"), icon: Cpu, roles: KEYS_ROLES },
        { to: "/energy", label: tr(lang, "navEnergy"), icon: Flame, roles: MANAGER_ROLES },
        { to: "/utilities-safety", label: tr(lang, "navUtilitiesSafety"), icon: Droplets, roles: ALL_ROLES },
      ],
    },
    {
      label: tr(lang, "secFacilities"),
      items: [
        { to: "/facility/restaurant", label: tr(lang, "navRestaurant"), icon: UtensilsCrossed, roles: ALL_ROLES },
        { to: "/facility/library", label: tr(lang, "navLibrary"), icon: Library, roles: ALL_ROLES },
        { to: "/facility/sports", label: tr(lang, "navSports"), icon: Trophy, roles: ALL_ROLES },
        { to: "/patrimoine-oublie", label: tr(lang, "navForgotten"), icon: Archive, roles: ALL_ROLES },
      ],
    },
    {
      label: tr(lang, "secAdmin"),
      items: [
        { to: "/dashboard", label: tr(lang, "navAdminDash"), icon: LayoutDashboard, roles: MANAGER_ROLES },
        { to: "/vault", label: tr(lang, "navVault"), icon: Building2, roles: MANAGER_ROLES },
        { to: "/override", label: tr(lang, "navOverride"), icon: Sliders, roles: [...MANAGER_ROLES, "W1"] as RoleCode[] },
        { to: "/demo-lab", label: tr(lang, "navDemoLab"), icon: FlaskConical, roles: ["SUP"] as RoleCode[] },
      ],
    },
  ];

  const navLinkClass = (isActive: boolean) =>
    `flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all duration-150 ${
      isActive
        ? "bg-white/[0.16] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
        : "text-white/70 hover:bg-white/[0.08] hover:text-white"
    } ${collapsed ? "justify-center px-0" : ""}`;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed top-[calc(env(safe-area-inset-top,0px)+0.5rem)] bottom-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] start-3 z-50 flex flex-col rounded-2xl border border-white/25 bg-white/[0.15] text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.38),0_20px_50px_rgba(0,0,0,0.25)] backdrop-blur-2xl backdrop-saturate-150 transition-[width] duration-200 lg:sticky lg:top-4 lg:h-[calc(100dvh-2rem)] lg:translate-x-0! ${
          mobileOpen
            ? "translate-x-0"
            : "max-lg:-translate-x-[120%] max-lg:rtl:translate-x-[120%]"
        } ${collapsed ? "lg:w-[72px]" : "w-64"}`}
      >
        {/* UBMA Brand */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/12 px-3.5">
          <div className="flex items-center gap-2.5 overflow-hidden">
            {!logoErr ? (
              <img
                src="/ubma/logo.png"
                alt="UBMA"
                onError={() => setLogoErr(true)}
                className="size-8 shrink-0 rounded-full bg-white p-0.5 object-contain"
              />
            ) : (
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/15 font-mono text-[10px] font-bold">
                UBMA
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <div className="truncate text-sm font-semibold text-white">{tr(lang, "brand")}</div>
                <div className="truncate text-[11px] text-white/55">{tr(lang, "uniShort")}</div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-white/60 hover:bg-white/10 lg:hidden"
            aria-label={tr(lang, "close")}
          >
            <X className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="hidden rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white lg:inline-flex"
            aria-label="Toggle sidebar"
          >
            {collapsed ? (
              <ChevronRight className="size-4 rtl:rotate-180" />
            ) : (
              <ChevronLeft className="size-4 rtl:rotate-180" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          {sections.map((sec) => {
            const visible = sec.items.filter((i) => role === "SUP" || i.roles.includes(role));
            if (visible.length === 0) return null;
            return (
              <div key={sec.label} className="space-y-1">
                {!collapsed && (
                  <p className="px-3 pb-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-white/40">
                    {sec.label}
                  </p>
                )}
                {visible.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={Boolean("end" in item && item.end)}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) => navLinkClass(isActive)}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon className="size-4 shrink-0 opacity-85" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-white/12 p-3 space-y-2">
          {!collapsed && user && (
            <NavLink
              to="/profile"
              onClick={() => setMobileOpen(false)}
              className="block rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 hover:bg-white/[0.12] transition-colors"
              title={tr(lang, "navProfile") || "Profile"}
            >
              <p className="truncate text-xs font-semibold text-white">{user.name}</p>
              <p className="mt-0.5 truncate text-[11px] text-teal-200">
                {ROLE_NAMES[lang][user.role] || user.role} &rarr;
              </p>
            </NavLink>
          )}
          <button
            type="button"
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
            className={`flex w-full items-center gap-2.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20 transition-colors ${
              collapsed ? "justify-center px-0" : ""
            }`}
            title={tr(lang, "logout")}
          >
            <LogOut className="size-3.5 shrink-0" />
            {!collapsed && <span>{tr(lang, "logout")}</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
