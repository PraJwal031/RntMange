import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BellRing,
  Building2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coins,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api";
import MessageMenu from "../components/MessageMenu";
import PageHeading, { PrimaryButton, SecondaryButton, EmptyState, ErrorState, LoadingState } from "../components/PageHeading";
import PaymentModal from "../components/PaymentModal";
import SettlementModal from "../components/SettlementModal";
import StatusPill from "../components/StatusPill";
import { useToast } from "../components/Toast";
import { currentMonth, delayReceiptLabel, dueDateForMonth, formatDate, formatMoney, monthOptions, rentStatus } from "../utils";

function KPI({ label, value, note, icon: Icon, tone }) {
  const toneStyles = {
    indigo: "bg-indigo-50 text-indigo-600",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    blue: "bg-blue-50 text-blue-600",
  };
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className={`grid h-9 w-9 place-items-center rounded-xl ${toneStyles[tone]}`}><Icon size={17} /></div>
        <span className="rounded-full bg-slate-50 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">Portfolio</span>
      </div>
      <p className="mt-5 text-[11px] font-semibold text-slate-500">{label}</p>
      <p className="mt-1 font-display text-[25px] font-bold tracking-[-0.06em] text-slate-950 tabular-nums sm:text-[28px]">{value}</p>
      <p className="mt-1 text-[10px] text-slate-400">{note}</p>
    </article>
  );
}

function ReminderToggle({ paused, onClick, busy }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!paused}
      aria-label={paused ? "Enable auto-reminders" : "Pause auto-reminders"}
      onClick={onClick}
      disabled={busy}
      className={`relative inline-flex h-[21px] w-[38px] shrink-0 items-center rounded-full transition disabled:opacity-50 ${paused ? "bg-slate-300" : "bg-indigo-600"}`}
    >
      <span className={`absolute h-[15px] w-[15px] rounded-full bg-white shadow transition-transform ${paused ? "translate-x-[3px]" : "translate-x-[20px]"}`} />
    </button>
  );
}

function RentRow({ unit, log, month, currency, onPay, onSettle, onToggle, toggling }) {
  const status = rentStatus(log);
  const due = Number(log?.amount_due ?? unit.monthly_rent);
  const paid = Number(log?.amount_paid || 0);
  return (
    <>
      <tr className="border-t border-slate-100 transition hover:bg-slate-50/60">
        <td className="py-4 pl-5 pr-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500"><Building2 size={16} /></span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-slate-900">{unit.tenant_name || "Tenant not set"}</span>
              <span className="mt-1 block truncate text-[10px] text-slate-500">{unit.property_name} <span className="text-slate-300">/</span> {unit.unit_name}</span>
              {unit.tenant_phone && <span className="mt-1 block truncate text-[10px] text-slate-500">{unit.tenant_phone}</span>}
              {unit.tenant_alt_phone && <span className="mt-1 block truncate text-[10px] text-slate-400">Alt: {unit.tenant_alt_phone}</span>}
            </span>
          </div>
        </td>
        <td className="px-3 py-4">
          <span className="block text-xs font-bold tabular-nums text-slate-800">{formatMoney(due, currency)}</span>
          <span className="mt-1 block text-[10px] text-slate-400">{paid > 0 ? `${formatMoney(paid, currency)} received` : `Due ${formatDate(log?.due_date || dueDateForMonth(month, unit.due_day), { day: "numeric", month: "short" })}`}</span>
        </td>
        <td className="px-3 py-4">
          <StatusPill status={status} />
          <span className={`mt-1.5 block whitespace-nowrap text-[9px] font-medium ${status === "Paid" ? "text-emerald-600" : "text-slate-400"}`}>{status === "Paid" ? delayReceiptLabel(log) : status === "Partial" ? "Partially received" : "Awaiting payment"}</span>
        </td>
        <td className="px-3 py-4">
          <div className="flex items-center gap-2">
            <ReminderToggle paused={unit.reminder_paused} onClick={() => onToggle(unit)} busy={toggling} />
            <span className="whitespace-nowrap text-[10px] font-medium text-slate-500">{unit.reminder_paused ? "Paused" : "On"}</span>
          </div>
        </td>
        <td className="py-4 pl-2 pr-5">
          <div className="flex items-center justify-end gap-1.5">
            {status !== "Paid" && <button type="button" onClick={() => onPay(unit, log)} className="rounded-lg bg-indigo-50 px-2.5 py-2 text-[10px] font-bold text-indigo-700 transition hover:bg-indigo-100">Record</button>}
            <MessageMenu unit={unit} log={log} month={month} currency={currency} />
            <button type="button" onClick={() => onSettle(unit)} title="Vacate & settle" className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"><ArrowDownRight size={14} /></button>
          </div>
        </td>
      </tr>
    </>
  );
}

function MobileRentCard({ unit, log, month, currency, onPay, onSettle, onToggle, toggling }) {
  const status = rentStatus(log);
  const due = Number(log?.amount_due ?? unit.monthly_rent);
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500"><Building2 size={17} /></span>
          <span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-900">{unit.tenant_name || "Tenant not set"}</span><span className="mt-1 block truncate text-[10px] text-slate-500">{unit.property_name} · {unit.unit_name}</span>{unit.tenant_phone && <span className="mt-1 block truncate text-[10px] text-slate-500">{unit.tenant_phone}</span>}{unit.tenant_alt_phone && <span className="mt-1 block truncate text-[10px] text-slate-400">Alt: {unit.tenant_alt_phone}</span>}</span>
        </div>
        <StatusPill status={status} />
      </div>
      <div className="my-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 px-3 py-3">
        <div><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Rent due</p><p className="mt-1 text-sm font-bold tabular-nums text-slate-900">{formatMoney(due, currency)}</p></div>
        <div><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Ledger</p><p className="mt-1 truncate text-[10px] font-semibold text-slate-600">{status === "Paid" ? delayReceiptLabel(log) : status === "Partial" ? `${formatMoney(log.amount_paid, currency)} received` : `Due ${formatDate(log?.due_date || dueDateForMonth(month, unit.due_day), { day: "numeric", month: "short" })}`}</p></div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[10px] font-medium text-slate-500">
          <ReminderToggle paused={unit.reminder_paused} onClick={() => onToggle(unit)} busy={toggling} />
          Auto-reminders {unit.reminder_paused ? "paused" : "on"}
        </div>
        <div className="flex items-center gap-1.5">
          {status !== "Paid" && <button type="button" onClick={() => onPay(unit, log)} className="rounded-lg bg-indigo-50 px-2.5 py-2 text-[10px] font-bold text-indigo-700">Record</button>}
          <MessageMenu unit={unit} log={log} month={month} currency={currency} />
          <button type="button" onClick={() => onSettle(unit)} aria-label="Vacate and settle" className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-400"><ArrowDownRight size={14} /></button>
        </div>
      </div>
    </article>
  );
}

export default function DashboardPage({ user }) {
  const showToast = useToast();
  const [month, setMonth] = useState(currentMonth);
  const [data, setData] = useState({ units: [], logs: [], summary: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reminderBusy, setReminderBusy] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [settlementTarget, setSettlementTarget] = useState(null);
  const requestSequence = useRef(0);
  const currency = user.currency_code || "INR";

  const load = useCallback(async (signal) => {
    const requestId = ++requestSequence.current;
    const requestSignal = signal && typeof signal.aborted === "boolean" ? signal : undefined;
    setLoading(true);
    setError("");
    try {
      const [units, logs, summary] = await Promise.all([
        api.properties.list(requestSignal),
        api.rentLogs.list(month, requestSignal),
        api.dashboard.summary(month, requestSignal),
      ]);
      if (requestId === requestSequence.current && !requestSignal?.aborted) {
        setData({ units, logs, summary });
      }
    } catch (requestError) {
      if (requestId === requestSequence.current && requestError.name !== "AbortError") {
        setError(requestError.message);
      }
    } finally {
      if (requestId === requestSequence.current && !requestSignal?.aborted) {
        setLoading(false);
      }
    }
  }, [month]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const activeUnits = useMemo(() => data.units.filter((unit) => unit.status === "Occupied"), [data.units]);
  const logsByUnit = useMemo(() => new Map(data.logs.map((log) => [log.unit_id, log])), [data.logs]);
  const occupiedUnitIds = useMemo(() => new Set(activeUnits.map((unit) => unit.id)), [activeUnits]);
  const collectedForMonth = Number(data.summary?.collected_rent ?? data.logs
    .filter((log) => occupiedUnitIds.has(log.unit_id))
    .reduce((sum, log) => sum + Number(log.amount_paid || 0), 0));
  const expectedForMonth = Number(data.summary?.expected_rent ?? activeUnits.reduce(
    (sum, unit) => sum + Number(logsByUnit.get(unit.id)?.amount_due ?? unit.monthly_rent),
    0,
  ));
  const collectionRate = expectedForMonth > 0 ? Math.min(100, (collectedForMonth / expectedForMonth) * 100) : 0;
  const paidCount = activeUnits.filter((unit) => rentStatus(logsByUnit.get(unit.id)) === "Paid").length;
  const monthChoices = monthOptions(data.summary?.earliest_billing_month || "2025-01");
  const selectedMonthIndex = monthChoices.findIndex((option) => option.value === month);

  function stepMonth(amount) {
    const nextMonth = monthChoices[selectedMonthIndex + amount];
    if (nextMonth) setMonth(nextMonth.value);
  }

  async function runReminders() {
    setReminderBusy(true);
    try {
      const result = await api.notifications.run();
      const outcomes = [
        result.reminders_sent ? `${result.reminders_sent} sent` : "",
        result.reminders_previewed ? `${result.reminders_previewed} previewed` : "",
        result.reminders_failed ? `${result.reminders_failed} failed` : "",
      ].filter(Boolean);
      showToast(outcomes.length
        ? `${outcomes.join(", ")} across ${result.checked_units} occupied units.`
        : `Checked ${result.checked_units} occupied units. No reminders are due today.`);
      await load();
    } catch (requestError) {
      showToast(requestError.message, "error");
    } finally {
      setReminderBusy(false);
    }
  }

  async function toggleReminders(unit) {
    setTogglingId(unit.id);
    try {
      const updated = await api.properties.toggleReminders(unit.id);
      setData((current) => ({ ...current, units: current.units.map((item) => item.id === updated.id ? updated : item) }));
      showToast(updated.reminder_paused ? "Automatic reminders paused for this unit." : "Automatic reminders are back on.");
    } catch (requestError) {
      showToast(requestError.message, "error");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="Portfolio overview"
        title="Good to see you."
        description="A clear view of what’s collected, what’s coming up, and what needs your attention."
        actions={
          <>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous billing month"
                onClick={() => stepMonth(-1)}
                disabled={selectedMonthIndex <= 0}
                className="grid h-[39px] w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <label className="relative">
                <span className="sr-only">Select billing month</span>
                <CalendarDays size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <select value={month} onChange={(event) => setMonth(event.target.value)} className="h-[39px] max-w-[190px] appearance-none rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs font-semibold text-slate-700 shadow-sm outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100">
                  {monthChoices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <button
                type="button"
                aria-label="Next billing month"
                onClick={() => stepMonth(1)}
                disabled={selectedMonthIndex < 0 || selectedMonthIndex >= monthChoices.length - 1}
                className="grid h-[39px] w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <PrimaryButton icon={BellRing} onClick={runReminders} disabled={reminderBusy}>{reminderBusy ? "Checking…" : "Run smart reminders"}</PrimaryButton>
          </>
        }
      />

      {error && <div className="mb-5"><ErrorState message={error} onRetry={load} /></div>}

      <section className="mb-5 grid gap-4 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="relative overflow-hidden rounded-[24px] bg-ink px-5 py-6 text-white shadow-card sm:px-7 sm:py-7">
          <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border border-white/[0.06]" />
          <div className="pointer-events-none absolute -right-1 -top-11 h-44 w-44 rounded-full border border-white/[0.06]" />
          <div className="relative flex flex-col justify-between gap-7 sm:flex-row sm:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.17em] text-indigo-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Collection rhythm</div>
              <p className="font-display text-[34px] font-bold tracking-[-0.065em] tabular-nums sm:text-[42px]">{Math.round(collectionRate)}<span className="text-2xl text-indigo-200">%</span></p>
              <p className="mt-1 text-xs text-slate-400">of {formatMoney(expectedForMonth, currency)} expected rent collected in {month}</p>
            </div>
            <div className="max-w-[240px] text-left sm:text-right">
              <p className="text-sm font-semibold text-white">{paidCount} of {activeUnits.length} units settled</p>
              <p className="mt-1.5 text-[11px] leading-5 text-slate-400">{activeUnits.length ? "Keep the rhythm going with timely, thoughtful reminders." : "Add your first occupied unit to see collection progress."}</p>
            </div>
          </div>
          <div className="relative mt-6 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-emerald-300 transition-[width] duration-700" style={{ width: `${collectionRate}%` }} />
          </div>
          <div className="relative mt-2 flex items-center justify-between text-[9px] font-semibold text-slate-500">
            <span>{formatMoney(collectedForMonth, currency)} collected</span><span>100% · {formatMoney(expectedForMonth, currency)}</span>
          </div>
        </div>
        <div className="flex flex-col justify-between rounded-[24px] border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-white p-5 shadow-card sm:p-6">
          <div className="flex items-start justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-indigo-600 shadow-sm"><ShieldCheck size={18} /></span>
            <span className="rounded-full border border-indigo-100 bg-white/80 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-indigo-600">Quietly automated</span>
          </div>
          <div className="mt-5">
            <h2 className="font-display text-base font-bold tracking-tight text-slate-900">Your next action, already clear.</h2>
            <p className="mt-1.5 text-xs leading-5 text-slate-500">{activeUnits.length ? `${activeUnits.filter((unit) => unit.reminder_paused).length} unit${activeUnits.filter((unit) => unit.reminder_paused).length === 1 ? " has" : "s have"} reminders paused. Review the ledger to stay ahead.` : "Add your first unit and bring your property portfolio into focus."}</p>
          </div>
          <Link to="/units" className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:text-indigo-900">Explore your units <ArrowRight size={14} /></Link>
        </div>
      </section>

      {loading && !data.summary ? <LoadingState /> : (
        <section className="mb-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KPI label="Rent Collected" value={formatMoney(data.summary?.collected_rent, currency, true)} note={`Selected month · ${month}`} icon={Banknote} tone="emerald" />
          <KPI label="Pending Rent" value={formatMoney(data.summary?.pending_rent, currency, true)} note={`Selected month · ${month}`} icon={Clock3} tone="amber" />
          <KPI label="Total Advance Held" value={formatMoney(data.summary?.total_advance_held, currency, true)} note="Current tenant deposits" icon={Coins} tone="indigo" />
          <KPI label="Net Cash in Hand" value={formatMoney(data.summary?.net_cash_in_hand, currency, true)} note="Collected rent plus net transfers" icon={Wallet} tone="blue" />
        </section>
      )}

      <section className="overflow-visible rounded-2xl border border-slate-200/80 bg-white shadow-card">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <div className="flex items-center gap-2"><h2 className="font-display text-sm font-bold tracking-tight text-slate-900">Active units & rent ledger</h2><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold tabular-nums text-slate-500">{activeUnits.length}</span></div>
            <p className="mt-1 text-[10px] text-slate-400">Live balances and reminder controls for {month}</p>
          </div>
          <div className="flex items-center gap-2">
            <SecondaryButton icon={RefreshCw} onClick={load} disabled={loading}>Refresh</SecondaryButton>
            <Link to="/units" className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-700"><Plus size={14} /> Add unit</Link>
          </div>
        </div>
        {loading && !data.units.length ? <LoadingState label="Loading your rent ledger…" /> : activeUnits.length === 0 ? (
          <EmptyState icon={Building2} title="Your portfolio starts here" description="Add a property unit to track occupancy, rent, and automatic reminders in one place." action={<Link to="/units" className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white"><Plus size={14} /> Add your first unit</Link>} />
        ) : (
          <>
            <div className="space-y-3 p-3 md:hidden">
              {activeUnits.map((unit) => <MobileRentCard key={unit.id} unit={unit} log={logsByUnit.get(unit.id)} month={month} currency={currency} onPay={(target, log) => setPaymentTarget({ unit: target, log })} onSettle={setSettlementTarget} onToggle={toggleReminders} toggling={togglingId === unit.id} />)}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead><tr className="text-[9px] font-bold uppercase tracking-[0.13em] text-slate-400"><th className="py-3 pl-5 pr-3">Tenant / unit</th><th className="px-3 py-3">Rent & paid</th><th className="px-3 py-3">Status / receipt</th><th className="px-3 py-3">Auto-reminders</th><th className="py-3 pl-2 pr-5 text-right">Quick actions</th></tr></thead>
                <tbody>{activeUnits.map((unit) => <RentRow key={unit.id} unit={unit} log={logsByUnit.get(unit.id)} month={month} currency={currency} onPay={(target, log) => setPaymentTarget({ unit: target, log })} onSettle={setSettlementTarget} onToggle={toggleReminders} toggling={togglingId === unit.id} />)}</tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-[10px] text-slate-400 sm:px-5">
              <span>Showing {activeUnits.length} occupied unit{activeUnits.length === 1 ? "" : "s"}</span>
              <Link to="/reminders" className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:text-indigo-800">View automation logs <ArrowUpRight size={12} /></Link>
            </div>
          </>
        )}
      </section>
      <PaymentModal open={Boolean(paymentTarget)} unit={paymentTarget?.unit} log={paymentTarget?.log} month={month} currency={currency} onClose={() => setPaymentTarget(null)} onSaved={load} />
      <SettlementModal open={Boolean(settlementTarget)} unit={settlementTarget} currency={currency} onClose={() => setSettlementTarget(null)} onSaved={load} />
    </>
  );
}
