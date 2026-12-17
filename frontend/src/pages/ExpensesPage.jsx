import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, Edit3, Plus, Search, Trash2, WalletCards } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import ExpenseModal from "../components/ExpenseModal";
import PageHeading, { EmptyState, ErrorState, LoadingState, PrimaryButton, SecondaryButton } from "../components/PageHeading";
import { useToast } from "../components/Toast";
import { formatDate, formatMoney } from "../utils";

const TYPE_STYLES = {
  "Property Expense": "bg-rose-50 text-rose-700 border-rose-100",
  "Transfer Out": "bg-amber-50 text-amber-700 border-amber-100",
  "Return In": "bg-emerald-50 text-emerald-700 border-emerald-100",
};

function TypeBadge({ type }) {
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[9px] font-bold ${TYPE_STYLES[type]}`}>{type}</span>;
}

export default function ExpensesPage({ user }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All entries");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [modal, setModal] = useState({ open: false, entry: null });
  const showToast = useToast();
  const currency = user.currency_code || "INR";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setEntries(await api.expenses.list());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (searchParams.get("add") !== "1") return;
    setModal({ open: true, entry: null });
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("add");
      return next;
    }, { replace: true });
  }, [searchParams, setSearchParams]);

  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      const matchesType = typeFilter === "All entries" || entry.entry_type === typeFilter;
      const matchesQuery = !query || [entry.category_or_person, entry.description, entry.entry_type].filter(Boolean).join(" ").toLowerCase().includes(query);
      const matchesDate = !invalidDateRange
        && (!fromDate || entry.entry_date >= fromDate)
        && (!toDate || entry.entry_date <= toDate);
      return matchesType && matchesQuery && matchesDate;
    });
  }, [entries, search, typeFilter, fromDate, toDate, invalidDateRange]);

  const totals = useMemo(() => filtered.reduce((result, entry) => {
    result[entry.entry_type] = (result[entry.entry_type] || 0) + Number(entry.amount);
    return result;
  }, {}), [filtered]);

  async function remove(entry) {
    if (!window.confirm(`Remove ${entry.entry_type.toLowerCase()} entry for ${formatMoney(entry.amount, currency)}?`)) return;
    try {
      await api.expenses.remove(entry.id);
      showToast("Ledger entry removed.");
      await load();
    } catch (requestError) {
      showToast(requestError.message, "error");
    }
  }

  const summaryCards = [
    { title: "Property expenses", type: "Property Expense", icon: ArrowDownLeft, tone: "text-rose-600 bg-rose-50" },
    { title: "Transfers out", type: "Transfer Out", icon: ArrowUpRight, tone: "text-amber-600 bg-amber-50" },
    { title: "Returns in", type: "Return In", icon: CircleDollarSign, tone: "text-emerald-600 bg-emerald-50" },
  ];

  return (
    <>
      <PageHeading
        eyebrow="Cash movement"
        title="Expenses & transfers"
        description="A single, readable ledger for property costs, money out, and returns back in."
        actions={<PrimaryButton icon={Plus} onClick={() => setModal({ open: true, entry: null })}>Add entry</PrimaryButton>}
      />

      <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {summaryCards.map(({ title, type, icon: Icon, tone }) => (
          <article key={type} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:p-5">
            <div className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}><Icon size={17} /></div>
            <p className="mt-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">{title}</p>
            <p className="mt-1 font-display text-[25px] font-bold tracking-[-0.06em] tabular-nums text-slate-950">{formatMoney(totals[type], currency, true)}</p>
            <p className="mt-1 text-[10px] text-slate-400">{filtered.filter((entry) => entry.entry_type === type).length} filtered entries</p>
          </article>
        ))}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div><h2 className="font-display text-sm font-bold text-slate-900">Cash ledger</h2><p className="mt-1 text-[10px] text-slate-400">Amounts are shown in your {currency} workspace currency.</p></div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
            <label className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search category or person" className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100 sm:w-52" />
            </label>
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100">
              <option>All entries</option><option>Property Expense</option><option>Transfer Out</option><option>Return In</option>
            </select>
            <label className="block">
              <span className="mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-400">From date</span>
              <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setFromDate(event.target.value)} className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-600 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100 sm:w-36" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-400">To date</span>
              <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setToDate(event.target.value)} className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-600 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100 sm:w-36" />
            </label>
          </div>
        </div>
        {invalidDateRange && <p role="alert" className="border-b border-rose-100 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">From date must be on or before the to date.</p>}
        {error && <div className="p-4"><ErrorState message={error} onRetry={load} /></div>}
        {loading && !entries.length ? <LoadingState label="Loading your cash ledger…" /> : !loading && !error && entries.length === 0 ? (
          <EmptyState icon={WalletCards} title="Your cash ledger is ready" description="Record a property expense, transfer, or return to keep your net cash view up to date." action={<PrimaryButton icon={Plus} onClick={() => setModal({ open: true, entry: null })}>Add first entry</PrimaryButton>} />
        ) : !error && entries.length > 0 && filtered.length === 0 ? (
          <EmptyState icon={Search} title="No matching entries" description="Try a different search, date range, or entry type." action={<button type="button" onClick={() => { setSearch(""); setTypeFilter("All entries"); setFromDate(""); setToDate(""); }} className="text-xs font-bold text-indigo-600">Clear filters</button>} />
        ) : !error && filtered.length > 0 ? (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {filtered.map((entry) => (
                <article key={entry.id} className="p-4">
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0"><TypeBadge type={entry.entry_type} /><h3 className="mt-2 truncate text-sm font-bold text-slate-900">{entry.category_or_person}</h3><p className="mt-1 text-[10px] text-slate-400">{formatDate(entry.entry_date)}</p></div><p className="shrink-0 text-sm font-bold tabular-nums text-slate-900">{formatMoney(entry.amount, currency)}</p></div>
                  {entry.description && <p className="mt-2 text-xs leading-5 text-slate-500">{entry.description}</p>}
                  <div className="mt-3 flex justify-end gap-1"><button type="button" onClick={() => setModal({ open: true, entry })} aria-label="Edit entry" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"><Edit3 size={14} /></button><button type="button" onClick={() => remove(entry)} aria-label="Delete entry" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={14} /></button></div>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-left">
                <thead><tr className="border-b border-slate-100 text-[9px] font-bold uppercase tracking-[0.13em] text-slate-400"><th className="px-5 py-3">Entry</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Date</th><th className="px-4 py-3 text-right">Amount</th><th className="px-5 py-3 text-right">Manage</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((entry) => (
                    <tr key={entry.id} className="transition hover:bg-slate-50/60">
                      <td className="max-w-[360px] px-5 py-4"><p className="truncate text-xs font-bold text-slate-800">{entry.category_or_person}</p><p className="mt-1 truncate text-[10px] text-slate-400">{entry.description || "No additional description"}</p></td>
                      <td className="px-4 py-4"><TypeBadge type={entry.entry_type} /></td>
                      <td className="px-4 py-4 text-xs font-medium text-slate-500">{formatDate(entry.entry_date)}</td>
                      <td className="px-4 py-4 text-right text-xs font-bold tabular-nums text-slate-900">{formatMoney(entry.amount, currency)}</td>
                      <td className="px-5 py-4"><div className="flex justify-end gap-1"><button type="button" onClick={() => setModal({ open: true, entry })} aria-label="Edit entry" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"><Edit3 size={14} /></button><button type="button" onClick={() => remove(entry)} aria-label="Delete entry" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={14} /></button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-[10px] text-slate-400"><span>{filtered.length} of {entries.length} entries</span><span className="inline-flex items-center gap-1"><WalletCards size={12} /> Ledger synced</span></div>
          </>
        ) : null}
      </section>
      <ExpenseModal open={modal.open} entry={modal.entry} onClose={() => setModal({ open: false, entry: null })} onSaved={load} />
    </>
  );
}
