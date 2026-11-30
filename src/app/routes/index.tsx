// Route table. Every screen sits inside the app shell, and a screen that fails
// shows RouteError instead of a blank window.
import { lazy, Suspense, type ReactNode } from "react";
import type { RouteObject } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingState } from "@/components/common/States";
import { RouteError } from "./RouteError";

// The timer is the landing screen, so it is bundled eagerly; other sections are lazy-loaded.
import { TimerPage } from "./TimerPage";
const TasksPage = lazy(() => import("./TasksPage"));
const HistoryPage = lazy(() => import("./HistoryPage"));
const StatsPage = lazy(() => import("./StatsPage"));
const SettingsPage = lazy(() => import("./SettingsPage"));

// Lazy screens show the loading state while their code loads.
const lazyPage = (node: ReactNode) => <Suspense fallback={<LoadingState />}>{node}</Suspense>;

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <TimerPage /> },
      { path: "tasks", element: lazyPage(<TasksPage />) },
      { path: "history", element: lazyPage(<HistoryPage />) },
      { path: "stats", element: lazyPage(<StatsPage />) },
      { path: "settings", element: lazyPage(<SettingsPage />) },
    ],
  },
];
