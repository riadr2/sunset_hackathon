import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";

import { ROLE_NAMES, tr } from "@/shared/lib/i18n";
import type { RoleCode } from "@/shared/types/api";
import { useSession } from "@/stores/session";

export function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: ReactNode;
  allowedRoles?: RoleCode[];
}) {
  const { token, user, lang } = useSession();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  // SUP has master access to ALL app pages.
  // "TEST_RESTRICTION" allows simulating the barrier inside Demo Lab.
  const isTestBarrier = allowedRoles?.includes("TEST_RESTRICTION" as any);
  const isBlocked =
    allowedRoles &&
    (isTestBarrier || user.role !== "SUP") &&
    !allowedRoles.includes(user.role);

  if (isBlocked) {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-2xl border border-white/20 bg-[#0B5B68]/30 p-8 text-center text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_24px_64px_rgba(2,20,26,0.45)] backdrop-blur-2xl">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full border border-rose-300/30 bg-rose-500/15 text-rose-300">
          <ShieldAlert className="size-6" />
        </div>
        <h2 className="text-lg font-semibold">{tr(lang, "accessDenied")}</h2>
        <p className="mt-2 text-xs text-teal-100/75 leading-relaxed">
          {tr(lang, "accessDeniedDesc")} ({ROLE_NAMES[lang][user.role] || user.role})
        </p>
        <Link
          to={user.role === "SUP" ? "/demo-lab" : "/"}
          className="mt-6 inline-flex items-center rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#041D24] hover:bg-teal-50 transition-colors"
        >
          {user.role === "SUP"
            ? lang === "ar"
              ? "العودة إلى مختبر التجارب"
              : "Back to Demo Lab"
            : tr(lang, "backHome")}
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
