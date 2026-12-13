import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import { BUNDESLAND_LABELS, type DemoUserDto, type PracticeDto } from "@/lib/api";
import { cn } from "@/lib/utils";

interface AppShellProps {
  currentUser: DemoUserDto | null;
  demoUsers: DemoUserDto[];
  practice: PracticeDto | null;
  onSwitchUser: (employeeId: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: "/time-tracking", label: "Time Tracking", badge: "Phase 2" },
  { to: "/settings/employee-types", label: "Team & Types", badge: "CRUD" },
  { to: "/audit", label: "Audit Log", badge: "DSGVO" },
] as const;

export function AppShell({
  currentUser,
  demoUsers,
  practice,
  onSwitchUser,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const bundeslandCode = practice?.bundesland ?? currentUser?.practice.bundesland ?? "BY";
  const bundeslandLabel = BUNDESLAND_LABELS[bundeslandCode] ?? bundeslandCode;
  const practiceName = practice?.name ?? currentUser?.practice.name ?? "Demo Praxis München";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-900 px-3 py-5 text-slate-100">
      <div>
        <div className="mb-6 flex items-center gap-3 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white shadow">
            AZ
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight">ArbeitsZeit</div>
            <div className="text-xs text-slate-400">
              {practiceName} · {bundeslandCode}
            </div>
          </div>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white",
                )
              }
            >
              <span>{item.label}</span>
              <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                {item.badge}
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-6 border-t border-slate-800 pt-4">
          <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Upcoming Phases
          </div>
          <div className="mt-2 space-y-1 px-3 text-xs text-slate-400">
            <div>Shift Planner (Phase 3)</div>
            <div>Vacation & Holidays (Phase 4)</div>
            <div>Dashboard & Reports (Phase 5)</div>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-800/60 p-3 text-xs">
        <div className="font-medium text-slate-200">
          Bundesland: {bundeslandLabel} ({bundeslandCode})
        </div>
        <div className="mt-1 text-slate-400">
          Role:{" "}
          <span className="font-semibold text-blue-300">{currentUser?.role ?? "Loading…"}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 md:block">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-64">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation"
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 md:hidden"
            >
              Menu
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-700 ring-1 ring-inset ring-blue-200">
                {practiceName}
              </span>
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                {bundeslandLabel} ({bundeslandCode})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="demo-user-switch" className="text-xs font-medium text-slate-500">
              Active Staff:
            </label>
            <select
              id="demo-user-switch"
              value={currentUser?.id ?? ""}
              onChange={(e) => onSwitchUser(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-sm focus:border-blue-500 focus:outline-none"
            >
              {demoUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.first_name} {u.last_name} ({u.employee_type.name} · {u.role})
                </option>
              ))}
            </select>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
