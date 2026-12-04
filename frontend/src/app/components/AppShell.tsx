import { Outlet, useLocation } from "react-router-dom";

import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell() {
  const { pathname } = useLocation();

  return (
    <div className="animate-workspace-enter relative z-10 flex min-h-dvh w-full gap-3 p-3 text-white lg:gap-4 lg:p-4">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col gap-3 lg:gap-4">
        <Topbar />
        <main className="flex-1">
          <div key={pathname} className="animate-tab-enter mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
