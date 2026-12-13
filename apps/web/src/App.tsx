import { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import {
  fetchAuditLogs,
  fetchDemoUsers,
  loginDemoUser,
  type AuditLogDto,
  type DemoUserDto,
  type PracticeDto,
} from "@/lib/api";
import { formatBerlinTime } from "@/lib/utils";
import { EmployeeTypesPage } from "@/pages/EmployeeTypesPage";

function AuditLogPage({ currentUser }: { currentUser: DemoUserDto | null }) {
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    fetchAuditLogs()
      .then(setLogs)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [currentUser]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Immutable Audit Log</h1>
        <p className="text-sm text-slate-500">
          Append-only DSGVO / Gewerbeaufsichtsamt trail (database triggers forbid UPDATE/DELETE).
        </p>
      </div>
      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">After</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                  No manual edits logged yet for this practice.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 text-slate-600">
                    {log.created_at.slice(0, 10)} {formatBerlinTime(log.created_at)}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{log.entity}</td>
                  <td className="px-4 py-3 text-slate-700">{log.reason}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                    {JSON.stringify(log.after)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function App() {
  const [demoUsers, setDemoUsers] = useState<DemoUserDto[]>([]);
  const [currentUser, setCurrentUser] = useState<DemoUserDto | null>(null);
  const [practice, setPractice] = useState<PracticeDto | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const handleSwitchUser = useCallback(async (employeeId: string) => {
    try {
      const res = await loginDemoUser({ employeeId });
      setCurrentUser(res.employee);
      setPractice(res.practice);
      setBootError(null);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : "Failed to switch user");
    }
  }, []);

  useEffect(() => {
    fetchDemoUsers()
      .then(async (users) => {
        setDemoUsers(users);
        const preferred = users.find((u) => u.email === "mueller@praxis-muenchen.de") ?? users[0];
        if (preferred) {
          await handleSwitchUser(preferred.id);
        }
      })
      .catch((err: unknown) => {
        setBootError(err instanceof Error ? err.message : "API unavailable");
      });
  }, [handleSwitchUser]);

  return (
    <BrowserRouter>
      <AppShell
        currentUser={currentUser}
        demoUsers={demoUsers}
        practice={practice}
        onSwitchUser={(id) => void handleSwitchUser(id)}
      >
        {bootError && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
            {bootError}
          </div>
        )}
        <Routes>
          <Route path="/" element={<Navigate to="/settings/employee-types" replace />} />
          <Route
            path="/time-tracking"
            element={
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
                Time Tracking UI will be wired in T-009.
              </div>
            }
          />
          <Route
            path="/settings/employee-types"
            element={
              <EmployeeTypesPage currentUser={currentUser} onPracticeUpdated={setPractice} />
            }
          />
          <Route path="/audit" element={<AuditLogPage currentUser={currentUser} />} />
          <Route path="*" element={<Navigate to="/settings/employee-types" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
