import React, { useEffect, useState } from "react";
import {
  BrandLogo,
  CalendarIcon,
  ClockIcon,
  FileReportIcon,
  HomeIcon,
  LeafIcon,
  StaffAvatar,
} from "./components/Icons";
import { mockPracticeAdapter, PRACTICE_ID } from "./data/mockAdapter";
import type {
  AuditEntry,
  ClockSession,
  DayKey,
  LeaveBalance,
  LeaveCategory,
  LeaveRequest,
  NavTab,
  ShiftCode,
  StaffMember,
  UserRoleView,
  WeeklyShiftsMap,
} from "./data/types";
import { ClockInScreen } from "./screens/ClockInScreen";
import { ManagerDashboardScreen } from "./screens/ManagerDashboardScreen";
import { ReportsScreen } from "./screens/ReportsScreen";
import { ShiftPlannerScreen } from "./screens/ShiftPlannerScreen";
import { VacationScreen } from "./screens/VacationScreen";

const CURRENT_STAFF_ID = "staff-lena";

export function App(): React.ReactElement {
  const practice = mockPracticeAdapter.getPracticeSummary();

  const [roleView, setRoleView] = useState<UserRoleView>("manager");
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [staff, setStaff] = useState<StaffMember[]>(() => mockPracticeAdapter.getInitialStaff());
  const [session, setSession] = useState<ClockSession>(() =>
    mockPracticeAdapter.getInitialClockSession(CURRENT_STAFF_ID),
  );
  const [shifts, setShifts] = useState<WeeklyShiftsMap>(() =>
    mockPracticeAdapter.getInitialWeeklyShifts(),
  );
  const [balance, setBalance] = useState<LeaveBalance>(() =>
    mockPracticeAdapter.getInitialLeaveBalance(CURRENT_STAFF_ID),
  );
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() =>
    mockPracticeAdapter.getInitialLeaveRequests(),
  );
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>(() =>
    mockPracticeAdapter.getInitialAuditLog(),
  );

  // Live 1-second timer for the active clock session
  const [liveWorkSeconds, setLiveWorkSeconds] = useState<number>(session.accumulatedWorkSeconds);
  const [liveBreakSeconds, setLiveBreakSeconds] = useState<number>(session.accumulatedBreakSeconds);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (session.status === "working") {
        setLiveWorkSeconds((s) => s + 1);
      } else if (session.status === "on_break") {
        setLiveBreakSeconds((s) => s + 1);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [session.status]);

  function switchRole(nextRole: UserRoleView): void {
    setRoleView(nextRole);
    if (nextRole === "staff" && (activeTab === "overview" || activeTab === "reports")) {
      setActiveTab("clock");
    } else if (nextRole === "manager" && activeTab === "clock") {
      setActiveTab("overview");
    }
  }

  function handleClockIn(): void {
    const nowUtc = new Date().toISOString();
    setSession((prev) => ({
      ...prev,
      status: "working",
      clockInUtc: prev.clockInUtc ?? nowUtc,
      breakStartUtc: null,
    }));
    setStaff((prev) =>
      prev.map((m) => (m.id === CURRENT_STAFF_ID ? { ...m, liveStatus: "working" } : m)),
    );
  }

  function handleToggleBreak(): void {
    const nowUtc = new Date().toISOString();
    setSession((prev) => {
      const nextStatus = prev.status === "on_break" ? "working" : "on_break";
      return {
        ...prev,
        status: nextStatus,
        breakStartUtc: nextStatus === "on_break" ? nowUtc : null,
      };
    });
    setStaff((prev) =>
      prev.map((m) =>
        m.id === CURRENT_STAFF_ID
          ? { ...m, liveStatus: m.liveStatus === "on_break" ? "working" : "on_break" }
          : m,
      ),
    );
  }

  function handleClockOut(): void {
    setSession((prev) => ({
      ...prev,
      status: "idle",
      breakStartUtc: null,
      accumulatedWorkSeconds: liveWorkSeconds,
      accumulatedBreakSeconds: liveBreakSeconds,
    }));
    setStaff((prev) =>
      prev.map((m) => (m.id === CURRENT_STAFF_ID ? { ...m, liveStatus: "off" } : m)),
    );
  }

  function handleSubmitCorrection(summary: string, reason: string): void {
    const newEntry: AuditEntry = {
      id: `aud-${Date.now()}`,
      practiceId: PRACTICE_ID,
      timestampUtc: new Date().toISOString(),
      actorName: "Lena Hoffmann",
      targetStaffName: "Lena Hoffmann",
      summary,
      reason,
      approvedBy: "Wartet auf Praxisleitung",
    };
    setAuditEntries((prev) => [newEntry, ...prev]);
  }

  function handleChangeShift(staffId: string, day: DayKey, nextShift: ShiftCode): void {
    setShifts((prev) => {
      const existing: Record<DayKey, ShiftCode> = prev[staffId] ?? {
        mo: "frei",
        di: "frei",
        mi: "frei",
        do: "frei",
        fr: "frei",
      };
      return {
        ...prev,
        [staffId]: {
          ...existing,
          [day]: nextShift,
        },
      };
    });
  }

  function handleCreateLeaveRequest(input: {
    category: LeaveCategory;
    startDateIso: string;
    endDateIso: string;
    workDays: number;
    label: string;
    hasOverlapWarning: boolean;
  }): void {
    const newReq: LeaveRequest = {
      id: `req-${Date.now()}`,
      practiceId: PRACTICE_ID,
      staffId: CURRENT_STAFF_ID,
      staffName: "Lena Hoffmann",
      category: input.category,
      startDateIso: input.startDateIso,
      endDateIso: input.endDateIso,
      workDays: input.workDays,
      label: input.label,
      status: input.category === "au_krank" ? "approved" : "pending",
      hasOverlapWarning: input.hasOverlapWarning,
    };
    setLeaveRequests((prev) => [newReq, ...prev]);
    if (input.category === "urlaub") {
      setBalance((prev) => ({
        ...prev,
        plannedDays: prev.plannedDays + input.workDays,
        remainingDays: Math.max(0, prev.remainingDays - input.workDays),
      }));
    }
  }

  function handleDecideLeave(id: string, decision: "approved" | "declined"): void {
    setLeaveRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: decision } : r)),
    );
  }

  const navItems: { id: NavTab; label: string; mobileLabel: string; icon: React.ReactElement }[] =
    roleView === "manager"
      ? [
          { id: "overview", label: "Übersicht", mobileLabel: "Übersicht", icon: <HomeIcon /> },
          { id: "clock", label: "Stempeluhr", mobileLabel: "Stempeln", icon: <ClockIcon /> },
          { id: "shifts", label: "Dienstplan", mobileLabel: "Plan", icon: <CalendarIcon /> },
          { id: "vacation", label: "Urlaub & Team", mobileLabel: "Urlaub", icon: <LeafIcon /> },
          { id: "reports", label: "Berichte", mobileLabel: "Berichte", icon: <FileReportIcon /> },
        ]
      : [
          { id: "clock", label: "Heute", mobileLabel: "Heute", icon: <ClockIcon /> },
          { id: "shifts", label: "Dienstplan", mobileLabel: "Plan", icon: <CalendarIcon /> },
          { id: "vacation", label: "Mein Urlaub", mobileLabel: "Urlaub", icon: <LeafIcon /> },
        ];

  return (
    <div className="min-h-dvh bg-canvas text-ink-primary flex flex-col md:flex-row">
      {/* Slim Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:justify-between border-r border-[rgba(31,45,40,0.08)] bg-surface px-4 py-6 shrink-0">
        <div>
          <div className="flex items-center gap-2.5 px-3 mb-8">
            <BrandLogo className="w-8 h-8" />
            <div>
              <span className="block text-base font-bold tracking-tight text-ink-primary leading-none">
                ArbeitsZeit
              </span>
              <span className="block text-[11px] font-medium text-ink-muted mt-0.5">
                {practice.practiceName}
              </span>
            </div>
          </div>

          <nav className="space-y-1" aria-label="Hauptnavigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-sage-soft text-sage"
                      : "text-ink-secondary hover:bg-canvas hover:text-ink-primary"
                  }`}
                >
                  <span className={active ? "text-sage" : "text-ink-muted"}>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Role preview switcher + profile footer */}
        <div className="space-y-4 pt-6 border-t border-[rgba(31,45,40,0.07)]">
          <div className="rounded-[14px] bg-canvas p-1.5">
            <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Ansicht wechseln
            </p>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => switchRole("staff")}
                className={`rounded-[10px] py-1.5 text-xs font-semibold transition ${
                  roleView === "staff"
                    ? "bg-surface text-sage shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                MFA (Mobil)
              </button>
              <button
                type="button"
                onClick={() => switchRole("manager")}
                className={`rounded-[10px] py-1.5 text-xs font-semibold transition ${
                  roleView === "manager"
                    ? "bg-surface text-sage shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary"
                }`}
              >
                Leitung
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 px-2">
            <StaffAvatar
              initials={roleView === "manager" ? "SW" : "LH"}
              tone={roleView === "manager" ? "peach" : "sage"}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink-primary">
                {roleView === "manager" ? practice.managerName : "Lena Hoffmann"}
              </p>
              <p className="truncate text-xs text-ink-muted">
                {roleView === "manager" ? practice.managerRole : "Vollzeit MFA"}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-[rgba(31,45,40,0.07)] bg-surface/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <BrandLogo className="w-7 h-7" />
          <span className="text-base font-bold tracking-tight text-ink-primary">ArbeitsZeit</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => switchRole(roleView === "staff" ? "manager" : "staff")}
            className="rounded-full bg-sage-soft px-3 py-1 text-xs font-semibold text-sage"
          >
            {roleView === "staff" ? "MFA-Ansicht" : "Leitung"}
          </button>
          <StaffAvatar
            initials={roleView === "manager" ? "SW" : "LH"}
            tone={roleView === "manager" ? "peach" : "sage"}
            size="sm"
          />
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 px-4 py-6 pb-24 sm:px-8 sm:py-8 md:pb-10 max-w-6xl w-full mx-auto">
        {activeTab === "overview" && (
          <ManagerDashboardScreen
            practice={practice}
            staff={staff}
            leaveRequests={leaveRequests}
            onApproveLeave={(id) => handleDecideLeave(id, "approved")}
            onDeclineLeave={(id) => handleDecideLeave(id, "declined")}
            onNavigateShifts={() => setActiveTab("shifts")}
          />
        )}

        {activeTab === "clock" && (
          <ClockInScreen
            staffFirstName="Lena"
            locationName={practice.locationName}
            session={session}
            liveWorkSeconds={liveWorkSeconds}
            liveBreakSeconds={liveBreakSeconds}
            onClockIn={handleClockIn}
            onToggleBreak={handleToggleBreak}
            onClockOut={handleClockOut}
            onSubmitCorrection={handleSubmitCorrection}
          />
        )}

        {activeTab === "shifts" && (
          <ShiftPlannerScreen
            staff={staff}
            shifts={shifts}
            canEdit={roleView === "manager"}
            onChangeShift={handleChangeShift}
          />
        )}

        {activeTab === "vacation" && (
          <VacationScreen
            balance={balance}
            requests={leaveRequests}
            isManager={roleView === "manager"}
            currentStaffId={CURRENT_STAFF_ID}
            currentStaffName="Lena Hoffmann"
            onCreateRequest={handleCreateLeaveRequest}
            onApprove={(id) => handleDecideLeave(id, "approved")}
            onDecline={(id) => handleDecideLeave(id, "declined")}
          />
        )}

        {activeTab === "reports" && (
          <ReportsScreen staff={staff} auditEntries={auditEntries} />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[rgba(31,45,40,0.08)] bg-surface/95 backdrop-blur-md px-2 py-2"
        aria-label="Mobile Navigation"
      >
        <div className="flex items-center justify-around">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-semibold transition ${
                  active ? "text-sage" : "text-ink-muted"
                }`}
              >
                {item.icon}
                <span>{item.mobileLabel}</span>
                {active && <span className="h-1 w-1 rounded-full bg-sage mt-0.5" />}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
