import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router-dom";

import { AppShell } from "./components/AppShell";
import { CampusBackdrop } from "./components/CampusBackdrop";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { QueryProvider } from "./providers/QueryProvider";
import { SSEProvider } from "./providers/SSEProvider";
import LoginPage from "@/features/auth/LoginPage";
import { MANAGER_ROLES, type RoleCode } from "@/shared/types/api";
import { WorkspaceStub } from "@/shared/ui/WorkspaceStub";

const AskCampusPage = lazy(() => import("@/features/ask/AskCampusPage"));
const BookingStudioPage = lazy(() => import("@/features/studio/BookingStudioPage"));
const FaultDeskPage = lazy(() => import("@/features/tickets/FaultDeskPage"));
const ClubsEventsPage = lazy(() => import("@/features/events/ClubsEventsPage"));
const LostFoundPage = lazy(() => import("@/features/lostfound/LostFoundPage"));
const ExamPlannerPage = lazy(() => import("@/features/exams/ExamPlannerPage"));
const KeysGearPage = lazy(() => import("@/features/keys/KeysGearPage"));
const GuardSweepPage = lazy(() => import("@/features/guard/GuardSweepPage"));
const QrApprovePage = lazy(() => import("@/features/auth/QrApprovePage"));
const DoorPage = lazy(() => import("@/features/door/DoorPage"));
const VerifyQrPage = lazy(() => import("@/features/door/VerifyQrPage"));

const Fallback = <div className="p-8 text-center text-xs text-white/60">...</div>;

const EXAM_ROLES: RoleCode[] = ["A1", "A2", "A3", "N1", "N2", "N3"];
const KEYS_ROLES: RoleCode[] = ["A2", "A3", "N1", "N2", "N3", "N4"];
const GUARD_ROLES: RoleCode[] = ["A3", "N1", "N2", "N3", "N4"];

export const router = createBrowserRouter([
  {
    element: (
      <QueryProvider>
        <SSEProvider />
        <CampusBackdrop />
        <Outlet />
      </QueryProvider>
    ),
    children: [
      { path: "/login", element: <LoginPage /> },
      {
        path: "/auth/qr/:sid",
        element: (
          <Suspense fallback={Fallback}>
            <QrApprovePage />
          </Suspense>
        ),
      },
      {
        path: "/salles/:code/porte",
        element: (
          <Suspense fallback={Fallback}>
            <DoorPage />
          </Suspense>
        ),
      },
      {
        path: "/verify/:token",
        element: (
          <Suspense fallback={Fallback}>
            <VerifyQrPage />
          </Suspense>
        ),
      },
      {
        element: (
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        ),
        children: [
          { path: "/", element: <Suspense fallback={Fallback}><AskCampusPage /></Suspense> },
          { path: "/studio", element: <Suspense fallback={Fallback}><BookingStudioPage /></Suspense> },
          { path: "/faults", element: <Suspense fallback={Fallback}><FaultDeskPage /></Suspense> },
          { path: "/events", element: <Suspense fallback={Fallback}><ClubsEventsPage /></Suspense> },
          { path: "/lost-found", element: <Suspense fallback={Fallback}><LostFoundPage /></Suspense> },
          {
            path: "/exams",
            element: (
              <ProtectedRoute allowedRoles={EXAM_ROLES}>
                <Suspense fallback={Fallback}><ExamPlannerPage /></Suspense>
              </ProtectedRoute>
            ),
          },
          {
            path: "/keys-gear",
            element: (
              <ProtectedRoute allowedRoles={KEYS_ROLES}>
                <Suspense fallback={Fallback}><KeysGearPage /></Suspense>
              </ProtectedRoute>
            ),
          },
          {
            path: "/guard-sweep",
            element: (
              <ProtectedRoute allowedRoles={GUARD_ROLES}>
                <Suspense fallback={Fallback}><GuardSweepPage /></Suspense>
              </ProtectedRoute>
            ),
          },
          { path: "/emergency", element: <WorkspaceStub titleKey="navEmergency" descKey="descEmergency" /> },
          {
            path: "/lab-benches",
            element: (
              <ProtectedRoute allowedRoles={KEYS_ROLES}>
                <WorkspaceStub titleKey="navBenches" descKey="descBenches" />
              </ProtectedRoute>
            ),
          },
          {
            path: "/energy",
            element: (
              <ProtectedRoute allowedRoles={MANAGER_ROLES}>
                <WorkspaceStub titleKey="navEnergy" descKey="descEnergy" />
              </ProtectedRoute>
            ),
          },
          {
            path: "/vault",
            element: (
              <ProtectedRoute allowedRoles={MANAGER_ROLES}>
                <WorkspaceStub titleKey="navVault" descKey="descVault" />
              </ProtectedRoute>
            ),
          },
          { path: "*", element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);
