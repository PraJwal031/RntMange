import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "../api";
import PageHeading, { EmptyState, ErrorState, LoadingState, PrimaryButton } from "../components/PageHeading";
import StatusPill from "../components/StatusPill";
import { useToast } from "../components/Toast";
import {
  currentDateInTimeZone,
  delayLabel,
  formatDate,
  formatMoney,
  formatMonth,
  formatShortDate,
} from "../utils";

const TRIGGER_LABELS = {
  "1st_of_month": "Monthly opening reminder",
  "1_day_before": "One day before due",
  overdue_2day: "Overdue follow-up",
  receipt: "Payment receipt",
};

const CHANNELS = {
  Email: { icon: Mail, className: "bg-sky-50 text-sky-700" },
  WhatsApp: { icon: MessageCircle, className: "bg-emerald-50 text-emerald-700" },
  SMS: { icon: MessageSquareText, className: "bg-violet-50 text-violet-700" },
};

const DELIVERY_STYLES = {
  Sent: "bg-emerald-50 text-emerald-700",
  Preview: "bg-amber-50 text-amber-700",
  Failed: "bg-rose-50 text-rose-700",
};

function deliveryDetails(messageBody) {
  const match = /^\[(Sent|Preview|Failed)\]\s*/.exec(messageBody || "");
  return {
    status: match?.[1] || "Sent",
    message: match ? messageBody.slice(match[0].length) : messageBody,
  };
}

function isRentLogOverdue(row, today) {
  return row.status !== "Paid"
    && Number(row.amount_paid) < Number(row.amount_due)
    && row.due_date < today;
}

export default function RemindersPage({ user }) {
  const [tab, setTab] = useState("rent");
  const [logs, setLogs] = useState([]);
  const [rentLogs, setRentLogs] = useState([]);
  const [units, setUnits] = useState([]);
  const [unitFilter, setUnitFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showToast = useToast();
  const currency = user?.currency_code || "INR";
  const today = currentDateInTimeZone();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [notifRows, rentRows, unitRows] = await Promise.all([
        api.notifications.list(),
        api.rentLogs.list(),
        api.properties.list(),
      ]);
      setLogs(notifRows);
      setRentLogs(rentRows);
      setUnits(unitRows);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const unitMap = useMemo(() => {
    const map = {};
    for (const unit of units) {
      map[unit.id] = `${unit.property_name} · ${unit.unit_name}`;
    }
    return map;
  }, [units]);

  const filteredRentLogs = useMemo(() => {
    return rentLogs
      .filter((row) => (unitFilter === "all" ? true : String(row.unit_id) === unitFilter))
      .filter((row) => {
        if (statusFilter === "all") return true;
        if (statusFilter === "Overdue") return isRentLogOverdue(row, today);
        return row.status === statusFilter;
      })
      .sort((a, b) => (b.billing_month || "").localeCompare(a.billing_month || "") || b.id - a.id);
  }, [rentLogs, unitFilter, statusFilter, today]);

  const stats = useMemo(() => ({
    rentCount: rentLogs.length,
    reminderCount: logs.length,
    months: new Set(rentLogs.map((log) => log.billing_month)).size,
  }), [logs, rentLogs]);

  async function runCheck() {
    setBusy(true);
    try {
      const result = await api.notifications.run();
      const outcomes = [
        result.reminders_sent ? `${result.reminders_sent} sent` : "",
        result.reminders_previewed ? `${result.reminders_previewed} previewed` : "",
        result.reminders_failed ? `${result.reminders_failed} failed` : "",
        result.reminders_skipped ? `${result.reminders_skipped} skipped (missing tenant contact)` : "",
      ].filter(Boolean);
      showToast(outcomes.length
        ? `${outcomes.join(", ")} across ${result.checked_units} units.`
        : `Checked ${result.checked_units} units. No reminder is due today.`);
      await load();
    } catch (requestError) {
      showToast(requestError.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="Automation & Logs"
        title="Logs & reminders, in sync."
        description="Complete history of rent payment entries and automated reminder events across your portfolio."
        actions={<PrimaryButton icon={BellRing} onClick={runCheck} disabled={busy}>{busy ? "Checking…" : "Run reminder check"}</PrimaryButton>}
      />

      <section className="mb-6 grid gap-3 sm:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-5 shadow-card sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-indigo-600 shadow-sm"><Sparkles size={18} /></span>
            <div>
              <p className="text-xs font-bold text-indigo-950">A thoughtful cadence, automatically.</p>
              <p className="mt-1.5 max-w-xl text-[11px] leading-5 text-indigo-800/75">
                The daily check looks for the first of the month, one day before rent is due, and every second overdue day. Units marked paused are excluded from all automatic reminders.
              </p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-indigo-100/80 bg-white/70 px-3 py-2.5 text-[10px] font-semibold text-indigo-700">
            <Clock3 size={14} /> Daily checks run at 9:00 AM Asia/Kolkata; a startup catch-up covers missed morning runs.
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            ["Rent Logs", stats.rentCount],
            ["Reminders", stats.reminderCount],
            ["Months", stats.months],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col justify-center rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card sm:p-4">
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{label}</span>
              <span className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">{value}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="grid w-full grid-cols-2 rounded-xl border border-slate-200 bg-white p-1 shadow-card sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => setTab("rent")}
            aria-label={`Rent Payment Logs (${rentLogs.length})`}
            className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition sm:px-3.5 ${tab === "rent" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
          >
            <FileSpreadsheet size={14} />
            <span className="truncate sm:hidden">Rent logs ({rentLogs.length})</span>
            <span className="hidden sm:inline">Rent Payment Logs ({rentLogs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("reminders")}
            aria-label={`Reminder Activity (${logs.length})`}
            className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition sm:px-3.5 ${tab === "reminders" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
          >
            <BellRing size={14} />
            <span className="truncate sm:hidden">Reminders ({logs.length})</span>
            <span className="hidden sm:inline">Reminder Activity ({logs.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={load}
          disabled={loading}
          aria-label="Refresh logs"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && <div className="mb-5"><ErrorState message={error} onRetry={load} /></div>}

      {tab === "rent" ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">Rent payment history</h2>
              <p className="mt-1 text-[10px] text-slate-400">Showing {filteredRentLogs.length} of {rentLogs.length} recorded entries</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by unit"
                value={unitFilter}
                onChange={(event) => setUnitFilter(event.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="all">All units</option>
                {units.map((unit) => (
                  <option key={unit.id} value={String(unit.id)}>
                    {unit.property_name} · {unit.unit_name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by payment status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="all">All statuses</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Pending">Pending</option>
                <option value="Overdue">Overdue</option>
              </select>
            </div>
          </div>

          {loading && !rentLogs.length ? (
            <LoadingState label="Loading rent payment logs…" />
          ) : !loading && !error && filteredRentLogs.length === 0 ? (
            <EmptyState
              icon={FileSpreadsheet}
              title="No rent payment logs match this filter"
              description="Recorded payments from your dashboard ledger appear here with full receipt and delay details."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredRentLogs.map((row) => {
                const badge = delayLabel(row);
                return (
                  <article key={row.id} className="flex flex-col justify-between gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs font-bold text-slate-900">
                          {unitMap[row.unit_id] || `Unit #${row.unit_id}`}
                        </h3>
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">
                          {formatMonth(row.billing_month)}
                        </span>
                        <StatusPill status={isRentLogOverdue(row, today) ? "Overdue" : row.status} />
                        {row.notes && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                            {row.notes}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span>Due {formatShortDate(row.due_date)}</span>
                        <span>·</span>
                        <span>{row.paid_date ? `Paid ${formatShortDate(row.paid_date)}` : "Unpaid"}</span>
                        {row.payment_mode && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-slate-600">{row.payment_mode}</span>
                          </>
                        )}
                      </div>
                      {badge && (
                        <p className={`mt-1 text-[11px] font-semibold ${row.delay_days <= 0 ? "text-emerald-600" : "text-amber-600"}`}>
                          {badge}
                        </p>
                      )}
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="font-display text-sm font-bold tabular-nums text-slate-900">
                        {formatMoney(row.amount_paid, currency)}
                      </p>
                      <p className="text-[10px] tabular-nums text-slate-400">
                        of {formatMoney(row.amount_due, currency)} due
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 sm:px-5">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">Reminder activity timeline</h2>
              <p className="mt-1 text-[10px] text-slate-400">Latest reminder events from your workspace</p>
            </div>
          </div>
          {loading && !logs.length ? (
            <LoadingState label="Loading reminder activity…" />
          ) : !loading && !error && logs.length === 0 ? (
            <EmptyState
              icon={BellRing}
              title="No reminder activity yet"
              description="Your reminder timeline will appear here after the first scheduled run. You can also run a check manually."
              action={<PrimaryButton icon={BellRing} onClick={runCheck} disabled={busy}>{busy ? "Checking…" : "Run a check"}</PrimaryButton>}
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {logs.map((log, index) => {
                const channel = CHANNELS[log.channel] || CHANNELS.Email;
                const Icon = channel.icon;
                const delivery = deliveryDetails(log.message_body);
                return (
                  <article key={log.id} className="relative flex gap-3.5 px-4 py-4 sm:gap-4 sm:px-5 sm:py-5">
                    <div className="relative flex flex-col items-center">
                      <span className={`relative z-10 grid h-9 w-9 place-items-center rounded-xl ${channel.className}`}><Icon size={16} /></span>
                      {index < logs.length - 1 && <span className="absolute top-10 h-full w-px bg-slate-100" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-xs font-bold text-slate-900">{TRIGGER_LABELS[log.trigger_type] || log.trigger_type}</h3>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-500">{log.billing_month}</span>
                        </div>
                        <time className="text-[10px] font-medium text-slate-400">{formatDate(log.sent_at, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}</time>
                      </div>
                      <p className="mt-1 text-[10px] font-medium text-slate-500">{unitMap[log.unit_id] || `Unit #${log.unit_id}`} · {log.channel}</p>
                      <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] leading-5 text-slate-600">{delivery.message}</p>
                    </div>
                    <span className={`mt-1 hidden h-6 items-center gap-1 rounded-full px-2 text-[9px] font-bold sm:inline-flex ${DELIVERY_STYLES[delivery.status]}`}>
                      {delivery.status === "Sent" && <CheckCircle2 size={11} />}
                      {delivery.status}
                    </span>
                  </article>
                );
              })}
            </div>
          )}
          {logs.length > 0 && (
            <div className="flex items-center gap-2 border-t border-slate-100 px-5 py-3 text-[10px] text-slate-400">
              <ShieldCheck size={13} className="text-emerald-500" /> Reminders are scoped to your account and delivery events are retained in your log.
            </div>
          )}
        </section>
      )}
    </>
  );
}