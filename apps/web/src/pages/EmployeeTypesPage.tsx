import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  BUNDESLAND_LABELS,
  createEmployeeType,
  deleteEmployeeType,
  fetchEmployeeTypes,
  fetchPractice,
  updateEmployeeType,
  updatePractice,
  type DemoUserDto,
  type EmployeeTypeDto,
  type PracticeDto,
} from "@/lib/api";

interface EmployeeTypesPageProps {
  currentUser: DemoUserDto | null;
  onPracticeUpdated: (practice: PracticeDto) => void;
}

interface TypeFormState {
  id?: string;
  name: string;
  weekly_hours: string;
  monthly_earnings_cap: string;
  is_minor: boolean;
  berufsschule_credit: boolean;
  notdienst_eligible: boolean;
}

const EMPTY_FORM: TypeFormState = {
  name: "",
  weekly_hours: "38.5",
  monthly_earnings_cap: "",
  is_minor: false,
  berufsschule_credit: false,
  notdienst_eligible: false,
};

export function EmployeeTypesPage({ currentUser, onPracticeUpdated }: EmployeeTypesPageProps) {
  const [types, setTypes] = useState<EmployeeTypeDto[]>([]);
  const [practice, setPractice] = useState<PracticeDto | null>(null);
  const [bundesland, setBundesland] = useState("BY");
  const [mariaHimmelfahrt, setMariaHimmelfahrt] = useState(true);
  const [augsburgerFriedensfest, setAugsburgerFriedensfest] = useState(false);
  const [halfDayEves, setHalfDayEves] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<TypeFormState>(EMPTY_FORM);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage = currentUser?.role === "MANAGER" || currentUser?.role === "ADMIN";

  const applyLoaded = useCallback(
    (etRows: EmployeeTypeDto[], practiceData: PracticeDto) => {
      setTypes(etRows);
      setPractice(practiceData);
      onPracticeUpdated(practiceData);
      setBundesland(practiceData.bundesland);
      const maria = practiceData.public_holidays.find((h) => h.date.startsWith("2026-08-15"));
      setMariaHimmelfahrt(
        maria ? Number(maria.day_fraction) > 0 : practiceData.bundesland === "BY",
      );
      const augsburg = practiceData.public_holidays.find((h) => h.date.startsWith("2026-08-08"));
      setAugsburgerFriedensfest(Boolean(augsburg && Number(augsburg.day_fraction) > 0));
      const dec24 = practiceData.public_holidays.find((h) => h.date.startsWith("2026-12-24"));
      setHalfDayEves(Boolean(dec24 && Number(dec24.day_fraction) === 0.5));
    },
    [onPracticeUpdated],
  );

  const loadData = useCallback(async () => {
    try {
      const [etRows, practiceData] = await Promise.all([fetchEmployeeTypes(), fetchPractice()]);
      applyLoaded(etRows, practiceData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load settings");
    }
  }, [applyLoaded]);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    Promise.all([fetchEmployeeTypes(), fetchPractice()])
      .then(([etRows, practiceData]) => {
        if (active) applyLoaded(etRows, practiceData);
      })
      .catch((err: unknown) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Failed to load settings");
      });
    return () => {
      active = false;
    };
  }, [currentUser, applyLoaded]);

  async function handleSavePractice(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await updatePractice({
        bundesland,
        mariaHimmelfahrt,
        augsburgerFriedensfest,
        halfDayEves,
      });
      setPractice(updated);
      onPracticeUpdated(updated);
      setStatusMsg(`Saved practice Bundesland (${updated.bundesland}) and holiday overrides.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save practice settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitType(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload = {
        name: form.name.trim(),
        weekly_hours: Number(form.weekly_hours),
        monthly_earnings_cap: form.monthly_earnings_cap ? Number(form.monthly_earnings_cap) : null,
        is_minor: form.is_minor,
        berufsschule_credit: form.berufsschule_credit,
        notdienst_eligible: form.notdienst_eligible,
      };
      if (form.id) {
        await updateEmployeeType(form.id, payload);
        setStatusMsg(`Updated employee type "${payload.name}".`);
      } else {
        await createEmployeeType(payload);
        setStatusMsg(`Created employee type "${payload.name}".`);
      }
      setFormOpen(false);
      setForm(EMPTY_FORM);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save employee type");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteType(et: EmployeeTypeDto) {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await deleteEmployeeType(et.id);
      setStatusMsg(`Deleted employee type "${et.name}".`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Cannot delete employee type");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Employee Type &amp; Compliance Rule Configuration
          </h1>
          <p className="text-sm text-slate-500">
            Define working-time targets (Sollstunden), youth protection rules, and Bundesland public
            holiday overrides.
          </p>
        </div>
        {canManage && (
          <Button
            onClick={() => {
              setForm(EMPTY_FORM);
              setFormOpen(true);
            }}
          >
            + Add Employee Type
          </Button>
        )}
      </div>

      {!canManage && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          Read-only view for role <strong>{currentUser?.role}</strong>. Switch to Sarah Müller
          (MANAGER) or Dr. Weber (ADMIN) in the top bar to edit settings.
        </div>
      )}
      {errorMsg && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700">
          {statusMsg}
        </div>
      )}

      {/* Employee Type Matrix */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-800">
            Configured Employee Types (Mitarbeitertypen)
          </h2>
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            {types.length} Active Profiles
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Type Name</th>
                <th className="px-4 py-3">Weekly Soll</th>
                <th className="px-4 py-3">Daily Soft / Hard Max</th>
                <th className="px-4 py-3">Min Break (&gt;6h / &gt;9h)</th>
                <th className="px-4 py-3">Special Rules</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {types.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-3 font-semibold text-slate-900">
                    {t.name}
                    {t._count && (
                      <span className="ml-2 text-[11px] font-normal text-slate-400">
                        ({t._count.employees} staff)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">
                    {Number(t.weekly_hours)}h / wk
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {t.is_minor ? "8.0h / 8.0h (JArbSchG)" : "8.0h / 10.0h"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {t.is_minor ? "30m (>4.5h) / 60m (>6h)" : "30m (>6h) / 45m (>9h)"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {t.monthly_earnings_cap && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          Cap €{Number(t.monthly_earnings_cap)}/mo
                        </span>
                      )}
                      {t.is_minor && (
                        <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-800">
                          Minor &lt;18y
                        </span>
                      )}
                      {t.berufsschule_credit && (
                        <span className="rounded bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                          Berufsschule Credit
                        </span>
                      )}
                      {t.notdienst_eligible && (
                        <span className="rounded bg-purple-100 px-2 py-0.5 text-[11px] font-medium text-purple-800">
                          Notdienst
                        </span>
                      )}
                      {!t.monthly_earnings_cap &&
                        !t.is_minor &&
                        !t.berufsschule_credit &&
                        !t.notdienst_eligible && (
                          <span className="text-slate-400">Standard ArbZG</span>
                        )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage && (
                      <div className="inline-flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setForm({
                              id: t.id,
                              name: t.name,
                              weekly_hours: String(t.weekly_hours),
                              monthly_earnings_cap: t.monthly_earnings_cap
                                ? String(t.monthly_earnings_cap)
                                : "",
                              is_minor: t.is_minor,
                              berufsschule_credit: t.berufsschule_credit,
                              notdienst_eligible: t.notdienst_eligible,
                            });
                            setFormOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          onClick={() => void handleDeleteType(t)}
                        >
                          Delete
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Practice Bundesland & Global ArbZG Controls */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSavePractice}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">
              Practice Location &amp; Holiday Settings
            </h2>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              Synced 2026
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
              <label htmlFor="bundesland-select" className="font-medium text-slate-700">
                Federal State (Bundesland)
              </label>
              <select
                id="bundesland-select"
                disabled={!canManage}
                value={bundesland}
                onChange={(e) => setBundesland(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-800"
              >
                {Object.entries(BUNDESLAND_LABELS).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label} ({code})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="font-medium text-slate-700">
                Mariä Himmelfahrt (15 Aug — Catholic municipality)
              </span>
              <input
                type="checkbox"
                disabled={!canManage}
                checked={mariaHimmelfahrt}
                onChange={(e) => setMariaHimmelfahrt(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
            </label>

            <label className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="font-medium text-slate-700">Augsburger Friedensfest (8 Aug)</span>
              <input
                type="checkbox"
                disabled={!canManage}
                checked={augsburgerFriedensfest}
                onChange={(e) => setAugsburgerFriedensfest(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
            </label>

            <label className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="font-medium text-slate-700">
                24 Dec &amp; 31 Dec Custom Rule (0.5 Vacation Day each)
              </span>
              <input
                type="checkbox"
                disabled={!canManage}
                checked={halfDayEves}
                onChange={(e) => setHalfDayEves(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
            </label>

            {practice && practice.public_holidays.length > 0 && (
              <div className="rounded-md bg-slate-50 p-2.5 text-[11px] text-slate-600">
                Active overrides:{" "}
                {practice.public_holidays
                  .map((h) => `${h.date.slice(0, 10)} (${h.name}: ${Number(h.day_fraction)}d)`)
                  .join(" · ")}
              </div>
            )}

            {canManage && (
              <div className="pt-2">
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? "Saving…" : "Save Practice & Holiday Settings"}
                </Button>
              </div>
            )}
          </div>
        </form>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">
              Global ArbZG &amp; Audit Controls
            </h2>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
              Active
            </span>
          </div>
          <dl className="space-y-3 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-2.5">
              <dt className="text-slate-600">Minimum Rest Period (Ruhezeit §5)</dt>
              <dd className="font-semibold text-slate-900">11.0 Hours (Strict)</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2.5">
              <dt className="text-slate-600">Minimum Split Break Block (§4)</dt>
              <dd className="font-semibold text-slate-900">15 Minutes</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2.5">
              <dt className="text-slate-600">Proactive Break Reminder Lead</dt>
              <dd className="font-semibold text-slate-900">15 min prior (5h45m / 4h15m)</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2.5">
              <dt className="text-slate-600">Audit Trail on Manual Edits</dt>
              <dd className="font-semibold text-slate-900">Mandatory Reason + Mgr Approval</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Resturlaub Carry-Over Expiry</dt>
              <dd className="font-semibold text-slate-900">31 March (Next Year)</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Add / Edit Employee Type Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmitType}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {form.id ? "Edit Employee Type" : "Add Employee Type"}
            </h3>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Werkstudent"
                  className="w-full rounded-md border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">Weekly Hours</label>
                  <input
                    required
                    type="number"
                    step="0.5"
                    min="1"
                    max="48"
                    value={form.weekly_hours}
                    onChange={(e) => setForm((f) => ({ ...f, weekly_hours: e.target.value }))}
                    className="w-full rounded-md border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    Monthly Cap (€, optional)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    value={form.monthly_earnings_cap}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, monthly_earnings_cap: e.target.value }))
                    }
                    placeholder="556"
                    className="w-full rounded-md border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  checked={form.is_minor}
                  onChange={(e) => setForm((f) => ({ ...f, is_minor: e.target.checked }))}
                />
                <span>Minor under 18 (JArbSchG strict limits)</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.berufsschule_credit}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, berufsschule_credit: e.target.checked }))
                  }
                />
                <span>Credit Berufsschule hours as work time</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.notdienst_eligible}
                  onChange={(e) => setForm((f) => ({ ...f, notdienst_eligible: e.target.checked }))}
                />
                <span>Eligible for emergency duty (Notdienst)</span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
