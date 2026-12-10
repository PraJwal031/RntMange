import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, CalendarDays, Search, ShieldCheck, UserRoundCheck } from "lucide-react";
import { api } from "../api";
import PageHeading, { EmptyState, ErrorState, LoadingState } from "../components/PageHeading";
import { formatDate, formatMoney } from "../utils";

function SettlementCard({ tenant, currency }) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500"><UserRoundCheck size={17} /></span>
          <div className="min-w-0"><h2 className="truncate text-sm font-bold text-slate-900">{tenant.tenant_name}</h2><p className="mt-1 truncate text-[10px] text-slate-500">{tenant.property_name} · {tenant.unit_name}</p></div>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-bold text-emerald-700">Settled</span>
      </div>
      <div className="my-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
        <div><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Advance</p><p className="mt-1 text-xs font-bold tabular-nums text-slate-800">{formatMoney(tenant.advance_held, currency)}</p></div>
        <div><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Net refunded</p><p className="mt-1 text-xs font-bold tabular-nums text-emerald-700">{formatMoney(tenant.net_refunded, currency)}</p></div>
      </div>
      <div className="flex items-center justify-between text-[10px] text-slate-500"><span>Moved out {formatDate(tenant.move_out_date)}</span><span>Settled {formatDate(tenant.settled_date)}</span></div>
      {Number(tenant.deductions) > 0 && <p className="mt-2 border-t border-slate-100 pt-2 text-[10px] text-slate-500">Deducted {formatMoney(tenant.deductions, currency)}{tenant.deduction_reason ? ` · ${tenant.deduction_reason}` : ""}</p>}
    </article>
  );
}

export default function PastTenantsPage({ user }) {
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const currency = user.currency_code || "INR";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setTenants(await api.archive.list());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return tenants;
    return tenants.filter((tenant) =>
      [tenant.tenant_name, tenant.property_name, tenant.unit_name, tenant.deduction_reason]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [tenants, search]);

  const totalRefunded = tenants.reduce((sum, tenant) => sum + Number(tenant.net_refunded), 0);

  return (
    <>
      <PageHeading
        eyebrow="Tenant history"
        title="Past tenants"
        description="A tidy settlement archive, so every move-out has a clear ending."
      />

      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Settlements</p><p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-slate-900">{tenants.length}</p></div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"><p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Net refunded</p><p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-emerald-700">{formatMoney(totalRefunded, currency, true)}</p></div>
        <div className="col-span-2 flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 sm:col-span-1">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-emerald-600"><ShieldCheck size={17} /></span>
          <p className="text-[10px] font-semibold leading-4 text-emerald-800">Every settlement is archived with its deductions and refund details.</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div><h2 className="font-display text-sm font-bold text-slate-900">Settlement ledger</h2><p className="mt-1 text-[10px] text-slate-400">Past tenants and completed deposit settlements</p></div>
          <label className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tenant or unit" className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100 sm:w-56" />
          </label>
        </div>
        {error && <div className="p-4"><ErrorState message={error} onRetry={load} /></div>}
        {loading && !tenants.length ? <LoadingState label="Loading tenant archive…" /> : !loading && !error && tenants.length === 0 ? (
          <EmptyState icon={Archive} title="Your archive is ready when you are" description="Completed tenant settlements will be preserved here with their move-out date, deductions, and final refund." />
        ) : !error && filtered.length === 0 ? (
          <EmptyState icon={Search} title="No tenant matches" description="Try a tenant name, property, unit, or deduction note." />
        ) : !error && filtered.length > 0 ? (
          <>
            <div className="grid gap-3 p-3 md:hidden">{filtered.map((tenant) => <SettlementCard key={tenant.id} tenant={tenant} currency={currency} />)}</div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[900px] text-left">
                <thead><tr className="border-b border-slate-100 text-[9px] font-bold uppercase tracking-[0.13em] text-slate-400"><th className="px-5 py-3">Tenant / former unit</th><th className="px-4 py-3">Dates</th><th className="px-4 py-3 text-right">Advance</th><th className="px-4 py-3 text-right">Deductions</th><th className="px-4 py-3 text-right">Net refunded</th><th className="px-5 py-3">Settlement</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((tenant) => (
                    <tr key={tenant.id} className="transition hover:bg-slate-50/60">
                      <td className="px-5 py-4"><p className="text-xs font-bold text-slate-800">{tenant.tenant_name}</p><p className="mt-1 text-[10px] text-slate-500">{tenant.property_name} · {tenant.unit_name}</p>{tenant.tenant_phone && <p className="mt-1 text-[10px] text-slate-400">{tenant.tenant_phone}</p>}</td>
                      <td className="px-4 py-4"><p className="text-[10px] text-slate-600">Moved in {formatDate(tenant.move_in_date)}</p><p className="mt-1 text-[10px] text-slate-500">Moved out {formatDate(tenant.move_out_date)}</p></td>
                      <td className="px-4 py-4 text-right text-xs font-semibold tabular-nums text-slate-700">{formatMoney(tenant.advance_held, currency)}</td>
                      <td className="px-4 py-4 text-right"><p className="text-xs font-semibold tabular-nums text-slate-700">{formatMoney(tenant.deductions, currency)}</p><p className="mt-1 max-w-[150px] truncate text-[9px] text-slate-400">{tenant.deduction_reason || "—"}</p></td>
                      <td className="px-4 py-4 text-right text-xs font-bold tabular-nums text-emerald-700">{formatMoney(tenant.net_refunded, currency)}</td>
                      <td className="px-5 py-4"><span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-500"><CalendarDays size={13} className="text-emerald-500" /> {formatDate(tenant.settled_date)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-[10px] text-slate-400"><span>{filtered.length} of {tenants.length} archived</span><span>All amounts in {currency}</span></div>
          </>
        ) : null}
      </section>
    </>
  );
}
